// controllers/ac/complejoAcController.js — AgendaCancha: perfil del complejo (tenant del token)
const { PrismaClient } = require('@prisma/client')
const prisma = new PrismaClient()

const SELECT = { id: true, nombre: true, slug: true, whatsapp: true, logo: true, direccion: true, datosPago: true, vencimiento: true, emailAvisos: true }
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const LOGO_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/ // sin SVG a propósito (puede traer scripts)
const LOGO_MAX = 300000 // caracteres (~220 KB); el panel lo reduce a ≤ 256 px antes de enviarlo

// Normaliza a solo dígitos con código de país. Chile: 9 dígitos que empiezan en 9 → antepone 56.
const normalizarWhatsapp = (v) => {
  const d = String(v).replace(/\D/g, '')
  if (d.length === 9 && d.startsWith('9')) return `56${d}`
  return d
}

// GET /api/ac/complejo
const getComplejo = async (req, res) => {
  try {
    const t = await prisma.tenantAc.findUnique({ where: { id: req.usuario.tenantId }, select: SELECT })
    if (!t) return res.status(404).json({ error: 'Complejo no encontrado' })
    res.json(t)
  } catch (err) {
    console.error('[AC complejo/get]', err)
    res.status(500).json({ error: 'Error interno' })
  }
}

// PUT /api/ac/complejo  { nombre?, direccion?, whatsapp? ('' o null = quitar), emailAvisos? ('' o null = usar los correos de los administradores), logo? (data URL, '' o null = quitar) }
// El slug no se puede cambiar (es la URL pública).
const updateComplejo = async (req, res) => {
  try {
    const tenantId = req.usuario.tenantId
    const { nombre, whatsapp, logo, direccion, datosPago, emailAvisos } = req.body
    const data = {}

    if (nombre !== undefined) {
      const n = String(nombre).trim()
      if (!n) return res.status(400).json({ error: 'El nombre no puede estar vacío' })
      if (n.length > 80) return res.status(400).json({ error: 'Nombre demasiado largo (máx. 80)' })
      data.nombre = n
    }

    if (direccion !== undefined) {
      const d = direccion === null ? '' : String(direccion).trim()
      if (d.length > 120) return res.status(400).json({ error: 'Dirección demasiado larga (máx. 120)' })
      data.direccion = d || null
    }

    if (datosPago !== undefined) {
      const d = datosPago === null ? '' : String(datosPago).trim()
      if (d.length > 500) return res.status(400).json({ error: 'Los datos de pago son demasiado largos (máx. 500)' })
      data.datosPago = d || null
    }

    if (emailAvisos !== undefined) {
      const e = emailAvisos === null ? '' : String(emailAvisos).trim().toLowerCase()
      if (e && (e.length > 120 || !EMAIL_RE.test(e))) return res.status(400).json({ error: 'Correo para avisos inválido' })
      data.emailAvisos = e || null
    }

    if (whatsapp !== undefined) {
      if (whatsapp === null || String(whatsapp).trim() === '') {
        data.whatsapp = null
      } else {
        const w = normalizarWhatsapp(whatsapp)
        if (w.length < 10 || w.length > 15) {
          return res.status(400).json({ error: 'WhatsApp inválido: incluye el código de país (ej. +56 9 1234 5678)' })
        }
        data.whatsapp = w
      }
    }

    if (logo !== undefined) {
      if (logo === null || logo === '') {
        data.logo = null
      } else {
        if (typeof logo !== 'string' || logo.length > LOGO_MAX) {
          return res.status(400).json({ error: 'El logo es demasiado grande' })
        }
        if (!LOGO_RE.test(logo)) {
          return res.status(400).json({ error: 'Formato de logo no válido (usa PNG, JPG o WebP)' })
        }
        data.logo = logo
      }
    }

    const t = await prisma.tenantAc.update({ where: { id: tenantId }, data, select: SELECT })
    res.json(t)
  } catch (err) {
    console.error('[AC complejo/update]', err)
    res.status(500).json({ error: 'Error interno' })
  }
}

module.exports = { getComplejo, updateComplejo, normalizarWhatsapp }
