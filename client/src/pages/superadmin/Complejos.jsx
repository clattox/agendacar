import { useEffect, useState } from 'react'
import { Building2, CheckCircle2, ExternalLink, Eye, EyeOff, Plus, PowerOff, Power, RotateCcw, Users, X } from 'lucide-react'
import SuperadminLayout from '../../components/superadmin/SuperadminLayout'
import { getComplejos, createComplejo, toggleComplejo, resetPasswordComplejo } from '../../services/superadminService'
import { getApiErrorMessage } from '../../lib/errors'
import { Button, Input } from '../../components/ui'

// Portal público de AgendaCancha (mientras se valida el producto)
const PORTAL = 'https://canchas.agendacar.cl'

const EMPTY_FORM = { nombre: '', slug: '', adminNombre: '', adminEmail: '', adminPassword: '' }

// "Complejo Los Álamos" → "complejo-los-alamos"
const slugSugerido = (nombre) =>
  nombre.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)

export default function SuperadminComplejos() {
  const [complejos, setComplejos] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState(EMPTY_FORM)
  const [slugManual, setSlugManual] = useState(false)
  const [formError, setFormError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [showPass, setShowPass] = useState(false)

  const [toggling, setToggling] = useState(null)
  const [confirmDesactivar, setConfirmDesactivar] = useState(null)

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

  const cerrarForm = () => { setShowForm(false); setFormError(''); setForm(EMPTY_FORM); setSlugManual(false); setShowPass(false) }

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

  const activos = complejos.filter(c => c.activo).length
  const reservas = complejos.reduce((s, c) => s + (c._count?.reservas || 0), 0)

  return (
    <SuperadminLayout>
      <header className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-ink-soft">Superadmin · AgendaCancha</p>
          <h1 className="mt-1 text-2xl font-bold text-ink">Complejos registrados</h1>
        </div>
        <Button leftIcon={Plus} onClick={() => setShowForm(true)} size="sm" className="whitespace-nowrap">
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

      <div className="mt-6 rounded-xl border border-line bg-surface shadow-card overflow-hidden overflow-x-auto">
        {loading ? (
          <div className="p-6 text-center text-sm text-ink-muted">Cargando…</div>
        ) : complejos.length === 0 ? (
          <div className="p-6 text-center text-sm text-ink-muted">No hay complejos registrados.</div>
        ) : (
          <table className="w-full text-sm min-w-[640px]">
            <thead>
              <tr className="border-b border-line bg-graphite-50 text-left">
                <th className="px-4 py-3 text-xs font-semibold text-ink-muted uppercase tracking-wide">Complejo</th>
                <th className="px-4 py-3 text-xs font-semibold text-ink-muted uppercase tracking-wide">Portal</th>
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
        Los complejos de AgendaCancha son independientes de los talleres: tienen su propio administrador y sus propios datos.
        Un complejo inactivo no muestra su portal de reservas, pero conserva sus datos.
      </p>
    </SuperadminLayout>
  )
}
