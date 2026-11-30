// controllers/ac/canchasAcController.js — AgendaCancha
const { PrismaClient } = require('@prisma/client')
const prisma = new PrismaClient()
const { duracionValida } = require('./_tiempo')
const { montoValido } = require('./_pagos')

const getCanchas = async (req, res) => {
  try {
    const canchas = await prisma.canchaAc.findMany({
      where: { tenantId: req.usuario.tenantId },
      orderBy: { nombre: 'asc' }
    })
    res.json(canchas)
  } catch (err) {
    console.error('[AC canchas/get]', err)
    res.status(500).json({ error: 'Error interno' })
  }
}

const createCancha = async (req, res) => {
  try {
    const { nombre, deporte, duracionMin, precio } = req.body
    if (!nombre) return res.status(400).json({ error: 'Nombre requerido' })
    if (duracionMin !== undefined && !duracionValida(duracionMin)) {
      return res.status(400).json({ error: 'Duración inválida (30 a 240 min, múltiplos de 15)' })
    }
    if (precio !== undefined && montoValido(precio) === null) {
      return res.status(400).json({ error: 'Tarifa inválida (número entero en CLP, 0 o más)' })
    }

    const cancha = await prisma.canchaAc.create({
      data: {
        nombre,
        deporte: deporte || 'fútbol',
        ...(duracionMin !== undefined ? { duracionMin } : {}),
        ...(precio !== undefined ? { precio: montoValido(precio) } : {}),
        tenantId: req.usuario.tenantId
      }
    })
    res.status(201).json(cancha)
  } catch (err) {
    console.error('[AC canchas/create]', err)
    res.status(500).json({ error: 'Error interno' })
  }
}

const updateCancha = async (req, res) => {
  try {
    const { id } = req.params
    const { nombre, deporte, activa, duracionMin, precio } = req.body
    if (duracionMin !== undefined && !duracionValida(duracionMin)) {
      return res.status(400).json({ error: 'Duración inválida (30 a 240 min, múltiplos de 15)' })
    }
    if (precio !== undefined && montoValido(precio) === null) {
      return res.status(400).json({ error: 'Tarifa inválida (número entero en CLP, 0 o más)' })
    }

    const cancha = await prisma.canchaAc.findFirst({
      where: { id: parseInt(id), tenantId: req.usuario.tenantId }
    })
    if (!cancha) return res.status(404).json({ error: 'Cancha no encontrada' })

    const updated = await prisma.canchaAc.update({
      where: { id: parseInt(id) },
      data: { nombre, deporte, activa, duracionMin, precio: precio !== undefined ? montoValido(precio) : undefined }
    })
    res.json(updated)
  } catch (err) {
    console.error('[AC canchas/update]', err)
    res.status(500).json({ error: 'Error interno' })
  }
}

const deleteCancha = async (req, res) => {
  try {
    const { id } = req.params
    const cancha = await prisma.canchaAc.findFirst({
      where: { id: parseInt(id), tenantId: req.usuario.tenantId }
    })
    if (!cancha) return res.status(404).json({ error: 'Cancha no encontrada' })

    // Soft delete
    await prisma.canchaAc.update({
      where: { id: parseInt(id) },
      data: { activa: false }
    })
    res.json({ ok: true })
  } catch (err) {
    console.error('[AC canchas/delete]', err)
    res.status(500).json({ error: 'Error interno' })
  }
}

module.exports = { getCanchas, createCancha, updateCancha, deleteCancha }
