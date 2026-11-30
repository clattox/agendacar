// controllers/ac/canchasAcController.js — AgendaCancha
const { PrismaClient } = require('@prisma/client')
const prisma = new PrismaClient()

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
    const { nombre, deporte } = req.body
    if (!nombre) return res.status(400).json({ error: 'Nombre requerido' })

    const cancha = await prisma.canchaAc.create({
      data: { nombre, deporte: deporte || 'fútbol', tenantId: req.usuario.tenantId }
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
    const { nombre, deporte, activa } = req.body

    const cancha = await prisma.canchaAc.findFirst({
      where: { id: parseInt(id), tenantId: req.usuario.tenantId }
    })
    if (!cancha) return res.status(404).json({ error: 'Cancha no encontrada' })

    const updated = await prisma.canchaAc.update({
      where: { id: parseInt(id) },
      data: { nombre, deporte, activa }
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
