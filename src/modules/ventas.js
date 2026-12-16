// Módulo Ventas y Facturación — Fase 6 del frontend nuevo. A diferencia de
// Inventario y Compras (vistas nuevas sobre datos que ya existían), este
// módulo es backend nuevo de verdad: hasta ahora Clientes era sólo una
// ficha, sin facturación ni cuentas por cobrar.
//
// Diseño: factura de venta con líneas que referencian el catálogo de
// productos de Abastecimiento (mismo catálogo, para no duplicarlo) y una
// bodega de origen. Al confirmar, en una sola transacción:
//   1) descuenta stock (salida) a su costo promedio vigente (kardex),
//   2) genera el asiento de la venta (Debe Clientes por Cobrar, Haber
//      Ventas + IVA Débito Fiscal) y el asiento de costo de venta (Debe
//      Costo de Venta, Haber Existencias),
//   3) crea/vincula automáticamente al cliente en el módulo Clientes.
// Mismo patrón que ya usan las facturas de compra y órdenes de producción
// en src/modules/abastecimiento.js.
const express = require('express');
const db = require('../db');
const { esRutValido } = require('../rut');

const S = 'ventas';
const AB = 'abastecimiento';
const TASA_IVA = 0.19; // ver nota en core.js / ParametrosFiscales.jsx: todavía no se lee de core.parametros_fiscales

function round2(n) { return Math.round((Number(n) + Number.EPSILON) * 100) / 100; }
function round4(n) { return Math.round((Number(n) + Number.EPSILON) * 10000) / 10000; }

function requireEmpresaId(req, res, fromQuery) {
  const empresa_id = fromQuery ? req.query.empresa_id : (req.body || {}).empresa_id;
  if (!empresa_id) {
    res.status(400).json({ error: 'Falta empresa_id. Selecciona una empresa primero.' });
    return null;
  }
  return empresa_id;
}

async function saldoActual(client, productId, bodegaId) {
  const { rows } = await client.query(
    `SELECT saldo_cantidad, saldo_costo_unitario, saldo_total FROM ${AB}.stock_movements
     WHERE product_id = $1 AND bodega_id = $2 ORDER BY id DESC LIMIT 1`,
    [productId, bodegaId]
  );
  return rows[0] || { saldo_cantidad: 0, saldo_costo_unitario: 0, saldo_total: 0 };
}

// La bodega y los productos de un documento deben ser de la MISMA empresa:
// si no, una empresa podría descontar stock (y costo) de otra.
async function validarPertenencia(empresa_id, bodega_id, productIds) {
  const { rows: b } = await db.query(`SELECT 1 FROM ${AB}.bodegas WHERE id = $1 AND empresa_id = $2`, [bodega_id, empresa_id]);
  if (!b[0]) throw Object.assign(new Error('La bodega no existe o no pertenece a esta empresa.'), { status: 400 });
  const ids = [...new Set(productIds.map(Number))];
  const { rows: p } = await db.query(`SELECT id FROM ${AB}.products WHERE id = ANY($1::int[]) AND empresa_id = $2`, [ids, empresa_id]);
  if (p.length !== ids.length) throw Object.assign(new Error('Algún producto no existe o no pertenece a esta empresa.'), { status: 400 });
}

async function initSchema() {
  await db.query(`CREATE SCHEMA IF NOT EXISTS ${S}`);
  await db.query(`
    CREATE TABLE IF NOT EXISTS ${S}.sales_invoices (
      id SERIAL PRIMARY KEY,
      empresa_id INTEGER NOT NULL REFERENCES contabilidad.empresas(id) ON DELETE CASCADE,
      cliente_rut TEXT,
      cliente_nombre TEXT NOT NULL,
      tipo_doc TEXT NOT NULL DEFAULT 'Factura electrónica',
      folio TEXT,
      fecha DATE NOT NULL,
      bodega_id INTEGER NOT NULL REFERENCES ${AB}.bodegas(id),
      estado TEXT NOT NULL DEFAULT 'borrador' CHECK (estado IN ('borrador','confirmada')),
      neto NUMERIC(18,2) NOT NULL DEFAULT 0,
      iva NUMERIC(18,2) NOT NULL DEFAULT 0,
      total NUMERIC(18,2) NOT NULL DEFAULT 0,
      costo_total NUMERIC(18,2),
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS idx_sales_invoices_empresa ON ${S}.sales_invoices(empresa_id);

    CREATE TABLE IF NOT EXISTS ${S}.sales_invoice_lines (
      id SERIAL PRIMARY KEY,
      invoice_id INTEGER NOT NULL REFERENCES ${S}.sales_invoices(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES ${AB}.products(id),
      cantidad NUMERIC(18,4) NOT NULL,
      precio_unitario NUMERIC(18,2) NOT NULL,
      subtotal NUMERIC(18,2) NOT NULL,
      costo_unitario_venta NUMERIC(18,4),
      costo_total NUMERIC(18,2)
    );
  `);
}

