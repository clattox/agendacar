const router = require('express').Router()
const { getBloqueos, createBloqueo, deleteBloqueo } = require('../../controllers/ac/bloqueosAcController')

router.get('/', getBloqueos)
router.post('/', createBloqueo)
router.delete('/:id', deleteBloqueo)

module.exports = router
