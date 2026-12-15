// Validación del Rol Único Tributario (RUT) chileno: módulo 11 sobre el
// cuerpo del RUT, comparado contra el dígito verificador (DV).
// Usado por los módulos que piden RUT (Clientes, Proveedores, Remuneraciones,
// Empresas) para no aceptar un DV que no corresponde al cuerpo.

function limpiarRut(rut) {
  return String(rut || '').replace(/[^0-9kK]/g, '').toUpperCase();
}

function calcularDv(cuerpo) {
  let suma = 0;
  let multiplicador = 2;
  for (let i = cuerpo.length - 1; i >= 0; i--) {
    suma += Number(cuerpo[i]) * multiplicador;
    multiplicador = multiplicador === 7 ? 2 : multiplicador + 1;
  }
  const resto = 11 - (suma % 11);
  if (resto === 11) return '0';
  if (resto === 10) return 'K';
  return String(resto);
}

function esRutValido(rut) {
  const limpio = limpiarRut(rut);
  if (limpio.length < 2) return false;
  const cuerpo = limpio.slice(0, -1);
  const dv = limpio.slice(-1);
  if (!/^\d+$/.test(cuerpo)) return false;
  return calcularDv(cuerpo) === dv;
}

module.exports = { esRutValido, limpiarRut, calcularDv };
