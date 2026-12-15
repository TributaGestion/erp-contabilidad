// Adaptador al proveedor que automatiza el login al SII y entrega RCV /
// Boletas de Honorarios vía REST (hoy: BaseAPI, baseapi.cl). Está aislado en
// este único archivo a propósito: si el usuario prefiere otro proveedor
// (SimpleAPI, ApiGateway.cl, ApiPyme) o ya tiene uno contratado, basta con
// reescribir las dos funciones de abajo sin tocar rutas ni frontend.
//
// IMPORTANTE: el mapeo de campos (mapRcvRow / mapHonorariosRow) es best-effort
// — la documentación técnica de BaseAPI está detrás de login y no se verificó
// contra una respuesta real todavía. Cuando el usuario tenga su API key y
// haga la primera consulta real, cada respuesta cruda queda guardada en
// data/sii-raw-responses/ para poder ajustar el mapeo si algún nombre de
// campo no calza.

const fs = require('fs');
const path = require('path');

const RAW_LOG_DIR = path.join(__dirname, '..', 'data', 'sii-raw-responses');

function isDemoMode() {
  return String(process.env.SII_DEMO_MODE).toLowerCase() === 'true';
}

function logRawResponse(tag, data) {
  try {
    fs.mkdirSync(RAW_LOG_DIR, { recursive: true });
    const file = path.join(RAW_LOG_DIR, `${tag}-${Date.now()}.json`);
    fs.writeFileSync(file, JSON.stringify(data, null, 2));
  } catch (e) {
    console.warn('[siiProvider] no se pudo guardar la respuesta cruda:', e.message);
  }
}

function demoRcv(rut, periodo, tipo) {
  // tipo: 'compra' | 'venta' — datos de ejemplo, no reales.
  const base = tipo === 'venta'
    ? [
        { tipoDte: 33, folio: '1204', rutContraparte: '76543210-1', razonSocial: 'Comercial Andes Ltda.', fechaEmision: `${periodo}-14`, montoNeto: 540000, montoIva: 102600, montoTotal: 642600 },
        { tipoDte: 33, folio: '1205', rutContraparte: '77889900-2', razonSocial: 'Distribuidora Rentería SpA', fechaEmision: `${periodo}-22`, montoNeto: 310000, montoIva: 58900, montoTotal: 368900 },
      ]
    : [
        { tipoDte: 33, folio: '8842', rutContraparte: '96543210-0', razonSocial: 'Importadora del Pacífico', fechaEmision: `${periodo}-05`, montoNeto: 463200, montoIva: 88008, montoTotal: 551208 },
        { tipoDte: 34, folio: '330', rutContraparte: '78001122-3', razonSocial: 'Arriendo Oficinas Centro Ltda.', fechaEmision: `${periodo}-01`, montoNeto: 450000, montoIva: 0, montoTotal: 450000 },
      ];
  return { rut, periodo, tipo, registros: base };
}

function demoHonorarios(rut, periodo) {
  return {
    rut,
    periodo,
    registros: [
      { folio: '55', rutEmisor: '11222333-4', razonSocial: 'Juan Pérez Soto (asesoría contable)', fechaEmision: `${periodo}-10`, montoBruto: 500000, retencion: 72500, montoLiquido: 427500 },
    ],
  };
}

async function callBaseApi(pathname, params) {
  const base = process.env.BASEAPI_BASE_URL || 'https://api.baseapi.cl';
  const key = process.env.BASEAPI_KEY;
  if (!key) {
    const err = new Error('Falta configurar BASEAPI_KEY (o activar SII_DEMO_MODE=true) para consultar al SII.');
    err.code = 'BASEAPI_KEY_MISSING';
    throw err;
  }
  const url = new URL(pathname, base);
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  const res = await fetch(url, { headers: { Authorization: `Bearer ${key}` } });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(json.message || `BaseAPI respondió ${res.status}`);
    err.code = 'BASEAPI_ERROR';
    err.status = res.status;
    throw err;
  }
  return json;
}

// Mapea una fila del RCV (BaseAPI) a nuestro formato interno de documents.
// Ajustar aquí si el mapeo real difiere una vez se tenga una respuesta real.
function mapRcvRow(row, origen) {
  return {
    origen, // 'compra' | 'venta'
    tipo_doc: row.tipoDte != null ? String(row.tipoDte) : row.tipo_dte || null,
    folio: row.folio != null ? String(row.folio) : null,
    rut_contraparte: row.rutContraparte || row.rut_proveedor || row.rut_cliente || null,
    razon_social_contraparte: row.razonSocial || row.razon_social || null,
    fecha: row.fechaEmision || row.fecha_emision || null,
    monto_neto: Number(row.montoNeto ?? row.monto_neto ?? 0),
    monto_iva: Number(row.montoIva ?? row.monto_iva ?? 0),
    monto_total: Number(row.montoTotal ?? row.monto_total ?? 0),
  };
}

function mapHonorariosRow(row) {
  return {
    origen: 'honorario',
    tipo_doc: 'BHE',
    folio: row.folio != null ? String(row.folio) : null,
    rut_contraparte: row.rutEmisor || row.rut_emisor || null,
    razon_social_contraparte: row.razonSocial || row.razon_social || null,
    fecha: row.fechaEmision || row.fecha_emision || null,
    monto_neto: Number(row.montoLiquido ?? row.monto_liquido ?? 0),
    monto_iva: 0,
    monto_total: Number(row.montoBruto ?? row.monto_bruto ?? 0),
  };
}

/**
 * Consulta RCV (compras o ventas) para un RUT/periodo dado.
 * periodo en formato 'YYYY-MM'.
 */
async function consultarRcv({ rut, periodo, tipo }) {
  if (isDemoMode()) {
    const data = demoRcv(rut, periodo, tipo);
    return data.registros.map((r) => mapRcvRow(r, tipo));
  }
  const data = await callBaseApi('/sii/rcv', { rut, periodo, tipo });
  logRawResponse(`rcv-${tipo}`, data);
  const registros = data.registros || data.data || [];
  return registros.map((r) => mapRcvRow(r, tipo));
}

/**
 * Consulta Boletas de Honorarios Electrónicas para un RUT/periodo dado.
 */
async function consultarHonorarios({ rut, periodo }) {
  if (isDemoMode()) {
    const data = demoHonorarios(rut, periodo);
    return data.registros.map(mapHonorariosRow);
  }
  const data = await callBaseApi('/sii/boletas-honorarios', { rut, periodo });
  logRawResponse('honorarios', data);
  const registros = data.registros || data.data || [];
  return registros.map(mapHonorariosRow);
}

module.exports = { consultarRcv, consultarHonorarios, isDemoMode };
