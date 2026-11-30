// controllers/ac/reservasAcController.js — AgendaCancha
const { PrismaClient } = require('@prisma/client')
const prisma = new PrismaClient()
const { HORA_RE, toMin, toHHMM, conflictoEnBloque, rangoDia } = require('./_tiempo')
const { METODOS, montoValido, precioEfectivo } = require('./_pagos')
const { notificarReserva } = require('./_email')

const FECHA_RE = /^\d{4}-\d{2}-\d{2}$/

// GET /api/ac/reservas
// Filtros opcionales: fecha (un día), desde / hasta (rango, inclusive), estado, q (nombre o teléfono)
const getReservas = async (req, res) => {
  try {
    const { fecha, desde, hasta, estado, q } = req.query
    const tenantId = req.usuario.tenantId

    const where = { tenantId }
    if (fecha) {
      const dia = new Date(fecha)
      dia.setUTCHours(0, 0, 0, 0)
      const siguiente = new Date(dia)
      siguiente.setUTCDate(siguiente.getUTCDate() + 1)
      where.fecha = { gte: dia, lt: siguiente }
    } else if (desde || hasta) {
      where.fecha = {}
      if (desde) where.fecha.gte = rangoDia(desde).inicio
      if (hasta) where.fecha.lte = rangoDia(hasta).fin
    }
    if (estado) where.estado = String(estado)
    if (q && String(q).trim()) {
      const t = String(q).trim()
      where.OR = [
        { nombre: { contains: t, mode: 'insensitive' } },
        { telefono: { contains: t } }
      ]
    }

    const reservas = await prisma.reservaAc.findMany({
      where,
      include: { cancha: { select: { id: true, nombre: true, deporte: true, precio: true } } },
      orderBy: [{ fecha: 'desc' }, { horaInicio: 'asc' }]
    })
    res.json(reservas.map(r => ({ ...r, precio: precioEfectivo(r, r.cancha) })))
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
      data: { estado },
      include: { cancha: { select: { id: true, nombre: true, deporte: true } } }
    })
    res.json(updated)
  } catch (err) {
    console.error('[AC reservas/updateEstado]', err)
    res.status(500).json({ error: 'Error interno' })
  }
}

// POST /api/ac/reservas — reserva manual desde el panel admin.
// Mismas reglas que la reserva pública: la cancha debe ser del tenant del token y estar activa,
// la duración la define la cancha, y no puede chocar con otra reserva activa ni con un bloqueo.
const createReserva = async (req, res) => {
  try {
    const tenantId = req.usuario.tenantId
    const { nombre, telefono, email, fecha, horaInicio, canchaId, notas, montoPagado, metodoPago, sinCosto } = req.body

    if (!nombre || !telefono || !fecha || !horaInicio || !canchaId) {
      return res.status(400).json({ error: 'Faltan campos requeridos' })
    }
    if (!HORA_RE.test(String(horaInicio))) {
      return res.status(400).json({ error: 'Horario inválido (se espera HH:MM)' })
    }
    if (!FECHA_RE.test(String(fecha)) || Number.isNaN(new Date(fecha).getTime())) {
      return res.status(400).json({ error: 'Fecha inválida' })
    }

    // Pago inicial opcional (ej. el cliente ya pagó una seña): no puede superar la tarifa de la cancha
    const gratis = sinCosto === true
    let pagado = 0
    let metodo = null
    if (!gratis && montoPagado !== undefined && montoPagado !== '' && montoPagado !== null) {
      pagado = montoValido(montoPagado)
      if (pagado === null) return res.status(400).json({ error: 'Monto pagado inválido' })
    }
    if (pagado > 0) {
      if (!METODOS.includes(metodoPago)) return res.status(400).json({ error: 'Indica el método de pago' })
      metodo = metodoPago
    }

    // La cancha debe pertenecer al tenant del usuario y estar activa
    const cancha = await prisma.canchaAc.findFirst({
      where: { id: parseInt(canchaId), tenantId, activa: true }
    })
    if (!cancha) return res.status(404).json({ error: 'Cancha no encontrada' })

    if (pagado > (cancha.precio || 0)) {
      return res.status(400).json({ error: 'El monto pagado no puede superar la tarifa de la cancha' })
    }

    const iniMin = toMin(horaInicio)
    const finMin = iniMin + (cancha.duracionMin || 60)
    if (finMin > 24 * 60) return res.status(400).json({ error: 'Horario inválido' })

    const conflicto = await conflictoEnBloque(prisma, { tenantId, canchaId: cancha.id, fecha, iniMin, finMin })
    if (conflicto === 'reserva') return res.status(409).json({ error: 'Ese horario ya está reservado' })
    if (conflicto === 'bloqueo') return res.status(409).json({ error: 'Ese horario está bloqueado' })

    const reserva = await prisma.reservaAc.create({
      data: {
        nombre: String(nombre).trim(),
        telefono: String(telefono).trim(),
        email: email || null,
        fecha: rangoDia(fecha).inicio,
        horaInicio,
        horaFin: toHHMM(finMin),
        notas: notas ? String(notas).trim() : null,
        precio: gratis ? 0 : (cancha.precio || 0),
        sinCosto: gratis,
        montoPagado: pagado,
        metodoPago: metodo,
        canchaId: cancha.id,
        tenantId
      },
      include: { cancha: { select: { id: true, nombre: true, deporte: true } } }
    })

    res.status(201).json(reserva)
    notificarReserva(reserva, { origen: 'admin' }) // solo confirma al cliente si hay correo
  } catch (err) {
    console.error('[AC reservas/create]', err)
    res.status(500).json({ error: 'Error interno' })
  }
}

