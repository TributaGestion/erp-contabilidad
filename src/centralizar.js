// Motor de centralización: toma documents ya clasificados (con cuenta_id
// asignado) y genera asientos de partida doble balanceados en journal_entries
// / journal_lines. Reglas por tipo de documento:
//
//  compra:     Debe  cuenta clasificada (gasto/activo) por monto_neto
//              Debe  IVA Crédito Fiscal por monto_iva
//              Haber Proveedores por Pagar por monto_total
//
//  venta:      Debe  Clientes por Cobrar por monto_total
//              Haber cuenta clasificada (ingreso) por monto_neto
//              Haber IVA Débito Fiscal por monto_iva
//
//  honorario:  Debe  cuenta clasificada (gasto, ej. Honorarios) por monto_total (bruto)
//              Haber Retención Honorarios por Pagar (2-130) por (monto_total - monto_neto)
//              Haber Proveedores por Pagar (líquido a pagar al prestador) por monto_neto
//
//              (La boleta de honorarios acá es SIEMPRE una que la empresa
//              RECIBE de un prestador externo: el gasto se reconoce por el
//              bruto, y lo que se retiene queda como un pasivo — una
//              retención que la empresa debe enterar en arcas fiscales —, no
//              como un activo "por recuperar". Esa cuenta de activo sólo
//              aplicaría si la propia empresa emitiera boletas de honorarios,
//              caso que este módulo no contempla todavía.)

const db = require('./db');

async function getAccountIdByCodigo(codigo) {
  const { rows } = await db.query(`SELECT id FROM ${db.SCHEMA}.accounts WHERE codigo = $1`, [codigo]);
  if (!rows[0]) throw new Error(`Cuenta ${codigo} no existe en el plan de cuentas — corre "npm run seed".`);
  return rows[0].id;
}

function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

async function construirLineas(docRow) {
  const ivaCF = await getAccountIdByCodigo('1-130');
  const ivaDF = await getAccountIdByCodigo('2-110');
  const proveedores = await getAccountIdByCodigo('2-100');
  const clientes = await getAccountIdByCodigo('1-120');
  const retHonorariosPorPagar = await getAccountIdByCodigo('2-130');

  const neto = round2(docRow.monto_neto);
  const iva = round2(docRow.monto_iva);
  const total = round2(docRow.monto_total);
  const lines = [];

  if (docRow.origen === 'compra') {
    lines.push({ account_id: docRow.cuenta_id, debe: neto, haber: 0 });
    if (iva > 0) lines.push({ account_id: ivaCF, debe: iva, haber: 0 });
    lines.push({ account_id: proveedores, debe: 0, haber: total });
  } else if (docRow.origen === 'venta') {
    lines.push({ account_id: clientes, debe: total, haber: 0 });
    lines.push({ account_id: docRow.cuenta_id, debe: 0, haber: neto });
    if (iva > 0) lines.push({ account_id: ivaDF, debe: 0, haber: iva });
  } else if (docRow.origen === 'honorario') {
    const retencion = round2(total - neto);
    lines.push({ account_id: docRow.cuenta_id, debe: total, haber: 0 }); // gasto por el bruto
    if (retencion > 0) lines.push({ account_id: retHonorariosPorPagar, debe: 0, haber: retencion }); // pasivo: retención a enterar al Fisco
    if (neto > 0) lines.push({ account_id: proveedores, debe: 0, haber: neto }); // líquido a pagar al prestador
  } else {
    throw new Error(`Origen de documento desconocido: ${docRow.origen}`);
  }

  // Filtra líneas en 0 (ej. IVA 0 en honorarios/exentos) y valida cuadratura.
  const nonZero = lines.filter((l) => l.debe !== 0 || l.haber !== 0);
  const sumDebe = round2(nonZero.reduce((a, l) => a + l.debe, 0));
  const sumHaber = round2(nonZero.reduce((a, l) => a + l.haber, 0));
  if (Math.abs(sumDebe - sumHaber) > 0.01) {
    throw new Error(`Asiento no cuadra para documento ${docRow.id} (folio ${docRow.folio}): debe=${sumDebe} haber=${sumHaber}`);
  }
  return nonZero;
}

/**
 * Centraliza todos los documents clasificados y pendientes de una empresa
 * (opcionalmente filtrado por periodo). Devuelve un resumen.
 */
async function centralizarEmpresa(empresaId, periodo) {
  const params = [empresaId];
  let periodoFilter = '';
  if (periodo) {
    params.push(periodo);
    periodoFilter = ` AND periodo = $${params.length}`;
  }
  const { rows: docs } = await db.query(
    `SELECT * FROM ${db.SCHEMA}.documents
     WHERE empresa_id = $1 AND estado = 'clasificado'${periodoFilter}
     ORDER BY fecha ASC, id ASC`,
    params
  );

  if (docs.length === 0) {
    return { asientos_creados: 0, documentos: 0, detalle: [] };
  }

  const client = await db.pool.connect();
  const detalle = [];
  try {
    await client.query('BEGIN');
    for (const doc of docs) {
      if (!doc.cuenta_id) {
        throw new Error(`Documento ${doc.id} (folio ${doc.folio}) no tiene cuenta asignada.`);
      }
      const lines = await construirLineas(doc);
      const glosa = `${doc.origen.toUpperCase()} ${doc.tipo_doc || ''} folio ${doc.folio || 's/f'} — ${doc.razon_social_contraparte || doc.rut_contraparte || ''}`.trim();
      const { rows: entryRows } = await client.query(
        `INSERT INTO ${db.SCHEMA}.journal_entries (empresa_id, fecha, glosa, periodo)
         VALUES ($1,$2,$3,$4) RETURNING id`,
        [empresaId, doc.fecha, glosa, doc.periodo]
      );
      const entryId = entryRows[0].id;
      for (const line of lines) {
        await client.query(
          `INSERT INTO ${db.SCHEMA}.journal_lines (journal_entry_id, account_id, debe, haber, document_id)
           VALUES ($1,$2,$3,$4,$5)`,
          [entryId, line.account_id, line.debe, line.haber, doc.id]
        );
      }
      await client.query(`UPDATE ${db.SCHEMA}.documents SET estado = 'centralizado' WHERE id = $1`, [doc.id]);
      detalle.push({ documento_id: doc.id, folio: doc.folio, journal_entry_id: entryId });
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  return { asientos_creados: detalle.length, documentos: docs.length, detalle };
}

module.exports = { centralizarEmpresa, construirLineas };
