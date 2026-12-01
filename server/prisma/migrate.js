/**
 * Script de migración manual para AgendaCar.
 * Ejecutar en Render con: node prisma/migrate.js
 *
 * Todas las sentencias son idempotentes (IF NOT EXISTS / IF NOT EXISTS).
 * Se puede correr más de una vez sin problemas.
 */
require('dotenv').config()
const { PrismaClient } = require('@prisma/client')

const prisma = new PrismaClient()

async function main () {
  console.log('[migrate] Iniciando migraciones pendientes...')

  // ── Migración: add_capacidad_y_slots ────────────────────────────────────────
  console.log('[migrate] add_capacidad_y_slots...')

  await prisma.$executeRawUnsafe(`
    ALTER TABLE "Tenant"
      ADD COLUMN IF NOT EXISTS "capacidad" INTEGER NOT NULL DEFAULT 1
  `)

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "SlotDisponible" (
      "id"        SERIAL PRIMARY KEY,
      "diaSemana" INTEGER NOT NULL,
      "hora"      TEXT    NOT NULL,
      "tenantId"  INTEGER NOT NULL,
      CONSTRAINT "SlotDisponible_tenantId_fkey"
        FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id")
        ON DELETE RESTRICT ON UPDATE CASCADE
    )
  `)

  await prisma.$executeRawUnsafe(`
    CREATE UNIQUE INDEX IF NOT EXISTS "SlotDisponible_tenantId_diaSemana_hora_key"
      ON "SlotDisponible"("tenantId", "diaSemana", "hora")
  `)

  // ── Migración: add_direccion_tenant ─────────────────────────────────────────
  console.log('[migrate] add_direccion_tenant...')

  await prisma.$executeRawUnsafe(`
    ALTER TABLE "Tenant"
      ADD COLUMN IF NOT EXISTS "direccion" TEXT
  `)

  // ── Migración: modulo_inspeccion ─────────────────────────────────────────────
  console.log('[migrate] modulo_inspeccion...')

  await prisma.$executeRawUnsafe(`
    ALTER TABLE "Tenant"
      ADD COLUMN IF NOT EXISTS "inspeccionActiva" BOOLEAN NOT NULL DEFAULT true
  `)

  await prisma.$executeRawUnsafe(`
    ALTER TABLE "Servicio"
      ADD COLUMN IF NOT EXISTS "requiereInspeccion" BOOLEAN NOT NULL DEFAULT false
  `)

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "Inspeccion" (
      "id"                SERIAL PRIMARY KEY,
      "reservaId"         INTEGER NOT NULL UNIQUE,
      "tenantId"          INTEGER NOT NULL,
      "realizadaPorId"    INTEGER,
      "observaciones"     TEXT,
      "clienteConfirmo"   BOOLEAN NOT NULL DEFAULT false,
      "fechaConfirmacion" TIMESTAMPTZ,
      "createdAt"         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      "updatedAt"         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT "Inspeccion_reservaId_fkey"
        FOREIGN KEY ("reservaId") REFERENCES "Reserva"("id")
        ON DELETE CASCADE ON UPDATE CASCADE,
      CONSTRAINT "Inspeccion_realizadaPorId_fkey"
        FOREIGN KEY ("realizadaPorId") REFERENCES "Usuario"("id")
        ON DELETE SET NULL ON UPDATE CASCADE
    )
  `)

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "DanoInspeccion" (
      "id"           SERIAL PRIMARY KEY,
      "inspeccionId" INTEGER NOT NULL,
      "tipo"         TEXT NOT NULL,
      "vista"        TEXT NOT NULL,
      "posX"         FLOAT8 NOT NULL,
      "posY"         FLOAT8 NOT NULL,
      "ubicacion"    TEXT,
      "descripcion"  TEXT,
      "createdAt"    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT "DanoInspeccion_inspeccionId_fkey"
        FOREIGN KEY ("inspeccionId") REFERENCES "Inspeccion"("id")
        ON DELETE CASCADE ON UPDATE CASCADE
    )
  `)

  // ── Migración: add_trabajadores ─────────────────────────────────────────────
  console.log('[migrate] add_trabajadores...')

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "Trabajador" (
      "id"        SERIAL PRIMARY KEY,
      "nombre"    TEXT    NOT NULL,
      "cargo"     TEXT,
      "activo"    BOOLEAN NOT NULL DEFAULT true,
      "tenantId"  INTEGER NOT NULL,
      "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
      CONSTRAINT "Trabajador_tenantId_fkey"
        FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id")
        ON DELETE RESTRICT ON UPDATE CASCADE
    )
  `)

  await prisma.$executeRawUnsafe(`
    ALTER TABLE "Inspeccion"
      ADD COLUMN IF NOT EXISTS "trabajadorId" INTEGER
  `)

  await prisma.$executeRawUnsafe(`
    DO $$ BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'Inspeccion_trabajadorId_fkey'
      ) THEN
        ALTER TABLE "Inspeccion"
          ADD CONSTRAINT "Inspeccion_trabajadorId_fkey"
          FOREIGN KEY ("trabajadorId") REFERENCES "Trabajador"("id")
          ON DELETE SET NULL ON UPDATE CASCADE;
      END IF;
    END $$;
  `)

  // ── Migración: reserva_trabajadores (many-to-many) ──────────────────────────
  console.log('[migrate] reserva_trabajadores...')

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "_ReservaTrabajador" (
      "A" INTEGER NOT NULL,
      "B" INTEGER NOT NULL,
      CONSTRAINT "_ReservaTrabajador_A_fkey"
        FOREIGN KEY ("A") REFERENCES "Reserva"("id")
        ON DELETE CASCADE ON UPDATE CASCADE,
      CONSTRAINT "_ReservaTrabajador_B_fkey"
        FOREIGN KEY ("B") REFERENCES "Trabajador"("id")
        ON DELETE CASCADE ON UPDATE CASCADE
    )
  `)

  await prisma.$executeRawUnsafe(`
    CREATE UNIQUE INDEX IF NOT EXISTS "_ReservaTrabajador_AB_unique"
      ON "_ReservaTrabajador"("A", "B")
  `)

  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "_ReservaTrabajador_B_index"
      ON "_ReservaTrabajador"("B")
  `)

  // ── Migración: catalogo_vehiculos ────────────────────────────────────────────
  console.log('[migrate] catalogo_vehiculos...')

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "CatalogoVehiculo" (
      "id"       SERIAL       NOT NULL,
      "marca"    TEXT         NOT NULL,
      "modelo"   TEXT         NOT NULL DEFAULT '',
      "tenantId" INTEGER      NOT NULL,
      CONSTRAINT "CatalogoVehiculo_pkey" PRIMARY KEY ("id"),
      CONSTRAINT "CatalogoVehiculo_tenantId_fkey"
        FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id")
        ON DELETE CASCADE ON UPDATE CASCADE
    )
  `)

  await prisma.$executeRawUnsafe(`
    CREATE UNIQUE INDEX IF NOT EXISTS "CatalogoVehiculo_marca_modelo_tenantId_key"
      ON "CatalogoVehiculo"("marca", "modelo", "tenantId")
  `)

  // ── Migración: cierre_atencion ───────────────────────────────────────────────
  console.log('[migrate] cierre_atencion...')

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "CierreAtencion" (
      "id"        SERIAL       NOT NULL,
      "reservaId" INTEGER      NOT NULL,
      "tenantId"  INTEGER      NOT NULL,
      "notas"     TEXT,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "CierreAtencion_pkey" PRIMARY KEY ("id"),
      CONSTRAINT "CierreAtencion_reservaId_fkey"
        FOREIGN KEY ("reservaId") REFERENCES "Reserva"("id") ON DELETE CASCADE ON UPDATE CASCADE
    )
  `)
  await prisma.$executeRawUnsafe(`
    CREATE UNIQUE INDEX IF NOT EXISTS "CierreAtencion_reservaId_key"
      ON "CierreAtencion"("reservaId")
  `)
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "ItemCierre" (
      "id"          SERIAL       NOT NULL,
      "cierreId"    INTEGER      NOT NULL,
      "descripcion" TEXT         NOT NULL,
      "valor"       DOUBLE PRECISION NOT NULL DEFAULT 0,
      CONSTRAINT "ItemCierre_pkey" PRIMARY KEY ("id"),
      CONSTRAINT "ItemCierre_cierreId_fkey"
        FOREIGN KEY ("cierreId") REFERENCES "CierreAtencion"("id") ON DELETE CASCADE ON UPDATE CASCADE
    )
  `)

  // ── Migración: cotizacion ────────────────────────────────────────────────────
  console.log('[migrate] cotizacion...')

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "Cotizacion" (
      "id"        SERIAL       NOT NULL,
      "reservaId" INTEGER      NOT NULL,
      "tenantId"  INTEGER      NOT NULL,
      "notas"     TEXT,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "Cotizacion_pkey" PRIMARY KEY ("id"),
      CONSTRAINT "Cotizacion_reservaId_fkey"
        FOREIGN KEY ("reservaId") REFERENCES "Reserva"("id") ON DELETE CASCADE ON UPDATE CASCADE
    )
  `)
  await prisma.$executeRawUnsafe(`
    CREATE UNIQUE INDEX IF NOT EXISTS "Cotizacion_reservaId_key"
      ON "Cotizacion"("reservaId")
  `)
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "ItemCotizacion" (
      "id"           SERIAL           NOT NULL,
      "cotizacionId" INTEGER          NOT NULL,
      "descripcion"  TEXT             NOT NULL,
      "valor"        DOUBLE PRECISION NOT NULL DEFAULT 0,
      CONSTRAINT "ItemCotizacion_pkey" PRIMARY KEY ("id"),
      CONSTRAINT "ItemCotizacion_cotizacionId_fkey"
        FOREIGN KEY ("cotizacionId") REFERENCES "Cotizacion"("id") ON DELETE CASCADE ON UPDATE CASCADE
    )
  `)

  // ── Recordatorio diario ───────────────────────────────────────────────────
  console.log('[migrate] recordatorio_tenant...')
  await prisma.$executeRawUnsafe(`
    ALTER TABLE "Tenant"
    ADD COLUMN IF NOT EXISTS "recordatorioActivo" BOOLEAN NOT NULL DEFAULT false
  `)
  await prisma.$executeRawUnsafe(`
    ALTER TABLE "Tenant"
    ADD COLUMN IF NOT EXISTS "recordatorioHora" INTEGER NOT NULL DEFAULT 20
  `)
  await prisma.$executeRawUnsafe(`
    ALTER TABLE "Tenant"
    ADD COLUMN IF NOT EXISTS "recordatorioDias" TEXT NOT NULL DEFAULT '1,2,3,4,5'
  `)

  // ── Migración: datos de emisión de cotizaciones ──────────────────────────────
  console.log('[migrate] cotizacion_campos_profesionales...')
  await prisma.$executeRawUnsafe(`ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "rut" TEXT`)
  await prisma.$executeRawUnsafe(`ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "banco" TEXT`)
  await prisma.$executeRawUnsafe(`ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "tipoCuenta" TEXT`)
  await prisma.$executeRawUnsafe(`ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "numeroCuenta" TEXT`)
  await prisma.$executeRawUnsafe(`ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "cotizacionValidez" INTEGER NOT NULL DEFAULT 15`)
  await prisma.$executeRawUnsafe(`ALTER TABLE "Cotizacion" ADD COLUMN IF NOT EXISTS "numero" INTEGER`)
  await prisma.$executeRawUnsafe(`ALTER TABLE "Cotizacion" ADD COLUMN IF NOT EXISTS "clienteRut" TEXT`)
  await prisma.$executeRawUnsafe(`ALTER TABLE "Cotizacion" ADD COLUMN IF NOT EXISTS "clienteDireccion" TEXT`)
  await prisma.$executeRawUnsafe(`ALTER TABLE "Cotizacion" ADD COLUMN IF NOT EXISTS "clienteComuna" TEXT`)
  await prisma.$executeRawUnsafe(`ALTER TABLE "Cotizacion" ADD COLUMN IF NOT EXISTS "incluyeIva" BOOLEAN NOT NULL DEFAULT false`)
  await prisma.$executeRawUnsafe(`ALTER TABLE "ItemCotizacion" ADD COLUMN IF NOT EXISTS "cantidad" INTEGER NOT NULL DEFAULT 1`)
  await prisma.$executeRawUnsafe(`ALTER TABLE "ItemCierre" ADD COLUMN IF NOT EXISTS "cantidad" INTEGER NOT NULL DEFAULT 1`)
  await prisma.$executeRawUnsafe(`ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "cotizacionDesde" INTEGER NOT NULL DEFAULT 1`)

  // ── Migración: egresos ───────────────────────────────────────────────────────
  console.log('[migrate] egresos...')
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "Egreso" (
      "id"          SERIAL PRIMARY KEY,
      "tenantId"    INTEGER NOT NULL REFERENCES "Tenant"("id") ON DELETE CASCADE,
      "fecha"       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      "descripcion" TEXT NOT NULL,
      "monto"       DOUBLE PRECISION NOT NULL,
      "createdAt"   TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `)

  // ── Migración: categoria y color por taller ──────────────────────────────────
  console.log('[migrate] categoria_color_tenant...')
  await prisma.$executeRawUnsafe(`
    ALTER TABLE "Tenant"
    ADD COLUMN IF NOT EXISTS "categoria" TEXT NOT NULL DEFAULT 'generica'
  `)
  await prisma.$executeRawUnsafe(`
    ALTER TABLE "Tenant"
    ADD COLUMN IF NOT EXISTS "colorPrimario" TEXT NOT NULL DEFAULT '#f59e0b'
  `)

  // ── Migración: cierre_iva_total ──────────────────────────────────────────────
  console.log('[migrate] cierre_iva_total...')
  await prisma.$executeRawUnsafe(`
    ALTER TABLE "CierreAtencion"
    ADD COLUMN IF NOT EXISTS "incluyeIva" BOOLEAN NOT NULL DEFAULT true
  `)
  await prisma.$executeRawUnsafe(`
    ALTER TABLE "CierreAtencion"
    ADD COLUMN IF NOT EXISTS "total" DOUBLE PRECISION NOT NULL DEFAULT 0
  `)

  // ── Migración: cotizacion_fecha_emision ─────────────────────────────────────
  console.log('[migrate] cotizacion_fecha_emision...')
  await prisma.$executeRawUnsafe(`
    ALTER TABLE "Cotizacion"
    ADD COLUMN IF NOT EXISTS "fechaEmision" TIMESTAMPTZ
  `)

  // ── Migración: cotizacion_link_evidencia ─────────────────────────────────────
  console.log('[migrate] cotizacion_link_evidencia...')
  await prisma.$executeRawUnsafe(`
    ALTER TABLE "Cotizacion"
    ADD COLUMN IF NOT EXISTS "linkEvidencia" TEXT
  `)

  // ── Migración: cotizacion_hora_ingreso ───────────────────────────────────────
  console.log('[migrate] cotizacion_hora_ingreso...')
  await prisma.$executeRawUnsafe(`
    ALTER TABLE "Cotizacion"
    ADD COLUMN IF NOT EXISTS "horaIngreso" TEXT
  `)

  // ── Corrección puntual: folio duplicado #116 → reserva PFWP45 del 04-nov-2026
  // La cotización de PFWP45 (lavado+tapiz, 4-nov) quedó con número 116 igual que
  // otra cotización. Se corrige a 118. La condición es exacta para ser idempotente:
  // solo actúa si TODAVÍA tiene numero=116 y es la reserva correcta.
  console.log('[migrate] correccion_folio_pfwp45...')
  await prisma.$executeRawUnsafe(`
    UPDATE "Cotizacion" c
    SET    "numero" = 118
    FROM   "Reserva" r
    WHERE  c."reservaId" = r.id
      AND  r.patente     = 'PFWP45'
      AND  r.fecha >= '2026-11-04T00:00:00Z'
      AND  r.fecha <  '2026-11-05T00:00:00Z'
      AND  c."numero"    = 116
  `)

  // ── Migración: alertas de documentos de flota ────────────────────────────────
  console.log('[migrate] alerta_documentos_flota...')
  await prisma.$executeRawUnsafe(`
    ALTER TABLE "Tenant"
    ADD COLUMN IF NOT EXISTS "alertaDocActiva" BOOLEAN NOT NULL DEFAULT false
  `)
  await prisma.$executeRawUnsafe(`
    ALTER TABLE "Tenant"
    ADD COLUMN IF NOT EXISTS "alertaDocDias" TEXT NOT NULL DEFAULT '20,10,5'
  `)
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "AlertaDocumentoLog" (
      "id"           TEXT        NOT NULL,
      "tenantId"     INTEGER     NOT NULL,
      "documentoId"  TEXT        NOT NULL,
      "diasRestantes" INTEGER    NOT NULL,
      "enviadoEn"    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT "AlertaDocumentoLog_pkey" PRIMARY KEY ("id")
    )
  `)
  await prisma.$executeRawUnsafe(`
    CREATE UNIQUE INDEX IF NOT EXISTS "AlertaDocumentoLog_documentoId_diasRestantes_key"
      ON "AlertaDocumentoLog"("documentoId", "diasRestantes")
  `)
  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "AlertaDocumentoLog_tenantId_idx"
      ON "AlertaDocumentoLog"("tenantId")
  `)

  // ── Migración: permiso_circulacion_cuotas + eliminar nroLicencia ────────────
  console.log('[migrate] permiso_circulacion_cuotas...')
  await prisma.$executeRawUnsafe(`
    ALTER TABLE "VehiculoDocumento"
    ADD COLUMN IF NOT EXISTS "cuotas" INTEGER NOT NULL DEFAULT 1
  `)
  await prisma.$executeRawUnsafe(`
    ALTER TABLE "VehiculoDocumento"
    ADD COLUMN IF NOT EXISTS "segundaCuotaPagada" BOOLEAN NOT NULL DEFAULT false
  `)
  await prisma.$executeRawUnsafe(`
    ALTER TABLE "VehiculoDocumento"
    ADD COLUMN IF NOT EXISTS "segundaCuotaFecha" DATE
  `)

  // ── Migración: saldo cupón electrónico por vehículo ─────────────────────────
  console.log('[migrate] saldo_cupon_vehiculo...')
  await prisma.$executeRawUnsafe(`
    ALTER TABLE "FlotaVehiculo"
    ADD COLUMN IF NOT EXISTS "saldoCupon" INTEGER NOT NULL DEFAULT 0
  `)

