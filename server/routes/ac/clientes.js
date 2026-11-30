const router = require('express').Router()
const { getClientes } = require('../../controllers/ac/clientesAcController')

router.get('/', getClientes)

module.exports = router
