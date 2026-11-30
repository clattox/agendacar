// controllers/ac/_pagos.js — AgendaCancha: validaciones de montos y método de pago (etapa 1, registro manual)
const MONTO_MAX = 10000000 // CLP, tope de sanidad
const METODOS = ['efectivo', 'transferencia', 'otro']

// Entero CLP entre 0 y MONTO_MAX (acepta número o string numérico). Devuelve null si no es válido.
const montoValido = (v) => {
  if (v === '' || v === null || typeof v === 'boolean') return null
  const n = Number(v)
  return Number.isInteger(n) && n >= 0 && n <= MONTO_MAX ? n : null
}

// Tarifa efectiva de una reserva: 0 si es «sin costo»; si no, la propia (> 0) o, a falta de ella, la actual de su cancha.
// Cubre reservas creadas antes de definir la tarifa de la cancha.
const precioEfectivo = (reserva, cancha) =>
  (reserva.sinCosto ? 0 : (reserva.precio > 0 ? reserva.precio : (cancha?.precio || 0)))

module.exports = { MONTO_MAX, METODOS, montoValido, precioEfectivo }
