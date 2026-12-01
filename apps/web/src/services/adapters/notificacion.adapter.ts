/**
 * notificacion.adapter.ts — DTO de notificaciones del back → tipo de vista
 * (US-22 Recibir notificación y US-23 Consultar notificación, rama real).
 *
 * Qué hace, campo por campo:
 * - `id` y las referencias (`id_inmueble`, `id_solicitud`, …): número → `string`
 *   (las rutas del front usan ids de texto). `null` sigue siendo `null`.
 * - `titulo` y `mensaje`: tal cual. Los escribe la base en español; el front no
 *   los arma ni les agrega datos (Ajustes §2).
 * - `fecha`: `fecha_actualizacion`, la del último hecho agrupado (la que ordena la lista).
 * - `id_cobro`, `fecha_lectura` y `fecha_creacion`: no se usan en la vista.
 *   `id_cobro` no sirve para enlazar el comprobante (esa ruta usa el período).
 *
 * También traduce los errores: nunca se muestra un texto técnico.
 *
 * Quién lo usa: `services/notificaciones.service.ts` (rama real).
 */
import type { Notificacion, PaginaNotificaciones } from '@/lib/notificaciones/tipos'
import type { NotificacionesResultadoResponse, NotificacionResponse } from '../shared/backend-dtos'
import { ServiceError } from '../shared/errors'

/** Texto de error de la lista (la página lo muestra con "Reintentar"). */
export const NOTIFICACIONES_ERROR_MESSAGE = 'No pudimos cargar tus notificaciones. Probá de nuevo en un rato.'

/** Texto de error al marcar como leídas. */
export const MARCAR_LEIDAS_ERROR_MESSAGE = 'No pudimos marcar las notificaciones como leídas. Probá de nuevo.'

/** Sin red. */
const SIN_RED_MESSAGE = 'No pudimos conectarnos. Revisá tu conexión y probá de nuevo.'

/** Número o `null` → texto o `null`. */
function idTexto(id: number | null): string | null {
  return id === null ? null : String(id)
}

/** `NotificacionResponse` → `Notificacion`. */
export function notificacionDeDto(dto: NotificacionResponse): Notificacion {
  return {
    id: String(dto.id),
    rolDestino: dto.rol_destino,
    tipo: dto.tipo,
    titulo: dto.titulo,
    mensaje: dto.mensaje,
    propiedadId: idTexto(dto.id_inmueble),
    solicitudId: idTexto(dto.id_solicitud),
    reclamoId: idTexto(dto.id_reclamo),
    contratoId: idTexto(dto.id_contrato),
    conversacionId: idTexto(dto.id_conversacion),
    cantidad: dto.cantidad,
    leida: dto.leida,
    fecha: dto.fecha_actualizacion,
  }
}

/** `data` de `GET /notificaciones` → página de la vista. */
export function paginaDeDto(dto: NotificacionesResultadoResponse): PaginaNotificaciones {
  return { items: dto.items.map(notificacionDeDto), total: dto.total, noLeidas: dto.no_leidas }
}

/**
 * Error de cualquier pedido de notificaciones → uno con texto propio.
 * - 401 (`unauthorized`) se deja pasar: el `apiClient` ya trae "Tu sesión venció".
 * - 404 al marcar una (ajena o inexistente) también: lo maneja quien llama.
 */
export function errorDeNotificaciones(error: unknown, generico: string): unknown {
  if (!(error instanceof ServiceError)) return error
  if (error.code === 'unauthorized' || error.code === 'not_found') return error
  if (error.code === 'network') return new ServiceError('network', SIN_RED_MESSAGE)
  return new ServiceError(error.code, generico, error.apiCode, error.status)
}