function router() {
  const r = express.Router();

  r.get('/invoices', async (req, res) => {
    const empresa_id = requireEmpresaId(req, res, true);
    if (!empresa_id) return;
    const { rows } = await db.query(`SELECT * FROM ${S}.sales_invoices WHERE empresa_id = $1 ORDER BY fecha DESC, id DESC`, [empresa_id]);
    res.json({ invoices: rows });
  });

  r.get('/invoices/:id/lines', async (req, res) => {
    const { rows } = await db.query(`
      SELECT sil.*, p.codigo, p.descripcion, p.unidad_medida
      FROM ${S}.sales_invoice_lines sil JOIN ${AB}.products p ON p.id = sil.product_id
      WHERE sil.invoice_id = $1
    `, [req.params.id]);
    res.json({ lines: rows });
  });

  r.post('/invoices', async (req, res) => {
    const empresa_id = requireEmpresaId(req, res, false);
    if (!empresa_id) return;
    try {
      const { cliente_rut, cliente_nombre, tipo_doc, folio, fecha, bodega_id, lines } = req.body || {};
      if (!cliente_nombre || !fecha || !bodega_id || !Array.isArray(lines) || lines.length === 0) {
        return res.status(400).json({ error: 'Falta cliente_nombre, fecha, bodega_id o lines.' });
      }
      if (cliente_rut && !esRutValido(cliente_rut)) {
        return res.status(400).json({ error: `El RUT ${cliente_rut} no es válido (el dígito verificador no corresponde).` });
      }
      await validarPertenencia(empresa_id, bodega_id, lines.map((l) => l.product_id));
      const neto = round2(lines.reduce((a, l) => a + Number(l.cantidad) * Number(l.precio_unitario), 0));
      // En Chile los montos de un DTE van en pesos enteros: el IVA se redondea
      // al peso (no puede quedar con centavos, el SII rechaza el documento).
      const iva = Math.round(neto * TASA_IVA);
      const total = round2(neto + iva);
      const { rows } = await db.query(
        `INSERT INTO ${S}.sales_invoices (empresa_id, cliente_rut, cliente_nombre, tipo_doc, folio, fecha, bodega_id, neto, iva, total)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
        [empresa_id, cliente_rut || null, cliente_nombre, tipo_doc || 'Factura electrónica', folio || null, fecha, bodega_id, neto, iva, total]
      );
      const invoice = rows[0];
      for (const l of lines) {
        const subtotal = round2(Number(l.cantidad) * Number(l.precio_unitario));
        await db.query(
          `INSERT INTO ${S}.sales_invoice_lines (invoice_id, product_id, cantidad, precio_unitario, subtotal) VALUES ($1,$2,$3,$4,$5)`,
          [invoice.id, l.product_id, l.cantidad, l.precio_unitario, subtotal]
        );
      }
      res.status(201).json({ invoice });
    } catch (err) {
      res.status(err.status || 500).json({ error: err.message });
    }
  });

  r.post('/invoices/:id/confirmar', async (req, res) => {
    const client = await db.pool.connect();
    try {
      await client.query('BEGIN');
      const { rows: invRows } = await client.query(`SELECT * FROM ${S}.sales_invoices WHERE id = $1 FOR UPDATE`, [req.params.id]);
      const invoice = invRows[0];
      if (!invoice) throw Object.assign(new Error('Factura no encontrada.'), { status: 404 });
      if (invoice.estado === 'confirmada') throw Object.assign(new Error('Esta factura ya fue confirmada.'), { status: 409 });

      const { rows: lines } = await client.query(`SELECT * FROM ${S}.sales_invoice_lines WHERE invoice_id = $1`, [invoice.id]);
      if (!lines.length) throw Object.assign(new Error('Esta factura no tiene líneas — no hay nada que vender.'), { status: 400 });

      const documento = `Venta ${invoice.tipo_doc} ${invoice.folio || 's/f'} · ${invoice.cliente_nombre}`;
      let costoTotalVenta = 0;
      for (const line of lines) {
        const prev = await saldoActual(client, line.product_id, invoice.bodega_id);
        if (Number(prev.saldo_cantidad) < Number(line.cantidad)) {
          const { rows: pRows } = await client.query(`SELECT codigo FROM ${AB}.products WHERE id = $1`, [line.product_id]);
          throw Object.assign(new Error(`Stock insuficiente de ${pRows[0] ? pRows[0].codigo : 'producto'}: hay ${prev.saldo_cantidad}, se necesitan ${line.cantidad}.`), { status: 409 });
        }
        const costoUnitarioSalida = Number(prev.saldo_costo_unitario);
        const costoTotalLinea = round2(Number(line.cantidad) * costoUnitarioSalida);
        const nuevaCantidad = round4(Number(prev.saldo_cantidad) - Number(line.cantidad));
        const nuevoTotal = round2(Number(prev.saldo_total) - costoTotalLinea);
        await client.query(
          `INSERT INTO ${AB}.stock_movements
           (product_id, bodega_id, fecha, tipo, documento, cantidad, costo_unitario, costo_total, saldo_cantidad, saldo_costo_unitario, saldo_total)
           VALUES ($1,$2,$3,'salida',$4,$5,$6,$7,$8,$9,$10)`,
          [line.product_id, invoice.bodega_id, invoice.fecha, documento, line.cantidad, costoUnitarioSalida, costoTotalLinea, nuevaCantidad, costoUnitarioSalida, nuevoTotal]
        );
        await client.query(
          `UPDATE ${S}.sales_invoice_lines SET costo_unitario_venta = $1, costo_total = $2 WHERE id = $3`,
          [costoUnitarioSalida, costoTotalLinea, line.id]
        );
        costoTotalVenta = round2(costoTotalVenta + costoTotalLinea);
      }

      // Asiento de la venta + asiento de costo de venta, sólo si la empresa
      // existe en Contabilidad (mismo criterio que purchase-invoices: el
      // inventario se mueve igual aunque Contabilidad no esté configurada).
      const { rows: empresaRows } = await client.query(`SELECT id FROM contabilidad.empresas WHERE id = $1`, [invoice.empresa_id]);
      if (empresaRows[0]) {
        const { rows: acc } = await client.query(
          `SELECT codigo, id FROM contabilidad.accounts WHERE codigo IN ('1-120','4-100','2-110','1-140','5-100')`
        );
        const clientesPorCobrar = acc.find((a) => a.codigo === '1-120');
        const ventasCta = acc.find((a) => a.codigo === '4-100');
        const ivaDebito = acc.find((a) => a.codigo === '2-110');
        const existencias = acc.find((a) => a.codigo === '1-140');
        const costoVentaCta = acc.find((a) => a.codigo === '5-100');

        if (clientesPorCobrar && ventasCta && ivaDebito) {
          const { rows: entryRows } = await client.query(
            `INSERT INTO contabilidad.journal_entries (empresa_id, fecha, glosa, periodo)
             VALUES ($1, $2::date, $3, to_char($2::date,'YYYY-MM'))
             RETURNING id`,
            [invoice.empresa_id, invoice.fecha, `Venta — ${documento}`]
          );
          const entryId = entryRows[0].id;
          await client.query(`INSERT INTO contabilidad.journal_lines (journal_entry_id, account_id, debe, haber) VALUES ($1,$2,$3,0)`, [entryId, clientesPorCobrar.id, invoice.total]);
          await client.query(`INSERT INTO contabilidad.journal_lines (journal_entry_id, account_id, debe, haber) VALUES ($1,$2,0,$3)`, [entryId, ventasCta.id, invoice.neto]);
          await client.query(`INSERT INTO contabilidad.journal_lines (journal_entry_id, account_id, debe, haber) VALUES ($1,$2,0,$3)`, [entryId, ivaDebito.id, invoice.iva]);
        }
        if (existencias && costoVentaCta && costoTotalVenta > 0) {
          const { rows: entryRows2 } = await client.query(
            `INSERT INTO contabilidad.journal_entries (empresa_id, fecha, glosa, periodo)
             VALUES ($1, $2::date, $3, to_char($2::date,'YYYY-MM'))
             RETURNING id`,
            [invoice.empresa_id, invoice.fecha, `Costo de venta — ${documento}`]
          );
          const entryId2 = entryRows2[0].id;
          await client.query(`INSERT INTO contabilidad.journal_lines (journal_entry_id, account_id, debe, haber) VALUES ($1,$2,$3,0)`, [entryId2, costoVentaCta.id, costoTotalVenta]);
          await client.query(`INSERT INTO contabilidad.journal_lines (journal_entry_id, account_id, debe, haber) VALUES ($1,$2,0,$3)`, [entryId2, existencias.id, costoTotalVenta]);
        }
      }

      // Crea/vincula al cliente en el módulo Clientes (mismo patrón que el
      // proveedor automático de una factura de compra).
      if (invoice.cliente_rut) {
        await client.query(
          `INSERT INTO clientes.clientes (empresa_id, rut, razon_social)
           VALUES ($1,$2,$3)
           ON CONFLICT (empresa_id, rut) DO NOTHING`,
          [invoice.empresa_id, invoice.cliente_rut, invoice.cliente_nombre]
        ).catch(() => { /* si el schema de clientes aún no existe, no bloquea la factura */ });
      }

      await client.query(`UPDATE ${S}.sales_invoices SET estado = 'confirmada', costo_total = $1 WHERE id = $2`, [costoTotalVenta, invoice.id]);
      await client.query('COMMIT');
      res.json({ ok: true, lineas_movidas: lines.length, total: invoice.total, costo_total: costoTotalVenta });
    } catch (err) {
      await client.query('ROLLBACK');
      res.status(err.status || 500).json({ error: err.message });
    } finally {
      client.release();
    }
  });

  // ---- KPIs del módulo Ventas y Facturación ----
  r.get('/kpis', async (req, res) => {
    const empresa_id = requireEmpresaId(req, res, true);
    if (!empresa_id) return;

    const { rows: mes } = await db.query(
      `SELECT COALESCE(SUM(neto),0) AS ingresos, COUNT(*)::int AS n_facturas
       FROM ${S}.sales_invoices
       WHERE empresa_id = $1 AND estado = 'confirmada' AND date_trunc('month', fecha::date) = date_trunc('month', CURRENT_DATE)`,
      [empresa_id]
    );
    const ingresosDelMes = round2(mes[0].ingresos);
    const ticketPromedio = mes[0].n_facturas > 0 ? round2(ingresosDelMes / mes[0].n_facturas) : null;

    const { rows: cxc } = await db.query(`
      SELECT COALESCE(SUM(jl.debe - jl.haber), 0) AS saldo
      FROM contabilidad.journal_lines jl
      JOIN contabilidad.journal_entries je ON je.id = jl.journal_entry_id
      JOIN contabilidad.accounts a ON a.id = jl.account_id
      WHERE je.empresa_id = $1 AND a.codigo = '1-120'
    `, [empresa_id]);

    const { rows: pendientes } = await db.query(
      `SELECT COUNT(*)::int AS n FROM ${S}.sales_invoices WHERE empresa_id = $1 AND estado = 'borrador'`,
      [empresa_id]
    );

    res.json({
      ingresos_del_mes: ingresosDelMes,
      ticket_promedio: ticketPromedio,
      cuentas_por_cobrar: round2(cxc[0].saldo),
      facturas_pendientes: pendientes[0].n,
      // No existe todavía un flujo de cotizaciones en el sistema (sólo
      // facturación directa) — se marca honestamente como módulo pendiente
      // en vez de inventar una tasa de conversión.
      conversion_cotizaciones: null,
    });
  });

  return r;
}

module.exports = { initSchema, router };
