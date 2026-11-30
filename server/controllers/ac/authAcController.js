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

    const usuario = await prisma.usuarioAc.findUnique({ where: { email } })
    if (!usuario) return res.status(401).json({ error: 'Credenciales inválidas' })

    const valido = await bcrypt.compare(password, usuario.password)
    if (!valido) return res.status(401).json({ error: 'Credenciales inválidas' })

    const token = jwt.sign(
      { id: usuario.id, tenantId: usuario.tenantId, rol: usuario.rol },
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

module.exports = { login, me }
