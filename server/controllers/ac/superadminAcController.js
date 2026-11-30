// controllers/ac/superadminAcController.js — AgendaCancha: administración de complejos desde el superadmin de AgendaCar
// Solo accesible con el middleware superadmin (rol 'superadmin'). Trabaja sobre TenantAc / UsuarioAc.
const { PrismaClient } = require('@prisma/client')
const bcrypt = require('bcryptjs')
const prisma = new PrismaClient()
const { normalizarWhatsapp } = require('./complejoAcController')

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const SLUG_RESERVADOS = ['admin', 'api', 'login', 'superadmin', 'assets', 'static']
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const FECHA_RE = /^\d{4}-\d{2}-\d{2}$/

// '' / null → null (sin fecha); 'YYYY-MM-DD' → Date UTC; otro → undefined (inválido)
const parseVencimiento = (v) => {
  if (v === null || v === '') return null
  if (typeof v !== 'string' || !FECHA_RE.test(v)) return undefined
  const d = new Date(`${v}T00:00:00.000Z`)
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v ? undefined : d
}

const SELECT_LISTA = {
  id: true, nombre: true, slug: true, activo: true, createdAt: true, vencimiento: true, whatsapp: true, direccion: true,
  _count: { select: { canchas: true, reservas: true } }
}

// GET /api/superadmin/complejos
const getComplejos = async (req, res) => {
  try {
    const complejos = await prisma.tenantAc.findMany({
      orderBy: { createdAt: 'desc' },
      select: { ...SELECT_LISTA, usuarios: { where: { rol: 'admin' }, select: { email: true }, take: 1 } }
    })
    res.json(complejos.map(c => ({ ...c, adminEmail: c.usuarios?.[0]?.email || null, usuarios: undefined })))
  } catch (err) {
    console.error('[AC superadmin/getComplejos]', err)
    res.status(500).json({ error: 'Error al obtener los complejos' })
  }
}

// POST /api/superadmin/complejos  { nombre, slug, adminEmail, adminPassword, adminNombre? }
// Crea el complejo y su usuario administrador en una sola operación (todo o nada).
const createComplejo = async (req, res) => {
  try {
    const { nombre, slug, adminEmail, adminPassword, adminNombre, vencimiento } = req.body
    const n = String(nombre || '').trim()
    const s = String(slug || '').toLowerCase().trim()
    const email = String(adminEmail || '').toLowerCase().trim()

    if (!n || !s || !email || !adminPassword) return res.status(400).json({ error: 'Faltan campos requeridos' })
    if (n.length > 80) return res.status(400).json({ error: 'Nombre demasiado largo (máx. 80)' })
    if (s.length < 3 || s.length > 40 || !SLUG_RE.test(s)) {
      return res.status(400).json({ error: 'URL inválida: 3 a 40 caracteres, solo minúsculas, números y guiones' })
    }
    if (SLUG_RESERVADOS.includes(s)) return res.status(400).json({ error: 'Esa URL está reservada, elige otra' })
    if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Email de administrador inválido' })
    if (String(adminPassword).length < 8) return res.status(400).json({ error: 'La contraseña debe tener al menos 8 caracteres' })

    const venc = vencimiento === undefined ? null : parseVencimiento(vencimiento)
    if (venc === undefined) return res.status(400).json({ error: 'Fecha de vencimiento inválida' })

    if (await prisma.tenantAc.findUnique({ where: { slug: s } })) {
      return res.status(409).json({ error: 'Esa URL ya está en uso' })
    }
    if (await prisma.usuarioAc.findUnique({ where: { email } })) {
      return res.status(409).json({ error: 'El email de administrador ya está en uso' })
    }

    const hash = await bcrypt.hash(String(adminPassword), 10)
    const tenant = await prisma.tenantAc.create({
      data: {
        nombre: n,
        slug: s,
        vencimiento: venc,
        usuarios: { create: { nombre: String(adminNombre || '').trim() || n, email, password: hash, rol: 'admin' } }
      },
      select: SELECT_LISTA
    })
    res.status(201).json({ ...tenant, adminEmail: email })
  } catch (err) {
    console.error('[AC superadmin/createComplejo]', err)
    // Carrera entre la verificación y el insert (slug o email únicos)
    if (err.code === 'P2002') return res.status(409).json({ error: 'La URL o el email ya están en uso' })
    res.status(500).json({ error: 'Error al crear el complejo' })
  }
}

// PATCH /api/superadmin/complejos/:id — como en los talleres: con { vencimiento } actualiza la fecha de suscripción
// ('' o null = sin fecha); sin cuerpo activa o desactiva (un complejo inactivo no aparece en el portal público).
const toggleComplejo = async (req, res) => {
  try {
    const id = parseInt(req.params.id)
    const t = await prisma.tenantAc.findUnique({ where: { id } })
    if (!t) return res.status(404).json({ error: 'Complejo no encontrado' })
    const data = {}
    if (req.body?.vencimiento !== undefined) {
      const v = parseVencimiento(req.body.vencimiento)
      if (v === undefined) return res.status(400).json({ error: 'Fecha de vencimiento inválida' })
      data.vencimiento = v
    } else {
      data.activo = !t.activo
    }
    const u = await prisma.tenantAc.update({ where: { id }, data, select: { id: true, activo: true, vencimiento: true } })
    res.json(u)
  } catch (err) {
    console.error('[AC superadmin/toggleComplejo]', err)
    res.status(500).json({ error: 'Error al actualizar el complejo' })
  }
}

