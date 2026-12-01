const jwt = require('jsonwebtoken')

module.exports = (req, res, next) => {
  const token = req.headers.authorization?.split(' ')[1]

  if (!token) {
    return res.status(401).json({ error: 'Token requerido' })
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET)
    // Los tokens de Cancha Lista (app:'ac') no valen en AgendaCar: los tenantId de ambos productos se solapan
    if (decoded.app === 'ac') {
      return res.status(401).json({ error: 'Token inválido' })
    }
    req.usuario = decoded
    req.user = decoded  // compatibilidad
    next()
  } catch (error) {
    return res.status(401).json({ error: 'Token inválido' })
  }
}
