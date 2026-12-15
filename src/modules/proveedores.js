// Módulo Proveedores — básico: ficha de proveedor. Schema "proveedores".
const express = require('express');
const db = require('../db');
const S = 'proveedores';

async function initSchema() {
  await db.query(`CREATE SCHEMA IF NOT EXISTS ${S}`);
  await db.query(`
    CREATE TABLE IF NOT EXISTS ${S}.proveedores (
      id SERIAL PRIMARY KEY,
      rut TEXT UNIQUE NOT NULL,
      razon_social TEXT NOT NULL,
      email TEXT,
      telefono TEXT,
      direccion TEXT,
      condicion_pago TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);
}

function router() {
  const r = express.Router();
  r.get('/', async (req, res) => {
    const { rows } = await db.query(`SELECT * FROM ${S}.proveedores ORDER BY razon_social`);
    res.json({ proveedores: rows });
  });
  r.post('/', async (req, res) => {
    try {
      const { rut, razon_social, email, telefono, direccion, condicion_pago } = req.body || {};
      if (!rut || !razon_social) return res.status(400).json({ error: 'Falta rut o razon_social.' });
      const { rows } = await db.query(
        `INSERT INTO ${S}.proveedores (rut, razon_social, email, telefono, direccion, condicion_pago) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
        [rut, razon_social, email || null, telefono || null, direccion || null, condicion_pago || null]
      );
      res.status(201).json({ proveedor: rows[0] });
    } catch (err) {
      if (err.code === '23505') return res.status(409).json({ error: 'Ya existe un proveedor con ese RUT.' });
      res.status(500).json({ error: err.message });
    }
  });
  r.delete('/:id', async (req, res) => {
    const { rowCount } = await db.query(`DELETE FROM ${S}.proveedores WHERE id = $1`, [req.params.id]);
    if (!rowCount) return res.status(404).json({ error: 'Proveedor no encontrado.' });
    res.json({ ok: true });
  });
  return r;
}

module.exports = { initSchema, router };
