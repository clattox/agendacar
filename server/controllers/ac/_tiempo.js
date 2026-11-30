// controllers/ac/_tiempo.js — AgendaCancha: utilidades de horas/bloques (compartidas)
const HORA_RE = /^([01]\d|2[0-3]):[0-5]\d$/

const toMin = (hhmm) => {
  const [h, m] = String(hhmm).split(':').map(Number)
  return h * 60 + (m || 0)
}
const toHHMM = (min) =>
  `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`

// Duración de bloque válida: entero, entre 30 y 240 min, múltiplo de 15
const duracionValida = (n) => Number.isInteger(n) && n >= 30 && n <= 240 && n % 15 === 0

const solapa = (aIni, aFin, bIni, bFin) => aIni < bFin && aFin > bIni

// Límites UTC del día de una fecha 'YYYY-MM-DD'
const rangoDia = (fecha) => {
  const inicio = new Date(fecha)
  inicio.setUTCHours(0, 0, 0, 0)
  const fin = new Date(fecha)
  fin.setUTCHours(23, 59, 59, 999)
  return { inicio, fin }
}

// ¿El bloque [iniMin, finMin) de una cancha choca con una reserva activa o un bloqueo?
// Devuelve 'reserva' | 'bloqueo' | null. Siempre filtra por tenantId.
async function conflictoEnBloque (prisma, { tenantId, canchaId, fecha, iniMin, finMin }) {
  const { inicio, fin } = rangoDia(fecha)

  const reservas = await prisma.reservaAc.findMany({
    where: { tenantId, canchaId, fecha: { gte: inicio, lte: fin }, estado: { not: 'cancelada' } },
    select: { horaInicio: true, horaFin: true }
  })
  if (reservas.some(r => solapa(iniMin, finMin, toMin(r.horaInicio), toMin(r.horaFin)))) return 'reserva'

  const bloqueos = await prisma.bloqueoAc.findMany({
    where: { tenantId, fecha: { gte: inicio, lte: fin }, OR: [{ canchaId }, { canchaId: null }] }
  })
  const bloqueado = bloqueos.some(b =>
    !b.horaInicio || solapa(iniMin, finMin, toMin(b.horaInicio), toMin(b.horaFin || '24:00'))
  )
  return bloqueado ? 'bloqueo' : null
}

module.exports = { HORA_RE, toMin, toHHMM, duracionValida, solapa, rangoDia, conflictoEnBloque }
