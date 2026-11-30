const router = require('express').Router()
const { getReservas, updateEstado } = require('../../controllers/ac/reservasAcController')

router.get('/', getReservas)
router.patch('/:id/estado', updateEstado)

module.exports = router
