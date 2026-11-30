const router = require('express').Router()
const { getReservas, createReserva, updateEstado } = require('../../controllers/ac/reservasAcController')

router.get('/', getReservas)
router.post('/', createReserva)
router.patch('/:id/estado', updateEstado)

module.exports = router
