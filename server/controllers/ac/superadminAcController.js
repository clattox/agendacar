// controllers/ac/superadminAcController.js — AgendaCancha: administración de complejos desde el superadmin de AgendaCar
// Solo accesible con el middleware superadmin (rol 'superadmin'). Trabaja sobre TenantAc / UsuarioAc.
const { PrismaClient } = require('@prisma/client')
const bcrypt = require('bcryptjs')
const prisma = new PrismaClient()

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const SLUG_RESERVADOS = ['admin', 'api', 'login', 'superadmin', 'assets', 'static']
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// GET /api/superadmin/complejos
const getComplejos = async (req, res) => {
  try {
    const complejos = await prisma.tenantAc.findMany({
      orderBy: { createdAt: 'desc' },
      select: {
        id: true, nombre: true, slug: true, activo: true, createdAt: true,
        _count: { select: { canchas: true, reservas: true } },
        usuarios: { where: { rol: 'admin' }, select: { email: true }, take: 1 }
      }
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
    const { nombre, slug, adminEmail, adminPassword, adminNombre } = req.body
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
        usuarios: { create: { nombre: String(adminNombre || '').trim() || n, email, password: hash, rol: 'admin' } }
      },
      select: { id: true, nombre: true, slug: true, activo: true, createdAt: true, _count: { select: { canchas: true, reservas: true } } }
    })
    res.status(201).json({ ...tenant, adminEmail: email })
  } catch (err) {
    console.error('[AC superadmin/createComplejo]', err)
    // Carrera entre la verificación y el insert (slug o email únicos)
    if (err.code === 'P2002') return res.status(409).json({ error: 'La URL o el email ya están en uso' })
    res.status(500).json({ error: 'Error al crear el complejo' })
  }
}

// PATCH /api/superadmin/complejos/:id — activa o desactiva (un complejo inactivo no aparece en el portal público)
const toggleComplejo = async (req, res) => {
  try {
    const id = parseInt(req.params.id)
    const t = await prisma.tenantAc.findUnique({ where: { id } })
    if (!t) return res.status(404).json({ error: 'Complejo no encontrado' })
    const u = await prisma.tenantAc.update({ where: { id }, data: { activo: !t.activo }, select: { id: true, activo: true } })
    res.json(u)
  } catch (err) {
    console.error('[AC superadmin/toggleComplejo]', err)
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

module.exports = { getComplejos, createComplejo, toggleComplejo, resetPasswordComplejo }
