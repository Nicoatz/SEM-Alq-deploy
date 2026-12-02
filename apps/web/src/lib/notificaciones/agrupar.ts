/**
 * agrupar.ts — grupos por día y "cuándo" de cada aviso en `/panel/notificaciones`
 * (US-23 Consultar notificación).
 *
 * Qué es: funciones puras. Los grupos "Hoy", "Ayer", "Esta semana" y
 * "Anteriores" se mantienen del diseño (Ajustes §4) y se calculan con `fecha`
 * (`fecha_actualizacion`).
 *
 * NOTA: se calculan contra `hoy()` de `lib/utils/fechas.ts` y no contra el reloj
 * del sistema: en modo mock "hoy" es el 23/09/2026 y los avisos del elenco son de
 * septiembre; con `new Date()` todos caerían en "Anteriores" y los tests de
 * Selenium cambiarían día a día.
 *
 * Quién lo usa: `components/notificaciones/Notificaciones.tsx`.
 */
import dayjs from 'dayjs'
import 'dayjs/locale/es'
import { hoy } from '@/lib/utils/fechas'
import type { Notificacion } from './tipos'

/** Clave de un grupo (también va en el `data-testid`). */
export type ClaveGrupoDia = 'hoy' | 'ayer' | 'semana' | 'anteriores'

/** Un grupo de avisos del mismo tramo de días. */
export interface GrupoDia {
  clave: ClaveGrupoDia
  titulo: string
  avisos: Notificacion[]
}

const TITULOS: Record<ClaveGrupoDia, string> = {
  hoy: 'Hoy',
  ayer: 'Ayer',
  semana: 'Esta semana',
  anteriores: 'Anteriores',
}

/** Días de calendario entre `fecha` y hoy (0 = hoy). */
function diasAtras(fecha: string): number {
  return hoy().diff(dayjs(fecha).startOf('day'), 'day')
}

/** Tramo de un aviso. "Esta semana": de 2 a 6 días atrás. Una fecha futura (reloj desfasado) cuenta como hoy. */
export function grupoDeFecha(fecha: string): ClaveGrupoDia {
  const dias = diasAtras(fecha)
  if (dias <= 0) return 'hoy'
  if (dias === 1) return 'ayer'
  if (dias < 7) return 'semana'
  return 'anteriores'
}

/**
 * Agrupa los avisos (ya ordenados, el más reciente primero) conservando el orden.
 * Solo devuelve los grupos con algún aviso.
 */
export function agruparPorDia(avisos: readonly Notificacion[]): GrupoDia[] {
  const grupos: GrupoDia[] = []
  for (const aviso of avisos) {
    const clave = grupoDeFecha(aviso.fecha)
    const ultimo = grupos[grupos.length - 1]
    if (ultimo?.clave === clave) ultimo.avisos.push(aviso)
    else grupos.push({ clave, titulo: TITULOS[clave], avisos: [aviso] })
  }
  return grupos
}

/**
 * "Cuándo" de la fila: la hora en "Hoy" y "Ayer" ("19:40"), el día y la hora en
 * "Esta semana" ("lunes 19:40") y la fecha en "Anteriores" ("21/07/2026").
 */
export function cuandoDeAviso(fecha: string): string {
  const momento = dayjs(fecha).locale('es')
  switch (grupoDeFecha(fecha)) {
    case 'hoy':
    case 'ayer':
      return momento.format('HH:mm')
    case 'semana':
      return momento.format('dddd HH:mm')
    case 'anteriores':
      return momento.format('DD/MM/YYYY')
  }
}
