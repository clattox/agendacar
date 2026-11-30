// controllers/ac/reservasAcController.js — AgendaCancha
const { PrismaClient } = require('@prisma/client')
const prisma = new PrismaClient()

const getReservas = async (req, res) => {
  try {
    const { fecha } = req.query
    const tenantId = req.usuario.tenantId

    const where = { tenantId }
    if (fecha) {
      const dia = new Date(fecha)
      dia.setUTCHours(0, 0, 0, 0)
      const siguiente = new Date(dia)
      siguiente.setUTCDate(siguiente.getUTCDate() + 1)
      where.fecha = { gte: dia, lt: siguiente }
    }

    const reservas = await prisma.reservaAc.findMany({
      where,
      include: { cancha: { select: { id: true, nombre: true, deporte: true } } },
      orderBy: [{ fecha: 'desc' }, { horaInicio: 'asc' }]
    })
    res.json(reservas)
  } catch (err) {
    console.error('[AC reservas/get]', err)
    res.status(500).json({ error: 'Error interno' })
  }
}

const updateEstado = async (req, res) => {
  try {
    const { id } = req.params
    const { estado } = req.body
    const estados = ['confirmada', 'completada', 'cancelada']
    if (!estados.includes(estado)) return res.status(400).json({ error: 'Estado inválido' })

    const reserva = await prisma.reservaAc.findFirst({
      where: { id: parseInt(id), tenantId: req.usuario.tenantId }
    })
    if (!reserva) return res.status(404).json({ error: 'Reserva no encontrada' })

    const updated = await prisma.reservaAc.update({
      where: { id: parseInt(id) },
      data: { estado }
    })
    res.json(updated)
  } catch (err) {
    console.error('[AC reservas/updateEstado]', err)
    res.status(500).json({ error: 'Error interno' })
  }
}

// POST /api/ac/reservas — reserva manual desde el panel admin (bloque de 1 hora)
// Mismas reglas que la reserva pública: la cancha debe ser del tenant del token,
// no puede haber otra reserva activa en ese bloque ni un bloqueo que lo cubra.
const createReserva = async (req, res) => {
  try {
    const tenantId = req.usuario.tenantId
    const { nombre, telefono, email, fecha, horaInicio, canchaId, notas } = req.body

    if (!nombre || !telefono || !fecha || !horaInicio || !canchaId) {
      return res.status(400).json({ error: 'Faltan campos requeridos' })
    }
    if (!/^([01]\d|2[0-3]):00$/.test(horaInicio)) {
      return res.status(400).json({ error: 'Horario inválido (se espera HH:00)' })
    }
    const dia = new Date(fecha)
    if (Number.isNaN(dia.getTime())) {
      return res.status(400).json({ error: 'Fecha inválida' })
    }

    // La cancha debe pertenecer al tenant del usuario y estar activa
    const cancha = await prisma.canchaAc.findFirst({
      where: { id: parseInt(canchaId), tenantId, activa: true }
    })
    if (!cancha) return res.status(404).json({ error: 'Cancha no encontrada' })

    const hIni = parseInt(horaInicio.split(':')[0], 10)
    const horaFin = `${String(hIni + 1).padStart(2, '0')}:00`

    const inicioDia = new Date(fecha)
    inicioDia.setUTCHours(0, 0, 0, 0)
    const finDia = new Date(fecha)
    finDia.setUTCHours(23, 59, 59, 999)

    const conflicto = await prisma.reservaAc.findFirst({
      where: {
        tenantId,
        canchaId: cancha.id,
        fecha: { gte: inicioDia, lte: finDia },
        horaInicio,
        estado: { not: 'cancelada' }
      }
    })
    if (conflicto) return res.status(409).json({ error: 'Ese horario ya está reservado' })

    const bloqueos = await prisma.bloqueoAc.findMany({
      where: {
        tenantId,
        fecha: { gte: inicioDia, lte: finDia },
        OR: [{ canchaId: cancha.id }, { canchaId: null }]
      }
    })
    const bloqueado = bloqueos.some(b => {
      if (!b.horaInicio) return true // bloqueo de día completo
      const bIni = parseInt(b.horaInicio.split(':')[0], 10)
      const bFin = parseInt(b.horaFin.split(':')[0], 10)
      return hIni >= bIni && hIni < bFin
    })
    if (bloqueado) return res.status(409).json({ error: 'Ese horario está bloqueado' })

    const reserva = await prisma.reservaAc.create({
      data: {
        nombre: String(nombre).trim(),
        telefono: String(telefono).trim(),
        email: email || null,
        fecha: inicioDia,
        horaInicio,
        horaFin,
        notas: notas ? String(notas).trim() : null,
        canchaId: cancha.id,
        tenantId
      },
      include: { cancha: { select: { id: true, nombre: true, deporte: true } } }
    })

    res.status(201).json(reserva)
  } catch (err) {
    console.error('[AC reservas/create]', err)
    res.status(500).json({ error: 'Error interno' })
  }
}

module.exports = { getReservas, createReserva, updateEstado }