// PUT /api/ac/reservas/:id/pago  { montoPagado?, precio?, metodoPago?, sinCosto? }
// sinCosto:true marca la reserva como cortesía (precio y pago quedan en 0); sinCosto:false la devuelve al cobro normal.
// Registro manual: montoPagado es el TOTAL recibido hasta ahora (no un abono incremental).
// precio permite ajustar la tarifa de esta reserva (ej. descuento). Se valida contra el resultado final.
const updatePago = async (req, res) => {
  try {
    const { montoPagado, precio, metodoPago, sinCosto } = req.body
    const reserva = await prisma.reservaAc.findFirst({
      where: { id: parseInt(req.params.id), tenantId: req.usuario.tenantId }
    })
    if (!reserva) return res.status(404).json({ error: 'Reserva no encontrada' })

    const cancha = await prisma.canchaAc.findFirst({ where: { id: reserva.canchaId, tenantId: req.usuario.tenantId } })
    if (sinCosto !== undefined && typeof sinCosto !== 'boolean') return res.status(400).json({ error: 'sinCosto inválido' })
    const gratis = sinCosto !== undefined ? sinCosto : reserva.sinCosto
    const incl = { cancha: { select: { id: true, nombre: true, deporte: true, precio: true } } }
    if (gratis) {
      if (sinCosto === undefined && (montoValido(montoPagado) > 0 || montoValido(precio) > 0)) {
        return res.status(400).json({ error: 'La reserva está marcada sin costo: desmárcalo para registrar un pago' })
      }
      const u = await prisma.reservaAc.update({
        where: { id: reserva.id },
        data: { sinCosto: true, precio: 0, montoPagado: 0, metodoPago: null },
        include: incl
      })
      return res.json(u)
    }

    let nuevoPrecio = precioEfectivo({ ...reserva, sinCosto: false }, cancha)
    if (precio !== undefined) {
      nuevoPrecio = montoValido(precio)
      if (nuevoPrecio === null) return res.status(400).json({ error: 'Tarifa inválida' })
    }
    let nuevoPagado = reserva.montoPagado
    if (montoPagado !== undefined) {
      nuevoPagado = montoValido(montoPagado)
      if (nuevoPagado === null) return res.status(400).json({ error: 'Monto pagado inválido' })
    }
    if (nuevoPagado > nuevoPrecio) {
      return res.status(400).json({ error: 'El monto pagado no puede superar la tarifa de la reserva' })
    }

    let metodo = reserva.metodoPago
    if (metodoPago !== undefined) {
      if (metodoPago === null || metodoPago === '') metodo = null
      else if (METODOS.includes(metodoPago)) metodo = metodoPago
      else return res.status(400).json({ error: 'Método de pago inválido' })
    }
    if (nuevoPagado > 0 && !metodo) return res.status(400).json({ error: 'Indica el método de pago' })
    if (nuevoPagado === 0) metodo = null

    const updated = await prisma.reservaAc.update({
      where: { id: reserva.id },
      data: { sinCosto: false, precio: nuevoPrecio, montoPagado: nuevoPagado, metodoPago: metodo },
      include: incl
    })
    res.json(updated)
  } catch (err) {
    console.error('[AC reservas/updatePago]', err)
    res.status(500).json({ error: 'Error interno' })
  }
}

// DELETE /api/ac/reservas/:id — elimina la reserva de forma definitiva (también su registro de pago).
// Para el uso normal existe «cancelar», que conserva el historial; esto es para errores o pruebas.
const deleteReserva = async (req, res) => {
  try {
    const reserva = await prisma.reservaAc.findFirst({
      where: { id: parseInt(req.params.id), tenantId: req.usuario.tenantId }
    })
    if (!reserva) return res.status(404).json({ error: 'Reserva no encontrada' })
    await prisma.reservaAc.delete({ where: { id: reserva.id } })
    res.json({ ok: true })
  } catch (err) {
    console.error('[AC reservas/delete]', err)
    res.status(500).json({ error: 'Error interno' })
  }
}

module.exports = { getReservas, createReserva, updateEstado, updatePago, deleteReserva }
