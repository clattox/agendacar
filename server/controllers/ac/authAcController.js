// controllers/ac/authAcController.js — AgendaCancha auth
const { PrismaClient } = require('@prisma/client')
const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')

const prisma = new PrismaClient()

const login = async (req, res) => {
  try {
    const { email, password } = req.body
    if (!email || !password) {
      return res.status(400).json({ error: 'Email y contraseña requeridos' })
    }

    // El correo no distingue mayúsculas ni espacios (en el celular suele salir "Admin@…")
    const emailN = String(email).trim()
    const usuario = await prisma.usuarioAc.findFirst({ where: { email: { equals: emailN, mode: 'insensitive' } } })
    if (!usuario) return res.status(401).json({ error: 'Credenciales inválidas' })

    const valido = await bcrypt.compare(String(password), usuario.password)
    if (!valido) return res.status(401).json({ error: 'Credenciales inválidas' })

    const token = jwt.sign(
      { id: usuario.id, tenantId: usuario.tenantId, rol: usuario.rol, app: 'ac' }, // app:'ac' separa estas sesiones de las de AgendaCar
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    )

    res.json({
      token,
      usuario: { id: usuario.id, email: usuario.email, nombre: usuario.nombre, rol: usuario.rol, tenantId: usuario.tenantId }
    })
  } catch (err) {
    console.error('[AC auth/login]', err)
    res.status(500).json({ error: 'Error interno' })
  }
}

const me = async (req, res) => {
  try {
    const usuario = await prisma.usuarioAc.findUnique({
      where: { id: req.usuario.id },
      select: { id: true, email: true, nombre: true, rol: true, tenantId: true }
    })
    if (!usuario) return res.status(404).json({ error: 'Usuario no encontrado' })
    res.json(usuario)
  } catch (err) {
    console.error('[AC auth/me]', err)
    res.status(500).json({ error: 'Error interno' })
  }
}

// POST /api/ac/auth/cambiar-password  { actual, nueva }
// Cambia la contraseña del usuario del token; exige la actual. Las sesiones ya abiertas siguen válidas hasta que expiren.
const cambiarPassword = async (req, res) => {
  try {
    const { actual, nueva } = req.body || {}
    if (!actual || !nueva) return res.status(400).json({ error: 'Faltan campos requeridos' })
    if (String(nueva).length < 8) return res.status(400).json({ error: 'La nueva contraseña debe tener al menos 8 caracteres' })
    if (String(nueva).length > 72) return res.status(400).json({ error: 'La nueva contraseña es demasiado larga (máx. 72)' })
    if (String(nueva) === String(actual)) return res.status(400).json({ error: 'La nueva contraseña debe ser distinta de la actual' })

    const usuario = await prisma.usuarioAc.findUnique({ where: { id: req.usuario.id } })
    if (!usuario || usuario.tenantId !== req.usuario.tenantId) return res.status(404).json({ error: 'Usuario no encontrado' })

    const valido = await bcrypt.compare(String(actual), usuario.password)
    if (!valido) return res.status(400).json({ error: 'La contraseña actual no es correcta' })

    const hash = await bcrypt.hash(String(nueva), 10)
    await prisma.usuarioAc.update({ where: { id: usuario.id }, data: { password: hash } })
    res.json({ ok: true })
  } catch (err) {
    console.error('[AC auth/cambiarPassword]', err)
    res.status(500).json({ error: 'Error interno' })
  }
}

module.exports = { login, me, cambiarPassword }
