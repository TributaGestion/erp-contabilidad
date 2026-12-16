// Manejo de errores para TODA la API.
//
// Problema que resuelve: Express 4 no captura las promesas rechazadas de las
// rutas "async". Si una consulta falla (por ejemplo, un dato que viola una
// restricción de la base) y la ruta no tiene try/catch, el error queda como
// "unhandled rejection" y en Node 15+ eso BOTA EL PROCESO COMPLETO: el ERP se
// cae para todos los usuarios hasta que Railway lo reinicia.
//
// 1) instalar(): hace que cualquier ruta async que falle pase su error a
//    next(err) en vez de botar el servidor (mismo enfoque que el paquete
//    express-async-errors, sin agregar una dependencia).
// 2) manejador(): middleware final que traduce los errores de Postgres a
//    respuestas claras (400/404/409) y deja el resto como 500 con el detalle
//    en el log.
// 3) red de seguridad a nivel de proceso: si algo igual se escapa, se registra
//    en el log y el servidor sigue atendiendo.

const Layer = require('express/lib/router/layer');

function instalar() {
  if (Layer.prototype.__asyncErroresInstalado) return;
  const original = Layer.prototype.handle_request;
  Layer.prototype.handle_request = function handleRequestAsync(req, res, next) {
    const fn = this.handle;
    if (fn.length > 3) return original.call(this, req, res, next); // middleware de error (err, req, res, next)
    try {
      const resultado = fn(req, res, next);
      if (resultado && typeof resultado.catch === 'function') resultado.catch(next);
    } catch (err) {
      next(err);
    }
  };
  Layer.prototype.__asyncErroresInstalado = true;

  process.on('unhandledRejection', (err) => {
    console.error('[errores] Promesa rechazada sin manejar (el servidor sigue arriba):', err);
  });
}

// Códigos de error de Postgres más comunes al recibir datos inválidos.
const PG = {
  '23505': [409, 'Ya existe un registro con esos datos.'],
  '23503': [400, 'Hace referencia a un registro que no existe (o que pertenece a otra empresa).'],
  '23502': [400, 'Falta un dato obligatorio.'],
  '23514': [400, 'Algún valor no es válido para este campo.'],
  '22P02': [400, 'Algún valor tiene un formato inválido (por ejemplo, texto donde va un número).'],
  '22007': [400, 'Alguna fecha tiene un formato inválido.'],
  '22008': [400, 'Alguna fecha está fuera de rango.'],
  '22003': [400, 'Algún número está fuera de rango.'],
};

function manejador() {
  // eslint-disable-next-line no-unused-vars
  return (err, req, res, next) => {
    if (res.headersSent) return;
    if (err && err.code && PG[err.code]) {
      const [status, mensaje] = PG[err.code];
      return res.status(status).json({ error: mensaje, detalle: err.detail || err.message });
    }
    const status = err && err.status && err.status >= 400 && err.status < 600 ? err.status : 500;
    if (status >= 500) console.error(`[errores] ${req.method} ${req.originalUrl}:`, err);
    res.status(status).json({ error: status >= 500 ? 'Error interno del servidor.' : err.message });
  };
}

module.exports = { instalar, manejador };
