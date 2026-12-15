// Módulo Remuneraciones — básico: empleados y liquidaciones de sueldo
// simples (sin tabla previsional real todavía). Schema "remuneraciones".
const express = require('express');
const db = require('../db');
const S = 'remuneraciones';

async function initSchema() {
  await db.query(`CREATE SCHEMA IF NOT EXISTS ${S}`);
  await db.query(`
    CREATE TABLE IF NOT EXISTS ${S}.empleados (
      id SERIAL PRIMARY KEY,
      rut TEXT UNIQUE NOT NULL,
      nombre TEXT NOT NULL,
      cargo TEXT,
      sueldo_base NUMERIC(18,2) NOT NULL DEFAULT 0,
      fecha_ingreso DATE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS ${S}.liquidaciones (
      id SERIAL PRIMARY KEY,
      empleado_id INTEGER NOT NULL REFERENCES ${S}.empleados(id) ON DELETE CASCADE,
      periodo TEXT NOT NULL,
      sueldo_base NUMERIC(18,2) NOT NULL,
      descuento_prevision NUMERIC(18,2) NOT NULL DEFAULT 0,
      descuento_salud NUMERIC(18,2) NOT NULL DEFAULT 0,
      otros_descuentos NUMERIC(18,2) NOT NULL DEFAULT 0,
      liquido_a_pago NUMERIC(18,2) NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      UNIQUE(empleado_id, periodo)
    );
  `);
}

function round2(n) { return Math.round((Number(n) + Number.EPSILON) * 100) / 100; }

function router() {
  const r = express.Router();

  r.get('/empleados', async (req, res) => {
    const { rows } = await db.query(`SELECT * FROM ${S}.empleados ORDER BY nombre`);
    res.json({ empleados: rows });
  });

  r.post('/empleados', async (req, res) => {
    try {
      const { rut, nombre, cargo, sueldo_base, fecha_ingreso } = req.body || {};
      if (!rut || !nombre) return res.status(400).json({ error: 'Falta rut o nombre.' });
      const { rows } = await db.query(
        `INSERT INTO ${S}.empleados (rut, nombre, cargo, sueldo_base, fecha_ingreso) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
        [rut, nombre, cargo || null, sueldo_base || 0, fecha_ingreso || null]
      );
      res.status(201).json({ empleado: rows[0] });
    } catch (err) {
      if (err.code === '23505') return res.status(409).json({ error: 'Ya existe un empleado con ese RUT.' });
      res.status(500).json({ error: err.message });
    }
  });

  r.get('/liquidaciones', async (req, res) => {
    const { empleado_id, periodo } = req.query;
    const clauses = []; const params = [];
    if (empleado_id) { params.push(empleado_id); clauses.push(`empleado_id = $${params.length}`); }
    if (periodo) { params.push(periodo); clauses.push(`periodo = $${params.length}`); }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const { rows } = await db.query(
      `SELECT l.*, e.nombre, e.rut FROM ${S}.liquidaciones l JOIN ${S}.empleados e ON e.id = l.empleado_id ${where} ORDER BY periodo DESC`,
      params
    );
    res.json({ liquidaciones: rows });
  });

  // Genera la liquidación del periodo para un empleado, calculando el
  // líquido a pago. Deducciones básicas (previsión/salud) se pasan como
  // porcentaje opcional, o se puede pasar el monto directo.
  r.post('/liquidaciones', async (req, res) => {
    try {
      const { empleado_id, periodo, descuento_prevision, descuento_salud, otros_descuentos } = req.body || {};
      if (!empleado_id || !periodo) return res.status(400).json({ error: 'Falta empleado_id o periodo.' });
      const { rows: empRows } = await db.query(`SELECT * FROM ${S}.empleados WHERE id = $1`, [empleado_id]);
      const empleado = empRows[0];
      if (!empleado) return res.status(404).json({ error: 'Empleado no encontrado.' });

      const sueldoBase = Number(empleado.sueldo_base);
      const prevision = round2(descuento_prevision ?? sueldoBase * 0.1);
      const salud = round2(descuento_salud ?? sueldoBase * 0.07);
      const otros = round2(otros_descuentos || 0);
      const liquido = round2(sueldoBase - prevision - salud - otros);

      const { rows } = await db.query(
        `INSERT INTO ${S}.liquidaciones (empleado_id, periodo, sueldo_base, descuento_prevision, descuento_salud, otros_descuentos, liquido_a_pago)
         VALUES ($1,$2,$3,$4,$5,$6,$7)
         ON CONFLICT (empleado_id, periodo) DO UPDATE SET
           sueldo_base = EXCLUDED.sueldo_base, descuento_prevision = EXCLUDED.descuento_prevision,
           descuento_salud = EXCLUDED.descuento_salud, otros_descuentos = EXCLUDED.otros_descuentos,
           liquido_a_pago = EXCLUDED.liquido_a_pago
         RETURNING *`,
        [empleado_id, periodo, sueldoBase, prevision, salud, otros, liquido]
      );
      res.status(201).json({ liquidacion: rows[0] });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  return r;
}

module.exports = { initSchema, router };
