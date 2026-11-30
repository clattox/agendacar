// controllers/ac/clientesAcController.js — AgendaCancha
// No hay tabla de clientes: se derivan de las reservas del tenant, agrupadas por teléfono.
const { PrismaClient } = require('@prisma/client')
const prisma = new PrismaClient()

const claveTelefono = (t) => String(t).replace(/\D/g, '') || String(t).trim()

// GET /api/ac/clientes
const getClientes = async (req, res) => {
  try {
    const reservas = await prisma.reservaAc.findMany({
      where: { tenantId: req.usuario.tenantId },
      select: { nombre: true, telefono: true, email: true, fecha: true, horaInicio: true, estado: true },
      orderBy: [{ fecha: 'desc' }, { horaInicio: 'desc' }]
    })

    const mapa = new Map()
    for (const r of reservas) { // orden descendente: la primera de cada cliente es la más reciente
      const k = claveTelefono(r.telefono)
      let c = mapa.get(k)
      if (!c) {
        c = { nombre: r.nombre, telefono: r.telefono, email: r.email || null, reservas: 0, canceladas: 0, ultimaReserva: r.fecha, primeraReserva: r.fecha }
        mapa.set(k, c)
      }
      if (r.estado === 'cancelada') c.canceladas++
      else c.reservas++
      if (!c.email && r.email) c.email = r.email
      c.primeraReserva = r.fecha
    }

    const clientes = [...mapa.values()].sort((a, b) => b.reservas - a.reservas || String(b.ultimaReserva).localeCompare(String(a.ultimaReserva)))
    res.json(clientes)
  } catch (err) {
    console.error('[AC clientes/get]', err)
    res.status(500).json({ error: 'Error interno' })
  }
}

module.exports = { getClientes }
