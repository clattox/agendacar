// routes/ac/index.js — AgendaCancha: router principal
const router = require('express').Router()
const authMiddleware = require('../../middleware/authAc')

// Rutas públicas (sin auth)
router.use('/public', require('./public'))

// Rutas admin (con auth JWT)
router.use('/auth', require('./auth'))
router.use('/canchas', authMiddleware, require('./canchas'))
router.use('/horarios', authMiddleware, require('./horarios'))
router.use('/reservas', authMiddleware, require('./reservas'))
router.use('/bloqueos', authMiddleware, require('./bloqueos'))
router.use('/clientes', authMiddleware, require('./clientes'))
router.use('/reportes', authMiddleware, require('./reportes'))
router.use('/complejo', authMiddleware, require('./complejo'))

module.exports = router
