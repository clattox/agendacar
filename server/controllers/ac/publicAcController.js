// controllers/ac/publicAcController.js — AgendaCancha (rutas públicas sin auth)
const { PrismaClient } = require('@prisma/client')
const prisma = new PrismaClient()

// GET /api/ac/public/:slug
const getTenant = async (req, res) => {
  try {
    const tenant = await prisma.tenantAc.findUnique({
      where: { slug: req.params.slug },
      select: { id: true, nombre: true, slug: true, activo: true }
    })
    if (!tenant) return res.status(404).json({ error: 'Complejo no encontrado' })
    if (!tenant.activo) return res.status(403).json({ error: 'Complejo no disponible' })
    res.json(tenant)
  } catch (err) {
    console.error('[AC public/getTenant]', err)
    res.status(500).json({ error: 'Error interno' })
  }
}

// GET /api/ac/public/:slug/canchas
const getCanchasPublic = async (req, res) => {
  try {
    const tenant = await prisma.tenantAc.findUnique({ where: { slug: req.params.slug } })
    if (!tenant || !tenant.activo) return res.status(404).json({ error: 'Complejo no encontrado' })

    const canchas = await prisma.canchaAc.findMany({
      where: { tenantId: tenant.id, activa: true },
      select: { id: true, nombre: true, deporte: true },
      orderBy: { nombre: 'asc' }
    })
    res.json(canchas)
  } catch (err) {
    console.error('[AC public/getCanchas]', err)
    res.status(500).json({ error: 'Error interno' })
  }
}

// GET /api/ac/public/:slug/disponibilidad?fecha=YYYY-MM-DD&canchaId=N
const getDisponibilidad = async (req, res) => {
  try {
    const { slug } = req.params
    const { fecha, canchaId } = req.query

    if (!fecha || !canchaId) return res.status(400).json({ error: 'fecha y canchaId requeridos' })

    const tenant = await prisma.tenantAc.findUnique({ where: { slug } })
    if (!tenant || !tenant.activo) return res.status(404).json({ error: 'Complejo no encontrado' })

    // Verificar que la cancha pertenece al tenant
    const cancha = await prisma.canchaAc.findFirst({
      where: { id: parseInt(canchaId), tenantId: tenant.id, activa: true }
    })
    if (!cancha) return res.status(404).json({ error: 'Cancha no encontrada' })

    // Día de semana de la fecha (0=Dom, 6=Sáb)
    const fechaDate = new Date(fecha)
    const diaSemana = fechaDate.getUTCDay()

    // Horario del tenant para ese día
    const horario = await prisma.horarioAc.findFirst({
      where: { tenantId: tenant.id, diaSemana, activo: true }
    })
    if (!horario) return res.json([]) // Sin horario ese día → sin slots

    // Reservas existentes en esa fecha para esa cancha
    const inicioDia = new Date(fecha)
    inicioDia.setUTCHours(0, 0, 0, 0)
    const finDia = new Date(fecha)
    finDia.setUTCHours(23, 59, 59, 999)

    const reservas = await prisma.reservaAc.findMany({
      where: {
        tenantId: tenant.id,
        canchaId: parseInt(canchaId),
        fecha: { gte: inicioDia, lte: finDia },
        estado: { not: 'cancelada' }
      },
      select: { horaInicio: true }
    })

    // Verificar bloqueos del día para esta cancha (o para todo el complejo)
    const bloqueos = await prisma.bloqueoAc.findMany({
      where: {
        tenantId: tenant.id,
        fecha: { gte: inicioDia, lte: finDia },
        OR: [{ canchaId: parseInt(canchaId) }, { canchaId: null }]
      }
    })

    // Generar slots de 1 hora
    const [hIni] = horario.horaInicio.split(':').map(Number)
    const [hFin] = horario.horaFin.split(':').map(Number)
    const slots = []

    for (let h = hIni; h < hFin; h++) {
      const horaInicio = `${String(h).padStart(2, '0')}:00`
      const horaFin = `${String(h + 1).padStart(2, '0')}:00`

      const ocupadoPorReserva = reservas.some(r => r.horaInicio === horaInicio)

      // Bloqueo que cubre este slot
      const bloqueado = bloqueos.some(b => {
        if (!b.horaInicio) return true // bloqueo de día completo
        const bIni = parseInt(b.horaInicio.split(':')[0])
        const bFin = parseInt(b.horaFin.split(':')[0])
        return h >= bIni && h < bFin
      })

      slots.push({ horaInicio, horaFin, disponible: !ocupadoPorReserva && !bloqueado })
    }

    res.json(slots)
  } catch (err) {
    console.error('[AC public/disponibilidad]', err)
    res.status(500).json({ error: 'Error interno' })
  }
}

// POST /api/ac/public/:slug/reservar
const createReservaPublic = async (req, res) => {
  try {
    const { slug } = req.params
    const { nombre, telefono, email, fecha, horaInicio, canchaId, notas } = req.body

    if (!nombre || !telefono || !fecha || !horaInicio || !canchaId) {
      return res.status(400).json({ error: 'Faltan campos requeridos' })
    }

    const tenant = await prisma.tenantAc.findUnique({ where: { slug } })
    if (!tenant || !tenant.activo) return res.status(404).json({ error: 'Complejo no encontrado' })

    const cancha = await prisma.canchaAc.findFirst({
      where: { id: parseInt(canchaId), tenantId: tenant.id, activa: true }
    })
    if (!cancha) return res.status(404).json({ error: 'Cancha no encontrada' })

    // Hora de fin = hora inicio + 1h
    const hIni = parseInt(horaInicio.split(':')[0])
    const horaFin = `${String(hIni + 1).padStart(2, '0')}:00`

    // Verificar conflicto
    const fechaDate = new Date(fecha)
    fechaDate.setUTCHours(0, 0, 0, 0)
    const finDia = new Date(fecha)
    finDia.setUTCHours(23, 59, 59, 999)

    const conflicto = await prisma.reservaAc.findFirst({
      where: {
        tenantId: tenant.id,
        canchaId: parseInt(canchaId),
        fecha: { gte: fechaDate, lte: finDia },
        horaInicio,
        estado: { not: 'cancelada' }
      }
    })
    if (conflicto) return res.status(409).json({ error: 'Ese horario ya está reservado' })

    const reserva = await prisma.reservaAc.create({
      data: {
        nombre,
        telefono,
        email: email || null,
        fecha: fechaDate,
        horaInicio,
        horaFin,
        notas: notas || null,
        canchaId: parseInt(canchaId),
        tenantId: tenant.id
      },
      include: { cancha: { select: { nombre: true } } }
    })

    res.status(201).json(reserva)
  } catch (err) {
    console.error('[AC public/reservar]', err)
    res.status(500).json({ error: 'Error interno' })
  }
}

module.exports = { getTenant, getCanchasPublic, getDisponibilidad, createReservaPublic }
