// controllers/ac/_email.js — correos de Cancha Lista (Resend, el mismo servicio que usa AgendaCar)
// Nunca debe romper la creación de una reserva: todo error se registra y se ignora.
const { Resend } = require('resend')
const { PrismaClient } = require('@prisma/client')
const prisma = new PrismaClient()

const MAIL_FROM = process.env.MAIL_FROM_AC || 'Cancha Lista <reservas@agendacar.cl>'
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// Los textos vienen de clientes: se escapan antes de entrar al HTML del correo
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const clp = (n) => '$' + Number(n || 0).toLocaleString('es-CL')

const baseEmail = (contenido) => `<!DOCTYPE html>
<html lang="es"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>Cancha Lista</title></head>
<body style="margin:0;padding:0;background:#f0f4f0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f0f4f0;padding:32px 16px;"><tr><td align="center">
    <table width="100%" style="max-width:520px;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #dde5dd;">
      <tr><td style="background:#14532d;padding:20px 28px;">
        <span style="color:#ffffff;font-size:16px;font-weight:800;letter-spacing:-0.3px;">Cancha<span style="color:#4ade80;">Lista</span></span>
      </td></tr>
      <tr><td style="padding:28px;">${contenido}</td></tr>
      <tr><td style="background:#f9fafb;border-top:1px solid #e4e4e7;padding:16px 28px;text-align:center;">
        <p style="margin:0;font-size:11px;color:#9ca3af;">Este correo fue generado automáticamente por Cancha Lista</p>
      </td></tr>
    </table>
  </td></tr></table>
</body></html>`

const fila = (label, valor) => `
  <tr><td style="padding:8px 0;border-bottom:1px solid #f3f4f6;">
    <span style="font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:0.06em;color:#9ca3af;">${label}</span>
    <p style="margin:3px 0 0;font-size:14px;font-weight:600;color:#111827;">${valor}</p>
  </td></tr>`

const fechaTexto = (fecha) => new Date(fecha).toLocaleDateString('es-CL', {
  weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC'
})

const datosReserva = (r, canchaNombre) => `
  ${fila('Cancha', esc(canchaNombre))}
  ${fila('Fecha', esc(fechaTexto(r.fecha)))}
  ${fila('Horario', `${esc(r.horaInicio)} – ${esc(r.horaFin)}`)}
  ${r.sinCosto ? '' : (r.precio > 0 ? fila('Tarifa', clp(r.precio)) : '')}`

const htmlCliente = ({ reserva, tenant, canchaNombre }) => baseEmail(`
  <h1 style="margin:0 0 4px;font-size:20px;font-weight:700;color:#111827;">Tu reserva está confirmada</h1>
  <p style="margin:0 0 20px;font-size:14px;color:#6b7280;">Hola ${esc(reserva.nombre)}, te esperamos en <strong style="color:#111827;">${esc(tenant.nombre)}</strong>.</p>
  <table width="100%" cellpadding="0" cellspacing="0">${datosReserva(reserva, canchaNombre)}</table>
  ${tenant.direccion ? `<p style="margin:16px 0 0;font-size:13px;color:#374151;">📍 ${esc(tenant.direccion)}</p>` : ''}
  ${tenant.datosPago && reserva.precio > 0 && !reserva.sinCosto ? `
  <div style="margin:20px 0 0;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;padding:14px 16px;">
    <p style="margin:0 0 6px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:#166534;">Para pagar tu reserva</p>
    <p style="margin:0;font-size:13px;color:#14532d;white-space:pre-line;">${esc(tenant.datosPago)}</p>
  </div>` : ''}
  ${tenant.whatsapp ? `<p style="margin:20px 0 0;font-size:13px;color:#6b7280;">¿Necesitas cancelar o cambiar tu hora? Escríbenos por <a href="https://wa.me/${esc(tenant.whatsapp)}" style="color:#16a34a;font-weight:700;text-decoration:none;">WhatsApp</a>.</p>` : ''}
  <p style="margin:20px 0 0;font-size:12px;color:#9ca3af;">Reserva #${reserva.id}</p>`)

const htmlComplejo = ({ reserva, canchaNombre }) => baseEmail(`
  <h1 style="margin:0 0 4px;font-size:20px;font-weight:700;color:#111827;">Nueva reserva recibida</h1>
  <p style="margin:0 0 20px;font-size:14px;color:#6b7280;">${esc(reserva.nombre)} reservó una cancha desde tu portal.</p>
  <table width="100%" cellpadding="0" cellspacing="0">
    ${fila('Cliente', esc(reserva.nombre))}
    ${fila('Teléfono', esc(reserva.telefono))}
    ${reserva.email ? fila('Correo', esc(reserva.email)) : ''}
    ${datosReserva(reserva, canchaNombre)}
    ${reserva.notas ? fila('Notas', esc(reserva.notas)) : ''}
  </table>
  <p style="margin:20px 0 0;font-size:12px;color:#9ca3af;">Reserva #${reserva.id} · Gestiónala desde tu panel de Cancha Lista.</p>`)

// reserva: registro ReservaAc recién creado (con cancha.nombre). origen: 'portal' avisa también al complejo.
async function notificarReserva (reserva, { origen = 'portal' } = {}) {
  try {
    if (!process.env.RESEND_API_KEY) {
      console.warn('[AC Email] RESEND_API_KEY no configurada — correos desactivados')
      return
    }
    const tenant = await prisma.tenantAc.findUnique({
      where: { id: reserva.tenantId },
      select: { nombre: true, direccion: true, whatsapp: true, datosPago: true, emailAvisos: true }
    })
    if (!tenant) return
    const canchaNombre = reserva.cancha?.nombre || 'Cancha'
    const resend = new Resend(process.env.RESEND_API_KEY)
    const envios = []
    const enviar = (etiqueta, datos) => resend.emails.send({ from: MAIL_FROM, ...datos })
      .then(r => { if (r.error) console.error(`[AC Email] ${etiqueta}:`, r.error) })
      .catch(err => console.error(`[AC Email] ${etiqueta}:`, err.message))

    // 1. Confirmación al cliente (solo si dejó un correo válido)
    if (reserva.email && EMAIL_RE.test(reserva.email)) {
      envios.push(enviar('cliente', {
        to: reserva.email,
        subject: `Reserva confirmada — ${tenant.nombre}`,
        html: htmlCliente({ reserva, tenant, canchaNombre })
      }))
    }

    // 2. Aviso al complejo cuando la reserva viene del portal público:
    //    al correo de avisos si lo configuró; si no, a los correos de sus administradores
    if (origen === 'portal') {
      let to = []
      if (tenant.emailAvisos && EMAIL_RE.test(tenant.emailAvisos)) {
        to = [tenant.emailAvisos]
      } else {
        const admins = await prisma.usuarioAc.findMany({ where: { tenantId: reserva.tenantId }, select: { email: true } })
        to = admins.map(a => a.email).filter(e => EMAIL_RE.test(e || ''))
      }
      if (to.length) {
        envios.push(enviar('complejo', {
          to,
          reply_to: reserva.email && EMAIL_RE.test(reserva.email) ? reserva.email : undefined,
          subject: `Nueva reserva — ${reserva.nombre} (${canchaNombre}, ${reserva.horaInicio})`,
          html: htmlComplejo({ reserva, canchaNombre })
        }))
      }
    }
    await Promise.allSettled(envios)
  } catch (err) {
    console.error('[AC Email] error inesperado:', err.message)
  }
}

module.exports = { notificarReserva, EMAIL_RE }
