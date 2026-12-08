/**
 * reporte-uso.adapter.ts — traduce el reporte de uso del back al tipo de vista.
 *
 * Qué es: el mapeo campo por campo de US-29 (panel del administrador) y la
 * traducción de sus errores. Un dato que el back no manda se muestra vacío,
 * nunca inventado.
 * De dónde saca los datos: `GET /admin/reportes/uso` y `GET /admin/reportes/uso/csv`.
 * Quién lo usa: la rama real de `services/admin.service.ts`.
 */
import type { ReporteUso } from '@/lib/admin/tipos'
import type { ReporteUsoResponse } from '../shared/backend-dtos'
import { ServiceError } from '../shared/errors'

// ─── Mensajes ─────────────────────────────────────────────────────────

/** 5xx: el back no pudo calcular el reporte. */
export const REPORTE_USO_ERROR_MESSAGE = 'No pudimos calcular el reporte de uso. Probá de nuevo en un rato.'

/** 5xx del CSV. */
export const REPORTE_USO_CSV_ERROR_MESSAGE = 'No pudimos generar el CSV del reporte de uso. Probá de nuevo en un rato.'

/** 403: la cuenta no tiene el rol administrador (US-29: "con otro rol, falla"). */
export const REPORTE_USO_SIN_PERMISO_MESSAGE = 'Esta sección es solo para administradores de RentAR.'

// ─── DTO → vista ──────────────────────────────────────────────────────

/** `GET /admin/reportes/uso` → lo que muestra `/panel/admin/reportes` (US-29). */
export function reporteUsoDeDto(dto: ReporteUsoResponse): ReporteUso {
  const { periodo, totales, actividad, beneficios, embudo } = dto
  return {
    generadoEl: dto.generado_en,
    periodo: {
      desde: periodo.desde,
      hasta: periodo.hasta,
      diasTranscurridos: periodo.dias_transcurridos_mes_actual,
      diasDelMes: periodo.dias_totales_mes_actual,
      mesIncompleto: periodo.mes_actual_incompleto,
      datosIncompletos: periodo.datos_historicos_incompletos,
      fuentesSinDatos: periodo.fuentes_no_instrumentadas,
    },
    totales: {
      usuarios: totales.usuarios_registrados,
      propiedadesPublicadas: totales.propiedades_publicadas,
      contratosVigentes: totales.contratos_vigentes,
      pagosDelMes: totales.pagos_procesados_mes,
    },
    meses: actividad.meses.map(({ mes, altas, publicaciones, contratos_firmados }) => ({ mes, altas, publicaciones, contratosFirmados: contratos_firmados })),
    variaciones: {
      altas: actividad.variaciones.altas_pct,
      publicaciones: actividad.variaciones.publicaciones_pct,
      contratosFirmados: actividad.variaciones.contratos_firmados_pct,
    },
    beneficios: {
      diasAceptacionAFirma: beneficios.dias_promedio_aceptacion_a_firma,
      casosConFechas: beneficios.casos_con_fechas_validas,
      porcentajeFirmaRemota: beneficios.porcentaje_firma_remota,
      contratosFirmaRemota: beneficios.contratos_firma_remota,
      contratosFirmados: beneficios.contratos_firmados,
    },
    embudo: {
      visitantesQueBuscaron: embudo.visitantes_buscaron,
      registrados: embudo.usuarios_registrados,
      conSolicitud: embudo.usuarios_con_solicitud,
      solicitudesAceptadas: embudo.solicitudes_aceptadas,
      contratosFirmados: embudo.contratos_firmados,
      contratosConGarante: embudo.contratos_con_garante,
    },
  }
}

// ─── Errores ──────────────────────────────────────────────────────────

/**
 * Error de `GET /admin/reportes/uso` (y del CSV, con `csv: true`):
 * - 403 → `forbidden` con {@link REPORTE_USO_SIN_PERMISO_MESSAGE}. La pantalla ya
 *   no se abre sin el rol (`RequireRole`): solo llega si el rol cambió en el back.
 * - 5xx → `server` con un texto propio: el del back no le sirve a quien usa la app.
 *   NOTA: hoy `GET /admin/reportes/uso` responde 500 siempre (pide 7 meses al RPC
 *   y exige 8, `reporte-uso.service.ts:163-167`). Anotado para backend.
 * - El resto (401 con "Tu sesión venció", sin red) pasa igual.
 */
export function errorDeReporteUso(error: unknown, { csv = false }: { csv?: boolean } = {}): unknown {
  if (!(error instanceof ServiceError)) return error
  if (error.code === 'forbidden') return new ServiceError('forbidden', REPORTE_USO_SIN_PERMISO_MESSAGE)
  if (error.code === 'server') return new ServiceError('server', csv ? REPORTE_USO_CSV_ERROR_MESSAGE : REPORTE_USO_ERROR_MESSAGE)
  return error
}
