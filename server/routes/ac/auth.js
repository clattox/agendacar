const router = require('express').Router()
const authMiddleware = require('../../middleware/auth')
const { login, me } = require('../../controllers/ac/authAcController')

router.post('/login', login)
router.get('/me', authMiddleware, me)

module.exports = router
