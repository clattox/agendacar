// controllers/ac/horariosAcController.js — AgendaCancha
const { PrismaClient } = require('@prisma/client')
const prisma = new PrismaClient()

const getHorarios = async (req, res) => {
  try {
    const horarios = await prisma.horarioAc.findMany({
      where: { tenantId: req.usuario.tenantId },
      orderBy: { diaSemana: 'asc' }
    })
    res.json(horarios)
  } catch (err) {
    console.error('[AC horarios/get]', err)
    res.status(500).json({ error: 'Error interno' })
  }
}

// Reemplaza todos los horarios del tenant de una vez
const upsertHorarios = async (req, res) => {
  try {
    const { horarios } = req.body // [{ diaSemana, horaInicio, horaFin, activo }]
    if (!Array.isArray(horarios)) return res.status(400).json({ error: 'Se espera un array de horarios' })

    const tenantId = req.usuario.tenantId

    await prisma.$transaction([
      prisma.horarioAc.deleteMany({ where: { tenantId } }),
      prisma.horarioAc.createMany({
        data: horarios.map(h => ({
          diaSemana: h.diaSemana,
          horaInicio: h.horaInicio,
          horaFin: h.horaFin,
          activo: h.activo !== false,
          tenantId
        }))
      })
    ])

    const updated = await prisma.horarioAc.findMany({
      where: { tenantId },
      orderBy: { diaSemana: 'asc' }
    })
    res.json(updated)
  } catch (err) {
    console.error('[AC horarios/upsert]', err)
    res.status(500).json({ error: 'Error interno' })
  }
}

module.exports = { getHorarios, upsertHorarios }
