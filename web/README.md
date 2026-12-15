# ERP Tributa Gestión — Frontend React (en migración)

Este frontend nuevo (React + Vite + Tailwind v4, estética dark/cyber-enterprise)
convive con la app clásica (`../public/index.html`) mientras se migra módulo
por módulo. El backend (Express + Postgres en la raíz del repo) **no cambió**:
ambos frontends le hablan a la misma API.

## Fases

- ✅ Fase 0: auditoría del proyecto existente.
- ✅ Fase 1: esquema de base de datos núcleo (sucursales, RBAC, auditoría,
  parámetros fiscales) — ver `../../fase0-fase1-auditoria-schema.md` (no
  aplicado todavía a la base real: falta confirmación antes de correrlo).
- ✅ Fase 2 (este entregable): Shell (sidebar colapsable, topbar con Ctrl+K,
  selector de empresa) + Dashboard General ("Torre de Control") con KPIs y
  gráficos reales (lo que no existe todavía en el backend, como Ventas o
  flujo de caja proyectado, se marca honestamente como "módulo pendiente",
  nunca se inventa un número).
- ⏳ Fases 3-7: dashards + submódulos de Core, Inventario, Compras, Ventas y
  Contabilidad — pendientes, uno por uno.

## Cómo correrlo en desarrollo

Necesitas el backend corriendo (puerto 3000, instrucciones en el README de
la raíz: `npm install && npm run seed && npm start`), y en paralelo:

```
cd web
npm install
npm run dev
```

Abre `http://localhost:5173`. Vite reenvía `/api/*` al backend en el puerto
3000 (ver `vite.config.js`) — la sesión (cookie) funciona igual que en la
app clásica.

## Build de producción

```
npm run build
```

Genera `../public-react/` (HTML+JS+CSS estáticos). **Todavía no está
conectado al despliegue de Railway** — hoy Express sigue sirviendo
`../public/` en producción. Conectar `public-react/` como lo que sirve la
raíz (y mover la app clásica a una ruta tipo `/legacy`) es una decisión a
tomar cuando folosas, Fase 3 en adelante, estén listas y no antes —
mientras tanto, mantener ambas rutas evita perder funcionalidad operativa.
