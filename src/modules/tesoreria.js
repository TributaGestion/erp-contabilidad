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
    const { rows } = await db.query(
      `INSERT INTO ${S}.movimientos (cuenta_id, fecha, tipo, monto, glosa) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
      [cuenta_id, fecha, tipo, round2(monto), glosa || null]
    );
    res.status(201).json({ movimiento: rows[0] });
  });

  return r;
}

module.exports = { initSchema, router };
