# ERP Tributa Gestión — Módulo Contabilidad

App web real (Node.js + Express + Postgres) para importar los libros de
Compras, Ventas y Honorarios desde el SII (vía API o CSV manual), clasificar
cada documento contra el plan de cuentas, y centralizar generando asientos de
partida doble balanceados. Pensada como el primer módulo del ERP completo
(Contabilidad, Abastecimiento, Clientes, Proveedores, Tesorería,
Remuneraciones) — todos viven en la misma base Postgres, cada uno en su
propio schema (este módulo usa el schema `contabilidad`).

## Correr en local

Necesitas Postgres corriendo (local o Docker) y Node 18+.

```bash
npm install
cp .env.example .env
# edita .env: DATABASE_URL, y deja SII_DEMO_MODE=true para probar sin cuenta real
npm run seed   # crea el plan de cuentas y el usuario admin (desde .env)
npm start      # http://localhost:3000
```

Si no definiste `ADMIN_EMAIL`/`ADMIN_PASSWORD` en `.env` antes del seed, puedes
crear el primer usuario desde la pantalla de login ("Crear usuario
administrador") — ese endpoint se desactiva solo apenas exista un usuario.

## Flujo de uso

1. **Empresas**: crea la empresa (RUT, razón social) y, si vas a consultar al
   SII de verdad (no modo demo), su Clave Tributaria — se guarda cifrada
   (AES-256-GCM) con la llave de `SII_ENCRYPTION_KEY`.
2. **Importar / SII**: consulta directo al SII por periodo (vía BaseAPI) o
   sube un CSV de RCV/Honorarios descargado manualmente.
3. **Documentos**: clasifica cada documento contra una cuenta del plan de
   cuentas (y opcionalmente guarda la regla para que el mismo RUT se
   autoclasifique la próxima vez).
4. **Centralizar**: genera los asientos de partida doble balanceados.
5. **Libro Mayor / Balance**: reportes para revisar que todo cuadre.

## Proveedor SII

Hoy integrado con **BaseAPI** (baseapi.cl). El mapeo de campos de su
respuesta (`src/siiProvider.js`, funciones `mapRcvRow`/`mapHonorariosRow`) es
best-effort — su documentación técnica está detrás de login y no se verificó
aún contra una respuesta real. Cuando tengas tu API key y hagas la primera
consulta real, la respuesta cruda queda guardada en
`data/sii-raw-responses/` para ajustar el mapeo si algún campo no calza.

Si prefieres otro proveedor (SimpleAPI, ApiGateway.cl, ApiPyme), basta con
reescribir `src/siiProvider.js` sin tocar rutas ni frontend.

## Seguridad

- Las sesiones requieren login (bloqueante antes de exponer esto en
  internet) — ver `src/auth.js`.
- La Clave Tributaria de cada empresa se cifra con AES-256-GCM
  (`src/crypto.js`). **`SII_ENCRYPTION_KEY` debe fijarse como variable de
  entorno en producción** (Railway) — si se pierde, no se puede volver a
  descifrar lo ya guardado.
- `.env` nunca se sube al repo (está en `.gitignore`).

## Despliegue en Railway

Ver la sección "Próximos pasos concretos de despliegue" en el documento del
proyecto. En resumen: crear servicio Postgres en Railway, desplegar este repo
como servicio Node, configurar variables de entorno (`DATABASE_URL` lo
entrega Railway automáticamente si enlazas el servicio Postgres;
`SII_ENCRYPTION_KEY`, `SESSION_SECRET`, `SII_DEMO_MODE` o `BASEAPI_KEY` hay
que definirlas a mano), correr `npm run seed` una vez (Railway → service →
"Run command" o desde un shell efímero), y apuntar `erp.tributagestion.cl` al
dominio que genere Railway con un CNAME desde el Zone Editor de cPanel.
