const router = require('express').Router()
const { getReportes } = require('../../controllers/ac/reportesAcController')

router.get('/', getReportes)

module.exports = router
