/**
 * reporte.ts — reporte de cobros del locador.
 *
 * Qué es: TIPOS DE VISTA DEL FRONT para `/panel/reportes`. Cubre US-28 Generar
 * y emitir histogramas de cobros. El DTO del back (`ReporteCobrosResponse`)
 * está en `apps/web/src/services/shared/backend-dtos.ts`.
 *
 * Quién lo usa: `apps/web/src/services/reportes.service.ts`, su adaptador,
 * `apps/web/src/lib/reportes/*` y `apps/web/src/components/reportes/*`.
 *
 * NOTA: los montos son en pesos corrientes e imputados al PERÍODO, no a la
 * fecha de pago (US-28). Como en Cobros, no hay pago parcial ni anulado
 * (decisión del PO, 05/11): un período está pagado, pendiente o vencido.
 */
import type { EstadoPeriodo } from './cobro'

/**
 * Rango del reporte (US-28): "Últimos 12 meses" (el predeterminado),
 * "Últimos 6", el año en curso o un rango personalizado "Desde / hasta".
 */
export type RangoReporte = 'ultimos_12' | 'ultimos_6' | 'anio_actual' | 'personalizado'

/** Filtros del reporte (US-28). */
export interface FiltrosReporteCobros {
  rango: RangoReporte
  /** Mes `AAAA-MM`; solo con `rango` personalizado. */
  desde: string | null
  /** Mes `AAAA-MM`; solo con `rango` personalizado. */
  hasta: string | null
  /** Id de la propiedad; `null` = "Todas las propiedades". */
  propiedadId: string | null
}

/** Las cuatro tarjetas del período (US-28). */
export interface ResumenReporte {
  /** Total cobrado de los períodos del rango. */
  cobrado: number
  /** Lo que falta cobrar: períodos pendientes o vencidos, con la mora a hoy. */
  noCobrado: number
  /** `cobrado` dividido por la cantidad de meses del rango. */
  promedioMensual: number
  /** Porcentaje (0 a 100) de lo cobrado sobre lo esperado del rango. */
  cobrabilidad: number
  /**
   * Variación porcentual de lo cobrado contra el rango anterior del mismo
   * largo. `null` si en el rango anterior no se cobró nada (no hay base).
   */
  variacionCobrado: number | null
}

/** Estado consolidado de un mes: vencido si hay alguno vencido, si no pendiente, si no pagado. */
export type EstadoMesReporte = EstadoPeriodo | 'sin_datos'

/** Un mes del histograma y de la tabla (US-28). */
export interface MesReporte {
  /** Mes `AAAA-MM`. */
  mes: string
  cobrado: number
  pendiente: number
  vencido: number
  /** Lo que se esperaba cobrar ese mes entre todas las propiedades del filtro. */
  esperado: number
  estado: EstadoMesReporte
  /** Cantidad de períodos (uno por contrato) imputados a ese mes. */
  periodos: number
}

/** Una fila del desglose "Por propiedad" (US-28). */
export interface PropiedadReporte {
  id: string
  /** Domicilio de la propiedad (calle, número y piso). */
  nombre: string
  cobrado: number
  esperado: number
  /** Porcentaje (0 a 100) de lo cobrado sobre lo esperado; ancho de la barra. */
  porcentajeCobrado: number
  periodosPagados: number
  periodosTotales: number
  periodosVencidos: number
  /** Períodos con recargo por mora (cobrados tarde, o vencidos que ya suman interés). */
  periodosConRecargo: number
}

/** Lo que muestra `/panel/reportes` (US-28). */
export interface ReporteCobros {
  rango: RangoReporte
  /** Primer mes del rango, `AAAA-MM`. */
  desde: string
  /** Último mes del rango, `AAAA-MM`. */
  hasta: string
  /** La propiedad filtrada; `null` = todas. */
  propiedadId: string | null
  resumen: ResumenReporte
  /** Un elemento por mes del rango, en orden, aunque el mes no tenga períodos. */
  meses: MesReporte[]
  propiedades: PropiedadReporte[]
  /** `true` si no hay ningún período en el rango: se muestra el estado vacío. */
  sinDatos: boolean
}

/** Una opción del filtro "Propiedad". */
export interface PropiedadOpcionReporte {
  id: string
  nombre: string
}
