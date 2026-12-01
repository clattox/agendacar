// Crea un middleware que valida el token de Turnstile contra Cloudflare usando
// el secret guardado en la variable de entorno indicada. Cada producto usa su
// propio widget (y por tanto su propio secret).
const crearVerificador = (nombreVariableSecret) => async (req, res, next) => {
  const token = req.body['cf-turnstile-response']

  if (!token) {
    return res.status(400).json({ error: 'Verificación de seguridad requerida.' })
  }

  const secret = process.env[nombreVariableSecret]
  if (!secret) {
    // Falla cerrado: sin secret no se puede verificar, así que no se deja pasar.
    console.error(`[Turnstile] Falta la variable de entorno ${nombreVariableSecret}`)
    return res.status(500).json({ error: 'Error al verificar la seguridad. Intenta de nuevo.' })
  }

  try {
    const response = await fetch(
      'https://challenges.cloudflare.com/turnstile/v0/siteverify',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          secret,
          response: token,
          remoteip: req.ip
        })
      }
    )

    const data = await response.json()

    if (!data.success) {
      return res.status(400).json({
        error: 'Verificación de seguridad fallida. Recarga la página e intenta de nuevo.',
        codes: data['error-codes']
      })
    }

    next()
  } catch (err) {
    console.error('[Turnstile] Error al verificar token:', err)
    return res.status(500).json({ error: 'Error al verificar la seguridad. Intenta de nuevo.' })
  }
}

// AgendaCar: se importa directamente, igual que antes.
const verifyTurnstile = crearVerificador('TURNSTILE_SECRET_KEY')
// Cancha Lista (módulo /api/ac): widget propio con su propio secret.
verifyTurnstile.ac = crearVerificador('TURNSTILE_SECRET_KEY_AC')

module.exports = verifyTurnstile
