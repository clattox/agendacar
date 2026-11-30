// controllers/ac/publicAcController.js — AgendaCancha (rutas públicas sin auth)
const { PrismaClient } = require('@prisma/client')
const prisma = new PrismaClient()
const { HORA_RE, toMin, toHHMM, conflictoEnBloque, rangoDia } = require('./_tiempo')
const { notificarReserva } = require('./_email')

// GET /api/ac/public/:slug
const getTenant = async (req, res) => {
  try {
    const tenant = await prisma.tenantAc.findUnique({
      where: { slug: req.params.slug },
      select: { id: true, nombre: true, slug: true, activo: true, whatsapp: true, logo: true, direccion: true, datosPago: true }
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
      select: { id: true, nombre: true, deporte: true, duracionMin: true, precio: true },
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
    const { inicio: inicioDia, fin: finDia } = rangoDia(fecha)

    const reservas = await prisma.reservaAc.findMany({
      where: {
        tenantId: tenant.id,
        canchaId: parseInt(canchaId),
        fecha: { gte: inicioDia, lte: finDia },
        estado: { not: 'cancelada' }
      },
      select: { horaInicio: true, horaFin: true }
    })

    // Verificar bloqueos del día para esta cancha (o para todo el complejo)
    const bloqueos = await prisma.bloqueoAc.findMany({
      where: {
        tenantId: tenant.id,
        fecha: { gte: inicioDia, lte: finDia },
        OR: [{ canchaId: parseInt(canchaId) }, { canchaId: null }]
      }
    })

    // Generar slots de la duración de la cancha (ej. 60, 90, 120 min)
    const dur = cancha.duracionMin || 60
    const ini = toMin(horario.horaInicio)
    const fin = toMin(horario.horaFin)
    const slots = []

    for (let t = ini; t + dur <= fin; t += dur) {
      const sIni = t
      const sFin = t + dur

      const ocupadoPorReserva = reservas.some(r => toMin(r.horaInicio) < sFin && toMin(r.horaFin) > sIni)

      // Bloqueo que cubre (o toca) este slot
      const bloqueado = bloqueos.some(b => {
        if (!b.horaInicio) return true // bloqueo de día completo
        return toMin(b.horaInicio) < sFin && toMin(b.horaFin || '24:00') > sIni
      })

      slots.push({ horaInicio: toHHMM(sIni), horaFin: toHHMM(sFin), disponible: !ocupadoPorReserva && !bloqueado })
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

    if (!HORA_RE.test(String(horaInicio))) return res.status(400).json({ error: 'Horario inválido (se espera HH:MM)' })
    const iniMin = toMin(horaInicio)
    const finMin = iniMin + (cancha.duracionMin || 60)
    if (finMin > 24 * 60) return res.status(400).json({ error: 'Horario inválido' })
    const horaFin = toHHMM(finMin)

    // Verificar conflicto con reservas activas y bloqueos
    const fechaDate = rangoDia(fecha).inicio
    const conflicto = await conflictoEnBloque(prisma, { tenantId: tenant.id, canchaId: cancha.id, fecha, iniMin, finMin })
    if (conflicto === 'reserva') return res.status(409).json({ error: 'Ese horario ya está reservado' })
    if (conflicto === 'bloqueo') return res.status(409).json({ error: 'Ese horario no está disponible' })

    const reserva = await prisma.reservaAc.create({
      data: {
        nombre,
        telefono,
        email: email || null,
        fecha: fechaDate,
        horaInicio,
        horaFin,
        notas: notas || null,
        precio: cancha.precio || 0, // se copia la tarifa vigente: cambios futuros no alteran esta reserva
        canchaId: parseInt(canchaId),
        tenantId: tenant.id
      },
      include: { cancha: { select: { nombre: true } } }
    })

    res.status(201).json(reserva)
    notificarReserva(reserva, { origen: 'portal' }) // sin await: el correo no demora ni rompe la reserva
  } catch (err) {
    console.error('[AC public/reservar]', err)
    res.status(500).json({ error: 'Error interno' })
  }
}

module.exports = { getTenant, getCanchasPublic, getDisponibilidad, createReservaPublic }
