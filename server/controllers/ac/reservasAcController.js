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

module.exports = { getReservas, updateEstado }
