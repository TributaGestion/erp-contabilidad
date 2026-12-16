// Módulo Tesorería — básico: cuentas bancarias/caja y sus movimientos, con
// saldo calculado. Schema "tesoreria". Aislado por empresa_id.
const express = require('express');
const db = require('../db');
const flujo = require('./flujo-caja');
const S = 'tesoreria';

async function initSchema() {
  await db.query(`CREATE SCHEMA IF NOT EXISTS ${S}`);
  await db.query(`
    CREATE TABLE IF NOT EXISTS ${S}.cuentas (
      id SERIAL PRIMARY KEY,
      nombre TEXT NOT NULL,
      tipo TEXT NOT NULL CHECK (tipo IN ('banco','caja')),
      banco TEXT,
      numero_cuenta TEXT,
      saldo_inicial NUMERIC(18,2) NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS ${S}.movimientos (
      id SERIAL PRIMARY KEY,
      cuenta_id INTEGER NOT NULL REFERENCES ${S}.cuentas(id) ON DELETE CASCADE,
      fecha DATE NOT NULL,
      tipo TEXT NOT NULL CHECK (tipo IN ('ingreso','egreso')),
      monto NUMERIC(18,2) NOT NULL,
      glosa TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);
  await db.query(`ALTER TABLE ${S}.cuentas ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES contabilidad.empresas(id) ON DELETE CASCADE;`);

  // --- Proyección de caja ---
  // Cobros/pagos vinculados a una factura (para saber cuánto queda pendiente
  // de cada una) y su asiento contable.
  await db.query(`
    ALTER TABLE ${S}.movimientos ADD COLUMN IF NOT EXISTS doc_tipo TEXT CHECK (doc_tipo IN ('venta','compra'));
    ALTER TABLE ${S}.movimientos ADD COLUMN IF NOT EXISTS doc_id INTEGER;
    ALTER TABLE ${S}.movimientos ADD COLUMN IF NOT EXISTS journal_entry_id INTEGER;
    CREATE INDEX IF NOT EXISTS idx_mov_doc ON ${S}.movimientos(doc_tipo, doc_id);

    CREATE TABLE IF NOT EXISTS ${S}.programados (
      id SERIAL PRIMARY KEY,
      empresa_id INTEGER NOT NULL REFERENCES contabilidad.empresas(id) ON DELETE CASCADE,
      tipo TEXT NOT NULL CHECK (tipo IN ('ingreso','egreso')),
      concepto TEXT NOT NULL,
      categoria TEXT,
      monto NUMERIC(18,2) NOT NULL CHECK (monto > 0),
      fecha_inicio DATE NOT NULL,
      frecuencia TEXT NOT NULL CHECK (frecuencia IN ('unica','semanal','quincenal','mensual')),
      fecha_fin DATE,
      activo BOOLEAN NOT NULL DEFAULT true,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS idx_programados_empresa ON ${S}.programados(empresa_id);

    CREATE TABLE IF NOT EXISTS ${S}.config (
      empresa_id INTEGER PRIMARY KEY REFERENCES contabilidad.empresas(id) ON DELETE CASCADE,
      dias_cobro INTEGER NOT NULL DEFAULT 30 CHECK (dias_cobro BETWEEN 0 AND 365),
      dias_pago INTEGER NOT NULL DEFAULT 30 CHECK (dias_pago BETWEEN 0 AND 365)
    );
  `);
}

const FRECUENCIAS = ['unica', 'semanal', 'quincenal', 'mensual'];
const esFecha = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);

function round2(n) { return Math.round((Number(n) + Number.EPSILON) * 100) / 100; }

function router() {
  const r = express.Router();

  r.get('/cuentas', async (req, res) => {
    const { empresa_id } = req.query;
    if (!empresa_id) return res.status(400).json({ error: 'Falta empresa_id. Selecciona una empresa primero.' });
    const { rows } = await db.query(`
      SELECT c.*, COALESCE(c.saldo_inicial,0) + COALESCE(SUM(CASE WHEN m.tipo='ingreso' THEN m.monto ELSE -m.monto END),0) AS saldo_actual
      FROM ${S}.cuentas c LEFT JOIN ${S}.movimientos m ON m.cuenta_id = c.id
      WHERE c.empresa_id = $1
      GROUP BY c.id ORDER BY c.nombre
    `, [empresa_id]);
    res.json({ cuentas: rows });
  });

  r.post('/cuentas', async (req, res) => {
    const { empresa_id, nombre, tipo, banco, numero_cuenta, saldo_inicial } = req.body || {};
    if (!empresa_id) return res.status(400).json({ error: 'Falta empresa_id.' });
    if (!nombre || !tipo) return res.status(400).json({ error: 'Falta nombre o tipo.' });
    if (!['banco', 'caja'].includes(tipo)) return res.status(400).json({ error: 'El tipo de cuenta debe ser "banco" o "caja".' });
    const { rows } = await db.query(
      `INSERT INTO ${S}.cuentas (empresa_id, nombre, tipo, banco, numero_cuenta, saldo_inicial) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [empresa_id, nombre, tipo, banco || null, numero_cuenta || null, saldo_inicial || 0]
    );
    res.status(201).json({ cuenta: rows[0] });
  });

  r.get('/movimientos', async (req, res) => {
    const { cuenta_id, empresa_id } = req.query;
    const params = [];
    const clauses = [];
    if (cuenta_id) { params.push(cuenta_id); clauses.push(`m.cuenta_id = $${params.length}`); }
    if (empresa_id) { params.push(empresa_id); clauses.push(`c.empresa_id = $${params.length}`); }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const { rows } = await db.query(
      `SELECT m.*, c.nombre AS cuenta_nombre FROM ${S}.movimientos m JOIN ${S}.cuentas c ON c.id = m.cuenta_id ${where} ORDER BY m.fecha DESC, m.id DESC`,
      params
    );
    res.json({ movimientos: rows });
  });

  r.post('/movimientos', async (req, res) => {
    const { cuenta_id, fecha, tipo, monto, glosa } = req.body || {};
    if (!cuenta_id || !fecha || !tipo || !monto) return res.status(400).json({ error: 'Falta cuenta_id, fecha, tipo o monto.' });
    if (!['ingreso', 'egreso'].includes(tipo)) return res.status(400).json({ error: 'El tipo de movimiento debe ser "ingreso" o "egreso".' });
    if (!(Number(monto) > 0)) return res.status(400).json({ error: 'El monto debe ser un número mayor que cero (el tipo ingreso/egreso ya indica el signo).' });
    const { rows } = await db.query(
      `INSERT INTO ${S}.movimientos (cuenta_id, fecha, tipo, monto, glosa) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
      [cuenta_id, fecha, tipo, round2(monto), glosa || null]
    );
    res.status(201).json({ movimiento: rows[0] });
  });

  // Panel ejecutivo: liquidez total, cuentas con saldo negativo, y
  // movimientos del mes — todo calculado desde cuentas/movimientos reales,
  // nada se proyecta todavía (no hay presupuesto ni movimientos recurrentes
  // configurados, así que no se inventa un "flujo de caja proyectado").
  r.get('/kpis', async (req, res) => {
    const { empresa_id } = req.query;
    if (!empresa_id) return res.status(400).json({ error: 'Falta empresa_id.' });
    const periodoActual = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;

    const { rows: cuentas } = await db.query(`
      SELECT c.*, COALESCE(c.saldo_inicial,0) + COALESCE(SUM(CASE WHEN m.tipo='ingreso' THEN m.monto ELSE -m.monto END),0) AS saldo_actual
      FROM ${S}.cuentas c LEFT JOIN ${S}.movimientos m ON m.cuenta_id = c.id
      WHERE c.empresa_id = $1
      GROUP BY c.id ORDER BY c.nombre
    `, [empresa_id]);

    const liquidez_total = round2(cuentas.reduce((a, c) => a + Number(c.saldo_actual), 0));
    const cuentas_negativas = cuentas.filter((c) => Number(c.saldo_actual) < 0)
      .map((c) => ({ nombre: c.nombre, saldo: Number(c.saldo_actual) }));

    const { rows: movMes } = await db.query(`
      SELECT m.tipo, COALESCE(SUM(m.monto),0) AS total
      FROM ${S}.movimientos m JOIN ${S}.cuentas c ON c.id = m.cuenta_id
      WHERE c.empresa_id = $1 AND to_char(m.fecha,'YYYY-MM') = $2
      GROUP BY m.tipo
    `, [empresa_id, periodoActual]);
    const ingresos_del_mes = round2(Number(movMes.find((m) => m.tipo === 'ingreso')?.total || 0));
    const egresos_del_mes = round2(Number(movMes.find((m) => m.tipo === 'egreso')?.total || 0));

    res.json({
      periodo: periodoActual,
      liquidez_total,
      cuentas_con_saldo_negativo: cuentas_negativas.length,
      alertas: cuentas_negativas,
      ingresos_del_mes,
      egresos_del_mes,
      cuentas: cuentas.map((c) => ({ nombre: c.nombre, tipo: c.tipo, saldo_actual: Number(c.saldo_actual) })),
    });
  });


  // Eliminar un movimiento (para corregir errores de digitación). Si era un
  // cobro/pago vinculado a una factura, se elimina también su asiento
  // contable, en la misma transacción, y la factura vuelve a quedar pendiente.
  r.delete('/movimientos/:id', async (req, res) => {
    const client = await db.pool.connect();
    try {
      await client.query('BEGIN');
      const { rows: [mov] } = await client.query(`SELECT * FROM ${S}.movimientos WHERE id = $1 FOR UPDATE`, [req.params.id]);
      if (!mov) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Movimiento no encontrado.' }); }
      await client.query(`DELETE FROM ${S}.movimientos WHERE id = $1`, [mov.id]);
      if (mov.journal_entry_id) {
        await client.query(`DELETE FROM contabilidad.journal_lines WHERE journal_entry_id = $1`, [mov.journal_entry_id]);
        await client.query(`DELETE FROM contabilidad.journal_entries WHERE id = $1`, [mov.journal_entry_id]);
      }
      await client.query('COMMIT');
      res.json({ ok: true, asiento_eliminado: !!mov.journal_entry_id });
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  });

  // ================= Proyección de flujo de caja =================
  r.get('/proyeccion', async (req, res) => {
    const { empresa_id, semanas, hoy } = req.query;
    if (!empresa_id) return res.status(400).json({ error: 'Falta empresa_id.' });
    if (hoy && !esFecha(hoy)) return res.status(400).json({ error: 'hoy debe tener formato AAAA-MM-DD.' });
    // `hoy` permite simular la proyección desde otra fecha (útil para revisar
    // o probar); por defecto es la fecha actual en Chile.
    res.json(await flujo.proyectar(empresa_id, { semanas, ...(hoy ? { hoy } : {}) }));
  });

  r.get('/config', async (req, res) => {
    const { empresa_id } = req.query;
    if (!empresa_id) return res.status(400).json({ error: 'Falta empresa_id.' });
    res.json({ config: await flujo.config(empresa_id) });
  });

  r.put('/config', async (req, res) => {
    const { empresa_id, dias_cobro, dias_pago } = req.body || {};
    if (!empresa_id) return res.status(400).json({ error: 'Falta empresa_id.' });
    const dc = Number(dias_cobro), dp = Number(dias_pago);
    if (![dc, dp].every((n) => Number.isInteger(n) && n >= 0 && n <= 365)) return res.status(400).json({ error: 'Los días de cobro y de pago deben ser enteros entre 0 y 365.' });
    const { rows } = await db.query(
      `INSERT INTO ${S}.config (empresa_id, dias_cobro, dias_pago) VALUES ($1,$2,$3)
       ON CONFLICT (empresa_id) DO UPDATE SET dias_cobro = EXCLUDED.dias_cobro, dias_pago = EXCLUDED.dias_pago RETURNING *`,
      [empresa_id, dc, dp]);
    res.json({ config: rows[0] });
  });

  // ---- Movimientos programados (arriendos, servicios, créditos, etc.) ----
  r.get('/programados', async (req, res) => {
    const { empresa_id } = req.query;
    if (!empresa_id) return res.status(400).json({ error: 'Falta empresa_id.' });
    const { rows } = await db.query(`SELECT * FROM ${S}.programados WHERE empresa_id = $1 ORDER BY activo DESC, fecha_inicio, id`, [empresa_id]);
    res.json({ programados: rows });
  });

  r.post('/programados', async (req, res) => {
    const { empresa_id, tipo, concepto, categoria, monto, fecha_inicio, frecuencia, fecha_fin } = req.body || {};
    if (!empresa_id || !concepto || !fecha_inicio) return res.status(400).json({ error: 'Falta empresa_id, concepto o fecha de inicio.' });
    if (!['ingreso', 'egreso'].includes(tipo)) return res.status(400).json({ error: 'El tipo debe ser "ingreso" o "egreso".' });
    if (!FRECUENCIAS.includes(frecuencia)) return res.status(400).json({ error: 'La frecuencia debe ser única, semanal, quincenal o mensual.' });
    if (!(Number(monto) > 0)) return res.status(400).json({ error: 'El monto debe ser mayor que cero.' });
    if (!esFecha(fecha_inicio) || (fecha_fin && !esFecha(fecha_fin))) return res.status(400).json({ error: 'Las fechas deben tener formato AAAA-MM-DD.' });
    if (fecha_fin && fecha_fin < fecha_inicio) return res.status(400).json({ error: 'La fecha de término no puede ser anterior a la de inicio.' });
    const { rows } = await db.query(
      `INSERT INTO ${S}.programados (empresa_id, tipo, concepto, categoria, monto, fecha_inicio, frecuencia, fecha_fin)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [empresa_id, tipo, concepto, categoria || null, round2(monto), fecha_inicio, frecuencia, frecuencia === 'unica' ? null : (fecha_fin || null)]);
    res.status(201).json({ programado: rows[0] });
  });

  r.put('/programados/:id/activo', async (req, res) => {
    const { activo } = req.body || {};
    const { rows } = await db.query(`UPDATE ${S}.programados SET activo = $1 WHERE id = $2 RETURNING *`, [activo !== false, req.params.id]);
    if (!rows[0]) return res.status(404).json({ error: 'Movimiento programado no encontrado.' });
    res.json({ programado: rows[0] });
  });

  r.delete('/programados/:id', async (req, res) => {
    const { rowCount } = await db.query(`DELETE FROM ${S}.programados WHERE id = $1`, [req.params.id]);
    if (!rowCount) return res.status(404).json({ error: 'Movimiento programado no encontrado.' });
    res.json({ ok: true });
  });

  // ---- Facturas por cobrar y por pagar (con saldo pendiente) ----
  r.get('/documentos-pendientes', async (req, res) => {
    const { empresa_id } = req.query;
    if (!empresa_id) return res.status(400).json({ error: 'Falta empresa_id.' });
    const { porCobrar, porPagar, config } = await flujo.documentosPendientes(empresa_id);
    res.json({ por_cobrar: porCobrar, por_pagar: porPagar, config, hoy: flujo.hoyChile() });
  });

  // Registra el cobro de una factura de venta o el pago de una factura de
  // compra: crea el movimiento de Tesorería vinculado a la factura y el
  // asiento (Banco/Caja contra Clientes por Cobrar o Proveedores por Pagar),
  // todo en una sola transacción.
  r.post('/cobros-pagos', async (req, res) => {
    const { doc_tipo, doc_id, cuenta_id, fecha, monto, glosa } = req.body || {};
    if (!['venta', 'compra'].includes(doc_tipo)) return res.status(400).json({ error: 'doc_tipo debe ser "venta" o "compra".' });
    if (!doc_id || !cuenta_id || !esFecha(fecha)) return res.status(400).json({ error: 'Falta la factura, la cuenta o la fecha (AAAA-MM-DD).' });
    const montoN = round2(monto);
    if (!(montoN > 0)) return res.status(400).json({ error: 'El monto debe ser mayor que cero.' });

    const { rows: [cuenta] } = await db.query(`SELECT * FROM ${S}.cuentas WHERE id = $1`, [cuenta_id]);
    if (!cuenta) return res.status(404).json({ error: 'Cuenta de Tesorería no encontrada.' });
    const empresaId = cuenta.empresa_id;
    const { porCobrar, porPagar } = await flujo.documentosPendientes(empresaId);
    const doc = (doc_tipo === 'venta' ? porCobrar : porPagar).find((d) => d.id === Number(doc_id));
    if (!doc) return res.status(400).json({ error: 'La factura no existe en esta empresa, no está confirmada o ya está pagada completa.' });
    if (montoN > doc.pendiente + 0.5) return res.status(400).json({ error: `El monto supera el saldo pendiente de la factura ($${doc.pendiente.toLocaleString('es-CL')}).` });

    const tipoMov = doc_tipo === 'venta' ? 'ingreso' : 'egreso';
    const texto = glosa || `${doc_tipo === 'venta' ? 'Cobro' : 'Pago'} factura ${doc.folio || doc.id} · ${doc.nombre}`;
    const client = await db.pool.connect();
    try {
      await client.query('BEGIN');
      const { rows: acc } = await client.query(`SELECT codigo, id FROM contabilidad.accounts WHERE codigo IN ('1-100','1-110','1-120','2-100')`);
      const cta = (c) => acc.find((a) => a.codigo === c);
      const disponible = cta(cuenta.tipo === 'caja' ? '1-100' : '1-110');
      const contraparte = cta(doc_tipo === 'venta' ? '1-120' : '2-100');
      let entryId = null;
      if (disponible && contraparte) {
        const { rows: [je] } = await client.query(
          `INSERT INTO contabilidad.journal_entries (empresa_id, fecha, glosa, periodo) VALUES ($1, $2::date, $3, to_char($2::date,'YYYY-MM')) RETURNING id`,
          [empresaId, fecha, texto]);
        entryId = je.id;
        const [debe, haber] = doc_tipo === 'venta' ? [disponible, contraparte] : [contraparte, disponible];
        await client.query(`INSERT INTO contabilidad.journal_lines (journal_entry_id, account_id, debe, haber) VALUES ($1,$2,$3,0)`, [entryId, debe.id, montoN]);
        await client.query(`INSERT INTO contabilidad.journal_lines (journal_entry_id, account_id, debe, haber) VALUES ($1,$2,0,$3)`, [entryId, haber.id, montoN]);
      }
      const { rows: [mov] } = await client.query(
        `INSERT INTO ${S}.movimientos (cuenta_id, fecha, tipo, monto, glosa, doc_tipo, doc_id, journal_entry_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
        [cuenta_id, fecha, tipoMov, montoN, texto, doc_tipo, doc.id, entryId]);
      await client.query('COMMIT');
      res.status(201).json({ movimiento: mov, pendiente_restante: Math.max(0, Math.round(doc.pendiente - montoN)) });
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  });

  return r;
}

module.exports = { initSchema, router };
