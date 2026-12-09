/**
 * reportes.service.ts — frontera con el backend para los reportes del locador.
 *
 * Qué es: el reporte de cobros de `/panel/reportes`, su exportación a CSV y las
 * propiedades del filtro. Cubre US-28 Generar y emitir histogramas de cobros.
 * De dónde saca los datos:
 * - Modo mock: los períodos del elenco (`cobros.service#filasDeLocador`), que
 *   arma `lib/reportes/calculo.ts` con las mismas reglas que el back.
 * - Modo real: `apps/api`, a través de `adapters/reporte.adapter.ts`.
 * Quién lo usa: `components/reportes/*`.
 *
 * NOTA: "Exportar a PDF" no pasa por acá: el back no lo genera y la pantalla
 * usa la impresión del navegador ("Guardar como PDF"), como el comprobante en
 * mock (US-10). Ver `components/reportes/ReporteCobros.tsx`.
 */
import type { FiltrosReporteCobros, PropiedadOpcionReporte } from '@rentar/shared-types'
import { armarReporte } from '@/lib/reportes/calculo'
import { reporteACsv } from '@/lib/reportes/csv'
import { errorDeRangoPersonalizado } from '@/lib/reportes/rango'
import type { ReporteCobrosConAvisos } from '@/lib/reportes/tipos'
import { mesActual } from '@/lib/utils/fechas'
import { errorDeCsv, errorDeReporte, reporteDeDto } from './adapters/reporte.adapter'
import { filasDeLocador } from './cobros.service'
import { listarMisPropiedades } from './propiedades.service'
import { apiBlob, apiRequest, type QueryValue } from './shared/apiClient'
import type { ReporteCobrosResponse } from './shared/backend-dtos'
import { USE_MOCKS } from './shared/config'
import { ServiceError } from './shared/errors'

// ─── Helpers ──────────────────────────────────────────────────────────

/**
 * Query params de `/reportes/cobros` y `/reportes/cobros/csv`. `desde` y
 * `hasta` van solo con el rango personalizado: con otro rango, el back
 * responde 400.
 */
function queryDeFiltros(filtros: FiltrosReporteCobros): Record<string, QueryValue> {
  const personalizado = filtros.rango === 'personalizado'
  return {
    rango: filtros.rango,
    desde: personalizado ? filtros.desde ?? undefined : undefined,
    hasta: personalizado ? filtros.hasta ?? undefined : undefined,
    id_inmueble: filtros.propiedadId ?? undefined,
  }
}

/**
 * Valida el rango personalizado antes de pedir, así el error se ve igual en
 * mock y en real y no se gasta un request que el back va a rechazar.
 * @throws {ServiceError} `validation` con el motivo.
 */
function validarFiltros(filtros: FiltrosReporteCobros): void {
  if (filtros.rango !== 'personalizado') return
  const error = errorDeRangoPersonalizado(filtros.desde, filtros.hasta, mesActual())
  if (error) throw new ServiceError('validation', error)
}

// ─── Reporte (US-28) ──────────────────────────────────────────────────

/**
 * US-28 — El reporte de cobros: las cuatro tarjetas, un elemento por mes del
 * rango (para el histograma y la tabla) y el desglose por propiedad.
 * @backend GET /api/v1/reportes/cobros?rango=&desde=&hasta=&id_inmueble=   (existe · token + rol locador)
 * @returns ReporteCobrosConAvisos (en mock, calculado sobre el elenco del locador), con la
 *   aclaración de los meses futuros y los períodos que el back omitió (COB-08)
 * @throws {ServiceError} `validation` si el rango personalizado no es válido
 *   o la propiedad no es del locador (400); `unauthorized` sin sesión;
 *   `forbidden` si la cuenta no es locadora; `server` si el back no pudo
 *   calcularlo.
 *
 * NOTA: "hoy" es el del elenco en mock (23/09/2026) y la fecha real en real:
 * el rango "Últimos 12 meses" no es el mismo en los dos modos.
 */
export async function obtenerReporteCobros(filtros: FiltrosReporteCobros): Promise<ReporteCobrosConAvisos> {
  validarFiltros(filtros)
  if (USE_MOCKS) {
    // `filasDeLocador` ya simula la demora de la red.
    return armarReporte(await filasDeLocador(), filtros, mesActual())
  }
  try {
    return reporteDeDto(await apiRequest<ReporteCobrosResponse>('/reportes/cobros', { query: queryDeFiltros(filtros) }))
  } catch (error) {
    throw errorDeReporte(error)
  }
}

/**
 * US-28 — "Exportar a CSV": el reporte con los filtros aplicados.
 * @backend GET /api/v1/reportes/cobros/csv?rango=&desde=&hasta=&id_inmueble=   (existe · token + rol locador) → text/csv
 * @param reporte El reporte que está en pantalla: en mock, el CSV se arma con él.
 * @param opciones Las propiedades del filtro (en mock, para poner el domicilio).
 * @returns El archivo, para que la pantalla lo descargue.
 * @throws {ServiceError} Los mismos que {@link obtenerReporteCobros}.
 */
export async function exportarReporteCobrosCsv(
  filtros: FiltrosReporteCobros,
  reporte: ReporteCobrosConAvisos,
  opciones: readonly PropiedadOpcionReporte[],
): Promise<Blob> {
  validarFiltros(filtros)
  if (USE_MOCKS) return reporteACsv(reporte, opciones)
  try {
    return await apiBlob('/reportes/cobros/csv', { query: queryDeFiltros(filtros) })
  } catch (error) {
    throw errorDeCsv(error)
  }
}

/**
 * Las propiedades del filtro "Propiedad" (US-28: "Todas las propiedades" por
 * defecto o una propiedad del locador), ordenadas por domicilio.
 * @backend GET /api/v1/mis-alquileres   (existe · ver `propiedades.service#listarMisPropiedades`)
 *
 * NOTA: se usan todas las propiedades del locador, también las que nunca
 * tuvieron un contrato: elegir una de esas muestra el estado vacío, que es
 * la respuesta correcta.
 * TODO(backend): si `/mis-alquileres` vuelve a tardar (S4-21), el reporte
 * podría mandar la lista de propiedades del locador junto con los datos.
 */
export async function listarPropiedadesDelReporte(): Promise<PropiedadOpcionReporte[]> {
  const propiedades = await listarMisPropiedades()
  return propiedades
    .map((item) => ({ id: item.id, nombre: item.address }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
}
