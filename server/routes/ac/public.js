const router = require('express').Router()
const {
  getTenant,
  getCanchasPublic,
  getDisponibilidad,
  createReservaPublic
} = require('../../controllers/ac/publicAcController')

router.get('/:slug', getTenant)
router.get('/:slug/canchas', getCanchasPublic)
router.get('/:slug/disponibilidad', getDisponibilidad)
router.post('/:slug/reservar', createReservaPublic)

module.exports = router
