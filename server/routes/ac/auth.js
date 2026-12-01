const router = require('express').Router()
const authMiddleware = require('../../middleware/authAc')
const { login, me, cambiarPassword } = require('../../controllers/ac/authAcController')

router.post('/login', login)
router.get('/me', authMiddleware, me)
router.post('/cambiar-password', authMiddleware, cambiarPassword)

module.exports = router
