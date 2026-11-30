const express = require('express')
const router = express.Router()
const superadmin = require('../middleware/superadmin')
const ac = require('../controllers/ac/superadminAcController')
const { getTenants, createTenant, toggleTenant, updateTenant, getStats, resetPasswordTenant } = require('../controllers/superadminController')

router.get('/tenants', superadmin, getTenants)
router.post('/tenants', superadmin, createTenant)
router.patch('/tenants/:id', superadmin, toggleTenant)
router.put('/tenants/:id', superadmin, updateTenant)
router.post('/tenants/:id/reset-password', superadmin, resetPasswordTenant)
router.get('/stats', superadmin, getStats)

// AgendaCancha: complejos (tablas *_ac, independientes de los talleres)
router.get('/complejos', superadmin, ac.getComplejos)
router.post('/complejos', superadmin, ac.createComplejo)
router.patch('/complejos/:id', superadmin, ac.toggleComplejo)
router.put('/complejos/:id', superadmin, ac.updateComplejo)
router.post('/complejos/:id/reset-password', superadmin, ac.resetPasswordComplejo)

module.exports = router