// ── Plantillas y planes de mantención programada ─────────────────────────────
  console.log('[migrate] plantilla_mantencion...')
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "PlantillaMantencion" (
      "id"           TEXT NOT NULL,
      "tenantId"     INTEGER NOT NULL,
      "nombre"       TEXT NOT NULL,
      "tipoRef"      TEXT,
      "intervalKm"   INTEGER,
      "intervalDias" INTEGER,
      "activa"       BOOLEAN NOT NULL DEFAULT true,
      "createdAt"    TIMESTAMPTZ NOT NULL DEFAULT now(),
      CONSTRAINT "PlantillaMantencion_pkey" PRIMARY KEY ("id")
    )
  `)
  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "PlantillaMantencion_tenantId_idx"
      ON "PlantillaMantencion"("tenantId")
  `)
  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "PlantillaMantencion_tenantId_activa_idx"
      ON "PlantillaMantencion"("tenantId", "activa")
  `)

  console.log('[migrate] plan_mantencion_vehiculo...')
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "PlanMantencionVehiculo" (
      "id"            TEXT NOT NULL,
      "tenantId"      INTEGER NOT NULL,
      "vehiculoId"    TEXT NOT NULL,
      "plantillaId"   TEXT NOT NULL,
      "kmBase"        INTEGER,
      "fechaBase"     TIMESTAMPTZ,
      "kmProximo"     INTEGER,
      "fechaProxima"  TIMESTAMPTZ,
      "activo"        BOOLEAN NOT NULL DEFAULT true,
      "notas"         TEXT,
      "createdAt"     TIMESTAMPTZ NOT NULL DEFAULT now(),
      "updatedAt"     TIMESTAMPTZ NOT NULL DEFAULT now(),
      CONSTRAINT "PlanMantencionVehiculo_pkey" PRIMARY KEY ("id"),
      CONSTRAINT "PlanMantencionVehiculo_vehiculoId_fkey"
        FOREIGN KEY ("vehiculoId") REFERENCES "FlotaVehiculo"("id")
        ON DELETE CASCADE ON UPDATE CASCADE,
      CONSTRAINT "PlanMantencionVehiculo_plantillaId_fkey"
        FOREIGN KEY ("plantillaId") REFERENCES "PlantillaMantencion"("id")
        ON DELETE RESTRICT ON UPDATE CASCADE
    )
  `)
  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "PlanMantencionVehiculo_tenantId_idx"
      ON "PlanMantencionVehiculo"("tenantId")
  `)
  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "PlanMantencionVehiculo_vehiculoId_idx"
      ON "PlanMantencionVehiculo"("vehiculoId")
  `)
  await prisma.$executeRawUnsafe(`
    CREATE UNIQUE INDEX IF NOT EXISTS "PlanMantencionVehiculo_vehiculoId_plantillaId_key"
      ON "PlanMantencionVehiculo"("vehiculoId", "plantillaId")
  `)

