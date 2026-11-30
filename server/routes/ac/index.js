// routes/ac/index.js — AgendaCancha: router principal
const router = require('express').Router()
const authMiddleware = require('../../middleware/auth')

// Rutas públicas (sin auth)
router.use('/public', require('./public'))

// Rutas admin (con auth JWT)
router.use('/auth', require('./auth'))
router.use('/canchas', authMiddleware, require('./canchas'))
router.use('/horarios', authMiddleware, require('./horarios'))
router.use('/reservas', authMiddleware, require('./reservas'))

module.exports = router