// PUT /api/superadmin/complejos/:id — edita los datos del complejo y el email de su administrador
// { nombre?, slug?, direccion?, whatsapp?, adminEmail? }. Cambiar la URL (slug) cambia el enlace público.
const updateComplejo = async (req, res) => {
  try {
    const id = parseInt(req.params.id)
    const t = await prisma.tenantAc.findUnique({ where: { id } })
    if (!t) return res.status(404).json({ error: 'Complejo no encontrado' })
    const { nombre, slug, direccion, whatsapp, adminEmail } = req.body
    const data = {}

    if (nombre !== undefined) {
      const n = String(nombre).trim()
      if (!n) return res.status(400).json({ error: 'El nombre no puede estar vacío' })
      if (n.length > 80) return res.status(400).json({ error: 'Nombre demasiado largo (máx. 80)' })
      data.nombre = n
    }
    if (slug !== undefined) {
      const s = String(slug).toLowerCase().trim()
      if (s.length < 3 || s.length > 40 || !SLUG_RE.test(s)) {
        return res.status(400).json({ error: 'URL inválida: 3 a 40 caracteres, solo minúsculas, números y guiones' })
      }
      if (SLUG_RESERVADOS.includes(s)) return res.status(400).json({ error: 'Esa URL está reservada, elige otra' })
      if (s !== t.slug) {
        if (await prisma.tenantAc.findUnique({ where: { slug: s } })) return res.status(409).json({ error: 'Esa URL ya está en uso' })
        data.slug = s
      }
    }
    if (direccion !== undefined) {
      const d = direccion === null ? '' : String(direccion).trim()
      if (d.length > 120) return res.status(400).json({ error: 'Dirección demasiado larga (máx. 120)' })
      data.direccion = d || null
    }
    if (whatsapp !== undefined) {
      if (whatsapp === null || String(whatsapp).trim() === '') data.whatsapp = null
      else {
        const w = normalizarWhatsapp(whatsapp)
        if (w.length < 10 || w.length > 15) return res.status(400).json({ error: 'WhatsApp inválido: incluye el código de país (ej. +56 9 1234 5678)' })
        data.whatsapp = w
      }
    }

    let admin = null
    if (adminEmail !== undefined) {
      const email = String(adminEmail).toLowerCase().trim()
      if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Email de administrador inválido' })
      admin = await prisma.usuarioAc.findFirst({ where: { tenantId: id, rol: 'admin' } })
      if (!admin) return res.status(404).json({ error: 'No se encontró un administrador para este complejo.' })
      if (email !== admin.email) {
        if (await prisma.usuarioAc.findUnique({ where: { email } })) return res.status(409).json({ error: 'El email de administrador ya está en uso' })
        await prisma.usuarioAc.update({ where: { id: admin.id }, data: { email } })
        admin = { ...admin, email }
      }
    }

    const u = Object.keys(data).length
      ? await prisma.tenantAc.update({ where: { id }, data, select: SELECT_LISTA })
      : await prisma.tenantAc.findUnique({ where: { id }, select: SELECT_LISTA })
    const adminFinal = admin || await prisma.usuarioAc.findFirst({ where: { tenantId: id, rol: 'admin' } })
    res.json({ ...u, adminEmail: adminFinal?.email || null })
  } catch (err) {
    console.error('[AC superadmin/updateComplejo]', err)
    if (err.code === 'P2002') return res.status(409).json({ error: 'La URL o el email ya están en uso' })
    res.status(500).json({ error: 'Error al actualizar el complejo' })
  }
}

// POST /api/superadmin/complejos/:id/reset-password  { nuevaPassword }
const resetPasswordComplejo = async (req, res) => {
  try {
    const tenantId = parseInt(req.params.id)
    const { nuevaPassword } = req.body
    if (!nuevaPassword || String(nuevaPassword).length < 8) {
      return res.status(400).json({ error: 'La contraseña debe tener al menos 8 caracteres.' })
    }
    const usuario = await prisma.usuarioAc.findFirst({ where: { tenantId, rol: 'admin' } })
    if (!usuario) return res.status(404).json({ error: 'No se encontró un administrador para este complejo.' })
    const hash = await bcrypt.hash(String(nuevaPassword), 10)
    await prisma.usuarioAc.update({ where: { id: usuario.id }, data: { password: hash } })
    res.json({ ok: true, email: usuario.email })
  } catch (err) {
    console.error('[AC superadmin/resetPassword]', err)
    res.status(500).json({ error: 'Error al resetear la contraseña.' })
  }
}

module.exports = { getComplejos, createComplejo, toggleComplejo, updateComplejo, resetPasswordComplejo }
