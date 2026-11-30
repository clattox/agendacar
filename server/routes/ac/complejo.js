const router = require('express').Router()
const { getComplejo, updateComplejo } = require('../../controllers/ac/complejoAcController')

router.get('/', getComplejo)
router.put('/', updateComplejo)

module.exports = router
