// Módulo Abastecimiento — productos, recetas de producción, facturas de
// compra, órdenes de producción, kardex (Entradas/Salidas/Saldos con costeo
// PMP) y dashboard. Schema Postgres: "abastecimiento", en la misma base que
// el resto del ERP (ver decisión de arquitectura en el doc del proyecto).
//
// Esta es la prueba concreta de esa decisión: confirmar una factura de
// compra mueve el inventario (schema abastecimiento) Y genera el asiento
// contable (schema contabilidad) dentro de UNA sola transacción de Postgres
// — si una parte falla, no queda ninguna mitad aplicada.
//
// Multiempresa: Tributa Gestión lleva varias empresas a la vez, así que
// bodegas, productos, facturas de compra y órdenes de producción quedan
// aislados por empresa_id (igual que Contabilidad). El kardex (stock_movements)
// y las líneas de factura/orden heredan el aislamiento vía su producto/factura/
// orden — no necesitan su propia columna.

const express = require('express');
const multer = require('multer');
const { parse } = require('csv-parse/sync');
const db = require('../db');

const S = 'abastecimiento';
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

async function initSchema() {
  await db.query(`CREATE SCHEMA IF NOT EXISTS ${S}`);
  await db.query(`
    CREATE TABLE IF NOT EXISTS ${S}.bodegas (
      id SERIAL PRIMARY KEY,
      nombre TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ${S}.products (
      id SERIAL PRIMARY KEY,
      codigo TEXT NOT NULL,
      descripcion TEXT NOT NULL,
      marca TEXT,
      categoria TEXT,
      unidad_medida TEXT NOT NULL DEFAULT 'un.',
      origen TEXT NOT NULL CHECK (origen IN ('nacional','importado','producido')),
      cuenta_existencia_codigo TEXT,
      cuenta_costo_venta_codigo TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS ${S}.product_stock_minimo (
      id SERIAL PRIMARY KEY,
      product_id INTEGER NOT NULL REFERENCES ${S}.products(id) ON DELETE CASCADE,
      bodega_id INTEGER NOT NULL REFERENCES ${S}.bodegas(id) ON DELETE CASCADE,
      stock_minimo NUMERIC(18,2) NOT NULL DEFAULT 0,
      UNIQUE(product_id, bodega_id)
    );

    CREATE TABLE IF NOT EXISTS ${S}.recipes (
      id SERIAL PRIMARY KEY,
      product_id INTEGER UNIQUE NOT NULL REFERENCES ${S}.products(id) ON DELETE CASCADE,
      mano_obra_directa_unitaria NUMERIC(18,2) NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS ${S}.recipe_lines (
      id SERIAL PRIMARY KEY,
      recipe_id INTEGER NOT NULL REFERENCES ${S}.recipes(id) ON DELETE CASCADE,
      materia_prima_id INTEGER NOT NULL REFERENCES ${S}.products(id),
      cantidad_por_unidad NUMERIC(18,4) NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ${S}.purchase_invoices (
      id SERIAL PRIMARY KEY,
      proveedor_rut TEXT,
      proveedor_nombre TEXT NOT NULL,
      tipo_doc TEXT NOT NULL DEFAULT 'Factura electrónica',
      folio TEXT,
      fecha DATE NOT NULL,
      bodega_id INTEGER NOT NULL REFERENCES ${S}.bodegas(id),
      origen TEXT NOT NULL DEFAULT 'nacional' CHECK (origen IN ('nacional','importado')),
      estado TEXT NOT NULL DEFAULT 'borrador' CHECK (estado IN ('borrador','confirmada')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS ${S}.purchase_invoice_lines (
      id SERIAL PRIMARY KEY,
      invoice_id INTEGER NOT NULL REFERENCES ${S}.purchase_invoices(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES ${S}.products(id),
      cantidad NUMERIC(18,4) NOT NULL,
      costo_unitario NUMERIC(18,2) NOT NULL,
      costo_total NUMERIC(18,2) NOT NULL,
      componentes_costo TEXT
    );

    CREATE TABLE IF NOT EXISTS ${S}.production_orders (
      id SERIAL PRIMARY KEY,
      product_id INTEGER NOT NULL REFERENCES ${S}.products(id),
      numero_orden TEXT NOT NULL,
      fecha DATE NOT NULL,
      bodega_id INTEGER NOT NULL REFERENCES ${S}.bodegas(id),
      cantidad NUMERIC(18,4) NOT NULL,
      mano_obra_directa NUMERIC(18,2) NOT NULL DEFAULT 0,
      estado TEXT NOT NULL DEFAULT 'borrador' CHECK (estado IN ('borrador','confirmada')),
      costo_unitario_resultante NUMERIC(18,4),
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS ${S}.production_order_lines (
      id SERIAL PRIMARY KEY,
      order_id INTEGER NOT NULL REFERENCES ${S}.production_orders(id) ON DELETE CASCADE,
      materia_prima_id INTEGER NOT NULL REFERENCES ${S}.products(id),
      cantidad NUMERIC(18,4) NOT NULL,
      costo_unitario NUMERIC(18,2) NOT NULL,
      costo_total NUMERIC(18,2) NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ${S}.stock_movements (
      id SERIAL PRIMARY KEY,
      product_id INTEGER NOT NULL REFERENCES ${S}.products(id),
      bodega_id INTEGER NOT NULL REFERENCES ${S}.bodegas(id),
      fecha DATE NOT NULL,
      tipo TEXT NOT NULL CHECK (tipo IN ('entrada','salida')),
      documento TEXT,
      cantidad NUMERIC(18,4) NOT NULL,
      costo_unitario NUMERIC(18,4) NOT NULL,
      costo_total NUMERIC(18,2) NOT NULL,
      saldo_cantidad NUMERIC(18,4) NOT NULL,
      saldo_costo_unitario NUMERIC(18,4) NOT NULL,
      saldo_total NUMERIC(18,2) NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS idx_mov_product_bodega ON ${S}.stock_movements(product_id, bodega_id, id);
  `);

  // --- Migración: aísla por empresa (ver nota de arriba). Se agrega como
  // ALTER porque las tablas ya pudieron existir de una versión anterior sin
  // esta columna (CREATE TABLE IF NOT EXISTS no las habría tocado).
  await db.query(`
    ALTER TABLE ${S}.bodegas ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES contabilidad.empresas(id) ON DELETE CASCADE;
    ALTER TABLE ${S}.products ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES contabilidad.empresas(id) ON DELETE CASCADE;
    ALTER TABLE ${S}.purchase_invoices ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES contabilidad.empresas(id) ON DELETE CASCADE;
    ALTER TABLE ${S}.production_orders ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES contabilidad.empresas(id) ON DELETE CASCADE;
  `);
  // El código/folio/número de orden dejan de ser únicos globalmente y pasan a
  // serlo por empresa (dos empresas distintas perfectamente pueden tener,
  // cada una, un producto "001" o una orden "OP-1").
  await db.query(`DROP INDEX IF EXISTS ${S}.products_codigo_key`).catch(() => {});
  await db.query(`
    ALTER TABLE ${S}.products DROP CONSTRAINT IF EXISTS products_codigo_key;
    -- v2 creó bodegas.nombre como UNIQUE global: dos empresas no podían tener
    -- una "Bodega Central" cada una. Ahora es único por empresa (índice de abajo).
    ALTER TABLE ${S}.bodegas DROP CONSTRAINT IF EXISTS bodegas_nombre_key;
    ALTER TABLE ${S}.production_orders DROP CONSTRAINT IF EXISTS production_orders_numero_orden_key;
    CREATE UNIQUE INDEX IF NOT EXISTS uq_products_empresa_codigo ON ${S}.products(empresa_id, codigo);
    CREATE UNIQUE INDEX IF NOT EXISTS uq_bodegas_empresa_nombre ON ${S}.bodegas(empresa_id, nombre);
    CREATE UNIQUE INDEX IF NOT EXISTS uq_orders_empresa_numero ON ${S}.production_orders(empresa_id, numero_orden);
  `);
}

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

