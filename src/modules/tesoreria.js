// Módulo Tesorería — básico: cuentas bancarias/caja y sus movimientos, con
// saldo calculado. Schema "tesoreria". Aislado por empresa_id.
const express = require('express');
const db = require('../db');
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
}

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

  return r;
}

module.exports = { initSchema, router };
