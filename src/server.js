require('dotenv').config();
const path = require('path');
const fs = require('fs');
const express = require('express');
const errores = require('./errores');
errores.instalar(); // antes de definir rutas: ninguna ruta async puede botar el servidor
const session = require('express-session');
const pgSession = require('connect-pg-simple')(session);
const multer = require('multer');

const db = require('./db');
const crypto = require('./crypto');
const siiProvider = require('./siiProvider');
const siiParser = require('./siiParser');
const centralizar = require('./centralizar');
const auth = require('./auth');
const { esRutValido } = require('./rut');
const abastecimiento = require('./modules/abastecimiento');
const clientes = require('./modules/clientes');
const proveedores = require('./modules/proveedores');
const tesoreria = require('./modules/tesoreria');
const remuneraciones = require('./modules/remuneraciones');
const core = require('./modules/core');
const ventas = require('./modules/ventas');

const app = express();
// Railway (y cualquier hosting con proxy) termina el HTTPS antes de llegar a
// Express. Sin esto, con NODE_ENV=production la cookie "secure" nunca se envía
// y el login parece funcionar pero la sesión no queda guardada.
app.set('trust proxy', 1);
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

app.use(express.json());
app.use(
  session({
    store: new pgSession({ pool: db.pool, schemaName: db.SCHEMA, tableName: 'session', createTableIfMissing: true }),
    secret: process.env.SESSION_SECRET || 'dev-secret-cambiar',
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 1000 * 60 * 60 * 12, // 12 horas
    },
  })
);

// ---------- Auth ----------
app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) return res.status(400).json({ error: 'Falta email o password.' });
    const user = await auth.login(email, password);
    if (!user) return res.status(401).json({ error: 'Credenciales inválidas.' });
    req.session.userId = user.id;
    req.session.email = user.email;
    res.json({ user });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/auth/logout', (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});

app.get('/api/auth/me', (req, res) => {
  res.set('Cache-Control', 'no-store');
  if (!req.session.userId) return res.json({ user: null });
  res.json({ user: { id: req.session.userId, email: req.session.email } });
});

// Bootstrap: crea el primer usuario SOLO si no existe ninguno todavía.
// Pensado para el primer arranque en Railway sin tener que entrar por psql.
app.post('/api/auth/bootstrap', async (req, res) => {
  try {
    const { email, password, nombre } = req.body || {};
    if (!email || !password) return res.status(400).json({ error: 'Falta email o password.' });
    if (password.length < 8) return res.status(400).json({ error: 'La clave debe tener al menos 8 caracteres.' });
    const user = await auth.bootstrapFirstUser(email, password, nombre);
    res.json({ user });
  } catch (err) {
    if (err.code === 'ALREADY_BOOTSTRAPPED') return res.status(409).json({ error: err.message });
    res.status(500).json({ error: err.message });
  }
});

// A partir de aquí, todo requiere sesión iniciada.
app.use('/api', auth.requireAuth);

// Ningún GET de la API se cachea — ni en el navegador ni en un proxy/CDN
// intermedio (Railway). Sin esto, justo como pasó con /api/auth/me (ver
// fix de "trust proxy" más arriba), un guardado exitoso puede no reflejarse
// de inmediato en la lista hasta que algo más fuerce una recarga.
app.use('/api', (req, res, next) => {
  if (req.method === 'GET') res.set('Cache-Control', 'no-store');
  next();
});

// Registra en core.auditoria cada escritura (POST/PUT/DELETE) de la API —
// ver detalle en src/modules/core.js. Va después del no-store de arriba y
// antes de los routers de módulo para cubrirlos a todos por igual.
app.use('/api', core.auditMiddleware());

