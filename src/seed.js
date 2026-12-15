// Siembra el plan de cuentas inicial (40 cuentas) y, si no existe ningún
// usuario todavía, crea el usuario administrador desde ADMIN_EMAIL /
// ADMIN_PASSWORD (.env). Seguro de correr más de una vez (usa ON CONFLICT).

require('dotenv').config();
const bcrypt = require('bcryptjs');
const db = require('./db');

const ACCOUNTS = [
  // Activo
  ['1-100', 'Caja', 'activo'],
  ['1-110', 'Banco', 'activo'],
  ['1-120', 'Clientes por Cobrar', 'activo'],
  ['1-130', 'IVA Crédito Fiscal', 'activo'],
  ['1-140', 'Existencias', 'activo'],
  ['1-150', 'PPM por Recuperar', 'activo'],
  ['1-160', 'Retenciones por Recuperar (Honorarios)', 'activo'],
  ['1-200', 'Muebles y Útiles', 'activo'],
  ['1-210', 'Equipos Computacionales', 'activo'],
  ['1-220', 'Depreciación Acumulada', 'activo'],
  ['1-300', 'Gastos Pagados por Anticipado', 'activo'],
  // Pasivo
  ['2-100', 'Proveedores por Pagar', 'pasivo'],
  ['2-110', 'IVA Débito Fiscal', 'pasivo'],
  ['2-120', 'IVA por Pagar', 'pasivo'],
  ['2-130', 'Retención Honorarios por Pagar', 'pasivo'],
  ['2-140', 'Remuneraciones por Pagar', 'pasivo'],
  ['2-150', 'Leyes Sociales por Pagar (Previred)', 'pasivo'],
  ['2-160', 'PPM por Pagar', 'pasivo'],
  ['2-170', 'Impuesto Renta por Pagar', 'pasivo'],
  ['2-200', 'Préstamos Bancarios', 'pasivo'],
  ['2-300', 'Otras Cuentas por Pagar', 'pasivo'],
  // Patrimonio
  ['3-100', 'Capital', 'patrimonio'],
  ['3-200', 'Utilidades Retenidas', 'patrimonio'],
  ['3-300', 'Resultado del Ejercicio', 'patrimonio'],
  // Ingreso
  ['4-100', 'Ventas', 'ingreso'],
  ['4-110', 'Servicios Prestados', 'ingreso'],
  ['4-200', 'Otros Ingresos', 'ingreso'],
  ['4-300', 'Ingresos Financieros', 'ingreso'],
  // Gasto
  ['5-100', 'Compras / Costo de Venta', 'gasto'],
  ['5-110', 'Materias Primas', 'gasto'],
  ['5-200', 'Remuneraciones', 'gasto'],
  ['5-210', 'Honorarios', 'gasto'],
  ['5-220', 'Arriendos', 'gasto'],
  ['5-230', 'Servicios Básicos (luz, agua, internet)', 'gasto'],
  ['5-240', 'Combustibles y Mantención Vehículos', 'gasto'],
  ['5-250', 'Útiles de Oficina', 'gasto'],
  ['5-260', 'Gastos Bancarios y Financieros', 'gasto'],
  ['5-270', 'Depreciación del Ejercicio', 'gasto'],
  ['5-280', 'Publicidad y Marketing', 'gasto'],
  ['5-290', 'Mantención y Reparaciones', 'gasto'],
  ['5-300', 'Gastos Generales / No Clasificados', 'gasto'],
];

async function seedAccounts() {
  for (const [codigo, nombre, tipo] of ACCOUNTS) {
    await db.query(
      `INSERT INTO ${db.SCHEMA}.accounts (codigo, nombre, tipo) VALUES ($1,$2,$3)
       ON CONFLICT (codigo) DO NOTHING`,
      [codigo, nombre, tipo]
    );
  }
  console.log(`[seed] Plan de cuentas listo (${ACCOUNTS.length} cuentas).`);
}

async function seedAdminUser() {
  const { rows } = await db.query(`SELECT COUNT(*)::int AS n FROM ${db.SCHEMA}.users`);
  if (rows[0].n > 0) {
    console.log('[seed] Ya existe al menos un usuario — no se crea admin por defecto.');
    return;
  }
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) {
    console.warn('[seed] ADMIN_EMAIL / ADMIN_PASSWORD no definidos en .env — no se creó usuario admin. Crea uno manualmente con el endpoint POST /api/auth/bootstrap (sólo funciona mientras no haya ningún usuario).');
    return;
  }
  const hash = await bcrypt.hash(password, 12);
  await db.query(
    `INSERT INTO ${db.SCHEMA}.users (email, password_hash, nombre, rol) VALUES ($1,$2,$3,'admin')`,
    [email, hash, 'Administrador']
  );
  console.log(`[seed] Usuario admin creado: ${email}`);
}

async function main() {
  await db.init();
  await seedAccounts();
  await seedAdminUser();
  await db.pool.end();
}

if (require.main === module) {
  main().catch((err) => {
    console.error('[seed] Error:', err);
    process.exit(1);
  });
}

module.exports = { seedAccounts, seedAdminUser };
