/**
 * tipos.ts — lo que el detalle del contrato suma a `ContratoDetalle` para los
 * montos ajustados por índice.
 *
 * Qué es: extensiones de tipos de vista de `@rentar/shared-types` que por ahora
 * viven solo en el front. NOTA: van con `extends` y campos opcionales, así un
 * `ContratoDetalle` común sigue sirviendo donde no hay ajustes.
 * TODO(front): pasarlas a `packages/shared-types` (`contrato.ts`) cuando se
 * pueda tocar el paquete (anotado para el equipo, COB-01).
 * Cubre: US-11 (ajuste por índice, con Argly desde 2a08a3d) y US-42 / US-27
 * (calendario de ajustes del detalle y de Mi alquiler).
 * Quién lo usa: `services/adapters/contrato.adapter.ts`, `services/contratos.service.ts`
 * y `components/contratos/*` (detalle, Mi alquiler y `CalendarioAjustes`).
 */
import type { ContratoDetalle, MiAlquiler } from '@rentar/shared-types'

/** Una fila del calendario de ajustes, como la arma el back (`GET /contratos/:id/detalle`). */
export interface AjusteDelCalendario {
  /** Fecha ISO. */
  fecha: string
  tipo: 'inicio' | 'ajuste'
  /**
   * El monto desde esa fecha: en el inicio, el monto inicial; en un ajuste,
   * el que aplicó el back con el índice. `null` mientras ese ajuste no se aplicó.
   */
  monto: number | null
}

/** El último ajuste que el back aplicó al contrato (US-11). */
export interface AjusteAplicado {
  /** Fecha ISO desde la que rige. */
  fecha: string
  /** El monto nuevo. */
  monto: number
}

/** El detalle del contrato con los montos ajustados (COB-01). */
export interface ContratoDetalleConAjustes extends ContratoDetalle {
  /**
   * El calendario del back, con el monto de cada ajuste ya aplicado. Solo en la
   * vista del locador (`GET /contratos/:id/detalle`). Sin él, la pantalla
   * calcula las fechas (`lib/contratos/ajustes.ts`) y los montos van "a definir".
   */
  calendarioAjustes?: AjusteDelCalendario[] | null
  /**
   * El último ajuste aplicado: es lo único que manda `GET /alquileres-locatario/:id`
   * (`fecha_ultimo_ajuste` + `monto_actual`). `null` si nunca se ajustó.
   * TODO(backend): que `/alquileres-locatario/:id` mande `calendario_ajustes`
   * como el detalle del locador, para mostrar todos los montos.
   */
  ultimoAjusteAplicado?: AjusteAplicado | null
}

/** {@link MiAlquiler} con la ficha extendida. */
export type MiAlquilerConAjustes = Exclude<MiAlquiler, { tipo: 'uno' }> | { tipo: 'uno'; contrato: ContratoDetalleConAjustes }
