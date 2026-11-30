const router = require('express').Router()
const { getHorarios, upsertHorarios } = require('../../controllers/ac/horariosAcController')

router.get('/', getHorarios)
router.post('/', upsertHorarios)

module.exports = router
