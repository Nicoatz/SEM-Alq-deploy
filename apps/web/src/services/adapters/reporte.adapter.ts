/**
 * reporte.adapter.ts — traduce el reporte de cobros del back al tipo de vista.
 *
 * Qué es: el mapeo campo por campo de US-28 y la traducción de sus errores.
 * Un dato que el back no manda se muestra vacío, nunca inventado.
 * De dónde saca los datos: `GET /reportes/cobros`.
 * Quién lo usa: la rama real de `services/reportes.service.ts`.
 */
import type { EstadoMesReporte, MesReporte, PropiedadReporte } from '@rentar/shared-types'
import type { ReporteCobrosConAvisos } from '@/lib/reportes/tipos'
import type { MesReporteCobrosResponse, PropiedadReporteCobrosResponse, ReporteCobrosResponse } from '../shared/backend-dtos'
import { ServiceError } from '../shared/errors'
import { formatExactAddress } from './direccion'

// ─── Mensajes ─────────────────────────────────────────────────────────

/**
 * Error del servidor al calcular el reporte. Diseño (Reportes · 02): "Mostramos
 * el gráfico vacío en vez de números a medias".
 */
export const REPORTE_ERROR_MESSAGE = 'No pudimos calcular el reporte. Probá de nuevo en unos minutos.'

/** Error del servidor al armar el CSV. */
export const CSV_ERROR_MESSAGE = 'No pudimos generar el CSV. Probá de nuevo en unos minutos.'

// ─── Mapeos ───────────────────────────────────────────────────────────

/** El estado del mes viene como texto para mostrar ("Pagado"); la vista usa el de `StatusTag`. */
const ESTADO_MES: Record<MesReporteCobrosResponse['estado'], EstadoMesReporte> = {
  Pagado: 'pagado',
  Pendiente: 'pendiente',
  Vencido: 'vencido',
  'Sin datos': 'sin_datos',
}

/** Un mes del reporte. */
function mesDeDto(dto: MesReporteCobrosResponse): MesReporte {
  return {
    mes: dto.periodo,
    cobrado: dto.cobrado,
    pendiente: dto.pendiente,
    vencido: dto.vencido,
    esperado: dto.esperado,
    estado: ESTADO_MES[dto.estado],
    periodos: dto.cantidad_periodos,
  }
}

/**
 * Una propiedad del reporte.
 * NOTA: `periodos_anulados` no se usa: el back lo manda siempre en 0 porque no
 * hay cobros anulados (decisión del PO, 05/11).
 */
function propiedadDeDto(dto: PropiedadReporteCobrosResponse): PropiedadReporte {
  return {
    id: String(dto.id_inmueble),
    nombre: formatExactAddress(dto.propiedad.direccion, dto.propiedad.numero, dto.propiedad.piso),
    cobrado: dto.cobrado,
    esperado: dto.esperado,
    porcentajeCobrado: dto.porcentaje_cobrado,
    periodosPagados: dto.periodos_pagados,
    periodosTotales: dto.periodos_totales,
    periodosVencidos: dto.periodos_vencidos,
    periodosConRecargo: dto.periodos_recargados,
  }
}

/**
 * `GET /reportes/cobros` → lo que muestra `/panel/reportes` (US-28).
 * Suma los dos avisos del back que antes se descartaban (COB-08):
 * `aclaracion_meses_futuros` y `resumen.periodos_inconsistentes_omitidos`.
 */
export function reporteDeDto(dto: ReporteCobrosResponse): ReporteCobrosConAvisos {
  return {
    rango: dto.rango.tipo,
    desde: dto.rango.desde,
    hasta: dto.rango.hasta,
    propiedadId: dto.id_inmueble === null ? null : String(dto.id_inmueble),
    resumen: {
      cobrado: dto.resumen.cobrado_en_periodo,
      noCobrado: dto.resumen.no_cobrado,
      promedioMensual: dto.resumen.promedio_mensual,
      cobrabilidad: dto.resumen.cobrabilidad,
      variacionCobrado: dto.resumen.variacion_cobrado,
    },
    meses: dto.mensual.map(mesDeDto),
    // El back las devuelve en el orden de los períodos: acá van de la que más cobró a la que menos.
    propiedades: dto.por_propiedad.map(propiedadDeDto).sort((a, b) => b.cobrado - a.cobrado),
    sinDatos: dto.sin_datos,
    aclaracionMesesFuturos: dto.aclaracion_meses_futuros,
    periodosOmitidos: dto.resumen.periodos_inconsistentes_omitidos,
  }
}

// ─── Errores ──────────────────────────────────────────────────────────

/**
 * Error de `GET /reportes/cobros`. El 400 (rango inválido o propiedad ajena)
 * llega en español y se muestra tal cual; un 500 no dice nada útil a quien
 * usa la app y se cambia por {@link REPORTE_ERROR_MESSAGE}.
 */
export function errorDeReporte(error: unknown): unknown {
  if (error instanceof ServiceError && error.code === 'server') return new ServiceError('server', REPORTE_ERROR_MESSAGE)
  return error
}

/** Error de `GET /reportes/cobros/csv`: igual que {@link errorDeReporte}, con su texto. */
export function errorDeCsv(error: unknown): unknown {
  if (error instanceof ServiceError && error.code === 'server') return new ServiceError('server', CSV_ERROR_MESSAGE)
  return error
}
