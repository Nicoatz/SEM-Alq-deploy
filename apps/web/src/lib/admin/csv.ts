/**
 * csv.ts — el CSV del reporte de uso en modo mock.
 *
 * Qué es: las mismas secciones, filas y nombre de archivo que arma el back
 * (`apps/api/src/services/reportes/csv/reporte-uso-csv.mapper.ts`), con el formato
 * de `lib/reportes/csvDocumento.ts`. En real el archivo lo genera el back.
 * Cubre: US-29 ("Exportar a CSV").
 * Quién lo usa: la rama mock de `services/admin.service.ts#exportarReporteUsoCsv`.
 */
import { documentoCsv } from '@/lib/reportes/csvDocumento'
import type { ReporteUso } from './tipos'

/** Nombre del archivo, el mismo que el del back: `rentar-reporte-uso-AAAA-MM.csv`. */
export function nombreCsvReporteUso(reporte: Pick<ReporteUso, 'periodo'>): string {
  return `rentar-reporte-uso-${reporte.periodo.hasta}.csv`
}

/** El CSV del reporte, sección por sección como el back. */
export function reporteUsoACsv(reporte: ReporteUso): Blob {
  const { periodo, totales, meses, variaciones, beneficios, embudo } = reporte
  return documentoCsv('Reporte de uso de RentAR', [
    {
      titulo: 'Totales históricos',
      encabezados: ['Indicador', 'Cantidad'],
      filas: [
        ['Usuarios registrados', totales.usuarios],
        ['Propiedades publicadas', totales.propiedadesPublicadas],
        ['Contratos vigentes', totales.contratosVigentes],
        ['Pagos procesados en el mes', totales.pagosDelMes],
      ],
    },
    {
      titulo: 'Actividad mensual',
      encabezados: ['Mes', 'Altas', 'Publicaciones', 'Contratos firmados'],
      filas: meses.map((mes) => [mes.mes, mes.altas, mes.publicaciones, mes.contratosFirmados]),
    },
    {
      titulo: 'Variación mensual porcentual',
      encabezados: ['Métrica', 'Variación porcentual'],
      filas: [
        ['Altas', variaciones.altas],
        ['Publicaciones', variaciones.publicaciones],
        ['Contratos firmados', variaciones.contratosFirmados],
      ],
    },
    {
      titulo: 'Beneficios esperados',
      encabezados: ['Indicador', 'Valor'],
      filas: [
        ['Días promedio entre aceptación y firma', beneficios.diasAceptacionAFirma],
        ['Casos con fechas válidas', beneficios.casosConFechas],
        ['Contratos con firma remota', beneficios.contratosFirmaRemota],
        ['Contratos firmados', beneficios.contratosFirmados],
        ['Porcentaje de firma remota', beneficios.porcentajeFirmaRemota],
      ],
    },
    {
      titulo: 'Embudo del período',
      encabezados: ['Etapa', 'Cantidad'],
      filas: [
        ['Visitantes que buscaron', embudo.visitantesQueBuscaron],
        ['Usuarios registrados', embudo.registrados],
        ['Usuarios que enviaron una solicitud', embudo.conSolicitud],
        ['Solicitudes aceptadas', embudo.solicitudesAceptadas],
        ['Contratos firmados', embudo.contratosFirmados],
        ['Contratos con garante', embudo.contratosConGarante],
      ],
    },
    {
      titulo: 'Cobertura de datos',
      encabezados: ['Campo', 'Valor'],
      filas: [
        ['Desde', periodo.desde],
        ['Hasta', periodo.hasta],
        ['Mes actual incompleto', periodo.mesIncompleto ? 'Sí' : 'No'],
        ['Días transcurridos', periodo.diasTranscurridos],
        ['Días totales del mes', periodo.diasDelMes],
        ['Datos históricos incompletos', periodo.datosIncompletos ? 'Sí' : 'No'],
        ['Fuentes no instrumentadas', periodo.fuentesSinDatos.join(', ') || 'Ninguna'],
      ],
    },
  ])
}
