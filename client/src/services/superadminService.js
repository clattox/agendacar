import api from '../lib/api'

export const getTenants = () =>
  api.get('/superadmin/tenants').then(r => r.data)

export const createTenant = (data) =>
  api.post('/superadmin/tenants', data).then(r => r.data)

export const toggleTenant = (id) =>
  api.patch(`/superadmin/tenants/${id}`).then(r => r.data)

export const toggleFlota = (id, flotaActiva) =>
  api.patch(`/superadmin/tenants/${id}`, { flotaActiva }).then(r => r.data)

export const toggleSoloFlota = (id, soloFlota) =>
  api.patch(`/superadmin/tenants/${id}`, { soloFlota }).then(r => r.data)

export const actualizarVencimiento = (id, vencimiento) =>
  api.patch(`/superadmin/tenants/${id}`, { vencimiento }).then(r => r.data)

export const getStats = () =>
  api.get('/superadmin/stats').then(r => r.data)

export const editarTenant = (id, data) =>
  api.put(`/superadmin/tenants/${id}`, data).then(r => r.data)

export const resetPasswordTenant = (id, nuevaPassword) =>
  api.post(`/superadmin/tenants/${id}/reset-password`, { nuevaPassword }).then(r => r.data)

// ── AgendaCancha: complejos ────────────────────────────────────────────────
export const getComplejos = () =>
  api.get('/superadmin/complejos').then(r => r.data)

export const createComplejo = (data) =>
  api.post('/superadmin/complejos', data).then(r => r.data)

export const toggleComplejo = (id) =>
  api.patch(`/superadmin/complejos/${id}`).then(r => r.data)

export const resetPasswordComplejo = (id, nuevaPassword) =>
  api.post(`/superadmin/complejos/${id}/reset-password`, { nuevaPassword }).then(r => r.data)

export const actualizarVencimientoComplejo = (id, vencimiento) =>
  api.patch(`/superadmin/complejos/${id}`, { vencimiento }).then(r => r.data)

export const editarComplejo = (id, data) =>
  api.put(`/superadmin/complejos/${id}`, data).then(r => r.data)
