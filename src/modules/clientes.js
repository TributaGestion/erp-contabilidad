// Módulo Clientes — básico: ficha de cliente. Schema "clientes".
const express = require('express');
const db = require('../db');
const S = 'clientes';

async function initSchema() {
  await db.query(`CREATE SCHEMA IF NOT EXISTS ${S}`);
  await db.query(`
    CREATE TABLE IF NOT EXISTS ${S}.clientes (
      id SERIAL PRIMARY KEY,
      rut TEXT UNIQUE NOT NULL,
      razon_social TEXT NOT NULL,
      email TEXT,
      telefono TEXT,
      direccion TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);
}

function router() {
  const r = express.Router();
  r.get('/', async (req, res) => {
    const { rows } = await db.query(`SELECT * FROM ${S}.clientes ORDER BY razon_social`);
    res.json({ clientes: rows });
  });
  r.post('/', async (req, res) => {
    try {
      const { rut, razon_social, email, telefono, direccion } = req.body || {};
      if (!rut || !razon_social) return res.status(400).json({ error: 'Falta rut o razon_social.' });
      const { rows } = await db.query(
        `INSERT INTO ${S}.clientes (rut, razon_social, email, telefono, direccion) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
        [rut, razon_social, email || null, telefono || null, direccion || null]
      );
      res.status(201).json({ cliente: rows[0] });
    } catch (err) {
      if (err.code === '23505') return res.status(409).json({ error: 'Ya existe un cliente con ese RUT.' });
      res.status(500).json({ error: err.message });
    }
  });
  r.delete('/:id', async (req, res) => {
    const { rowCount } = await db.query(`DELETE FROM ${S}.clientes WHERE id = $1`, [req.params.id]);
    if (!rowCount) return res.status(404).json({ error: 'Cliente no encontrado.' });
    res.json({ ok: true });
  });
  return r;
}

module.exports = { initSchema, router };
