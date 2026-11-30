// controllers/ac/reportesAcController.js — AgendaCancha
const { PrismaClient } = require('@prisma/client')
const prisma = new PrismaClient()
const { toMin, rangoDia } = require('./_tiempo')
const { precioEfectivo } = require('./_pagos')

const FECHA_RE = /^\d{4}-\d{2}-\d{2}$/
const MAX_DIAS = 366

// GET /api/ac/reportes?desde=YYYY-MM-DD&hasta=YYYY-MM-DD
// Reservas por estado, por cancha (con ocupación), por día de la semana y por hora de inicio.
// Ocupación = minutos reservados / minutos de atención según los horarios (no descuenta bloqueos).
const getReportes = async (req, res) => {
  try {
    const tenantId = req.usuario.tenantId
    const { desde, hasta } = req.query
    if (!FECHA_RE.test(String(desde)) || !FECHA_RE.test(String(hasta))) {
      return res.status(400).json({ error: 'desde y hasta requeridos (YYYY-MM-DD)' })
    }
    const ini = rangoDia(desde).inicio
    const fin = rangoDia(hasta).fin
    if (Number.isNaN(ini.getTime()) || Number.isNaN(fin.getTime()) || fin < ini) {
      return res.status(400).json({ error: 'Rango de fechas inválido' })
    }
    const dias = Math.round((rangoDia(hasta).inicio - ini) / 86400000) + 1
    if (dias > MAX_DIAS) return res.status(400).json({ error: `Máximo ${MAX_DIAS} días` })

    const [reservas, canchas, horarios] = await Promise.all([
      prisma.reservaAc.findMany({
        where: { tenantId, fecha: { gte: ini, lte: fin } },
        select: { fecha: true, horaInicio: true, horaFin: true, estado: true, canchaId: true, precio: true, montoPagado: true, sinCosto: true }
      }),
      prisma.canchaAc.findMany({ where: { tenantId }, select: { id: true, nombre: true, deporte: true, activa: true, precio: true } }),
      prisma.horarioAc.findMany({ where: { tenantId, activo: true } })
    ])

    // Minutos de atención por cada cancha activa en el rango
    const minPorDia = [0, 1, 2, 3, 4, 5, 6].map(d =>
      horarios.filter(h => h.diaSemana === d).reduce((s, h) => s + Math.max(0, toMin(h.horaFin) - toMin(h.horaInicio)), 0)
    )
    let minDisponibles = 0
    for (let i = 0; i < dias; i++) {
      const d = new Date(ini)
      d.setUTCDate(d.getUTCDate() + i)
      minDisponibles += minPorDia[d.getUTCDay()]
    }

    // Reservas sin tarifa propia usan la actual de su cancha
    const tarifaCancha = new Map(canchas.map(c => [c.id, c.precio]))
    reservas.forEach(r => { r.precio = precioEfectivo(r, { precio: tarifaCancha.get(r.canchaId) }) })

    const vigentes = reservas.filter(r => r.estado !== 'cancelada')
    const minutos = (r) => Math.max(0, toMin(r.horaFin) - toMin(r.horaInicio))

    const porEstado = { confirmada: 0, completada: 0, cancelada: 0 }
    reservas.forEach(r => { if (r.estado in porEstado) porEstado[r.estado]++ })

    const porCancha = canchas
      .map(c => {
        const rs = vigentes.filter(r => r.canchaId === c.id)
        const min = rs.reduce((s, r) => s + minutos(r), 0)
        return {
          canchaId: c.id,
          nombre: c.nombre,
          deporte: c.deporte,
          activa: c.activa,
          reservas: rs.length,
          horas: Math.round((min / 60) * 10) / 10,
          cobrado: rs.reduce((s, r) => s + r.montoPagado, 0),
          ocupacion: minDisponibles > 0 ? Math.round((min / minDisponibles) * 1000) / 10 : null
        }
      })
      .filter(c => c.activa || c.reservas > 0)

    const porDiaSemana = [0, 1, 2, 3, 4, 5, 6].map(d => ({
      diaSemana: d,
      reservas: vigentes.filter(r => new Date(r.fecha).getUTCDay() === d).length
    }))

    const horasMap = new Map()
    vigentes.forEach(r => horasMap.set(r.horaInicio, (horasMap.get(r.horaInicio) || 0) + 1))
    const porHora = [...horasMap.entries()]
      .map(([hora, reservas]) => ({ hora, reservas }))
      .sort((a, b) => a.hora.localeCompare(b.hora))

    // Dinero (CLP): se calcula sobre reservas vigentes; lo recibido en canceladas se informa aparte
    const esperado = vigentes.reduce((s, r) => s + r.precio, 0)
    const cobrado = vigentes.reduce((s, r) => s + r.montoPagado, 0)
    const enCanceladas = reservas.filter(r => r.estado === 'cancelada').reduce((s, r) => s + r.montoPagado, 0)

    res.json({
      desde, hasta,
      ingresos: { esperado, cobrado, porCobrar: Math.max(0, esperado - cobrado), enCanceladas, sinCosto: vigentes.filter(r => r.sinCosto).length },
      totales: {
        reservas: vigentes.length,
        horas: Math.round((vigentes.reduce((s, r) => s + minutos(r), 0) / 60) * 10) / 10,
        ...porEstado
      },
      porCancha, porDiaSemana, porHora
    })
  } catch (err) {
    console.error('[AC reportes/get]', err)
    res.status(500).json({ error: 'Error interno' })
  }
}

module.exports = { getReportes }
