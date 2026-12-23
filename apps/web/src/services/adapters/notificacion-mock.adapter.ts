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

// ─── Avisos de la verificación (US-22 con US-47 y US-48) ─────────────────

/** Como la base: el motivo siempre termina en punto, para que la frase que sigue se lea bien. */
function conPunto(motivo: string | null): string {
  const texto = (motivo ?? '').trim()
  if (!texto) return ''
  return /[.!?]$/.test(texto) ? texto : `${texto}.`
}

/** Lo que resolvió el administrador, para armar el aviso. */
export type ResolucionVerificacionMock =
  | { tipo: 'identidad'; userId: string; aprobada: boolean; motivo: string | null }
  | { tipo: 'propiedad'; userId: string; aprobada: boolean; motivo: string | null; propertyId: string; direccion: string; publicada: boolean }

/**
 * US-22 en mock: el aviso que crea la base al resolver una solicitud de verificación (función
 * `notificar_verificacion_resuelta` de `20261222000005_us22_notificar_verificacion.sql`), con los
 * mismos títulos y textos. Los de identidad van con `rolDestino: 'locatario'`, como en la base.
 * @param direccion Calle y número, sin piso (como `notif_direccion`).
 * @returns `false` si no se pudo guardar.
 */
export function notificarVerificacionResueltaMock(resolucion: ResolucionVerificacionMock, fecha: string): boolean {
  const motivo = conPunto(resolucion.motivo)
  const conMotivo = motivo ? ` Motivo: ${motivo}` : ''
  const base = {
    id: `NTF-VER-${Date.now()}`,
    userId: resolucion.userId,
    solicitudId: null,
    reclamoId: null,
    contractId: null,
    conversationId: null,
    cantidad: 1,
    leida: false,
    fecha,
  }
  const aviso: NotificacionMock =
    resolucion.tipo === 'identidad'
      ? resolucion.aprobada
        ? {
            ...base,
            rolDestino: 'locatario',
            tipo: 'identidad_aprobada',
            titulo: 'Aprobaron tu identidad',
            mensaje: 'Revisaron tu DNI y acreditaron tu identidad. Ya podés publicar propiedades y solicitar alquileres.',
            propertyId: null,
          }
        : {
            ...base,
            rolDestino: 'locatario',
            tipo: 'identidad_rechazada',
            titulo: 'Rechazaron tu identidad',
            mensaje: `Revisaron tu DNI y no acreditaron tu identidad.${conMotivo} Podés corregir tus datos y volver a enviarlos desde Mi perfil.`,
            propertyId: null,
          }
      : resolucion.aprobada
        ? {
            ...base,
            rolDestino: 'locador',
            tipo: 'propiedad_aprobada',
            titulo: 'Aprobaron tu propiedad',
            mensaje: `Revisaron ${resolucion.direccion} y la aprobaron.${
              resolucion.publicada ? ' Ya está publicada.' : ' Quedó pausada, como la cargaste: podés publicarla desde Mis propiedades.'
            }`,
            propertyId: resolucion.propertyId,
          }
        : {
            ...base,
            rolDestino: 'locador',
            tipo: 'propiedad_rechazada',
            titulo: 'Rechazaron tu propiedad',
            mensaje: `Revisaron ${resolucion.direccion} y la rechazaron.${conMotivo} Podés modificarla para volver a enviarla, o eliminarla, desde Mis propiedades.`,
            propertyId: resolucion.propertyId,
          }
  return saveMockRecord('notificaciones', aviso)
}
