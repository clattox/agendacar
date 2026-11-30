const router = require('express').Router()
const { getReservas, createReserva, updateEstado, updatePago, deleteReserva } = require('../../controllers/ac/reservasAcController')

router.get('/', getReservas)
router.post('/', createReserva)
router.patch('/:id/estado', updateEstado)
router.put('/:id/pago', updatePago)
router.delete('/:id', deleteReserva)

module.exports = router