// ---------- Otros módulos del ERP (cada uno en su propio schema) ----------
app.use('/api/core', core.router());
app.use('/api/abastecimiento', abastecimiento.router());
app.use('/api/clientes', clientes.router());
app.use('/api/proveedores', proveedores.router());
app.use('/api/tesoreria', tesoreria.router());
app.use('/api/remuneraciones', remuneraciones.router());
app.use('/api/ventas', ventas.router());

// ---------- Empresas ----------
app.get('/api/empresas', async (req, res) => {
  const { rows } = await db.query(`SELECT id, rut, razon_social, created_at, (clave_tributaria_cifrada IS NOT NULL) AS tiene_clave FROM ${db.SCHEMA}.empresas ORDER BY razon_social`);
  res.json({ empresas: rows });
});

app.post('/api/empresas', async (req, res) => {
  try {
    const { rut, razon_social, clave_tributaria } = req.body || {};
    if (!rut || !razon_social) return res.status(400).json({ error: 'Falta rut o razon_social.' });
    if (!esRutValido(rut)) return res.status(400).json({ error: `El RUT ${rut} no es válido (el dígito verificador no corresponde).` });
    const cifrada = clave_tributaria ? crypto.encrypt(clave_tributaria) : null;
    const { rows } = await db.query(
      `INSERT INTO ${db.SCHEMA}.empresas (rut, razon_social, clave_tributaria_cifrada) VALUES ($1,$2,$3) RETURNING id, rut, razon_social`,
      [rut, razon_social, cifrada]
    );
    res.status(201).json({ empresa: rows[0] });
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Ya existe una empresa con ese RUT.' });
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/empresas/:id/clave', async (req, res) => {
  try {
    const { clave_tributaria } = req.body || {};
    if (!clave_tributaria) return res.status(400).json({ error: 'Falta clave_tributaria.' });
    const cifrada = crypto.encrypt(clave_tributaria);
    const { rowCount } = await db.query(
      `UPDATE ${db.SCHEMA}.empresas SET clave_tributaria_cifrada = $1 WHERE id = $2`,
      [cifrada, req.params.id]
    );
    if (!rowCount) return res.status(404).json({ error: 'Empresa no encontrada.' });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/empresas/:id', async (req, res) => {
  const { rowCount } = await db.query(`DELETE FROM ${db.SCHEMA}.empresas WHERE id = $1`, [req.params.id]);
  if (!rowCount) return res.status(404).json({ error: 'Empresa no encontrada.' });
  res.json({ ok: true });
});

// ---------- SII: estado y consulta directa ----------
app.get('/api/sii/status', (req, res) => {
  res.json({
    modo_demo: siiProvider.isDemoMode(),
    baseapi_key_configurada: !!process.env.BASEAPI_KEY,
  });
});

app.post('/api/sii/consultar', async (req, res) => {
  const { empresa_id, periodo, tipo } = req.body || {}; // tipo: 'compra' | 'venta' | 'honorario'
  if (!empresa_id || !periodo || !tipo) return res.status(400).json({ error: 'Falta empresa_id, periodo o tipo.' });
  if (!/^\d{4}-\d{2}$/.test(periodo)) return res.status(400).json({ error: 'periodo debe tener formato YYYY-MM.' });

  const { rows: empresas } = await db.query(`SELECT * FROM ${db.SCHEMA}.empresas WHERE id = $1`, [empresa_id]);
  const empresa = empresas[0];
  if (!empresa) return res.status(404).json({ error: 'Empresa no encontrada.' });

  if (!siiProvider.isDemoMode() && !empresa.clave_tributaria_cifrada) {
    return res.status(400).json({ error: `La empresa ${empresa.razon_social} no tiene Clave Tributaria guardada. Agrégala primero en "Empresas".` });
  }

  try {
    let registros;
    if (tipo === 'honorario') {
      registros = await siiProvider.consultarHonorarios({ rut: empresa.rut, periodo });
    } else {
      registros = await siiProvider.consultarRcv({ rut: empresa.rut, periodo, tipo });
    }

    let insertados = 0;
    for (const r of registros) {
      await db.query(
        `INSERT INTO ${db.SCHEMA}.documents
         (empresa_id, origen, tipo_doc, folio, rut_contraparte, razon_social_contraparte, fecha, monto_neto, monto_iva, monto_total, periodo, fuente)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'sii_api')`,
        [empresa_id, r.origen, r.tipo_doc, r.folio, r.rut_contraparte, r.razon_social_contraparte, r.fecha, r.monto_neto, r.monto_iva, r.monto_total, periodo]
      );
      insertados++;
    }

    await db.query(
      `INSERT INTO ${db.SCHEMA}.sii_consultas_log (empresa_id, periodo, tipo, resultado, detalle) VALUES ($1,$2,$3,'ok',$4)`,
      [empresa_id, periodo, tipo, `${insertados} documentos importados`]
    );

    res.json({ ok: true, importados: insertados, modo_demo: siiProvider.isDemoMode() });
  } catch (err) {
    await db.query(
      `INSERT INTO ${db.SCHEMA}.sii_consultas_log (empresa_id, periodo, tipo, resultado, detalle) VALUES ($1,$2,$3,'error',$4)`,
      [empresa_id, periodo, tipo, err.message]
    );
    const status = err.code === 'BASEAPI_KEY_MISSING' ? 400 : 502;
    res.status(status).json({ error: err.message });
  }
});

// ---------- Importación manual por CSV ----------
app.post('/api/import/csv', upload.single('file'), async (req, res) => {
  try {
    const { empresa_id, tipo, periodo } = req.body || {}; // tipo: 'compra' | 'venta' | 'honorario'
    if (!req.file) return res.status(400).json({ error: 'Falta el archivo CSV.' });
    if (!empresa_id || !tipo) return res.status(400).json({ error: 'Falta empresa_id o tipo.' });

    const registros = tipo === 'honorario'
      ? siiParser.parseHonorariosCsv(req.file.buffer)
      : siiParser.parseRcvCsv(req.file.buffer, tipo);

    let insertados = 0;
    for (const r of registros) {
      await db.query(
        `INSERT INTO ${db.SCHEMA}.documents
         (empresa_id, origen, tipo_doc, folio, rut_contraparte, razon_social_contraparte, fecha, monto_neto, monto_iva, monto_total, periodo, fuente)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'csv')`,
        [empresa_id, r.origen, r.tipo_doc, r.folio, r.rut_contraparte, r.razon_social_contraparte, r.fecha, r.monto_neto, r.monto_iva, r.monto_total, periodo || null]
      );
      insertados++;
    }
    res.json({ ok: true, importados: insertados });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ---------- Documentos / clasificación ----------
app.get('/api/documents', async (req, res) => {
  const { empresa_id, estado, periodo } = req.query;
  const clauses = [];
  const params = [];
  if (empresa_id) { params.push(empresa_id); clauses.push(`empresa_id = $${params.length}`); }
  if (estado) { params.push(estado); clauses.push(`estado = $${params.length}`); }
  if (periodo) { params.push(periodo); clauses.push(`periodo = $${params.length}`); }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const { rows } = await db.query(
    `SELECT d.*, a.codigo AS cuenta_codigo, a.nombre AS cuenta_nombre
     FROM ${db.SCHEMA}.documents d
     LEFT JOIN ${db.SCHEMA}.accounts a ON a.id = d.cuenta_id
     ${where} ORDER BY d.fecha DESC NULLS LAST, d.id DESC`,
    params
  );
  res.json({ documents: rows });
});

app.put('/api/documents/:id/clasificar', async (req, res) => {
  try {
    const { cuenta_id, recordar_regla } = req.body || {};
    if (!cuenta_id) return res.status(400).json({ error: 'Falta cuenta_id.' });
    const { rows } = await db.query(`SELECT * FROM ${db.SCHEMA}.documents WHERE id = $1`, [req.params.id]);
    const doc = rows[0];
    if (!doc) return res.status(404).json({ error: 'Documento no encontrado.' });

    await db.query(`UPDATE ${db.SCHEMA}.documents SET cuenta_id = $1, estado = 'clasificado' WHERE id = $2`, [cuenta_id, req.params.id]);

    if (recordar_regla && doc.rut_contraparte) {
      await db.query(
        `INSERT INTO ${db.SCHEMA}.reglas_clasificacion (empresa_id, rut_contraparte, cuenta_id)
         VALUES ($1,$2,$3)
         ON CONFLICT (empresa_id, rut_contraparte) DO UPDATE SET cuenta_id = EXCLUDED.cuenta_id`,
        [doc.empresa_id, doc.rut_contraparte, cuenta_id]
      );
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Aplica las reglas de auto-clasificación guardadas a todos los documentos
// pendientes de una empresa que calcen por RUT de contraparte.
app.post('/api/documents/auto-clasificar', async (req, res) => {
  const { empresa_id } = req.body || {};
  if (!empresa_id) return res.status(400).json({ error: 'Falta empresa_id.' });
  const { rows } = await db.query(
    `UPDATE ${db.SCHEMA}.documents d
     SET cuenta_id = r.cuenta_id, estado = 'clasificado'
     FROM ${db.SCHEMA}.reglas_clasificacion r
     WHERE d.empresa_id = $1 AND d.estado = 'pendiente'
       AND d.rut_contraparte = r.rut_contraparte AND r.empresa_id = $1
     RETURNING d.id`,
    [empresa_id]
  );
  res.json({ ok: true, clasificados: rows.length });
});

// ---------- Cuentas ----------
app.get('/api/accounts', async (req, res) => {
  const { rows } = await db.query(`SELECT * FROM ${db.SCHEMA}.accounts ORDER BY codigo`);
  res.json({ accounts: rows });
});

// ---------- Centralización ----------
app.post('/api/centralizar', async (req, res) => {
  try {
    const { empresa_id, periodo } = req.body || {};
    if (!empresa_id) return res.status(400).json({ error: 'Falta empresa_id.' });
    const resumen = await centralizar.centralizarEmpresa(empresa_id, periodo);
    res.json(resumen);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ---------- Reportes: Libro Mayor / Balance / Estado de Resultados ----------
app.get('/api/reportes/libro-mayor', async (req, res) => {
  const { empresa_id, periodo } = req.query;
  if (!empresa_id) return res.status(400).json({ error: 'Falta empresa_id.' });
  const params = [empresa_id];
  let periodoFilter = '';
  if (periodo) { params.push(periodo); periodoFilter = ` AND je.periodo = $${params.length}`; }
  const { rows } = await db.query(
    `SELECT a.codigo, a.nombre, a.tipo,
            je.fecha, je.glosa, jl.debe, jl.haber
     FROM ${db.SCHEMA}.journal_lines jl
     JOIN ${db.SCHEMA}.journal_entries je ON je.id = jl.journal_entry_id
     JOIN ${db.SCHEMA}.accounts a ON a.id = jl.account_id
     WHERE je.empresa_id = $1 ${periodoFilter}
     ORDER BY a.codigo, je.fecha`,
    params
  );
  const porCuenta = {};
  for (const row of rows) {
    if (!porCuenta[row.codigo]) porCuenta[row.codigo] = { codigo: row.codigo, nombre: row.nombre, tipo: row.tipo, movimientos: [], total_debe: 0, total_haber: 0 };
    porCuenta[row.codigo].movimientos.push({ fecha: row.fecha, glosa: row.glosa, debe: Number(row.debe), haber: Number(row.haber) });
    porCuenta[row.codigo].total_debe += Number(row.debe);
    porCuenta[row.codigo].total_haber += Number(row.haber);
  }
  res.json({ cuentas: Object.values(porCuenta) });
});

app.get('/api/reportes/balance', async (req, res) => {
  const { empresa_id, periodo } = req.query;
  if (!empresa_id) return res.status(400).json({ error: 'Falta empresa_id.' });
  const params = [empresa_id];
  let periodoFilter = '';
  if (periodo) { params.push(periodo); periodoFilter = ` AND je.periodo = $${params.length}`; }
  const { rows } = await db.query(
    `SELECT a.codigo, a.nombre, a.tipo,
            COALESCE(SUM(jl.debe),0) AS total_debe,
            COALESCE(SUM(jl.haber),0) AS total_haber
     FROM ${db.SCHEMA}.accounts a
     LEFT JOIN (
       ${db.SCHEMA}.journal_lines jl
       JOIN ${db.SCHEMA}.journal_entries je
         ON je.id = jl.journal_entry_id AND je.empresa_id = $1 ${periodoFilter}
     ) ON jl.account_id = a.id
     GROUP BY a.id
     HAVING COALESCE(SUM(jl.debe),0) <> 0 OR COALESCE(SUM(jl.haber),0) <> 0
     ORDER BY a.codigo`,
    params
  );
  const activos = [], pasivos = [], patrimonio = [], ingresos = [], gastos = [];
  for (const r of rows) {
    const saldo = Number(r.total_debe) - Number(r.total_haber);
    const item = { codigo: r.codigo, nombre: r.nombre, saldo: Math.abs(saldo) };
    if (r.tipo === 'activo') activos.push({ ...item, saldo });
    else if (r.tipo === 'pasivo') pasivos.push({ ...item, saldo: -saldo });
    else if (r.tipo === 'patrimonio') patrimonio.push({ ...item, saldo: -saldo });
    else if (r.tipo === 'ingreso') ingresos.push({ ...item, saldo: -saldo });
    else if (r.tipo === 'gasto') gastos.push({ ...item, saldo });
  }
  const totalActivos = activos.reduce((a, x) => a + x.saldo, 0);
  const totalPasivos = pasivos.reduce((a, x) => a + x.saldo, 0);
  const totalIngresos = ingresos.reduce((a, x) => a + x.saldo, 0);
  const totalGastos = gastos.reduce((a, x) => a + x.saldo, 0);
  const resultadoEjercicio = totalIngresos - totalGastos;
  const totalPatrimonio = patrimonio.reduce((a, x) => a + x.saldo, 0) + resultadoEjercicio;

  res.json({
    activos, pasivos, patrimonio, ingresos, gastos,
    totales: { activos: totalActivos, pasivos: totalPasivos, patrimonio: totalPatrimonio, ingresos: totalIngresos, gastos: totalGastos, resultado_ejercicio: resultadoEjercicio },
    cuadra: Math.abs(totalActivos - (totalPasivos + totalPatrimonio)) < 0.01,
  });
});

// Panel ejecutivo del módulo Contabilidad: documentos por clasificar/
// centralizar, asientos del mes y si el balance del mes cuadra. Todo sale
// de datos reales ya existentes (documents/journal_entries/journal_lines),
// nada se inventa.
app.get('/api/reportes/kpis', async (req, res) => {
  const { empresa_id } = req.query;
  if (!empresa_id) return res.status(400).json({ error: 'Falta empresa_id.' });
  const periodoActual = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;

  const [{ rows: pendientes }, { rows: clasificados }, { rows: asientosMes }, balanceMes] = await Promise.all([
    db.query(`SELECT COUNT(*)::int AS n FROM ${db.SCHEMA}.documents WHERE empresa_id = $1 AND estado = 'pendiente'`, [empresa_id]),
    db.query(`SELECT COUNT(*)::int AS n FROM ${db.SCHEMA}.documents WHERE empresa_id = $1 AND estado = 'clasificado'`, [empresa_id]),
    db.query(`SELECT COUNT(*)::int AS n FROM ${db.SCHEMA}.journal_entries WHERE empresa_id = $1 AND periodo = $2`, [empresa_id, periodoActual]),
    (async () => {
      const { rows } = await db.query(
        `SELECT a.tipo, COALESCE(SUM(jl.debe),0) AS total_debe, COALESCE(SUM(jl.haber),0) AS total_haber
         FROM ${db.SCHEMA}.accounts a
         LEFT JOIN (
           ${db.SCHEMA}.journal_lines jl
           JOIN ${db.SCHEMA}.journal_entries je
             ON je.id = jl.journal_entry_id AND je.empresa_id = $1 AND je.periodo = $2
         ) ON jl.account_id = a.id
         GROUP BY a.id`,
        [empresa_id, periodoActual]
      );
      let activos = 0, pasivos = 0, patrimonio = 0, ingresos = 0, gastos = 0;
      for (const r of rows) {
        const saldo = Number(r.total_debe) - Number(r.total_haber);
        if (r.tipo === 'activo') activos += saldo;
        else if (r.tipo === 'pasivo') pasivos += -saldo;
        else if (r.tipo === 'patrimonio') patrimonio += -saldo;
        else if (r.tipo === 'ingreso') ingresos += -saldo;
        else if (r.tipo === 'gasto') gastos += saldo;
      }
      const resultado = ingresos - gastos;
      return { activos, pasivos, patrimonio: patrimonio + resultado, resultado_ejercicio: resultado, cuadra: Math.abs(activos - (pasivos + patrimonio + resultado)) < 0.01 };
    })(),
  ]);

  res.json({
    periodo: periodoActual,
    documentos_pendientes: pendientes[0].n,
    documentos_por_centralizar: clasificados[0].n,
    asientos_del_mes: asientosMes[0].n,
    resultado_ejercicio_mes: balanceMes.resultado_ejercicio,
    balance_cuadra: balanceMes.cuadra,
  });
});

// ---------- Frontend nuevo (React, en migración) ----------
// Vive en /nuevo, sin tocar la app clásica que sigue en / — así el usuario
// puede ver el diseño nuevo (marca real + dashboards ejecutivos) sin que
// se le rompa nada de lo que ya usa a diario. public-react/ sólo existe si
// se corrió "npm run build" dentro de web/; si no existe, /nuevo
// simplemente no sirve nada (no rompe el resto del servidor).
const publicReactDir = path.join(__dirname, '..', 'public-react');
if (fs.existsSync(publicReactDir)) {
  app.use('/nuevo', express.static(publicReactDir));
  // React Router (BrowserRouter) maneja rutas como /nuevo/core del lado del
  // cliente — cualquier ruta bajo /nuevo que no sea un archivo estático debe
  // devolver el mismo index.html para que la app arranque y navegue sola.
  app.get('/nuevo/*', (req, res) => {
    res.sendFile(path.join(publicReactDir, 'index.html'));
  });
} else {
  console.warn('[server] public-react/ no existe todavía — corre "npm run build" dentro de web/ para publicar /nuevo');
}

// ---------- Frontend clásico (estático) ----------
app.use(express.static(path.join(__dirname, '..', 'public')));

// Manejador de errores final (debe ir después de todas las rutas).
app.use(errores.manejador());

const PORT = process.env.PORT || 3000;

async function start() {
  await db.init();
  await core.initSchema();
  await abastecimiento.initSchema();
  await clientes.initSchema();
  await proveedores.initSchema();
  await tesoreria.initSchema();
  await remuneraciones.initSchema();
  await ventas.initSchema(); // depende de abastecimiento.bodegas/products (FK) — va después
  app.listen(PORT, () => console.log(`[server] ERP escuchando en http://localhost:${PORT}`));
}

start().catch((err) => {
  console.error('[server] No se pudo iniciar:', err);
  process.exit(1);
});

module.exports = app;
