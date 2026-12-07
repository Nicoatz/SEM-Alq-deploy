/**
 * notificacion-mock.adapter.ts — los avisos del elenco, leídos del navegador y
 * traducidos al tipo de vista (US-22 y US-23, modo mock).
 *
 * Qué hace: combina el elenco (`lib/mocks/notificaciones.mock.ts`) con lo
 * marcado como leído en el navegador (`rentar:mock:notificaciones`).
 *
 * NOTA: vive en un adaptador (y no en `notificaciones.service.ts`) porque también
 * lo usa `mensajes.service.ts`: como el back, abrir una conversación marca como
 * leído su aviso de `mensaje_nuevo` (Ajustes §7).
 *
 * Quién lo usa: la rama mock de `notificaciones.service.ts` y de `mensajes.service.ts`.
 */
import { notificaciones as notificacionesElenco, type NotificacionMock } from '@/lib/mocks'
import type { Notificacion } from '@/lib/notificaciones/tipos'
import { readMockCollection, saveMockRecord } from '../shared/mockStore'

/** Todos los avisos del modo mock: el elenco más lo guardado en el navegador. */
export function readNotificacionesMock(): NotificacionMock[] {
  return readMockCollection('notificaciones', notificacionesElenco)
}

/** `NotificacionMock` → `Notificacion`. */
export function notificacionMockToVista(aviso: NotificacionMock): Notificacion {
  return {
    id: aviso.id,
    rolDestino: aviso.rolDestino,
    tipo: aviso.tipo,
    titulo: aviso.titulo,
    mensaje: aviso.mensaje,
    propiedadId: aviso.propertyId,
    solicitudId: aviso.solicitudId,
    reclamoId: aviso.reclamoId,
    contratoId: aviso.contractId,
    conversacionId: aviso.conversationId,
    cantidad: aviso.cantidad,
    leida: aviso.leida,
    fecha: aviso.fecha,
  }
}

/**
 * Marca como leídos los avisos de `mensaje_nuevo` de una conversación para un
 * usuario (lo que hace el back al pedir los mensajes). No falla si no hay ninguno.
 */
export function marcarLeidasDeConversacionMock(userId: string, conversacionId: string): void {
  readNotificacionesMock()
    .filter((aviso) => aviso.userId === userId && aviso.tipo === 'mensaje_nuevo' && aviso.conversationId === conversacionId && !aviso.leida)
    .forEach((aviso) => saveMockRecord('notificaciones', { ...aviso, leida: true }))
}
