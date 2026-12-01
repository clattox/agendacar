// middleware/authAc.js — control de sesión de Cancha Lista (/api/ac/*)
// Solo acepta tokens emitidos por el login de Cancha Lista (claim app:'ac').
// Así un token de AgendaCar (talleres) no sirve aquí aunque coincida el tenantId.
const jwt = require('jsonwebtoken')

module.exports = (req, res, next) => {
  const token = req.headers.authorization?.split(' ')[1]

  if (!token) {
    return res.status(401).json({ error: 'Token requerido' })
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET)
    if (decoded.app !== 'ac') {
      return res.status(401).json({ error: 'Token inválido' })
    }
    req.usuario = decoded
    req.user = decoded  // compatibilidad
    next()
  } catch (error) {
    return res.status(401).json({ error: 'Token inválido' })
  }
}