// ── Migración: fecha_llegada_traslado ────────────────────────────────────────
  console.log('[migrate] fecha_llegada_traslado...')

  await prisma.$executeRawUnsafe(`
    ALTER TABLE "TrasladoRegistro"
      ADD COLUMN IF NOT EXISTS "fechaLlegada" TIMESTAMPTZ
  `)

// ────────────────────────────────────────────────────────────────────────────
// ── Migración: fecha_salida_traslado ─────────────────────────────────────────
  console.log('[migrate] fecha_salida_traslado...')

  await prisma.$executeRawUnsafe(`
    ALTER TABLE "TrasladoRegistro"
      ADD COLUMN IF NOT EXISTS "fechaSalida" TIMESTAMPTZ
  `)

  // ── AgendaCancha — tablas con sufijo _ac ────────────────────────────────────
  console.log('[migrate] agendacancha_tables...')

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "tenant_ac" (
      "id"        SERIAL PRIMARY KEY,
      "nombre"    TEXT NOT NULL,
      "slug"      TEXT NOT NULL UNIQUE,
      "activo"    BOOLEAN NOT NULL DEFAULT true,
      "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `)

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "usuario_ac" (
      "id"        SERIAL PRIMARY KEY,
      "email"     TEXT NOT NULL UNIQUE,
      "password"  TEXT NOT NULL,
      "nombre"    TEXT NOT NULL,
      "rol"       TEXT NOT NULL DEFAULT 'admin',
      "tenantId"  INTEGER NOT NULL REFERENCES "tenant_ac"("id"),
      "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `)
  await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "usuario_ac_tenantId" ON "usuario_ac"("tenantId")`)

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "cancha_ac" (
      "id"       SERIAL PRIMARY KEY,
      "nombre"   TEXT NOT NULL,
      "deporte"  TEXT NOT NULL DEFAULT 'fútbol',
      "activa"   BOOLEAN NOT NULL DEFAULT true,
      "tenantId" INTEGER NOT NULL REFERENCES "tenant_ac"("id")
    )
  `)
  await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "cancha_ac_tenantId" ON "cancha_ac"("tenantId")`)

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "horario_ac" (
      "id"         SERIAL PRIMARY KEY,
      "diaSemana"  INTEGER NOT NULL,
      "horaInicio" TEXT NOT NULL,
      "horaFin"    TEXT NOT NULL,
      "activo"     BOOLEAN NOT NULL DEFAULT true,
      "tenantId"   INTEGER NOT NULL REFERENCES "tenant_ac"("id")
    )
  `)
  await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "horario_ac_tenantId" ON "horario_ac"("tenantId")`)

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "bloqueo_ac" (
      "id"         SERIAL PRIMARY KEY,
      "fecha"      TIMESTAMPTZ NOT NULL,
      "horaInicio" TEXT,
      "horaFin"    TEXT,
      "motivo"     TEXT,
      "canchaId"   INTEGER REFERENCES "cancha_ac"("id"),
      "tenantId"   INTEGER NOT NULL REFERENCES "tenant_ac"("id")
    )
  `)
  await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "bloqueo_ac_tenantId" ON "bloqueo_ac"("tenantId")`)

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "reserva_ac" (
      "id"         SERIAL PRIMARY KEY,
      "nombre"     TEXT NOT NULL,
      "telefono"   TEXT NOT NULL,
      "email"      TEXT,
      "fecha"      TIMESTAMPTZ NOT NULL,
      "horaInicio" TEXT NOT NULL,
      "horaFin"    TEXT NOT NULL,
      "estado"     TEXT NOT NULL DEFAULT 'confirmada',
      "notas"      TEXT,
      "canchaId"   INTEGER NOT NULL REFERENCES "cancha_ac"("id"),
      "tenantId"   INTEGER NOT NULL REFERENCES "tenant_ac"("id"),
      "createdAt"  TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `)
  await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "reserva_ac_tenantId" ON "reserva_ac"("tenantId")`)
  await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "reserva_ac_canchaId" ON "reserva_ac"("canchaId")`)
  await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "reserva_ac_fecha" ON "reserva_ac"("fecha")`)

  // ── AgendaCancha: duración de bloque por cancha (minutos) ──────────────────
  console.log('[migrate] add_duracion_cancha_ac...')
  await prisma.$executeRawUnsafe(`
    ALTER TABLE "cancha_ac"
      ADD COLUMN IF NOT EXISTS "duracionMin" INTEGER NOT NULL DEFAULT 60
  `)

  // ── AgendaCancha: perfil del complejo (WhatsApp de contacto y logo) ─────────
  console.log('[migrate] add_perfil_tenant_ac...')
  await prisma.$executeRawUnsafe(`ALTER TABLE "tenant_ac" ADD COLUMN IF NOT EXISTS "whatsapp" TEXT`)
  await prisma.$executeRawUnsafe(`ALTER TABLE "tenant_ac" ADD COLUMN IF NOT EXISTS "logo" TEXT`)
  await prisma.$executeRawUnsafe(`ALTER TABLE "tenant_ac" ADD COLUMN IF NOT EXISTS "direccion" TEXT`)

  // ── AgendaCancha: control de pagos (etapa 1, manual) ───────────────────────
  console.log('[migrate] add_pagos_ac...')
  await prisma.$executeRawUnsafe(`ALTER TABLE "cancha_ac" ADD COLUMN IF NOT EXISTS "precio" INTEGER NOT NULL DEFAULT 0`)
  await prisma.$executeRawUnsafe(`ALTER TABLE "tenant_ac" ADD COLUMN IF NOT EXISTS "datosPago" TEXT`)
  await prisma.$executeRawUnsafe(`ALTER TABLE "reserva_ac" ADD COLUMN IF NOT EXISTS "precio" INTEGER NOT NULL DEFAULT 0`)
  await prisma.$executeRawUnsafe(`ALTER TABLE "reserva_ac" ADD COLUMN IF NOT EXISTS "montoPagado" INTEGER NOT NULL DEFAULT 0`)
  await prisma.$executeRawUnsafe(`ALTER TABLE "reserva_ac" ADD COLUMN IF NOT EXISTS "metodoPago" TEXT`)

  await prisma.$executeRawUnsafe(`ALTER TABLE "tenant_ac" ADD COLUMN IF NOT EXISTS "vencimiento" TIMESTAMP(3)`)
  await prisma.$executeRawUnsafe(`ALTER TABLE "reserva_ac" ADD COLUMN IF NOT EXISTS "sinCosto" BOOLEAN NOT NULL DEFAULT false`)
  await prisma.$executeRawUnsafe(`ALTER TABLE "tenant_ac" ADD COLUMN IF NOT EXISTS "emailAvisos" TEXT`)

  console.log('[migrate] ✓ Todas las migraciones aplicadas correctamente.')
}

// Permite correr directo (node prisma/migrate.js) o importar desde index.js
if (require.main === module) {
  main()
    .catch(err => {
      console.error('[migrate] ✗ Error:', err.message)
      process.exit(1)
    })
    .finally(() => prisma.$disconnect())
}

module.exports = main
