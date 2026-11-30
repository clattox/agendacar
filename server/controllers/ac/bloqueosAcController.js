// controllers/ac/bloqueosAcController.js — AgendaCancha
// Bloqueos: día completo o tramo horario, de una cancha o de todo el complejo (canchaId null).
const { PrismaClient } = require('@prisma/client')
const prisma = new PrismaClient()
const { toMin, rangoDia, solapa } = require('./_tiempo')

const FECHA_RE = /^\d{4}-\d{2}-\d{2}$/
const HORA_BLOQ_RE = /^(([01]\d|2[0-3]):[0-5]\d|24:00)$/
const MAX_DIAS = 62

const include = { cancha: { select: { id: true, nombre: true } } }

// GET /api/ac/bloqueos?desde=YYYY-MM-DD&hasta=YYYY-MM-DD  (sin parámetros: todos)
const getBloqueos = async (req, res) => {
  try {
    const { desde, hasta } = req.query
    const where = { tenantId: req.usuario.tenantId }
    if (desde || hasta) {
      where.fecha = {}
      if (desde) where.fecha.gte = rangoDia(desde).inicio
      if (hasta) where.fecha.lte = rangoDia(hasta).fin
    }
    const bloqueos = await prisma.bloqueoAc.findMany({
      where,
      include,
      orderBy: [{ fecha: 'asc' }, { horaInicio: 'asc' }]
    })
    res.json(bloqueos)
  } catch (err) {
    console.error('[AC bloqueos/get]', err)
    res.status(500).json({ error: 'Error interno' })
  }
}

// POST /api/ac/bloqueos
// { fecha, fechaHasta?, horaInicio?, horaFin?, motivo?, canchaId? }
// Sin horas = día completo. Con fechaHasta crea un bloqueo por cada día del rango (máx. 62).
// No cancela reservas existentes: devuelve cuántas quedaron afectadas para que el admin decida.
const createBloqueo = async (req, res) => {
  try {
    const tenantId = req.usuario.tenantId
    const { fecha, fechaHasta, horaInicio, horaFin, motivo, canchaId } = req.body

    if (!fecha || !FECHA_RE.test(String(fecha)) || Number.isNaN(new Date(fecha).getTime())) {
      return res.status(400).json({ error: 'Fecha inválida' })
    }
    const hasta = fechaHasta || fecha
    if (!FECHA_RE.test(String(hasta)) || Number.isNaN(new Date(hasta).getTime())) {
      return res.status(400).json({ error: 'Fecha final inválida' })
    }
    const dias = Math.round((rangoDia(hasta).inicio - rangoDia(fecha).inicio) / 86400000) + 1
    if (dias < 1) return res.status(400).json({ error: 'La fecha final no puede ser anterior a la inicial' })
    if (dias > MAX_DIAS) return res.status(400).json({ error: `Máximo ${MAX_DIAS} días por bloqueo` })

    const conHoras = !!(horaInicio || horaFin)
    if (conHoras) {
      if (!HORA_BLOQ_RE.test(String(horaInicio)) || !HORA_BLOQ_RE.test(String(horaFin)) || toMin(horaFin) <= toMin(horaInicio)) {
        return res.status(400).json({ error: 'Horas inválidas: el término debe ser posterior al inicio' })
      }
    }

    let cId = null
    if (canchaId !== undefined && canchaId !== null && canchaId !== '') {
      const cancha = await prisma.canchaAc.findFirst({ where: { id: parseInt(canchaId), tenantId } })
      if (!cancha) return res.status(404).json({ error: 'Cancha no encontrada' })
      cId = cancha.id
    }

    const fechas = Array.from({ length: dias }, (_, i) => {
      const d = rangoDia(fecha).inicio
      d.setUTCDate(d.getUTCDate() + i)
      return d
    })

    const creados = await prisma.$transaction(
      fechas.map(f => prisma.bloqueoAc.create({
        data: {
          fecha: f,
          horaInicio: conHoras ? horaInicio : null,
          horaFin: conHoras ? horaFin : null,
          motivo: motivo ? String(motivo).trim() : null,
          canchaId: cId,
          tenantId
        },
        include
      }))
    )

    // Reservas activas que quedan dentro del bloqueo (solo informativo)
    const reservas = await prisma.reservaAc.findMany({
      where: {
        tenantId,
        estado: { not: 'cancelada' },
        fecha: { gte: fechas[0], lte: rangoDia(hasta).fin },
        ...(cId ? { canchaId: cId } : {})
      },
      select: { horaInicio: true, horaFin: true }
    })
    const reservasAfectadas = reservas.filter(r =>
      !conHoras || solapa(toMin(horaInicio), toMin(horaFin), toMin(r.horaInicio), toMin(r.horaFin))
    ).length

    res.status(201).json({ bloqueos: creados, reservasAfectadas })
  } catch (err) {
    console.error('[AC bloqueos/create]', err)
    res.status(500).json({ error: 'Error interno' })
  }
}

// DELETE /api/ac/bloqueos/:id
const deleteBloqueo = async (req, res) => {
  try {
    const id = parseInt(req.params.id)
    const bloqueo = await prisma.bloqueoAc.findFirst({ where: { id, tenantId: req.usuario.tenantId } })
    if (!bloqueo) return res.status(404).json({ error: 'Bloqueo no encontrado' })
    await prisma.bloqueoAc.delete({ where: { id } })
    res.json({ ok: true })
  } catch (err) {
    console.error('[AC bloqueos/delete]', err)
    res.status(500).json({ error: 'Error interno' })
  }
}

module.exports = { getBloqueos, createBloqueo, deleteBloqueo }
