/**
 * admin.service.ts — frontera con el backend para el panel del administrador.
 *
 * Qué es: lo que pide la pantalla "Uso de la plataforma" (`/panel/admin/reportes`).
 * Cada función tiene dos ramas: la mock (`lib/mocks/reporteUso.mock.ts`) y la
 * llamada real a `apps/api`; el interruptor es `NEXT_PUBLIC_USE_MOCKS`.
 * Cubre: US-29 Generar y emitir reportes de uso de la plataforma.
 * Quién lo usa: `components/admin/UsoPlataforma.tsx`.
 *
 * NOTA: la exportación a PDF no pasa por acá: el back no tiene ruta de PDF
 * (`docs/api-endpoints.md`, US-29) y la pantalla usa la impresión del navegador,
 * como el reporte de cobros (US-28).
 */
import { reporteUsoACsv } from '@/lib/admin/csv'
import type { ReporteUso } from '@/lib/admin/tipos'
import { reporteUso as reporteUsoMock } from '@/lib/mocks'
import { errorDeReporteUso, reporteUsoDeDto } from './adapters/reporte-uso.adapter'
import { apiBlob, apiRequest } from './shared/apiClient'
import type { ReporteUsoResponse } from './shared/backend-dtos'
import { USE_MOCKS } from './shared/config'
import { delay } from './shared/delay'

/**
 * US-29 — El reporte de uso: totales históricos, los últimos seis meses con su
 * variación, los indicadores de beneficios y el embudo.
 * @backend GET /api/v1/admin/reportes/uso   (existe · Bearer + rol `administrador`) → ReporteUsoResponse
 *          Sin parámetros: el período lo arma el back.
 * @returns ReporteUso (en mock, el agregado fijo del elenco)
 * @throws {ServiceError} `forbidden` sin el rol; `unauthorized` sin sesión; `server`
 *   si el back no pudo calcularlo.
 * NOTA: el 500 que daba siempre (exigía 8 meses y el RPC devuelve 7) está
 * arreglado en `develop` desde ec2c06f (08/12). Falta probarlo con la cuenta admin real.
 */
export async function obtenerReporteUso(): Promise<ReporteUso> {
  if (USE_MOCKS) {
    await delay(500)
    return reporteUsoMock
  }
  try {
    return reporteUsoDeDto(await apiRequest<ReporteUsoResponse>('/admin/reportes/uso'))
  } catch (error) {
    throw errorDeReporteUso(error)
  }
}

/**
 * US-29 — "Exportar a CSV". El back arma el archivo con los mismos datos que la pantalla.
 * @backend GET /api/v1/admin/reportes/uso/csv   (existe · Bearer + rol `administrador`) → text/csv
 *          (`rentar-reporte-uso-AAAA-MM.csv`, UTF-8 con BOM, `;`)
 * @param reporte El que está en pantalla: en mock, el CSV se arma con él (mismo formato que el back).
 * @throws {ServiceError} Los mismos que {@link obtenerReporteUso}.
 */
export async function exportarReporteUsoCsv(reporte: ReporteUso): Promise<Blob> {
  if (USE_MOCKS) return reporteUsoACsv(reporte)
  try {
    return await apiBlob('/admin/reportes/uso/csv')
  } catch (error) {
    throw errorDeReporteUso(error, { csv: true })
  }
}
