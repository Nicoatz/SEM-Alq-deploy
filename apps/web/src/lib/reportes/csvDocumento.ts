/**
 * csvDocumento.ts — arma un CSV con el mismo formato que los reportes del back.
 *
 * Qué es: la copia, en el front, de `apps/api/src/services/reportes/csv/csv-report-exporter.ts`.
 * La usa la rama mock para que el archivo que baja en mock sea igual al de real:
 * UTF-8 con BOM, `;` como separador, fin de línea CRLF, una primera línea `sep=;`
 * (desde 029a001, 08/12: le dice a Excel cuál es el separador aunque la
 * configuración regional espere otro), una línea con el título, y cada sección con una línea en blanco, su título y su encabezado. Los números
 * con decimales van con coma (es-AR), `null` queda vacío y un texto que empieza
 * con `= + @ -` lleva un apóstrofo adelante, para que la planilla no lo tome como fórmula.
 * Cubre: US-29 (reporte de uso) y US-28 (reporte de cobros, COB-09).
 * Quién lo usa: `lib/admin/csv.ts` (reporte de uso) y `lib/reportes/csv.ts` (reporte de cobros).
 */

/** Una celda: texto, número o vacía. */
export type CeldaCsv = string | number | null

/** Una sección del CSV. */
export interface SeccionCsv {
  titulo: string
  encabezados: string[]
  filas: CeldaCsv[][]
}

/** Una celda, como la escribe el back (`serializarCelda`). */
function celda(valor: CeldaCsv): string {
  if (valor === null) return ''
  const texto =
    typeof valor === 'number'
      ? Number.isInteger(valor)
        ? String(valor)
        : new Intl.NumberFormat('es-AR', { useGrouping: false, maximumFractionDigits: 20 }).format(valor)
      : valor
  const protegido = typeof valor === 'string' && /^[\s]*[=+@\-\t\r]/.test(texto) ? `'${texto}` : texto
  return /[;"\r\n]/.test(protegido) ? `"${protegido.replace(/"/g, '""')}"` : protegido
}

/** Una fila separada por `;`. */
function fila(valores: readonly CeldaCsv[]): string {
  return valores.map(celda).join(';')
}

/**
 * El documento completo, listo para descargar.
 * @param titulo La primera línea ("Reporte de uso de RentAR").
 */
export function documentoCsv(titulo: string, secciones: readonly SeccionCsv[]): Blob {
  const lineas = ['sep=;', fila([titulo])]
  for (const seccion of secciones) {
    lineas.push('', fila([seccion.titulo]), fila(seccion.encabezados), ...seccion.filas.map(fila))
  }
  return new Blob([`﻿${lineas.join('\r\n')}`], { type: 'text/csv;charset=utf-8' })
}
