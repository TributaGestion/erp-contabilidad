// Autenticación de usuarios — ahora bloqueante antes de producción, porque el
// sistema maneja Claves Tributarias cifradas y datos de clientes y quedará
// expuesto en erp.tributagestion.cl. Sesión basada en cookie (connect-pg-simple
// guarda las sesiones en la misma base Postgres, así no se pierden al
// reiniciar el servicio en Railway).

const bcrypt = require('bcryptjs');
const db = require('./db');

function requireAuth(req, res, next) {
  if (req.session && req.session.userId) return next();
  return res.status(401).json({ error: 'No autenticado. Inicia sesión primero.' });
}

async function login(email, password) {
  const { rows } = await db.query(
    `SELECT id, email, password_hash, nombre, rol FROM ${db.SCHEMA}.users WHERE email = $1`,
    [email]
  );
  const user = rows[0];
  if (!user) return null;
  const ok = await bcrypt.compare(password, user.password_hash);
  if (!ok) return null;
  return { id: user.id, email: user.email, nombre: user.nombre, rol: user.rol };
}

async function bootstrapFirstUser(email, password, nombre) {
  const { rows } = await db.query(`SELECT COUNT(*)::int AS n FROM ${db.SCHEMA}.users`);
  if (rows[0].n > 0) {
    const err = new Error('Ya existe un usuario — el bootstrap sólo funciona una vez.');
    err.code = 'ALREADY_BOOTSTRAPPED';
    throw err;
  }
  const hash = await bcrypt.hash(password, 12);
  const { rows: inserted } = await db.query(
    `INSERT INTO ${db.SCHEMA}.users (email, password_hash, nombre, rol) VALUES ($1,$2,$3,'admin') RETURNING id, email, nombre, rol`,
    [email, hash, nombre || 'Administrador']
  );
  return inserted[0];
}

module.exports = { requireAuth, login, bootstrapFirstUser };
