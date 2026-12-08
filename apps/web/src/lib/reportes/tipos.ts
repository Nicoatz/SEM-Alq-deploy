/**
 * tipos.ts — lo que el reporte de cobros suma a `ReporteCobros` para no
 * omitir períodos sin avisar.
 *
 * Qué es: una extensión del tipo de vista de `@rentar/shared-types` que por
 * ahora vive solo en el front (con `extends`).
 * TODO(front): pasarla a `packages/shared-types` (`reporte.ts`) cuando se
 * pueda tocar el paquete (anotado para el equipo, COB-08).
 * Cubre: US-28 Generar y emitir histogramas de cobros.
 * Quién lo usa: `services/adapters/reporte.adapter.ts`, `lib/reportes/calculo.ts`
 * (mock), `services/reportes.service.ts` y `components/reportes/ReporteCobros.tsx`.
 */
import type { ReporteCobros } from '@rentar/shared-types'

/** El reporte de cobros con los avisos que manda el back (COB-08). */
export interface ReporteCobrosConAvisos extends ReporteCobros {
  /**
   * `aclaracion_meses_futuros` del back: el texto que explica que los meses
   * posteriores al actual muestran lo previsto, no lo cobrado. Solo viene si el
   * rango llega más allá del mes en curso (en la práctica, uno personalizado);
   * si no, `null`.
   */
  aclaracionMesesFuturos: string | null
  /**
   * `resumen.periodos_inconsistentes_omitidos`: cuántos períodos el back dejó
   * afuera por datos incoherentes (estado y cobro que no cierran, o una fecha
   * de cobro inválida). Normalmente 0.
   * NOTA: cuenta también los del rango anterior que se usa para la variación,
   * así que la pantalla lo avisa sin dar el número como si fuera del rango.
   */
  periodosOmitidos: number
}

/**
 * El texto del back para los meses que todavía no llegaron (`reporte-cobro.service.ts`).
 * El mock usa el mismo, así las dos ramas dicen lo mismo.
 */
export const ACLARACION_MESES_FUTUROS = 'Los meses posteriores al actual muestran períodos previstos; no representan cobros proyectados.'