// Bodega y productos de un documento deben ser de la MISMA empresa.
async function validarPertenencia(empresa_id, bodega_id, productIds) {
  const { rows: b } = await db.query(`SELECT 1 FROM ${S}.bodegas WHERE id = $1 AND empresa_id = $2`, [bodega_id, empresa_id]);
  if (!b[0]) throw Object.assign(new Error('La bodega no existe o no pertenece a esta empresa.'), { status: 400 });
  const ids = [...new Set(productIds.map(Number))];
  const { rows: p } = await db.query(`SELECT id FROM ${S}.products WHERE id = ANY($1::int[]) AND empresa_id = $2`, [ids, empresa_id]);
  if (p.length !== ids.length) throw Object.assign(new Error('Algún producto no existe o no pertenece a esta empresa.'), { status: 400 });
}

async function saldoActual(client, productId, bodegaId) {
  const { rows } = await client.query(
    `SELECT saldo_cantidad, saldo_costo_unitario, saldo_total FROM ${S}.stock_movements
     WHERE product_id = $1 AND bodega_id = $2 ORDER BY id DESC LIMIT 1`,
    [productId, bodegaId]
  );
  return rows[0] || { saldo_cantidad: 0, saldo_costo_unitario: 0, saldo_total: 0 };
}

function router() {
  const r = express.Router();

  // ---- Bodegas ----
  r.get('/bodegas', async (req, res) => {
    const empresa_id = requireEmpresaId(req, res, true);
    if (!empresa_id) return;
    const { rows } = await db.query(`SELECT * FROM ${S}.bodegas WHERE empresa_id = $1 ORDER BY nombre`, [empresa_id]);
    res.json({ bodegas: rows });
  });
  r.post('/bodegas', async (req, res) => {
    const empresa_id = requireEmpresaId(req, res, false);
    if (!empresa_id) return;
    const { nombre } = req.body || {};
    if (!nombre) return res.status(400).json({ error: 'Falta nombre.' });
    try {
      const { rows } = await db.query(`INSERT INTO ${S}.bodegas (empresa_id, nombre) VALUES ($1,$2) RETURNING *`, [empresa_id, nombre]);
      res.status(201).json({ bodega: rows[0] });
    } catch (err) {
      if (err.code === '23505') return res.status(409).json({ error: 'Ya existe una bodega con ese nombre.' });
      res.status(500).json({ error: err.message });
    }
  });

  // ---- Productos ----
  r.get('/products', async (req, res) => {
    const empresa_id = requireEmpresaId(req, res, true);
    if (!empresa_id) return;
    const { rows } = await db.query(`SELECT * FROM ${S}.products WHERE empresa_id = $1 ORDER BY codigo`, [empresa_id]);
    res.json({ products: rows });
  });

  r.post('/products', async (req, res) => {
    const empresa_id = requireEmpresaId(req, res, false);
    if (!empresa_id) return;
    try {
      const { codigo, descripcion, marca, categoria, unidad_medida, origen, cuenta_existencia_codigo, cuenta_costo_venta_codigo, stock_minimo } = req.body || {};
      if (!codigo || !descripcion || !origen) return res.status(400).json({ error: 'Falta codigo, descripcion u origen.' });
      const { rows } = await db.query(
        `INSERT INTO ${S}.products (empresa_id, codigo, descripcion, marca, categoria, unidad_medida, origen, cuenta_existencia_codigo, cuenta_costo_venta_codigo)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
        [empresa_id, codigo, descripcion, marca || null, categoria || null, (unidad_medida && String(unidad_medida).trim()) || 'un.', origen, cuenta_existencia_codigo || null, cuenta_costo_venta_codigo || null]
      );
      const product = rows[0];
      if (Array.isArray(stock_minimo)) {
        for (const sm of stock_minimo) {
          await db.query(
            `INSERT INTO ${S}.product_stock_minimo (product_id, bodega_id, stock_minimo) VALUES ($1,$2,$3)
             ON CONFLICT (product_id, bodega_id) DO UPDATE SET stock_minimo = EXCLUDED.stock_minimo`,
            [product.id, sm.bodega_id, sm.stock_minimo]
          );
        }
      }
      res.status(201).json({ product });
    } catch (err) {
      if (err.code === '23505') return res.status(409).json({ error: 'Ya existe un producto con ese código.' });
      res.status(500).json({ error: err.message });
    }
  });

  r.post('/products/import-csv', upload.single('file'), async (req, res) => {
    const empresa_id = requireEmpresaId(req, res, false);
    if (!empresa_id) return;
    try {
      if (!req.file) return res.status(400).json({ error: 'Falta el archivo CSV.' });
      const text = req.file.buffer.toString('utf8').replace(/^﻿/, '');
      // Normaliza encabezados: minúsculas, sin tildes, espacios colapsados a
      // "_" — así "Unidad de Medida" calza con la clave unidad_medida aunque
      // el CSV traiga espacios en vez de guiones bajos.
      const rows = parse(text, {
        columns: (h) => h.map((x) => String(x).trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, '_')),
        skip_empty_lines: true, trim: true, delimiter: [',', ';'], relax_column_count: true,
      });
      let insertados = 0; const errores = [];
      for (const row of rows) {
        const codigo = row.codigo || row['código'];
        const descripcion = row.descripcion || row['descripción'];
        const origen = (row.origen || '').toLowerCase();
        const unidad = (row.unidad_medida || row.unidad || '').trim() || 'un.';
        if (!codigo || !descripcion || !['nacional', 'importado', 'producido'].includes(origen)) {
          errores.push({ codigo, motivo: 'Falta código/descripción, u origen inválido (debe ser nacional, importado o producido).' });
          continue;
        }
        try {
          await db.query(
            `INSERT INTO ${S}.products (empresa_id, codigo, descripcion, marca, categoria, unidad_medida, origen)
             VALUES ($1,$2,$3,$4,$5,$6,$7)`,
            [empresa_id, codigo, descripcion, row.marca || null, row.categoria || null, unidad, origen]
          );
          insertados++;
        } catch (e) {
          errores.push({ codigo, motivo: e.code === '23505' ? 'Código duplicado.' : e.message });
        }
      }
      res.json({ ok: true, importados: insertados, errores });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // ---- Recetas (BOM) ----
  r.get('/recipes/:productId', async (req, res) => {
    const { rows: recipeRows } = await db.query(`SELECT * FROM ${S}.recipes WHERE product_id = $1`, [req.params.productId]);
    if (!recipeRows[0]) return res.json({ recipe: null, lines: [] });
    const { rows: lines } = await db.query(
      `SELECT rl.*, p.codigo, p.descripcion, p.unidad_medida FROM ${S}.recipe_lines rl
       JOIN ${S}.products p ON p.id = rl.materia_prima_id WHERE rl.recipe_id = $1`,
      [recipeRows[0].id]
    );
    res.json({ recipe: recipeRows[0], lines });
  });

  r.post('/recipes', async (req, res) => {
    try {
      const { product_id, mano_obra_directa_unitaria, lines } = req.body || {};
      if (!product_id || !Array.isArray(lines)) return res.status(400).json({ error: 'Falta product_id o lines.' });
      const { rows } = await db.query(
        `INSERT INTO ${S}.recipes (product_id, mano_obra_directa_unitaria) VALUES ($1,$2)
         ON CONFLICT (product_id) DO UPDATE SET mano_obra_directa_unitaria = EXCLUDED.mano_obra_directa_unitaria
         RETURNING *`,
        [product_id, mano_obra_directa_unitaria || 0]
      );
      const recipe = rows[0];
      await db.query(`DELETE FROM ${S}.recipe_lines WHERE recipe_id = $1`, [recipe.id]);
      for (const l of lines) {
        await db.query(
          `INSERT INTO ${S}.recipe_lines (recipe_id, materia_prima_id, cantidad_por_unidad) VALUES ($1,$2,$3)`,
          [recipe.id, l.materia_prima_id, l.cantidad_por_unidad]
        );
      }
      res.status(201).json({ recipe });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // ---- Costo vigente (para prellenar el "costo unitario vigente" informativo
  // de una línea de orden de producción, antes de confirmarla) ----
  r.get('/stock/costo-vigente', async (req, res) => {
    const { product_id, bodega_id } = req.query;
    if (!product_id || !bodega_id) return res.status(400).json({ error: 'Falta product_id o bodega_id.' });
    const saldo = await saldoActual(db, product_id, bodega_id);
    res.json({ costo_unitario: Number(saldo.saldo_costo_unitario), saldo_cantidad: Number(saldo.saldo_cantidad) });
  });

  // ---- Facturas de compra ----
  r.get('/purchase-invoices', async (req, res) => {
    const empresa_id = requireEmpresaId(req, res, true);
    if (!empresa_id) return;
    const { rows } = await db.query(`SELECT * FROM ${S}.purchase_invoices WHERE empresa_id = $1 ORDER BY fecha DESC, id DESC`, [empresa_id]);
    res.json({ invoices: rows });
  });

  r.post('/purchase-invoices', async (req, res) => {
    const empresa_id = requireEmpresaId(req, res, false);
    if (!empresa_id) return;
    try {
      const { proveedor_rut, proveedor_nombre, tipo_doc, folio, fecha, bodega_id, origen, lines } = req.body || {};
      if (!proveedor_nombre || !fecha || !bodega_id || !Array.isArray(lines) || lines.length === 0) {
        return res.status(400).json({ error: 'Falta proveedor_nombre, fecha, bodega_id o lines.' });
      }
      await validarPertenencia(empresa_id, bodega_id, lines.map((l) => l.product_id));
      const { rows } = await db.query(
        `INSERT INTO ${S}.purchase_invoices (empresa_id, proveedor_rut, proveedor_nombre, tipo_doc, folio, fecha, bodega_id, origen)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
        [empresa_id, proveedor_rut || null, proveedor_nombre, tipo_doc || 'Factura electrónica', folio || null, fecha, bodega_id, origen || 'nacional']
      );
      const invoice = rows[0];
      for (const l of lines) {
        const costoTotal = round2(l.cantidad * l.costo_unitario);
        await db.query(
          `INSERT INTO ${S}.purchase_invoice_lines (invoice_id, product_id, cantidad, costo_unitario, costo_total, componentes_costo)
           VALUES ($1,$2,$3,$4,$5,$6)`,
          [invoice.id, l.product_id, l.cantidad, l.costo_unitario, costoTotal, l.componentes_costo || null]
        );
      }
      // Crea o vincula automáticamente al proveedor en el módulo Proveedores
      // (por RUT, dentro de la misma empresa) — antes la factura guardaba el
      // RUT/nombre como texto suelto y el proveedor nunca aparecía en su
      // propio módulo.
      if (proveedor_rut) {
        await db.query(
          `INSERT INTO proveedores.proveedores (empresa_id, rut, razon_social)
           VALUES ($1,$2,$3)
           ON CONFLICT (empresa_id, rut) DO NOTHING`,
          [empresa_id, proveedor_rut, proveedor_nombre]
        ).catch(() => { /* si el schema de proveedores aún no existe, no bloquea la factura */ });
      }
      res.status(201).json({ invoice });
    } catch (err) {
      res.status(err.status || 500).json({ error: err.message });
    }
  });

  // Confirmar: mueve el kardex (entradas) Y genera el asiento contable, en
  // UNA sola transacción — la integración cruzada entre módulos.
  r.post('/purchase-invoices/:id/confirmar', async (req, res) => {
    const client = await db.pool.connect();
    try {
      await client.query('BEGIN');
      const { rows: invRows } = await client.query(`SELECT * FROM ${S}.purchase_invoices WHERE id = $1 FOR UPDATE`, [req.params.id]);
      const invoice = invRows[0];
      if (!invoice) throw Object.assign(new Error('Factura no encontrada.'), { status: 404 });
      if (invoice.estado === 'confirmada') throw Object.assign(new Error('Esta factura ya fue confirmada.'), { status: 409 });

      const { rows: lines } = await client.query(`SELECT * FROM ${S}.purchase_invoice_lines WHERE invoice_id = $1`, [invoice.id]);
      let totalFactura = 0;
      const documento = `${invoice.tipo_doc} ${invoice.folio || 's/f'} · ${invoice.proveedor_nombre}`;
      for (const line of lines) {
        const prev = await saldoActual(client, line.product_id, invoice.bodega_id);
        const costoTotal = Number(line.costo_total);
        const nuevaCantidad = round4(Number(prev.saldo_cantidad) + Number(line.cantidad));
        const nuevoTotal = round2(Number(prev.saldo_total) + costoTotal);
        const nuevoCostoUnitario = nuevaCantidad > 0 ? round4(nuevoTotal / nuevaCantidad) : 0;
        await client.query(
          `INSERT INTO ${S}.stock_movements
           (product_id, bodega_id, fecha, tipo, documento, cantidad, costo_unitario, costo_total, saldo_cantidad, saldo_costo_unitario, saldo_total)
           VALUES ($1,$2,$3,'entrada',$4,$5,$6,$7,$8,$9,$10)`,
          [line.product_id, invoice.bodega_id, invoice.fecha, documento, line.cantidad, line.costo_unitario, costoTotal, nuevaCantidad, nuevoCostoUnitario, nuevoTotal]
        );
        totalFactura = round2(totalFactura + costoTotal);
      }

      // Asiento contable simplificado: Debe Existencias / Haber Proveedores
      // por Pagar, por el total de la factura. (El IVA de compras se
      // contabiliza aparte, por el libro de compras importado del SII en el
      // módulo Contabilidad — este asiento es el movimiento de inventario.)
      const { rows: acc } = await client.query(
        `SELECT codigo, id FROM contabilidad.accounts WHERE codigo IN ('1-140','2-100')`
      );
      const existencias = acc.find((a) => a.codigo === '1-140');
      const proveedoresCta = acc.find((a) => a.codigo === '2-100');
      if (existencias && proveedoresCta && totalFactura > 0 && invoice.empresa_id) {
        const { rows: empresaRows } = await client.query(`SELECT id FROM contabilidad.empresas WHERE id = $1`, [invoice.empresa_id]);
        if (empresaRows[0]) {
          const { rows: entryRows } = await client.query(
            `INSERT INTO contabilidad.journal_entries (empresa_id, fecha, glosa, periodo)
             VALUES ($1, $2::date, $3, to_char($2::date,'YYYY-MM'))
             RETURNING id`,
            [invoice.empresa_id, invoice.fecha, `Compra inventario — ${documento}`]
          );
          const entryId = entryRows[0].id;
          await client.query(
            `INSERT INTO contabilidad.journal_lines (journal_entry_id, account_id, debe, haber) VALUES ($1,$2,$3,0)`,
            [entryId, existencias.id, totalFactura]
          );
          await client.query(
            `INSERT INTO contabilidad.journal_lines (journal_entry_id, account_id, debe, haber) VALUES ($1,$2,0,$3)`,
            [entryId, proveedoresCta.id, totalFactura]
          );
        }
        // Nota: si la empresa de esta factura no existe en Contabilidad
        // (todavía no se configuró), se omite el asiento — no hay a qué
        // empresa asociarlo — pero el inventario sí queda movido: el módulo
        // de Abastecimiento no depende de que Contabilidad esté configurada
        // para poder operar.
      }

      await client.query(`UPDATE ${S}.purchase_invoices SET estado = 'confirmada' WHERE id = $1`, [invoice.id]);
      await client.query('COMMIT');
      res.json({ ok: true, lineas_movidas: lines.length, total: totalFactura });
    } catch (err) {
      await client.query('ROLLBACK');
      res.status(err.status || 500).json({ error: err.message });
    } finally {
      client.release();
    }
  });

  // ---- Órdenes de producción ----
  r.get('/production-orders', async (req, res) => {
    const empresa_id = requireEmpresaId(req, res, true);
    if (!empresa_id) return;
    const { rows } = await db.query(`SELECT * FROM ${S}.production_orders WHERE empresa_id = $1 ORDER BY fecha DESC, id DESC`, [empresa_id]);
    res.json({ orders: rows });
  });

  r.post('/production-orders', async (req, res) => {
    const empresa_id = requireEmpresaId(req, res, false);
    if (!empresa_id) return;
    try {
      const { product_id, numero_orden, fecha, bodega_id, cantidad, mano_obra_directa, lines } = req.body || {};
      if (!product_id || !numero_orden || !fecha || !bodega_id || !cantidad || !Array.isArray(lines) || lines.length === 0) {
        return res.status(400).json({ error: 'Faltan datos de la orden (incluida al menos una línea de materia prima).' });
      }
      await validarPertenencia(empresa_id, bodega_id, [product_id, ...lines.map((l) => l.materia_prima_id)]);
      const { rows } = await db.query(
        `INSERT INTO ${S}.production_orders (empresa_id, product_id, numero_orden, fecha, bodega_id, cantidad, mano_obra_directa)
         VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
        [empresa_id, product_id, numero_orden, fecha, bodega_id, cantidad, mano_obra_directa || 0]
      );
      const order = rows[0];
      for (const l of lines) {
        const costoTotal = round2(l.cantidad * (l.costo_unitario || 0));
        await db.query(
          `INSERT INTO ${S}.production_order_lines (order_id, materia_prima_id, cantidad, costo_unitario, costo_total) VALUES ($1,$2,$3,$4,$5)`,
          [order.id, l.materia_prima_id, l.cantidad, l.costo_unitario || 0, costoTotal]
        );
      }
      res.status(201).json({ order });
    } catch (err) {
      if (err.code === '23505') return res.status(409).json({ error: 'Ya existe una orden con ese número.' });
      res.status(err.status || 500).json({ error: err.message });
    }
  });

  r.post('/production-orders/:id/confirmar', async (req, res) => {
    const client = await db.pool.connect();
    try {
      await client.query('BEGIN');
      const { rows: ordRows } = await client.query(`SELECT * FROM ${S}.production_orders WHERE id = $1 FOR UPDATE`, [req.params.id]);
      const order = ordRows[0];
      if (!order) throw Object.assign(new Error('Orden no encontrada.'), { status: 404 });
      if (order.estado === 'confirmada') throw Object.assign(new Error('Esta orden ya fue confirmada.'), { status: 409 });

      const { rows: lines } = await client.query(`SELECT * FROM ${S}.production_order_lines WHERE order_id = $1`, [order.id]);
      if (lines.length === 0) throw Object.assign(new Error('Esta orden no tiene líneas de materia prima — no hay nada que descontar.'), { status: 400 });
      const documento = `Orden ${order.numero_orden}`;
      let subtotalMateriaPrima = 0;
      for (const line of lines) {
        const prev = await saldoActual(client, line.materia_prima_id, order.bodega_id);
        if (Number(prev.saldo_cantidad) < Number(line.cantidad)) {
          const { rows: pRows } = await client.query(`SELECT codigo FROM ${S}.products WHERE id = $1`, [line.materia_prima_id]);
          throw Object.assign(new Error(`Stock insuficiente de ${pRows[0] ? pRows[0].codigo : 'materia prima'}: hay ${prev.saldo_cantidad}, se necesitan ${line.cantidad}.`), { status: 409 });
        }
        const costoUnitarioSalida = Number(prev.saldo_costo_unitario);
        const costoTotalSalida = round2(line.cantidad * costoUnitarioSalida);
        const nuevaCantidad = round4(Number(prev.saldo_cantidad) - Number(line.cantidad));
        const nuevoTotal = round2(Number(prev.saldo_total) - costoTotalSalida);
        await client.query(
          `INSERT INTO ${S}.stock_movements
           (product_id, bodega_id, fecha, tipo, documento, cantidad, costo_unitario, costo_total, saldo_cantidad, saldo_costo_unitario, saldo_total)
           VALUES ($1,$2,$3,'salida',$4,$5,$6,$7,$8,$9,$10)`,
          [line.materia_prima_id, order.bodega_id, order.fecha, documento, line.cantidad, costoUnitarioSalida, costoTotalSalida, nuevaCantidad, costoUnitarioSalida, nuevoTotal]
        );
        subtotalMateriaPrima = round2(subtotalMateriaPrima + costoTotalSalida);
      }

      const costoTotalProduccion = round2(subtotalMateriaPrima + Number(order.mano_obra_directa));
      const costoUnitarioResultante = round4(costoTotalProduccion / Number(order.cantidad));
      const prevFinished = await saldoActual(client, order.product_id, order.bodega_id);
      const nuevaCantidadFinished = round4(Number(prevFinished.saldo_cantidad) + Number(order.cantidad));
      const nuevoTotalFinished = round2(Number(prevFinished.saldo_total) + costoTotalProduccion);
      const nuevoCostoUnitarioFinished = nuevaCantidadFinished > 0 ? round4(nuevoTotalFinished / nuevaCantidadFinished) : 0;
      await client.query(
        `INSERT INTO ${S}.stock_movements
         (product_id, bodega_id, fecha, tipo, documento, cantidad, costo_unitario, costo_total, saldo_cantidad, saldo_costo_unitario, saldo_total)
         VALUES ($1,$2,$3,'entrada',$4,$5,$6,$7,$8,$9,$10)`,
        [order.product_id, order.bodega_id, order.fecha, documento, order.cantidad, costoUnitarioResultante, costoTotalProduccion, nuevaCantidadFinished, nuevoCostoUnitarioFinished, nuevoTotalFinished]
      );

      await client.query(
        `UPDATE ${S}.production_orders SET estado = 'confirmada', costo_unitario_resultante = $1 WHERE id = $2`,
        [costoUnitarioResultante, order.id]
      );
      await client.query('COMMIT');
      res.json({ ok: true, costo_unitario_resultante: costoUnitarioResultante, costo_total_produccion: costoTotalProduccion });
    } catch (err) {
      await client.query('ROLLBACK');
      res.status(err.status || 500).json({ error: err.message });
    } finally {
      client.release();
    }
  });

  // ---- Reportes ----
  r.get('/reportes/kardex', async (req, res) => {
    const { product_id, bodega_id } = req.query;
    if (!product_id) return res.status(400).json({ error: 'Falta product_id.' });
    const params = [product_id];
    let bodegaFilter = '';
    if (bodega_id) { params.push(bodega_id); bodegaFilter = ` AND bodega_id = $${params.length}`; }
    const { rows } = await db.query(
      `SELECT * FROM ${S}.stock_movements WHERE product_id = $1 ${bodegaFilter} ORDER BY fecha ASC, id ASC`,
      params
    );
    res.json({ movimientos: rows });
  });

  r.get('/reportes/saldos', async (req, res) => {
    const empresa_id = requireEmpresaId(req, res, true);
    if (!empresa_id) return;
    const { rows } = await db.query(`
      SELECT DISTINCT ON (sm.product_id, sm.bodega_id)
        sm.product_id, sm.bodega_id, p.codigo, p.descripcion, p.origen, b.nombre AS bodega,
        sm.saldo_cantidad, sm.saldo_costo_unitario, sm.saldo_total
      FROM ${S}.stock_movements sm
      JOIN ${S}.products p ON p.id = sm.product_id
      JOIN ${S}.bodegas b ON b.id = sm.bodega_id
      WHERE p.empresa_id = $1
      ORDER BY sm.product_id, sm.bodega_id, sm.id DESC
    `, [empresa_id]);
    res.json({ saldos: rows });
  });

  r.get('/dashboard', async (req, res) => {
    const empresa_id = requireEmpresaId(req, res, true);
    if (!empresa_id) return;
    const { rows: saldos } = await db.query(`
      SELECT DISTINCT ON (sm.product_id, sm.bodega_id) sm.product_id, sm.bodega_id, sm.saldo_cantidad, sm.saldo_total
      FROM ${S}.stock_movements sm JOIN ${S}.products p ON p.id = sm.product_id
      WHERE p.empresa_id = $1
      ORDER BY sm.product_id, sm.bodega_id, sm.id DESC
    `, [empresa_id]);
    const valorInventario = round2(saldos.reduce((a, s) => a + Number(s.saldo_total), 0));

    const { rows: comprasMes } = await db.query(
      `SELECT COALESCE(SUM(pil.costo_total),0) AS total FROM ${S}.purchase_invoice_lines pil
       JOIN ${S}.purchase_invoices pi ON pi.id = pil.invoice_id
       WHERE pi.empresa_id = $1 AND pi.estado = 'confirmada' AND date_trunc('month', pi.fecha::date) = date_trunc('month', CURRENT_DATE)`,
      [empresa_id]
    );
    const { rows: produccionMes } = await db.query(
      `SELECT COALESCE(SUM(cantidad),0) AS total FROM ${S}.production_orders
       WHERE empresa_id = $1 AND estado = 'confirmada' AND date_trunc('month', fecha::date) = date_trunc('month', CURRENT_DATE)`,
      [empresa_id]
    );

    const alertas = [];
    const { rows: minimos } = await db.query(`
      SELECT psm.*, p.codigo, p.descripcion, b.nombre AS bodega FROM ${S}.product_stock_minimo psm
      JOIN ${S}.products p ON p.id = psm.product_id
      JOIN ${S}.bodegas b ON b.id = psm.bodega_id
      WHERE p.empresa_id = $1
    `, [empresa_id]);
    for (const m of minimos) {
      const actual = saldos.find((s) => s.product_id === m.product_id && s.bodega_id === m.bodega_id);
      const cantidadActual = actual ? Number(actual.saldo_cantidad) : 0;
      if (cantidadActual < Number(m.stock_minimo)) {
        alertas.push({ codigo: m.codigo, descripcion: m.descripcion, bodega: m.bodega, actual: cantidadActual, minimo: Number(m.stock_minimo) });
      }
    }

    res.json({
      valor_inventario: valorInventario,
      compras_del_mes: round2(comprasMes[0].total),
      produccion_del_mes: Number(produccionMes[0].total),
      alertas,
    });
  });

  // ---- KPIs propios de Inventario y Logística (Fase 4 del frontend nuevo).
  // Comparte datos con /dashboard (que alimenta el Panel General y el
  // módulo de Compras), pero con métricas específicas de stock: rotación,
  // top productos por valor, y las mismas alertas de stock mínimo.
  r.get('/inventario/kpis', async (req, res) => {
    const empresa_id = requireEmpresaId(req, res, true);
    if (!empresa_id) return;

    const { rows: saldos } = await db.query(`
      SELECT DISTINCT ON (sm.product_id, sm.bodega_id)
        sm.product_id, sm.bodega_id, p.codigo, p.descripcion, p.origen, b.nombre AS bodega,
        sm.saldo_cantidad, sm.saldo_total
      FROM ${S}.stock_movements sm
      JOIN ${S}.products p ON p.id = sm.product_id
      JOIN ${S}.bodegas b ON b.id = sm.bodega_id
      WHERE p.empresa_id = $1
      ORDER BY sm.product_id, sm.bodega_id, sm.id DESC
    `, [empresa_id]);
    const valorInventario = round2(saldos.reduce((a, s) => a + Number(s.saldo_total), 0));

    // Rotación = salidas del mes (a costo) / valor promedio de inventario.
    // Es un proxy razonable con los datos que existen hoy (no hay todavía
    // un módulo de Ventas que entregue el costo de venta real) — se explica
    // así en el frontend, no se presenta como una métrica contable exacta.
    const { rows: salidasMes } = await db.query(
      `SELECT COALESCE(SUM(sm.costo_total),0) AS total FROM ${S}.stock_movements sm
       JOIN ${S}.products p ON p.id = sm.product_id
       WHERE p.empresa_id = $1 AND sm.tipo = 'salida' AND date_trunc('month', sm.fecha::date) = date_trunc('month', CURRENT_DATE)`,
      [empresa_id]
    );
    const rotacionMensual = valorInventario > 0 ? round2(Number(salidasMes[0].total) / valorInventario) : null;

    const topProductos = [...saldos]
      .sort((a, b) => Number(b.saldo_total) - Number(a.saldo_total))
      .slice(0, 5)
      .map((s) => ({ codigo: s.codigo, descripcion: s.descripcion, origen: s.origen, bodega: s.bodega, valor: Number(s.saldo_total), cantidad: Number(s.saldo_cantidad) }));

    const { rows: minimos } = await db.query(`
      SELECT psm.*, p.codigo, p.descripcion, b.nombre AS bodega FROM ${S}.product_stock_minimo psm
      JOIN ${S}.products p ON p.id = psm.product_id
      JOIN ${S}.bodegas b ON b.id = psm.bodega_id
      WHERE p.empresa_id = $1
    `, [empresa_id]);
    const alertas = [];
    for (const m of minimos) {
      const actual = saldos.find((s) => s.product_id === m.product_id && s.bodega_id === m.bodega_id);
      const cantidadActual = actual ? Number(actual.saldo_cantidad) : 0;
      if (cantidadActual < Number(m.stock_minimo)) {
        alertas.push({ codigo: m.codigo, descripcion: m.descripcion, bodega: m.bodega, actual: cantidadActual, minimo: Number(m.stock_minimo) });
      }
    }

    res.json({
      valor_inventario: valorInventario,
      rotacion_mensual: rotacionMensual,
      salidas_del_mes: round2(Number(salidasMes[0].total)),
      top_productos: topProductos,
      alertas,
      productos_con_stock: saldos.filter((s) => Number(s.saldo_cantidad) > 0).length,
    });
  });

  // ---- KPIs propios de Compras y Abastecimiento (Fase 5 del frontend
  // nuevo). "Cuentas por pagar" se calcula del saldo real de la cuenta
  // contable 2-100 (Proveedores por Pagar) en Contabilidad — es un número
  // real, pero con una limitación real también: hoy nada en Tesorería
  // genera el asiento inverso al pagar a un proveedor, así que este saldo
  // sólo crece con cada compra confirmada y no baja cuando se paga. Se
  // documenta así en el frontend en vez de ocultarlo o inventar que sí
  // concilia con los pagos.
  r.get('/compras/kpis', async (req, res) => {
    const empresa_id = requireEmpresaId(req, res, true);
    if (!empresa_id) return;

    const { rows: gastoMes } = await db.query(
      `SELECT COALESCE(SUM(pil.costo_total),0) AS total FROM ${S}.purchase_invoice_lines pil
       JOIN ${S}.purchase_invoices pi ON pi.id = pil.invoice_id
       WHERE pi.empresa_id = $1 AND pi.estado = 'confirmada' AND date_trunc('month', pi.fecha::date) = date_trunc('month', CURRENT_DATE)`,
      [empresa_id]
    );

    const { rows: cxp } = await db.query(`
      SELECT COALESCE(SUM(jl.haber - jl.debe), 0) AS saldo
      FROM contabilidad.journal_lines jl
      JOIN contabilidad.journal_entries je ON je.id = jl.journal_entry_id
      JOIN contabilidad.accounts a ON a.id = jl.account_id
      WHERE je.empresa_id = $1 AND a.codigo = '2-100'
    `, [empresa_id]);

    const { rows: facturasBorrador } = await db.query(
      `SELECT COUNT(*)::int AS n FROM ${S}.purchase_invoices WHERE empresa_id = $1 AND estado = 'borrador'`,
      [empresa_id]
    );
    const { rows: ordenesBorrador } = await db.query(
      `SELECT COUNT(*)::int AS n FROM ${S}.production_orders WHERE empresa_id = $1 AND estado = 'borrador'`,
      [empresa_id]
    );

    const { rows: topProveedores } = await db.query(`
      SELECT pi.proveedor_rut, pi.proveedor_nombre, COALESCE(SUM(pil.costo_total),0) AS total
      FROM ${S}.purchase_invoices pi
      JOIN ${S}.purchase_invoice_lines pil ON pil.invoice_id = pi.id
      WHERE pi.empresa_id = $1 AND pi.estado = 'confirmada'
      GROUP BY pi.proveedor_rut, pi.proveedor_nombre
      ORDER BY total DESC LIMIT 5
    `, [empresa_id]);

    res.json({
      gasto_del_mes: round2(gastoMes[0].total),
      cuentas_por_pagar: round2(cxp[0].saldo),
      facturas_pendientes: facturasBorrador[0].n,
      ordenes_pendientes: ordenesBorrador[0].n,
      top_proveedores: topProveedores.map((p) => ({ rut: p.proveedor_rut, nombre: p.proveedor_nombre, total: round2(p.total) })),
    });
  });

  return r;
}

module.exports = { initSchema, router };
