import { useEffect, useState } from 'react'
import { Building2, CalendarClock, CheckCircle2, ExternalLink, Eye, EyeOff, MapPin, Pencil, Plus, PowerOff, Power, RotateCcw, Users, X } from 'lucide-react'
import SuperadminLayout from '../../components/superadmin/SuperadminLayout'
import { getComplejos, createComplejo, toggleComplejo, resetPasswordComplejo, actualizarVencimientoComplejo, editarComplejo } from '../../services/superadminService'
import { getApiErrorMessage } from '../../lib/errors'
import { Button, Input } from '../../components/ui'

// Portal público de Cancha Lista (mientras se valida el producto)
const PORTAL = 'https://canchas.agendacar.cl'

// Fecha local (YYYY-MM-DD) dentro de n días. Sin toISOString: en Chile, pasadas las 21:00 daría el día siguiente.
const enDias = (n) => {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const DIAS_PRUEBA = 15

// Un complejo nuevo parte con la prueba de 15 días ya cargada (se puede cambiar o borrar)
const formVacio = () => ({ nombre: '', slug: '', adminNombre: '', adminEmail: '', adminPassword: '', vencimiento: enDias(DIAS_PRUEBA) })

// Misma lógica de avisos que en los talleres: vencido / vence en ≤ 7 días / con fecha
const vencimientoLabel = (venc) => {
  if (!venc) return null
  const hoy = new Date()
  hoy.setHours(0, 0, 0, 0)
  const fecha = new Date(venc)
  const diff = Math.ceil((fecha - hoy) / (1000 * 60 * 60 * 24))
  const str = fecha.toLocaleDateString('es-CL', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
  if (diff < 0) return { color: 'text-red-600 bg-red-50', label: `Vencido (${str})` }
  if (diff <= 7) return { color: 'text-orange-600 bg-orange-50', label: `Vence en ${diff}d (${str})` }
  return { color: 'text-ink-muted bg-graphite-100', label: str }
}

// "Complejo Los Álamos" → "complejo-los-alamos"
const slugSugerido = (nombre) =>
  nombre.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)

export default function SuperadminComplejos() {
  const [complejos, setComplejos] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState(formVacio)
  const [slugManual, setSlugManual] = useState(false)
  const [formError, setFormError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [showPass, setShowPass] = useState(false)

  const [toggling, setToggling] = useState(null)
  const [confirmDesactivar, setConfirmDesactivar] = useState(null)

  const [editandoVenc, setEditandoVenc] = useState(null) // id del complejo cuya fecha se edita
  const [vencInput, setVencInput] = useState('')
  const [guardandoVenc, setGuardandoVenc] = useState(false)

  const [editando, setEditando] = useState(null) // complejo en edición
  const [editForm, setEditForm] = useState({})
  const [editError, setEditError] = useState('')
  const [guardandoEdit, setGuardandoEdit] = useState(false)

  const [resetId, setResetId] = useState(null)
  const [resetPass, setResetPass] = useState('')
  const [resetError, setResetError] = useState('')
  const [resetOk, setResetOk] = useState('')
  const [guardandoReset, setGuardandoReset] = useState(false)

  useEffect(() => {
    getComplejos()
      .then(setComplejos)
      .catch(err => setError(getApiErrorMessage(err, 'No pudimos cargar los complejos.')))
      .finally(() => setLoading(false))
  }, [])

  const f = (k, v) => setForm(p => ({ ...p, [k]: v }))

  const cerrarForm = () => { setShowForm(false); setFormError(''); setForm(formVacio()); setSlugManual(false); setShowPass(false) }

  const handleCreate = async (e) => {
    e.preventDefault()
    if (guardando) return
    setGuardando(true)
    setFormError('')
    try {
      const nuevo = await createComplejo(form)
      setComplejos(prev => [nuevo, ...prev])
      cerrarForm()
    } catch (err) {
      setFormError(getApiErrorMessage(err, 'No pudimos crear el complejo.'))
    } finally {
      setGuardando(false)
    }
  }

  const handleToggle = async (c) => {
    if (toggling) return
    setToggling(c.id)
    setError('')
    try {
      const r = await toggleComplejo(c.id)
      setComplejos(prev => prev.map(x => (x.id === c.id ? { ...x, activo: r.activo } : x)))
      setConfirmDesactivar(null)
    } catch (err) {
      setError(getApiErrorMessage(err, 'No pudimos actualizar el complejo.'))
    } finally {
      setToggling(null)
    }
  }

  const abrirReset = (id) => { setResetId(id); setResetPass(''); setResetError(''); setResetOk('') }

  const handleReset = async (e) => {
    e.preventDefault()
    if (guardandoReset) return
    setGuardandoReset(true)
    setResetError('')
    try {
      const r = await resetPasswordComplejo(resetId, resetPass)
      setResetOk(`Contraseña actualizada para ${r.email}`)
      setResetPass('')
      window.setTimeout(() => { setResetId(null); setResetOk('') }, 2500)
    } catch (err) {
      setResetError(getApiErrorMessage(err, 'No pudimos resetear la contraseña.'))
    } finally {
      setGuardandoReset(false)
    }
  }

  const iniciarEditVenc = (c) => {
    setEditandoVenc(c.id)
    setVencInput(c.vencimiento ? c.vencimiento.split('T')[0] : '')
  }

  const guardarVenc = async (id, valorOverride) => {
    if (guardandoVenc) return
    setGuardandoVenc(true)
    setError('')
    const valor = valorOverride !== undefined ? valorOverride : vencInput
    try {
      const r = await actualizarVencimientoComplejo(id, valor || null)
      setComplejos(prev => prev.map(x => (x.id === id ? { ...x, vencimiento: r.vencimiento } : x)))
      setEditandoVenc(null)
    } catch (err) {
      setError(getApiErrorMessage(err, 'No pudimos actualizar el vencimiento.'))
    } finally {
      setGuardandoVenc(false)
    }
  }

  const abrirEditar = (c) => {
    setShowForm(false)
    setEditando(c)
    setEditForm({ nombre: c.nombre || '', slug: c.slug || '', direccion: c.direccion || '', whatsapp: c.whatsapp ? `+${c.whatsapp}` : '', adminEmail: c.adminEmail || '' })
    setEditError('')
  }

  const handleEditar = async (e) => {
    e.preventDefault()
    if (guardandoEdit) return
    setGuardandoEdit(true)
    setEditError('')
    try {
      const u = await editarComplejo(editando.id, editForm)
      setComplejos(prev => prev.map(x => (x.id === u.id ? { ...x, ...u } : x)))
      setEditando(null)
    } catch (err) {
      setEditError(getApiErrorMessage(err, 'No pudimos actualizar el complejo.'))
    } finally {
      setGuardandoEdit(false)
    }
  }

  const activos = complejos.filter(c => c.activo).length
  const reservas = complejos.reduce((s, c) => s + (c._count?.reservas || 0), 0)

  return (
    <SuperadminLayout>
      <header className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-ink-soft">Superadmin · Cancha Lista</p>
          <h1 className="mt-1 text-2xl font-bold text-ink">Complejos registrados</h1>
        </div>
        <Button leftIcon={Plus} onClick={() => { setEditando(null); setForm(formVacio()); setShowForm(true) }} size="sm" className="whitespace-nowrap">
          Nuevo complejo
        </Button>
      </header>

      <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          { label: 'Complejos totales', value: complejos.length, icon: Building2 },
          { label: 'Complejos activos', value: activos, icon: CheckCircle2 },
          { label: 'Reservas totales', value: reservas, icon: Users }
        ].map(({ label, value, icon: Icon }) => (
          <div key={label} className="rounded-xl border border-line bg-surface px-4 py-4 shadow-card">
            <div className="flex items-center gap-2 text-ink-muted">
              <Icon className="h-4 w-4" />
              <span className="text-xs font-medium">{label}</span>
            </div>
            <p className="mt-1 text-2xl font-bold text-ink">{loading ? '—' : value}</p>
          </div>
        ))}
      </div>

      {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}

      {showForm && (
        <div className="mt-6 rounded-xl border border-line bg-surface p-5 shadow-card">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-ink">Nuevo complejo</h2>
            <button onClick={cerrarForm} className="text-ink-soft hover:text-ink" aria-label="Cerrar">
              <X className="h-4 w-4" />
            </button>
          </div>
          {formError && <p role="alert" className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{formError}</p>}
          <form onSubmit={handleCreate} className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="cx-nombre" className="block text-xs font-medium text-ink-muted mb-1">Nombre del complejo *</label>
              <Input
                id="cx-nombre"
                value={form.nombre}
                onChange={e => { f('nombre', e.target.value); if (!slugManual) f('slug', slugSugerido(e.target.value)) }}
                placeholder="Complejo Los Álamos"
                maxLength={80}
                required
              />
            </div>
            <div>
              <label htmlFor="cx-slug" className="block text-xs font-medium text-ink-muted mb-1">URL del portal *</label>
              <Input
                id="cx-slug"
                value={form.slug}
                onChange={e => { setSlugManual(true); f('slug', e.target.value.toLowerCase()) }}
                placeholder="los-alamos"
                maxLength={40}
                required
              />
              <p className="mt-1 text-xs text-ink-soft break-all">{PORTAL.replace('https://', '')}/{form.slug || '…'}</p>
            </div>
            <div>
              <label htmlFor="cx-venc" className="block text-xs font-medium text-ink-muted mb-1">Fecha de vencimiento</label>
              <Input id="cx-venc" type="date" value={form.vencimiento} onChange={e => f('vencimiento', e.target.value)} />
              <p className="mt-1 text-xs text-ink-soft">Viene con {DIAS_PRUEBA} días de prueba desde hoy. Cámbiala o bórrala para dejarlo sin fecha.</p>
            </div>
            <div className="sm:col-span-2 border-t border-line pt-3 mt-1">
              <p className="text-xs font-semibold text-ink-muted mb-1 uppercase tracking-wide">Cuenta administradora del complejo</p>
            </div>
            <div>
              <label htmlFor="cx-an" className="block text-xs font-medium text-ink-muted mb-1">Nombre</label>
              <Input id="cx-an" value={form.adminNombre} onChange={e => f('adminNombre', e.target.value)} placeholder="Opcional" />
            </div>
            <div>
              <label htmlFor="cx-ae" className="block text-xs font-medium text-ink-muted mb-1">Email *</label>
              <Input id="cx-ae" type="email" value={form.adminEmail} onChange={e => f('adminEmail', e.target.value)} placeholder="admin@complejo.cl" required />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="cx-ap" className="block text-xs font-medium text-ink-muted mb-1">Contraseña inicial * (mínimo 8 caracteres)</label>
              <div className="relative">
                <Input id="cx-ap" type={showPass ? 'text' : 'password'} value={form.adminPassword} onChange={e => f('adminPassword', e.target.value)} placeholder="••••••••" minLength={8} required className="pr-10" autoComplete="new-password" />
                <button type="button" onClick={() => setShowPass(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink" tabIndex={-1} aria-label={showPass ? 'Ocultar contraseña' : 'Ver contraseña'}>
                  {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <p className="mt-1 text-xs text-ink-soft">Entra en {PORTAL.replace('https://', '')}/admin/login. Quien administra el complejo podrá usarla tal cual; puedes cambiarla después con «Resetear contraseña».</p>
            </div>
            <div className="sm:col-span-2 flex justify-end gap-2 mt-1">
              <Button type="button" variant="secondary" onClick={cerrarForm}>Cancelar</Button>
              <Button type="submit" loading={guardando} leftIcon={Plus}>Crear complejo</Button>
            </div>
          </form>
        </div>
      )}

      {editando && (
        <div className="mt-6 rounded-xl border border-line bg-surface p-5 shadow-card">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-ink">Editar complejo · {editando.nombre}</h2>
            <button onClick={() => setEditando(null)} className="text-ink-soft hover:text-ink" aria-label="Cerrar edición">
              <X className="h-4 w-4" />
            </button>
          </div>
          {editError && <p role="alert" className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{editError}</p>}
          <form onSubmit={handleEditar} className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="ed-nombre" className="block text-xs font-medium text-ink-muted mb-1">Nombre del complejo *</label>
              <Input id="ed-nombre" value={editForm.nombre} onChange={e => setEditForm(p => ({ ...p, nombre: e.target.value }))} maxLength={80} required />
            </div>
            <div>
              <label htmlFor="ed-slug" className="block text-xs font-medium text-ink-muted mb-1">URL del portal *</label>
              <Input id="ed-slug" value={editForm.slug} onChange={e => setEditForm(p => ({ ...p, slug: e.target.value.toLowerCase() }))} maxLength={40} required />
              <p className="mt-1 text-xs text-ink-soft break-all">{PORTAL.replace('https://', '')}/{editForm.slug || '…'}</p>
              {editForm.slug !== editando.slug && (
                <p role="status" className="mt-1 text-xs text-orange-600">Al cambiar la URL, el enlace anterior dejará de funcionar. Avísale al complejo.</p>
              )}
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="ed-dir" className="block text-xs font-medium text-ink-muted mb-1">Ubicación</label>
              <div className="relative">
                <MapPin className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-soft" />
                <Input id="ed-dir" value={editForm.direccion} onChange={e => setEditForm(p => ({ ...p, direccion: e.target.value }))} maxLength={120} placeholder="Av. Pedro de Valdivia 123, Cañete" className="pl-9" />
              </div>
            </div>
            <div>
              <label htmlFor="ed-wa" className="block text-xs font-medium text-ink-muted mb-1">WhatsApp de contacto</label>
              <Input id="ed-wa" type="tel" value={editForm.whatsapp} onChange={e => setEditForm(p => ({ ...p, whatsapp: e.target.value }))} placeholder="+56 9 1234 5678" />
            </div>
            <div>
              <label htmlFor="ed-ae" className="block text-xs font-medium text-ink-muted mb-1">Email del administrador (para iniciar sesión)</label>
              <Input id="ed-ae" type="email" value={editForm.adminEmail} onChange={e => setEditForm(p => ({ ...p, adminEmail: e.target.value }))} />
            </div>
            <div className="sm:col-span-2 flex justify-end gap-2 mt-1">
              <Button type="button" variant="secondary" onClick={() => setEditando(null)}>Cancelar</Button>
              <Button type="submit" loading={guardandoEdit}>Guardar cambios</Button>
            </div>
          </form>
        </div>
      )}

      <div className="mt-6 rounded-xl border border-line bg-surface shadow-card overflow-hidden overflow-x-auto">
        {loading ? (
          <div className="p-6 text-center text-sm text-ink-muted">Cargando…</div>
        ) : complejos.length === 0 ? (
          <div className="p-6 text-center text-sm text-ink-muted">No hay complejos registrados.</div>
        ) : (
          <table className="w-full text-sm min-w-[820px]">
            <thead>
              <tr className="border-b border-line bg-graphite-50 text-left">
                <th className="px-4 py-3 text-xs font-semibold text-ink-muted uppercase tracking-wide">Complejo</th>
                <th className="px-4 py-3 text-xs font-semibold text-ink-muted uppercase tracking-wide">Portal</th>
                <th className="px-4 py-3 text-xs font-semibold text-ink-muted uppercase tracking-wide">Vencimiento</th>
                <th className="px-4 py-3 text-xs font-semibold text-ink-muted uppercase tracking-wide">Canchas</th>
                <th className="px-4 py-3 text-xs font-semibold text-ink-muted uppercase tracking-wide">Reservas</th>
                <th className="px-4 py-3 text-xs font-semibold text-ink-muted uppercase tracking-wide">Estado</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {complejos.map(c => (
                <tr key={c.id} className="align-top hover:bg-graphite-50 transition-colors">
                  <td className="px-4 py-3">
                    <p className="font-medium text-ink">{c.nombre}</p>
                    {c.adminEmail && <p className="text-xs text-ink-soft">🔑 {c.adminEmail}</p>}
                    {resetId === c.id && (
                      <form onSubmit={handleReset} className="mt-2 flex flex-wrap items-center gap-2">
                        <Input
                          type="text"
                          value={resetPass}
                          onChange={e => setResetPass(e.target.value)}
                          placeholder="Nueva contraseña (mín. 8)"
                          minLength={8}
                          required
                          autoComplete="off"
                          aria-label={`Nueva contraseña para ${c.nombre}`}
                          className="text-xs h-8 w-52"
                        />
                        <Button type="submit" size="sm" loading={guardandoReset}>Guardar</Button>
                        <button type="button" onClick={() => setResetId(null)} className="text-xs text-ink-soft hover:text-ink">Cancelar</button>
                        {resetError && <p role="alert" className="w-full text-xs text-red-600">{resetError}</p>}
                        {resetOk && <p role="status" className="w-full text-xs text-green-700">{resetOk}</p>}
                      </form>
                    )}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <a href={`${PORTAL}/${c.slug}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-ink-muted hover:text-ink">
                      <code className="bg-graphite-100 px-1.5 py-0.5 rounded">{c.slug}</code>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  </td>
                  <td className="px-4 py-3">
                    {editandoVenc === c.id ? (
                      <div className="flex items-center gap-1.5">
                        <Input type="date" value={vencInput} onChange={e => setVencInput(e.target.value)} aria-label={`Vencimiento de ${c.nombre}`} className="text-xs py-1 h-7" />
                        <button onClick={() => guardarVenc(c.id)} disabled={guardandoVenc} className="rounded px-2 py-1 text-xs bg-accent-600 text-white hover:bg-accent-700 disabled:opacity-50">OK</button>
                        <button onClick={() => guardarVenc(c.id, '')} disabled={guardandoVenc} title="Quitar fecha" className="rounded px-1.5 py-1 text-xs text-red-500 hover:bg-red-50 disabled:opacity-50 whitespace-nowrap">Sin fecha</button>
                        <button onClick={() => setEditandoVenc(null)} aria-label="Cancelar" className="rounded px-1.5 py-1 text-xs text-ink-soft hover:bg-graphite-100"><X className="h-3 w-3" /></button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        {c.vencimiento ? (
                          <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${vencimientoLabel(c.vencimiento)?.color}`}>
                            <CalendarClock className="h-3 w-3" />
                            {vencimientoLabel(c.vencimiento)?.label}
                          </span>
                        ) : (
                          <span className="text-xs text-ink-soft whitespace-nowrap">Sin fecha</span>
                        )}
                        <button onClick={() => iniciarEditVenc(c)} title="Editar vencimiento" aria-label={`Editar vencimiento de ${c.nombre}`} className="text-ink-soft hover:text-ink">
                          <Pencil className="h-3 w-3" />
                        </button>
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-ink-muted">{c._count?.canchas ?? 0}</td>
                  <td className="px-4 py-3 text-ink-muted">{c._count?.reservas ?? 0}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${c.activo ? 'bg-green-50 text-green-700' : 'bg-graphite-100 text-ink-soft'}`}>
                      <span className={`h-1.5 w-1.5 rounded-full ${c.activo ? 'bg-green-500' : 'bg-graphite-400'}`} />
                      {c.activo ? 'Activo' : 'Inactivo'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {confirmDesactivar === c.id ? (
                      <div className="flex items-center justify-end gap-2 whitespace-nowrap">
                        <span className="text-xs text-ink-muted">¿Desactivar? El portal dejará de funcionar.</span>
                        <button onClick={() => handleToggle(c)} disabled={toggling === c.id} className="rounded px-2 py-1 text-xs font-semibold bg-red-600 text-white hover:bg-red-700 disabled:opacity-50">Sí</button>
                        <button onClick={() => setConfirmDesactivar(null)} className="rounded px-2 py-1 text-xs text-ink-soft hover:bg-graphite-100">No</button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-end gap-1">
                        <button onClick={() => abrirEditar(c)} title="Editar datos del complejo" aria-label={`Editar ${c.nombre}`} className="rounded-lg p-1.5 text-ink-muted transition-colors hover:bg-graphite-100 hover:text-ink">
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button onClick={() => abrirReset(c.id)} title="Resetear contraseña del administrador" aria-label={`Resetear contraseña de ${c.nombre}`} className="rounded-lg p-1.5 text-ink-muted transition-colors hover:bg-graphite-100 hover:text-ink">
                          <RotateCcw className="h-4 w-4" />
                        </button>
                        {c.activo ? (
                          <button onClick={() => setConfirmDesactivar(c.id)} title="Desactivar complejo" aria-label={`Desactivar ${c.nombre}`} className="rounded-lg p-1.5 text-red-500 transition-colors hover:bg-red-50">
                            <PowerOff className="h-4 w-4" />
                          </button>
                        ) : (
                          <button onClick={() => handleToggle(c)} disabled={toggling === c.id} title="Activar complejo" aria-label={`Activar ${c.nombre}`} className="rounded-lg p-1.5 text-green-600 transition-colors hover:bg-green-50 disabled:opacity-50">
                            <Power className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <p className="mt-4 text-xs text-ink-soft">
        Los complejos de Cancha Lista son independientes de los talleres: tienen su propio administrador y sus propios datos.
        Un complejo inactivo no muestra su portal de reservas, pero conserva sus datos. El vencimiento es informativo, igual que en los talleres: el complejo ve un aviso en su panel, pero el acceso solo se corta si tú lo desactivas.
      </p>
    </SuperadminLayout>
  )
}
