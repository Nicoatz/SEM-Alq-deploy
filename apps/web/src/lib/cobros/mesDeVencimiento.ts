/**
 * mesDeVencimiento.ts — en qué mes se cobra un período.
 *
 * Qué es: la regla que comparten el panel y `/panel/cobros` para sumar y filtrar
 * por mes. Desde el 10/12 (back fe7d158, migración `20261210000000`) un período
 * se cuenta desde el día de inicio del contrato y vence N días después de
 * empezar: el período `2026-12` de un contrato del 26/12 vence el 05/01/2027.
 * Por eso el mes que importa es el del vencimiento, no el de `periodo` (el mes
 * en que empieza).
 * Cubre: US-08 y US-09 (y el bloque de cobros del panel, US-24).
 * NOTA: los reportes (US-28, `lib/reportes/calculo.ts`) siguen agrupando por
 * `periodo`, igual que el back.
 * Quién lo usa: `lib/cobros/listado.ts` y `lib/cobros/resumenPanel.ts`.
 */
import type { PeriodoFila } from '@rentar/shared-types'

/**
 * Mes `AAAA-MM` en el que hay que pagar el período: el de su vencimiento, no el de su inicio.
 *
 * @example
 * mesDeVencimiento({ vencimiento: '2027-01-05' }) // → '2027-01' (período '2026-12')
 */
export function mesDeVencimiento(fila: Pick<PeriodoFila, 'vencimiento'>): string {
  return fila.vencimiento.slice(0, 7)
}
