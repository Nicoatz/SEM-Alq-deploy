/**
 * DTOs de notificaciones (US-22 Recibir notificación y US-23 Consultar notificación).
 *
 * Las notificaciones las crea la base de datos (ver la migración `us22_notificaciones`): la API
 * solo las consulta y las marca como leídas.
 */

export type TipoNotificacionDTO =
  | 'solicitud_recibida'
  | 'solicitud_aceptada'
  | 'solicitud_rechazada'
  | 'solicitud_cancelada'
  | 'reclamo_registrado'
  | 'reclamo_en_proceso'
  | 'reclamo_resuelto'
  | 'reclamo_cancelado'
  | 'contrato_enviado_firma'
  | 'contrato_firmado_parte'
  | 'contrato_vigente'
  | 'contrato_rechazado'
  | 'contrato_reabierto'
  | 'contrato_descartado'
  | 'pago_registrado'
  | 'mensaje_nuevo'
  | 'propiedad_pausada'
  | 'propiedad_eliminada';

export type EstadoFiltroNotificacionDTO = 'todas' | 'no_leidas';

export interface NotificacionDTO {
  id: number;
  /** Rol con el que le llega el aviso, para cuentas que son locador y locatario. */
  rol_destino: 'locador' | 'locatario';
  tipo: TipoNotificacionDTO;
  titulo: string;
  mensaje: string;
  /** Referencias para armar el enlace. En `null` si no aplican o si el registro se borró. */
  id_inmueble: number | null;
  id_solicitud: number | null;
  id_reclamo: number | null;
  id_contrato: number | null;
  id_cobro: number | null;
  id_conversacion: number | null;
  /** Cuántos hechos agrupa (mensajes sin leer de una conversación); en el resto, 1. */
  cantidad: number;
  leida: boolean;
  fecha_lectura: string | null;
  fecha_creacion: string;
  /** Fecha del último hecho agrupado. La lista se ordena por este campo. */
  fecha_actualizacion: string;
}

export interface FiltrosNotificacionesDTO {
  estado?: EstadoFiltroNotificacionDTO;
  page?: number;
  limit?: number;
}

export interface NotificacionesResultadoDTO {
  items: NotificacionDTO[];
  /** Total de avisos que cumplen el filtro (no solo los de esta página). */
  total: number;
  /** Total de avisos sin leer del usuario, sin importar el filtro. */
  no_leidas: number;
  page: number;
  limit: number;
}

export interface CantidadNoLeidasDTO {
  no_leidas: number;
}

export interface MarcarTodasLeidasDTO {
  actualizadas: number;
}
