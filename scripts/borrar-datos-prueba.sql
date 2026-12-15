-- Borra los datos de prueba que quedaron de las pruebas del ERP.
-- Es seguro ejecutarlo más de una vez (todo es "borra si existe").
-- Córrelo contra la base de datos de Railway: en el dashboard de Railway,
-- entra al servicio Postgres > pestaña "Data" > "Query", pega este script
-- completo y ejecútalo. También puedes correrlo con psql si tienes la
-- DATABASE_URL de Railway a mano:
--   psql "$DATABASE_URL" -f scripts/borrar-datos-prueba.sql

BEGIN;

-- Contabilidad: la empresa de prueba y, por CASCADE, sus documentos y
-- asientos (journal_entries/journal_lines tienen ON DELETE CASCADE sobre
-- empresa_id).
DELETE FROM contabilidad.empresas WHERE rut = '76.000.000-0' OR rut = '76000000-0';

-- Abastecimiento: productos de prueba (y por CASCADE sus recetas, líneas de
-- factura/orden y movimientos de kardex que los referencian), factura 9001 y
-- orden OP-PRUEBA-01.
DELETE FROM abastecimiento.purchase_invoices WHERE folio = '9001';
DELETE FROM abastecimiento.production_orders WHERE numero_orden = 'OP-PRUEBA-01';
DELETE FROM abastecimiento.stock_movements WHERE product_id IN (
  SELECT id FROM abastecimiento.products WHERE codigo IN ('PRU-001','PRU-002','PRU-100')
);
DELETE FROM abastecimiento.products WHERE codigo IN ('PRU-001','PRU-002','PRU-100');

-- Clientes de prueba.
DELETE FROM clientes.clientes WHERE rut IN ('11.111.111-1','11111111-1','12.345.678-0','12345678-0');

-- Proveedor de prueba.
DELETE FROM proveedores.proveedores WHERE rut IN ('77.777.777-7','77777777-7');

-- Tesorería: cuenta de prueba y sus movimientos (ON DELETE CASCADE).
DELETE FROM tesoreria.cuentas WHERE nombre = 'PRUEBA Cuenta corriente';

-- Remuneraciones: empleado de prueba y su liquidación (ON DELETE CASCADE).
DELETE FROM remuneraciones.empleados WHERE rut IN ('22.222.222-2','22222222-2');

COMMIT;
