/**
 * tipos.ts — tipos de vista de las notificaciones (US-22 Recibir notificación y
 * US-23 Consultar notificación).
 *
 * Qué es: la forma en que las pantallas reciben un aviso. La arma el adaptador
 * (`services/adapters/notificacion.adapter.ts`) desde el DTO del back, o la rama
 * mock desde el elenco (`lib/mocks/notificaciones.mock.ts`).
 *
 * NOTA: el front no crea notificaciones: las crea la base cuando pasa algo
 * (triggers de la migración `us22_notificaciones`). El front las lista, las marca
 * como leídas y lleva a la pantalla que corresponde (`enlace.ts`).
 *
 * Quién lo usa: `services/notificaciones.service.ts`, `NotificacionesProvider`
 * y `components/notificaciones/*`.
 */
import type { TipoNotificacionResponse } from '@/services/shared/backend-dtos'

/** Los 23 tipos de aviso del back (`TipoNotificacionDTO`; los 4 de verificación, desde el 22/12). */
export type TipoNotificacion = TipoNotificacionResponse

/** Rol con el que le llega el aviso. En cuentas con dos roles, decide a qué panel lleva. */
export type RolNotificacion = 'locador' | 'locatario'

/**
 * `true` si el aviso es de la cuenta y no de un rol (US-23, avisos de identidad): llega con
 * `rol_destino: 'locatario'` porque la tabla exige un rol, pero al abrirlo no se cambia el rol activo
 * y la lista no muestra "Como locatario".
 */
export function esAvisoDeLaCuenta(tipo: TipoNotificacion): boolean {
  return tipo === 'identidad_aprobada' || tipo === 'identidad_rechazada'
}

/** Un aviso, listo para mostrar. */
export interface Notificacion {
  id: string
  rolDestino: RolNotificacion
  tipo: TipoNotificacion
  /** Primera línea. Viene escrita del back: se muestra tal cual. */
  titulo: string
  /** Segunda línea. Viene escrita del back y ya nombra la propiedad. */
  mensaje: string
  /** Referencias para armar el enlace. En `null` si no aplican o si el registro se borró. */
  propiedadId: string | null
  solicitudId: string | null
  reclamoId: string | null
  contratoId: string | null
  conversacionId: string | null
  /** Cuántos mensajes agrupa (`mensaje_nuevo` sin leer de una conversación); en el resto, 1. */
  cantidad: number
  leida: boolean
  /** ISO. Es `fecha_actualizacion`: la del último hecho agrupado y la que ordena la lista. */
  fecha: string
}

/** Filtro de la lista por estado (`estado` de la API). Se combina con la categoría. */
export type FiltroNotificaciones = 'todas' | 'no_leidas'

/**
 * Filtro de la lista por tipo de aviso (`categoria` de la API, desde el 02/12).
 * Sin categoría se listan todas. Qué tipos entran en cada una: `categoriaDeNotificacion`
 * (`enlace.ts`).
 */
export type CategoriaNotificacion = 'cobros' | 'reclamos' | 'contratos' | 'mensajes' | 'solicitudes'

/** Una página de avisos, con los totales del usuario. */
export interface PaginaNotificaciones {
  items: Notificacion[]
  /** Total de avisos que cumplen el estado y la categoría (no solo los de esta página). */
  total: number
  /** Total de avisos sin leer del usuario, sin importar el filtro. */
  noLeidas: number
}
