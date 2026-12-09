/**
 * rango.ts — el rango de meses del reporte de cobros (US-28).
 *
 * Qué es: funciones puras para los rangos de US-28 ("Últimos 12 meses" por
 * defecto, "Últimos 6", el año en curso o un rango personalizado "Desde /
 * hasta"): de qué mes a qué mes va cada uno, la validación del personalizado,
 * el rango anterior para la variación y los textos que se muestran.
 *
 * NOTA: las mismas reglas que `ReporteCobroService#normalizarRango` del back
 * (`apps/api/src/services/reporte-cobro.service.ts`). En real el rango lo
 * resuelve el back; acá se usa para el modo mock y para validar antes de pedir.
 *
 * Quién lo usa: `lib/reportes/calculo.ts`, `services/reportes.service.ts` y
 * `components/reportes/ReporteCobros.tsx`.
 */
import dayjs from 'dayjs'
import type { FiltrosReporteCobros, RangoReporte } from '@rentar/shared-types'
import { formatPeriod } from '@rentar/ui'

/** Formato de un mes del reporte. */
const MES = /^\d{4}-(0[1-9]|1[0-2])$/

/** Filtros con los que abre la pantalla: últimos 12 meses, todas las propiedades (US-28). */
export const FILTROS_REPORTE_INICIALES: FiltrosReporteCobros = {
  rango: 'ultimos_12',
  desde: null,
  hasta: null,
  propiedadId: null,
}

/** Cantidad de meses entre `desde` y `hasta`, los dos incluidos (`AAAA-MM`). */
export function contarMeses(desde: string, hasta: string): number {
  return dayjs(`${hasta}-01`).diff(dayjs(`${desde}-01`), 'month') + 1
}

/** Los meses del rango en orden, `AAAA-MM`. */
export function mesesDelRango(desde: string, hasta: string): string[] {
  const cantidad = contarMeses(desde, hasta)
  const inicio = dayjs(`${desde}-01`)
  return Array.from({ length: Math.max(cantidad, 0) }, (_, indice) => inicio.add(indice, 'month').format('YYYY-MM'))
}

/**
 * Por qué el rango personalizado no es válido, o `null` si lo es.
 * US-28, pruebas de usuario: "ingresar un rango de fechas personalizado donde
 * la fecha 'Desde' sea posterior a la fecha 'Hasta' (falla)".
 * BUG-05 (SCRUM-243): ningún mes puede ser posterior al actual, igual que el
 * back desde 3189fda (09/12), que además sacó el tope de 60 meses.
 * @param mesActual `AAAA-MM` del mes en curso (el "hoy" de `lib/utils/fechas.ts`).
 */
export function errorDeRangoPersonalizado(desde: string | null, hasta: string | null, mesActual: string): string | null {
  if (!desde || !hasta) return 'Elegí el mes de inicio y el de fin.'
  if (!MES.test(desde) || !MES.test(hasta)) return 'Los meses tienen que tener el formato MM/AAAA.'
  if (desde > hasta) return 'El mes "desde" no puede ser posterior al mes "hasta".'
  if (desde > mesActual || hasta > mesActual) return 'El rango no puede incluir meses posteriores al actual.'
  return null
}

/**
 * `true` si el mes del selector es posterior al actual: el `RangePicker` de
 * reportes no deja elegirlo (BUG-05).
 */
export function esMesFuturo(fecha: dayjs.Dayjs, mesActual: string): boolean {
  return fecha.format('YYYY-MM') > mesActual
}

/**
 * Primer y último mes del rango, contando desde `mesActual` (`AAAA-MM`).
 * - Últimos 12 / últimos 6: incluyen el mes en curso.
 * - Año en curso: de enero al mes en curso, igual que el back
 *   (`reporte-cobro.service.ts#normalizarRango`). Antes el mock llegaba a
 *   diciembre y mostraba meses que en real no aparecen (COB-08).
 * @throws {Error} Si el rango personalizado no es válido: validarlo antes con
 *   {@link errorDeRangoPersonalizado}.
 */
export function limitesDelRango(filtros: Pick<FiltrosReporteCobros, 'rango' | 'desde' | 'hasta'>, mesActual: string): { desde: string; hasta: string } {
  const actual = dayjs(`${mesActual}-01`)
  switch (filtros.rango) {
    case 'ultimos_6':
      return { desde: actual.subtract(5, 'month').format('YYYY-MM'), hasta: mesActual }
    case 'anio_actual':
      return { desde: `${actual.year()}-01`, hasta: mesActual }
    case 'personalizado': {
      const error = errorDeRangoPersonalizado(filtros.desde, filtros.hasta, mesActual)
      if (error || !filtros.desde || !filtros.hasta) throw new Error(error ?? 'Rango inválido.')
      return { desde: filtros.desde, hasta: filtros.hasta }
    }
    case 'ultimos_12':
      return { desde: actual.subtract(11, 'month').format('YYYY-MM'), hasta: mesActual }
  }
}

/** El rango del mismo largo que termina justo antes, para la variación de "Cobrado en el período". */
export function rangoAnterior(desde: string, hasta: string): { desde: string; hasta: string } {
  const largo = contarMeses(desde, hasta)
  return {
    desde: dayjs(`${desde}-01`).subtract(largo, 'month').format('YYYY-MM'),
    hasta: dayjs(`${hasta}-01`).subtract(largo, 'month').format('YYYY-MM'),
  }
}

/** Texto de cada opción del rango. El año en curso lleva el año: "Año 2026" (diseño). */
export function etiquetaDeRango(rango: RangoReporte, mesActual: string): string {
  switch (rango) {
    case 'ultimos_12':
      return 'Últimos 12 meses'
    case 'ultimos_6':
      return 'Últimos 6 meses'
    case 'anio_actual':
      return `Año ${mesActual.slice(0, 4)}`
    case 'personalizado':
      return 'Personalizado'
  }
}

/** "Octubre 2025 – septiembre 2026" (o "Septiembre 2026" si es un solo mes). */
export function textoDelRango(desde: string, hasta: string): string {
  if (desde === hasta) return formatPeriod(`${desde}-01`)
  return `${formatPeriod(`${desde}-01`)} – ${formatPeriod(`${hasta}-01`).toLowerCase()}`
}

/** El rango dentro de una frase: "entre octubre 2025 y septiembre 2026" (o "en septiembre 2026"). */
export function rangoEnFrase(desde: string, hasta: string): string {
  const mes = (valor: string) => formatPeriod(`${valor}-01`).toLowerCase()
  return desde === hasta ? `en ${mes(desde)}` : `entre ${mes(desde)} y ${mes(hasta)}`
}

/** Nombre del archivo exportado, con el rango (diseño: "el rango en el nombre del archivo"). */
export function nombreDeArchivo(desde: string, hasta: string): string {
  return `rentar-cobros-${desde}_${hasta}`
}
