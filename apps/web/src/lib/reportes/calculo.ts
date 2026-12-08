/**
 * calculo.ts — arma el reporte de cobros (US-28) a partir de los períodos.
 *
 * Qué es: la rama mock del reporte. Toma los períodos del locador (los mismos
 * de `/panel/cobros`) y calcula las tarjetas, los meses y el desglose por
 * propiedad.
 *
 * NOTA: replica las reglas de `ReporteCobroService` del back
 * (`apps/api/src/services/reporte-cobro.service.ts`), para que el modo mock y
 * el real muestren lo mismo con los mismos datos:
 * - Cada período suma a su mes, no al mes en que se pagó (US-28: "imputados al
 *   período correspondiente (no a la fecha de pago)").
 * - Lo esperado de un período es lo cobrado si está pagado; si no, el alquiler
 *   más la mora a hoy (`PeriodoFila.monto`).
 * - "No cobrado" suma los pendientes y los vencidos (US-28).
 * - El estado del mes es "vencido" si hay alguno vencido; si no, "pendiente"
 *   si hay alguno pendiente; si no, "pagado".
 * - "Con recargo" es un período con mora (lo esperado supera al alquiler).
 *
 * Quién lo usa: la rama mock de `services/reportes.service.ts`.
 */
import type { FiltrosReporteCobros, MesReporte, PeriodoFila, PropiedadReporte, ResumenReporte } from '@rentar/shared-types'
import { contarMeses, limitesDelRango, mesesDelRango, rangoAnterior } from './rango'
import { ACLARACION_MESES_FUTUROS, type ReporteCobrosConAvisos } from './tipos'

/** Redondea a centavos, como el back. */
function redondear(valor: number): number {
  return Math.round((valor + Number.EPSILON) * 100) / 100
}

/** Porcentaje de `parte` sobre `total`, 0 si no hay total. */
function porcentaje(parte: number, total: number): number {
  return total === 0 ? 0 : redondear((parte / total) * 100)
}

/** Los períodos de la propiedad filtrada (o de todas) entre `desde` y `hasta`. */
function periodosDelRango(periodos: readonly PeriodoFila[], desde: string, hasta: string, propiedadId: string | null): PeriodoFila[] {
  return periodos.filter((item) => item.periodo >= desde && item.periodo <= hasta && (propiedadId === null || item.propiedadId === propiedadId))
}

/** Lo cobrado de un conjunto de períodos. */
function cobradoDe(periodos: readonly PeriodoFila[]): number {
  return redondear(periodos.filter((item) => item.estado === 'pagado').reduce((suma, item) => suma + item.monto, 0))
}

/** Un elemento por mes del rango, aunque el mes no tenga períodos. */
function armarMeses(periodos: readonly PeriodoFila[], desde: string, hasta: string): MesReporte[] {
  return mesesDelRango(desde, hasta).map((mes) => {
    const delMes = periodos.filter((item) => item.periodo === mes)
    const suma = (estado: PeriodoFila['estado']) => redondear(delMes.filter((item) => item.estado === estado).reduce((total, item) => total + item.monto, 0))
    const cobrado = suma('pagado')
    const pendiente = suma('pendiente')
    const vencido = suma('vencido')
    const estado: MesReporte['estado'] =
      delMes.length === 0 ? 'sin_datos'
        : delMes.some((item) => item.estado === 'vencido') ? 'vencido'
          : delMes.some((item) => item.estado === 'pendiente') ? 'pendiente'
            : 'pagado'
    return { mes, cobrado, pendiente, vencido, esperado: redondear(cobrado + pendiente + vencido), estado, periodos: delMes.length }
  })
}

/** El desglose "Por propiedad", de la que más cobró a la que menos. */
function armarPropiedades(periodos: readonly PeriodoFila[]): PropiedadReporte[] {
  const porPropiedad = new Map<string, PeriodoFila[]>()
  for (const item of periodos) porPropiedad.set(item.propiedadId, [...(porPropiedad.get(item.propiedadId) ?? []), item])

  return [...porPropiedad.entries()]
    .map(([id, items]) => {
      const cobrado = cobradoDe(items)
      const esperado = redondear(items.reduce((suma, item) => suma + item.monto, 0))
      return {
        id,
        nombre: items[0].propiedad,
        cobrado,
        esperado,
        porcentajeCobrado: porcentaje(cobrado, esperado),
        periodosPagados: items.filter((item) => item.estado === 'pagado').length,
        periodosTotales: items.length,
        periodosVencidos: items.filter((item) => item.estado === 'vencido').length,
        periodosConRecargo: items.filter((item) => item.monto > item.alquiler).length,
      }
    })
    .sort((a, b) => b.cobrado - a.cobrado)
}

/**
 * Arma el reporte.
 *
 * @param periodos Todos los períodos del locador (`cobros.service#filasDeLocador`).
 * @param mesActual Mes de hoy, `AAAA-MM`: de ahí salen los rangos predefinidos.
 * @throws {Error} Si el rango personalizado no es válido (ver `rango.ts`).
 */
export function armarReporte(periodos: readonly PeriodoFila[], filtros: FiltrosReporteCobros, mesActual: string): ReporteCobrosConAvisos {
  const { desde, hasta } = limitesDelRango(filtros, mesActual)
  const delRango = periodosDelRango(periodos, desde, hasta, filtros.propiedadId)
  const anterior = rangoAnterior(desde, hasta)
  const cobradoAntes = cobradoDe(periodosDelRango(periodos, anterior.desde, anterior.hasta, filtros.propiedadId))

  const cobrado = cobradoDe(delRango)
  const noCobrado = redondear(delRango.filter((item) => item.estado !== 'pagado').reduce((suma, item) => suma + item.monto, 0))
  const resumen: ResumenReporte = {
    cobrado,
    noCobrado,
    promedioMensual: redondear(cobrado / contarMeses(desde, hasta)),
    cobrabilidad: porcentaje(cobrado, cobrado + noCobrado),
    // Sin nada cobrado en el rango anterior no hay base para comparar (salvo 0 contra 0).
    variacionCobrado: cobradoAntes === 0 ? (cobrado === 0 ? 0 : null) : redondear(((cobrado - cobradoAntes) / cobradoAntes) * 100),
  }

  return {
    rango: filtros.rango,
    desde,
    hasta,
    propiedadId: filtros.propiedadId,
    resumen,
    meses: armarMeses(delRango, desde, hasta),
    propiedades: armarPropiedades(delRango),
    sinDatos: delRango.length === 0,
    // Como el back (COB-08): la aclaración solo si el rango pasa del mes en curso.
    aclaracionMesesFuturos: hasta > mesActual ? ACLARACION_MESES_FUTUROS : null,
    // El elenco no tiene períodos incoherentes: el back los cuenta y acá siempre es 0.
    periodosOmitidos: 0,
  }
}
