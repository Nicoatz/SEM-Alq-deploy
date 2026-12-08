/**
 * csv.ts — el CSV del reporte de cobros en modo mock (US-28).
 *
 * Qué es: arma el archivo de "Exportar a CSV" a partir del reporte que está en
 * pantalla, con los filtros aplicados (US-28: "un archivo CSV válido que
 * contenga exactamente los datos filtrados visibles en pantalla").
 *
 * NOTA (COB-09): en real el CSV lo arma el back (`GET /reportes/cobros/csv`,
 * `apps/api/src/services/reportes/csv/reporte-cobros-csv.mapper.ts`). Este copia
 * sus secciones, encabezados y filas, con el mismo formato (`lib/reportes/csvDocumento.ts`:
 * BOM, `;`, CRLF, decimales con coma). Única diferencia: el domicilio de cada
 * propiedad es el que muestra la pantalla; el back lo arma como
 * "calle número, piso X, barrio, ciudad", y el mock no tiene esos datos por separado.
 *
 * Quién lo usa: la rama mock de `services/reportes.service.ts`.
 */
import type { PropiedadOpcionReporte } from '@rentar/shared-types'
import { documentoCsv, type SeccionCsv } from './csvDocumento'
import type { ReporteCobrosConAvisos } from './tipos'

/** Texto del estado del mes, igual que el back. */
const ESTADO: Record<ReporteCobrosConAvisos['meses'][number]['estado'], string> = {
  pagado: 'Pagado',
  pendiente: 'Pendiente',
  vencido: 'Vencido',
  sin_datos: 'Sin datos',
}

/**
 * El CSV del reporte, sección por sección como el back.
 * @param opciones Las propiedades del filtro, para poner el domicilio de la elegida.
 */
export function reporteACsv(reporte: ReporteCobrosConAvisos, opciones: readonly PropiedadOpcionReporte[]): Blob {
  const propiedad =
    reporte.propiedadId === null
      ? 'Todas las propiedades'
      : (reporte.propiedades.find((item) => item.id === reporte.propiedadId)?.nombre ??
        opciones.find((opcion) => opcion.id === reporte.propiedadId)?.nombre ??
        'Sin períodos en el rango')

  const secciones: SeccionCsv[] = [
    {
      titulo: 'Resumen',
      encabezados: ['Indicador', 'Valor'],
      filas: [
        ['Rango', `${reporte.desde} a ${reporte.hasta}`],
        ['Propiedad', propiedad],
        ['Cobrado en el período', reporte.resumen.cobrado],
        ['No cobrado', reporte.resumen.noCobrado],
        ['Promedio mensual', reporte.resumen.promedioMensual],
        ['Cobrabilidad (%)', reporte.resumen.cobrabilidad],
        ['Períodos inconsistentes omitidos', reporte.periodosOmitidos],
      ],
    },
    {
      titulo: 'Actividad mensual',
      encabezados: ['Mes', 'Cobrado', 'Pendiente', 'Vencido', 'Esperado', 'Estado', 'Cantidad períodos'],
      filas: reporte.meses.map((mes) => [mes.mes, mes.cobrado, mes.pendiente, mes.vencido, mes.esperado, ESTADO[mes.estado], mes.periodos]),
    },
    {
      titulo: 'Por propiedad',
      encabezados: ['Propiedad', 'Cobrado', 'Esperado', 'Porcentaje cobrado (%)', 'Pagados', 'Totales', 'Vencidos', 'Pendientes', 'Recargados'],
      filas: reporte.propiedades.map((item) => [
        item.nombre,
        item.cobrado,
        item.esperado,
        item.porcentajeCobrado,
        item.periodosPagados,
        item.periodosTotales,
        item.periodosVencidos,
        // Los períodos son pagados, pendientes o vencidos (US-08 no tiene anulados ni parciales).
        item.periodosTotales - item.periodosPagados - item.periodosVencidos,
        item.periodosConRecargo,
      ]),
    },
    ...(reporte.aclaracionMesesFuturos ? [{ titulo: 'Aclaración', encabezados: ['Información'], filas: [[reporte.aclaracionMesesFuturos]] }] : []),
    ...(reporte.sinDatos ? [{ titulo: 'Estado', encabezados: ['Información'], filas: [['No hay datos para mostrar en el período seleccionado']] }] : []),
  ]
  return documentoCsv('Reporte de cobros', secciones)
}
