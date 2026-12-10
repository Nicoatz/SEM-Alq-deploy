/**
 * listado.ts — arma lo que muestra `/panel/cobros` a partir de los períodos.
 *
 * Qué es: filtros, cantidades, indicadores y orden de US-09, iguales en mock y
 * en real.
 *
 * NOTA: se calcula acá porque el back saca `cantidades` después de filtrar por
 * estado, no manda `resumen` de pendientes e incluye períodos futuros, que no se
 * pueden cobrar (issue #27, puntos 9 y 11).
 * TODO(backend): filtrar del lado del back cuando esté corregido.
 *
 * Quién lo usa: `services/cobros.service.ts`.
 */
import type { FiltrosCobros, ListadoCobros, PeriodoFila } from '@rentar/shared-types'
import { mesDeVencimiento } from './mesDeVencimiento'
import { ordenarPeriodos } from './orden'

/**
 * Arma el listado.
 *
 * - Los períodos futuros no se muestran, pero se devuelve el inicio del más
 *   cercano (`proximoInicio`): un contrato recién firmado que arranca el mes que
 *   viene no es lo mismo que no tener contratos.
 * - Las cantidades de cada estado respetan la propiedad y el mes, no el estado.
 * - Los indicadores son del mes elegido; sin mes, del mes de hoy (US-09).
 * - El mes de un período (filtro, indicadores y opciones) es el de su
 *   vencimiento ({@link mesDeVencimiento}), igual que en el panel: desde el
 *   10/12 un período puede empezar en un mes y vencer en el siguiente.
 * - Una propiedad que no está en la lista se ignora, como un filtro desconocido.
 *
 * @param hoyIso Fecha de hoy, `AAAA-MM-DD`.
 */
export function armarListado(periodos: readonly PeriodoFila[], filtros: FiltrosCobros, hoyIso: string): ListadoCobros {
  const vigentes = periodos.filter((periodo) => periodo.inicio <= hoyIso)
  const futuros = periodos.filter((periodo) => periodo.inicio > hoyIso).map((periodo) => periodo.inicio).sort()

  const nombres = new Map(vigentes.map((periodo) => [periodo.propiedadId, periodo.propiedad]))
  const propiedades = [...nombres].map(([id, nombre]) => ({ id, nombre })).sort((a, b) => a.nombre.localeCompare(b.nombre))
  const propiedad = filtros.propiedad && nombres.has(filtros.propiedad) ? filtros.propiedad : null

  const dePropiedad = vigentes.filter((periodo) => !propiedad || periodo.propiedadId === propiedad)
  const delFiltro = dePropiedad.filter((periodo) => !filtros.mes || mesDeVencimiento(periodo) === filtros.mes)
  const contar = (estado: PeriodoFila['estado']) => delFiltro.filter((periodo) => periodo.estado === estado).length

  const mes = filtros.mes ?? hoyIso.slice(0, 7)
  const sumar = (estado: PeriodoFila['estado']) =>
    dePropiedad
      .filter((periodo) => mesDeVencimiento(periodo) === mes && periodo.estado === estado)
      .reduce((total, periodo) => total + periodo.monto, 0)

  return {
    filas: ordenarPeriodos(delFiltro.filter((periodo) => filtros.estado === 'todos' || periodo.estado === filtros.estado)),
    totalPeriodos: vigentes.length,
    proximoInicio: futuros[0] ?? null,
    cantidades: {
      todos: delFiltro.length,
      vencido: contar('vencido'),
      pendiente: contar('pendiente'),
      pagado: contar('pagado'),
    },
    indicadores: { mes, cobrado: sumar('pagado'), vencido: sumar('vencido') },
    propiedades,
    meses: [...new Set(vigentes.map(mesDeVencimiento))].sort().reverse(),
  }
}
