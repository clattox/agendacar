const router = require('express').Router()
const authMiddleware = require('../../middleware/authAc')
const verifyTurnstile = require('../../middleware/verifyTurnstile')
const { login, me, cambiarPassword } = require('../../controllers/ac/authAcController')

router.post('/login', verifyTurnstile.ac, login)
router.get('/me', authMiddleware, me)
router.post('/cambiar-password', authMiddleware, cambiarPassword)

module.exports = router
