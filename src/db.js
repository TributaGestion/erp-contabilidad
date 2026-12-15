// Acceso a datos — Postgres, todo dentro del schema "contabilidad".
// (Cuando se agreguen otros módulos del ERP, cada uno vive en su propio
// schema de esta misma base de datos: abastecimiento, clientes, proveedores,
// tesoreria, remuneraciones — ver doc del proyecto, decisión de arquitectura.)

const { Pool, types } = require('pg');
require('dotenv').config();

// node-pg, por defecto, parsea las columnas DATE a un objeto Date de JS en la
// medianoche LOCAL del proceso. Al serializar esa fecha a JSON (toISOString)
// queda en UTC, y el navegador del usuario (horario de Chile, detrás de UTC)
// la vuelve a correr un día hacia atrás al formatearla. Para evitar ese
// desfase en toda la aplicación, dejamos las columnas DATE (OID 1082) como
// el string "YYYY-MM-DD" tal cual viene de Postgres, sin pasar por Date.
types.setTypeParser(1082, (val) => val);

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  // Railway Postgres no exige SSL dentro de su propia red privada; si en el
  // futuro se conecta desde afuera con sslmode=require, esto lo soporta.
  ssl: process.env.DATABASE_URL && process.env.DATABASE_URL.includes('sslmode=require')
    ? { rejectUnauthorized: false }
    : false,
});

async function query(text, params) {
  return pool.query(text, params);
}

const SCHEMA = 'contabilidad';

async function init() {
  await pool.query(`CREATE SCHEMA IF NOT EXISTS ${SCHEMA}`);
  await pool.query(`SET search_path TO ${SCHEMA}, public`);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS ${SCHEMA}.users (
      id SERIAL PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      nombre TEXT,
      rol TEXT NOT NULL DEFAULT 'contador',
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS ${SCHEMA}.empresas (
      id SERIAL PRIMARY KEY,
      rut TEXT UNIQUE NOT NULL,
      razon_social TEXT NOT NULL,
      clave_tributaria_cifrada TEXT,
      baseapi_key_cifrada TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS ${SCHEMA}.accounts (
      id SERIAL PRIMARY KEY,
      codigo TEXT UNIQUE NOT NULL,
      nombre TEXT NOT NULL,
      tipo TEXT NOT NULL CHECK (tipo IN ('activo','pasivo','patrimonio','ingreso','gasto')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS ${SCHEMA}.documents (
      id SERIAL PRIMARY KEY,
      empresa_id INTEGER NOT NULL REFERENCES ${SCHEMA}.empresas(id) ON DELETE CASCADE,
      origen TEXT NOT NULL CHECK (origen IN ('compra','venta','honorario')),
      tipo_doc TEXT,
      folio TEXT,
      rut_contraparte TEXT,
      razon_social_contraparte TEXT,
      fecha DATE,
      monto_neto NUMERIC(18,2) DEFAULT 0,
      monto_iva NUMERIC(18,2) DEFAULT 0,
      monto_total NUMERIC(18,2) DEFAULT 0,
      cuenta_id INTEGER REFERENCES ${SCHEMA}.accounts(id),
      estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente','clasificado','centralizado')),
      periodo TEXT,
      fuente TEXT NOT NULL DEFAULT 'csv' CHECK (fuente IN ('csv','sii_api')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS idx_documents_empresa ON ${SCHEMA}.documents(empresa_id);
    CREATE INDEX IF NOT EXISTS idx_documents_estado ON ${SCHEMA}.documents(estado);

    CREATE TABLE IF NOT EXISTS ${SCHEMA}.journal_entries (
      id SERIAL PRIMARY KEY,
      empresa_id INTEGER NOT NULL REFERENCES ${SCHEMA}.empresas(id) ON DELETE CASCADE,
      fecha DATE NOT NULL,
      glosa TEXT,
      periodo TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS ${SCHEMA}.journal_lines (
      id SERIAL PRIMARY KEY,
      journal_entry_id INTEGER NOT NULL REFERENCES ${SCHEMA}.journal_entries(id) ON DELETE CASCADE,
      account_id INTEGER NOT NULL REFERENCES ${SCHEMA}.accounts(id),
      debe NUMERIC(18,2) NOT NULL DEFAULT 0,
      haber NUMERIC(18,2) NOT NULL DEFAULT 0,
      document_id INTEGER REFERENCES ${SCHEMA}.documents(id)
    );
    CREATE INDEX IF NOT EXISTS idx_lines_entry ON ${SCHEMA}.journal_lines(journal_entry_id);
    CREATE INDEX IF NOT EXISTS idx_lines_account ON ${SCHEMA}.journal_lines(account_id);

    CREATE TABLE IF NOT EXISTS ${SCHEMA}.reglas_clasificacion (
      id SERIAL PRIMARY KEY,
      empresa_id INTEGER NOT NULL REFERENCES ${SCHEMA}.empresas(id) ON DELETE CASCADE,
      rut_contraparte TEXT NOT NULL,
      cuenta_id INTEGER NOT NULL REFERENCES ${SCHEMA}.accounts(id),
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      UNIQUE(empresa_id, rut_contraparte)
    );

    CREATE TABLE IF NOT EXISTS ${SCHEMA}.sii_consultas_log (
      id SERIAL PRIMARY KEY,
      empresa_id INTEGER NOT NULL REFERENCES ${SCHEMA}.empresas(id) ON DELETE CASCADE,
      periodo TEXT NOT NULL,
      tipo TEXT NOT NULL,
      resultado TEXT NOT NULL,
      detalle TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);
}

module.exports = { pool, query, init, SCHEMA };
