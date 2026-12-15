// Módulo Clientes — básico: ficha de cliente. Schema "clientes".
// Aislado por empresa_id: Tributa Gestión atiende a varias empresas, y dos de
// ellas perfectamente pueden compartir un mismo cliente (mismo RUT) sin que
// eso deba chocar.
const express = require('express');
const db = require('../db');
const { esRutValido } = require('../rut');
const S = 'clientes';

async function initSchema() {
  await db.query(`CREATE SCHEMA IF NOT EXISTS ${S}`);
  await db.query(`
    CREATE TABLE IF NOT EXISTS ${S}.clientes (
      id SERIAL PRIMARY KEY,
      rut TEXT NOT NULL,
      razon_social TEXT NOT NULL,
      email TEXT,
      telefono TEXT,
      direccion TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);
  await db.query(`ALTER TABLE ${S}.clientes ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES contabilidad.empresas(id) ON DELETE CASCADE;`);
  await db.query(`ALTER TABLE ${S}.clientes DROP CONSTRAINT IF EXISTS clientes_rut_key;`);
  await db.query(`CREATE UNIQUE INDEX IF NOT EXISTS uq_clientes_empresa_rut ON ${S}.clientes(empresa_id, rut);`);
}

function router() {
  const r = express.Router();
  r.get('/', async (req, res) => {
    const { empresa_id } = req.query;
    if (!empresa_id) return res.status(400).json({ error: 'Falta empresa_id. Selecciona una empresa primero.' });
    const { rows } = await db.query(`SELECT * FROM ${S}.clientes WHERE empresa_id = $1 ORDER BY razon_social`, [empresa_id]);
    res.json({ clientes: rows });
  });
  r.post('/', async (req, res) => {
    try {
      const { empresa_id, rut, razon_social, email, telefono, direccion } = req.body || {};
      if (!empresa_id) return res.status(400).json({ error: 'Falta empresa_id.' });
      if (!rut || !razon_social) return res.status(400).json({ error: 'Falta rut o razon_social.' });
      if (!esRutValido(rut)) return res.status(400).json({ error: `El RUT ${rut} no es válido (el dígito verificador no corresponde).` });
      const { rows } = await db.query(
        `INSERT INTO ${S}.clientes (empresa_id, rut, razon_social, email, telefono, direccion) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
        [empresa_id, rut, razon_social, email || null, telefono || null, direccion || null]
      );
      res.status(201).json({ cliente: rows[0] });
    } catch (err) {
      if (err.code === '23505') return res.status(409).json({ error: 'Ya existe un cliente con ese RUT en esta empresa.' });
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
