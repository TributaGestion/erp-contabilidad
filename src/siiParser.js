// Parser de los CSV que se descargan manualmente desde el sitio del SII
// (Registro de Compras y Ventas - RCV, y Boletas de Honorarios Electrónicas -
// BHE). Se mantiene como alternativa a la consulta directa vía siiProvider.js
// (útil si BaseAPI no tiene el documento, o si el usuario prefiere no
// guardar su Clave Tributaria en el sistema para alguna empresa puntual).
//
// Formatos esperados (columnas estándar públicas del SII; los nombres exactos
// de encabezado pueden variar levemente entre "Compra" / "Venta" / "Honorarios"
// — por eso se matchea de forma flexible, normalizando a minúsculas sin tildes).

const { parse } = require('csv-parse/sync');

function normalizeHeader(h) {
  return String(h || '')
    .trim()
    .toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ');
}

function pick(row, candidates) {
  for (const c of candidates) {
    if (row[c] !== undefined && row[c] !== '') return row[c];
  }
  return null;
}

function toNumber(v) {
  if (v == null || v === '') return 0;
  const n = Number(String(v).replace(/\./g, '').replace(',', '.').replace(/[^0-9.-]/g, ''));
  return Number.isFinite(n) ? n : 0;
}

// El SII exporta fechas como DD-MM-YYYY o DD/MM/YYYY (no ISO) — Postgres las
// rechaza tal cual ("date/time field value out of range"). Normalizamos a
// YYYY-MM-DD; si ya viene en ISO, o no matchea nada conocido, se deja pasar
// tal cual (Postgres la validará y, si es inválida, el insert fallará con un
// mensaje claro en vez de guardar una fecha silenciosamente incorrecta).
function toIsoDate(v) {
  if (!v) return null;
  const s = String(v).trim();
  const dmY = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmY) {
    const [, d, m, y] = dmY;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  const isoLike = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoLike) {
    const [, y, m, d] = isoLike;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  return s;
}

function parseCsvBuffer(buffer) {
  const text = buffer.toString('utf8').replace(/^﻿/, ''); // quita BOM si viene de Excel
  const records = parse(text, {
    columns: (headerRow) => headerRow.map(normalizeHeader),
    skip_empty_lines: true,
    trim: true,
    delimiter: text.includes(';') && !text.includes(',') ? ';' : [',', ';'],
    relax_column_count: true,
  });
  return records;
}

/**
 * Parsea un CSV de RCV (Registro de Compras y Ventas) del SII.
 * @param {Buffer} buffer
 * @param {'compra'|'venta'} origen
 */
function parseRcvCsv(buffer, origen) {
  const rows = parseCsvBuffer(buffer);
  return rows.map((row) => ({
    origen,
    tipo_doc: pick(row, ['tipo doc', 'tipo dte', 'tipo documento']),
    folio: pick(row, ['folio']),
    rut_contraparte: pick(row, ['rut proveedor', 'rut cliente', 'rut contraparte', 'rut']),
    razon_social_contraparte: pick(row, ['razon social', 'razon social proveedor', 'razon social cliente']),
    fecha: toIsoDate(pick(row, ['fecha docto', 'fecha emision', 'fecha'])),
    monto_neto: toNumber(pick(row, ['monto neto', 'monto exento']) || 0) + (origen ? toNumber(pick(row, ['monto neto'])) : 0),
    monto_iva: toNumber(pick(row, ['monto iva', 'iva recuperable'])),
    monto_total: toNumber(pick(row, ['monto total'])),
  })).filter((r) => r.folio || r.rut_contraparte);
}

/**
 * Parsea un CSV de Boletas de Honorarios Electrónicas (BHE) del SII.
 */
function parseHonorariosCsv(buffer) {
  const rows = parseCsvBuffer(buffer);
  return rows.map((row) => {
    const bruto = toNumber(pick(row, ['monto bruto', 'honorario bruto']));
    const retencion = toNumber(pick(row, ['retencion', 'monto retencion', 'retencion boleta']));
    return {
      origen: 'honorario',
      tipo_doc: 'BHE',
      folio: pick(row, ['folio', 'nro boleta', 'numero boleta']),
      rut_contraparte: pick(row, ['rut emisor', 'rut prestador', 'rut']),
      razon_social_contraparte: pick(row, ['nombre', 'razon social', 'nombre emisor']),
      fecha: toIsoDate(pick(row, ['fecha emision', 'fecha'])),
      monto_neto: bruto - retencion,
      monto_iva: 0,
      monto_total: bruto,
    };
  }).filter((r) => r.folio || r.rut_contraparte);
}

module.exports = { parseRcvCsv, parseHonorariosCsv };
