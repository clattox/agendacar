const router = require('express').Router()
const { getCanchas, createCancha, updateCancha, deleteCancha } = require('../../controllers/ac/canchasAcController')

router.get('/', getCanchas)
router.post('/', createCancha)
router.put('/:id', updateCancha)
router.delete('/:id', deleteCancha)

module.exports = router
