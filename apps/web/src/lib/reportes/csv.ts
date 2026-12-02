/**
 * csv.ts — el CSV del reporte de cobros en modo mock (US-28).
 *
 * Qué es: arma el archivo de "Exportar a CSV" a partir del reporte que está en
 * pantalla, con los filtros aplicados (US-28: "un archivo CSV válido que
 * contenga exactamente los datos filtrados visibles en pantalla").
 *
 * NOTA: en real el CSV lo arma el back (`GET /reportes/cobros/csv`,
 * `apps/api/src/services/reporte-cobro.csv.ts`). Este sigue su formato: `;`
 * como separador (Excel en español usa la coma para los decimales), BOM para
 * que Excel lea bien los acentos y fin de línea `\r\n`. A diferencia del back,
 * la fila "Propiedad" lleva el domicilio y no el id.
 *
 * Quién lo usa: la rama mock de `services/reportes.service.ts`.
 */
import type { PropiedadOpcionReporte, ReporteCobros } from '@rentar/shared-types'

/** Un valor del CSV, entre comillas si tiene `;`, comillas o saltos de línea. */
function valor(dato: string | number): string {
  const texto = String(dato)
  return /[;"\r\n]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto
}

/** Texto del estado del mes, igual que el back. */
const ESTADO: Record<ReporteCobros['meses'][number]['estado'], string> = {
  pagado: 'Pagado',
  pendiente: 'Pendiente',
  vencido: 'Vencido',
  sin_datos: 'Sin datos',
}

/**
 * El CSV del reporte.
 * @param opciones Las propiedades del filtro, para poner el domicilio de la elegida.
 */
export function reporteACsv(reporte: ReporteCobros, opciones: readonly PropiedadOpcionReporte[]): Blob {
  const propiedad = reporte.propiedadId === null
    ? 'Todas las propiedades'
    : opciones.find((opcion) => opcion.id === reporte.propiedadId)?.nombre ?? reporte.propiedadId

  const filas: (string | number)[][] = [
    ['Reporte de cobros'],
    ['Rango', reporte.desde, reporte.hasta],
    ['Propiedad', propiedad],
    ['Cobrado en el período', reporte.resumen.cobrado],
    ['No cobrado', reporte.resumen.noCobrado],
    ['Promedio mensual', reporte.resumen.promedioMensual],
    ['Cobrabilidad', reporte.resumen.cobrabilidad],
    [],
    ['Mes', 'Cobrado', 'Pendiente', 'Vencido', 'Esperado', 'Estado', 'Cantidad períodos'],
    ...reporte.meses.map((mes) => [mes.mes, mes.cobrado, mes.pendiente, mes.vencido, mes.esperado, ESTADO[mes.estado], mes.periodos]),
    [],
    ['Propiedad', 'Cobrado', 'Esperado', 'Porcentaje cobrado', 'Pagados', 'Totales', 'Vencidos', 'Con recargo'],
    ...reporte.propiedades.map((item) => [
      item.nombre,
      item.cobrado,
      item.esperado,
      item.porcentajeCobrado,
      item.periodosPagados,
      item.periodosTotales,
      item.periodosVencidos,
      item.periodosConRecargo,
    ]),
  ]
  if (reporte.sinDatos) filas.push([], ['No hay datos para mostrar en el período seleccionado'])

  const contenido = '﻿' + filas.map((fila) => fila.map(valor).join(';')).join('\r\n')
  return new Blob([contenido], { type: 'text/csv;charset=utf-8' })
}
