// Módulo Core y Configuración — Fase 3 del frontend nuevo. Implementa el
// schema "core" diseñado en la Fase 1 (fase0-fase1-auditoria-schema.md):
// sucursales, roles/permisos (RBAC por módulo, a nivel "ver/editar", no por
// acción individual), auditoría genérica, y parámetros fiscales historizados
// por empresa (en vez de una fila mutable única, para no perder el valor que
// regía en un periodo pasado al cambiarlo hoy).
const express = require('express');
const db = require('../db');

const S = 'core';

// Catálogo de módulos sobre los que se define permisos — coincide con los
// schemas/áreas reales del ERP.
const MODULOS = ['core', 'contabilidad', 'abastecimiento', 'clientes', 'proveedores', 'tesoreria', 'remuneraciones'];

async function initSchema() {
  await db.query(`CREATE SCHEMA IF NOT EXISTS ${S}`);

  await db.query(`
    CREATE TABLE IF NOT EXISTS ${S}.sucursales (
      id SERIAL PRIMARY KEY,
      empresa_id INTEGER NOT NULL REFERENCES contabilidad.empresas(id) ON DELETE CASCADE,
      nombre TEXT NOT NULL,
      direccion TEXT,
      comuna TEXT,
      es_principal BOOLEAN NOT NULL DEFAULT false,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS idx_sucursales_empresa ON ${S}.sucursales(empresa_id);

    CREATE TABLE IF NOT EXISTS ${S}.roles (
      id SERIAL PRIMARY KEY,
      nombre TEXT UNIQUE NOT NULL,
      es_sistema BOOLEAN NOT NULL DEFAULT false,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS ${S}.permisos_rol (
      id SERIAL PRIMARY KEY,
      rol_id INTEGER NOT NULL REFERENCES ${S}.roles(id) ON DELETE CASCADE,
      modulo TEXT NOT NULL,
      puede_ver BOOLEAN NOT NULL DEFAULT true,
      puede_editar BOOLEAN NOT NULL DEFAULT false,
      UNIQUE(rol_id, modulo)
    );

    CREATE TABLE IF NOT EXISTS ${S}.auditoria (
      id SERIAL PRIMARY KEY,
      usuario_id INTEGER,
      email TEXT,
      empresa_id INTEGER,
      modulo TEXT,
      accion TEXT NOT NULL,
      entidad TEXT,
      entidad_id TEXT,
      detalle JSONB,
      ip TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS idx_auditoria_fecha ON ${S}.auditoria(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_auditoria_empresa ON ${S}.auditoria(empresa_id);

    CREATE TABLE IF NOT EXISTS ${S}.parametros_fiscales (
      id SERIAL PRIMARY KEY,
      empresa_id INTEGER NOT NULL REFERENCES contabilidad.empresas(id) ON DELETE CASCADE,
      vigente_desde DATE NOT NULL,
      tasa_iva NUMERIC(6,3) NOT NULL DEFAULT 19,
      tasa_retencion_honorarios NUMERIC(6,3) NOT NULL DEFAULT 14.5,
      regimen_tributario TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS idx_parfiscales_empresa ON ${S}.parametros_fiscales(empresa_id, vigente_desde DESC);
  `);

  // RBAC a nivel de usuario: se agrega acá (no en db.js) porque core.roles
  // tiene que existir primero para la FK. empresa_id es opcional — un
  // usuario sin empresa asignada ve todas (hoy es el comportamiento, y es
  // el caso del admin que gestiona varias empresas clientes).
  await db.query(`
    ALTER TABLE contabilidad.users ADD COLUMN IF NOT EXISTS rol_id INTEGER REFERENCES ${S}.roles(id);
    ALTER TABLE contabilidad.users ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES contabilidad.empresas(id);
  `);

  // Catálogo de roles por defecto, sólo si todavía no hay ninguno — no se
  // pisa nada si el usuario ya definió sus propios roles.
  const { rows: existentes } = await db.query(`SELECT COUNT(*)::int AS n FROM ${S}.roles`);
  if (existentes[0].n === 0) {
    const { rows: admin } = await db.query(`INSERT INTO ${S}.roles (nombre, es_sistema) VALUES ('Administrador', true) RETURNING id`);
    const { rows: contador } = await db.query(`INSERT INTO ${S}.roles (nombre, es_sistema) VALUES ('Contador', true) RETURNING id`);
    const { rows: operador } = await db.query(`INSERT INTO ${S}.roles (nombre, es_sistema) VALUES ('Operador', true) RETURNING id`);
    for (const m of MODULOS) {
      await db.query(`INSERT INTO ${S}.permisos_rol (rol_id, modulo, puede_ver, puede_editar) VALUES ($1,$2,true,true)`, [admin[0].id, m]);
      await db.query(`INSERT INTO ${S}.permisos_rol (rol_id, modulo, puede_ver, puede_editar) VALUES ($1,$2,true,$3)`,
        [contador[0].id, m, m === 'contabilidad' || m === 'tesoreria']);
      await db.query(`INSERT INTO ${S}.permisos_rol (rol_id, modulo, puede_ver, puede_editar) VALUES ($1,$2,true,false)`, [operador[0].id, m]);
    }
    // El/los usuarios existentes (típicamente sólo el admin del bootstrap)
    // quedan como Administrador por defecto, para no dejar a nadie afuera.
    await db.query(`UPDATE contabilidad.users SET rol_id = $1 WHERE rol_id IS NULL`, [admin[0].id]);
  }
}

// Middleware de auditoría — registra cada escritura (POST/PUT/DELETE) bajo
// /api/*. Es "best effort": si falla, no bloquea la request real (se loguea
// a consola nada más). Nunca registra el body completo de rutas que
// manejan credenciales (login, clave tributaria, password).
const RUTAS_SENSIBLES = ['/api/auth/login', '/api/auth/bootstrap', '/clave'];

function sanitizarDetalle(body) {
  if (!body || typeof body !== 'object') return null;
  const copia = { ...body };
  for (const k of Object.keys(copia)) {
    if (/clave|password|contrasena|token|secret/i.test(k)) copia[k] = '[omitido]';
  }
  return copia;
}

function auditMiddleware() {
  return (req, res, next) => {
    res.on('finish', () => {
      if (!['POST', 'PUT', 'DELETE'].includes(req.method)) return;
      if (res.statusCode >= 400) return;
      if (RUTAS_SENSIBLES.some((r) => req.path.includes(r))) return;

      // req.path es relativo al punto de montaje (este middleware se monta en
      // app.use('/api', ...), así que req.path ya viene SIN el "/api"). Se usa
      // req.originalUrl (la URL completa tal cual llegó) para no depender de
      // en qué nivel de mount quede este middleware.
      const rutaCompleta = req.originalUrl.split('?')[0];
      const partes = rutaCompleta.split('/').filter(Boolean); // ej: ['api','abastecimiento','products','12']
      const modulo = partes[1] || null;
      const entidad = partes[2] || null;
      const posibleId = partes[3];
      const entidad_id = posibleId && /^\d+$/.test(posibleId) ? posibleId : null;

      db.query(
        `INSERT INTO ${S}.auditoria (usuario_id, email, empresa_id, modulo, accion, entidad, entidad_id, detalle, ip)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [
          req.session?.userId || null,
          req.session?.email || null,
          req.body?.empresa_id || req.query?.empresa_id || null,
          modulo,
          req.method,
          entidad,
          entidad_id,
          JSON.stringify(sanitizarDetalle(req.body)),
          req.ip,
        ]
      ).catch((err) => console.warn('[auditoria] no se pudo registrar:', err.message));
    });
    next();
  };
}

function router() {
  const r = express.Router();

  // ---------- Sucursales ----------
  r.get('/sucursales', async (req, res) => {
    const { empresa_id } = req.query;
    if (!empresa_id) return res.status(400).json({ error: 'Falta empresa_id.' });
    const { rows } = await db.query(`SELECT * FROM ${S}.sucursales WHERE empresa_id = $1 ORDER BY es_principal DESC, nombre`, [empresa_id]);
    res.json({ sucursales: rows });
  });

  r.post('/sucursales', async (req, res) => {
    const { empresa_id, nombre, direccion, comuna, es_principal } = req.body;
    if (!empresa_id || !nombre) return res.status(400).json({ error: 'Faltan empresa_id y/o nombre.' });
    const { rows } = await db.query(
      `INSERT INTO ${S}.sucursales (empresa_id, nombre, direccion, comuna, es_principal) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
      [empresa_id, nombre, direccion || null, comuna || null, !!es_principal]
    );
    res.status(201).json(rows[0]);
  });

  r.delete('/sucursales/:id', async (req, res) => {
    await db.query(`DELETE FROM ${S}.sucursales WHERE id = $1`, [req.params.id]);
    res.status(204).end();
  });

  // ---------- Roles y permisos ----------
  r.get('/roles', async (req, res) => {
    const { rows: roles } = await db.query(`SELECT * FROM ${S}.roles ORDER BY id`);
    const { rows: permisos } = await db.query(`SELECT * FROM ${S}.permisos_rol`);
    res.json({
      roles: roles.map((rol) => ({
        ...rol,
        permisos: permisos.filter((p) => p.rol_id === rol.id),
      })),
      modulos: MODULOS,
    });
  });

  r.post('/roles', async (req, res) => {
    const { nombre } = req.body;
    if (!nombre) return res.status(400).json({ error: 'Falta el nombre del rol.' });
    const { rows } = await db.query(`INSERT INTO ${S}.roles (nombre) VALUES ($1) RETURNING *`, [nombre]);
    for (const m of MODULOS) {
      await db.query(`INSERT INTO ${S}.permisos_rol (rol_id, modulo, puede_ver, puede_editar) VALUES ($1,$2,false,false)`, [rows[0].id, m]);
    }
    res.status(201).json(rows[0]);
  });

  r.put('/roles/:id/permisos', async (req, res) => {
    const { permisos } = req.body; // [{ modulo, puede_ver, puede_editar }, ...]
    if (!Array.isArray(permisos)) return res.status(400).json({ error: 'Falta la lista de permisos.' });
    for (const p of permisos) {
      if (!MODULOS.includes(p.modulo)) continue;
      await db.query(
        `INSERT INTO ${S}.permisos_rol (rol_id, modulo, puede_ver, puede_editar) VALUES ($1,$2,$3,$4)
         ON CONFLICT (rol_id, modulo) DO UPDATE SET puede_ver = $3, puede_editar = $4`,
        [req.params.id, p.modulo, !!p.puede_ver, !!p.puede_editar]
      );
    }
    res.json({ ok: true });
  });

  r.delete('/roles/:id', async (req, res) => {
    const { rows } = await db.query(`SELECT es_sistema FROM ${S}.roles WHERE id = $1`, [req.params.id]);
    if (!rows[0]) return res.status(404).json({ error: 'Rol no encontrado.' });
    if (rows[0].es_sistema) return res.status(400).json({ error: 'Los roles del sistema (Administrador/Contador/Operador) no se pueden eliminar.' });
    await db.query(`DELETE FROM ${S}.roles WHERE id = $1`, [req.params.id]);
    res.status(204).end();
  });

  // ---------- Usuarios ----------
  r.get('/usuarios', async (req, res) => {
    const { rows } = await db.query(`
      SELECT u.id, u.email, u.nombre, u.created_at, u.rol_id, r.nombre AS rol_nombre,
             u.empresa_id, e.razon_social AS empresa_nombre
      FROM contabilidad.users u
      LEFT JOIN ${S}.roles r ON r.id = u.rol_id
      LEFT JOIN contabilidad.empresas e ON e.id = u.empresa_id
      ORDER BY u.id
    `);
    res.json({ usuarios: rows });
  });

  r.put('/usuarios/:id', async (req, res) => {
    const { rol_id, empresa_id } = req.body;
    const { rows } = await db.query(
      `UPDATE contabilidad.users SET rol_id = $1, empresa_id = $2 WHERE id = $3
       RETURNING id, email, nombre, rol_id, empresa_id`,
      [rol_id || null, empresa_id || null, req.params.id]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Usuario no encontrado.' });
    res.json(rows[0]);
  });

  // ---------- Parámetros fiscales (historizados) ----------
  r.get('/parametros-fiscales', async (req, res) => {
    const { empresa_id } = req.query;
    if (!empresa_id) return res.status(400).json({ error: 'Falta empresa_id.' });
    const { rows } = await db.query(
      `SELECT * FROM ${S}.parametros_fiscales WHERE empresa_id = $1 ORDER BY vigente_desde DESC`,
      [empresa_id]
    );
    res.json({
      vigente: rows.find((p) => p.vigente_desde <= new Date().toISOString().slice(0, 10)) || rows[0] || null,
      historial: rows,
    });
  });

  r.post('/parametros-fiscales', async (req, res) => {
    const { empresa_id, vigente_desde, tasa_iva, tasa_retencion_honorarios, regimen_tributario } = req.body;
    if (!empresa_id || !vigente_desde) return res.status(400).json({ error: 'Faltan empresa_id y/o vigente_desde.' });
    const { rows } = await db.query(
      `INSERT INTO ${S}.parametros_fiscales (empresa_id, vigente_desde, tasa_iva, tasa_retencion_honorarios, regimen_tributario)
       VALUES ($1,$2,$3,$4,$5) RETURNING *`,
      [empresa_id, vigente_desde, tasa_iva ?? 19, tasa_retencion_honorarios ?? 14.5, regimen_tributario || null]
    );
    res.status(201).json(rows[0]);
  });

  // ---------- Auditoría ----------
  r.get('/auditoria', async (req, res) => {
    const { empresa_id, modulo, limit } = req.query;
    const cond = [];
    const params = [];
    if (empresa_id) { params.push(empresa_id); cond.push(`empresa_id = $${params.length}`); }
    if (modulo) { params.push(modulo); cond.push(`modulo = $${params.length}`); }
    params.push(Math.min(Number(limit) || 50, 200));
    const { rows } = await db.query(
      `SELECT * FROM ${S}.auditoria ${cond.length ? 'WHERE ' + cond.join(' AND ') : ''}
       ORDER BY created_at DESC LIMIT $${params.length}`,
      params
    );
    res.json({ eventos: rows });
  });

  // ---------- Dashboard ejecutivo de Core ----------
  r.get('/dashboard', async (req, res) => {
    const { empresa_id } = req.query;

    const { rows: usuariosRows } = await db.query(`SELECT COUNT(*)::int AS n FROM contabilidad.users`);
    const { rows: auditoria7d } = await db.query(
      `SELECT COUNT(*)::int AS n FROM ${S}.auditoria WHERE created_at > now() - interval '7 days'`
    );
    const { rows: ultimosEventos } = await db.query(
      `SELECT accion, modulo, entidad, created_at, email FROM ${S}.auditoria ORDER BY created_at DESC LIMIT 5`
    );

    let configFiscal = null;
    if (empresa_id) {
      const { rows } = await db.query(
        `SELECT * FROM ${S}.parametros_fiscales WHERE empresa_id = $1 ORDER BY vigente_desde DESC LIMIT 1`,
        [empresa_id]
      );
      configFiscal = rows[0] || null;
    }

    // "Salud de integraciones": lo único real integrado hoy es el SII (vía
    // BaseAPI o modo demo) — se reporta tal cual está configurado el
    // backend, sin inventar más integraciones de las que existen.
    const saludIntegraciones = {
      sii_modo: process.env.SII_DEMO_MODE === 'true' ? 'demo' : (process.env.BASEAPI_KEY ? 'conectado' : 'sin_configurar'),
    };

    res.json({
      usuarios_activos: usuariosRows[0].n,
      auditoria_7d: auditoria7d[0].n,
      ultimos_eventos: ultimosEventos,
      config_fiscal: configFiscal,
      salud_integraciones: saludIntegraciones,
    });
  });

  return r;
}

module.exports = { initSchema, router, auditMiddleware, MODULOS };
