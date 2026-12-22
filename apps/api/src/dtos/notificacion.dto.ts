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
  | 'contrato_finalizado'
  | 'pago_registrado'
  | 'mensaje_nuevo'
  | 'propiedad_pausada'
  | 'propiedad_eliminada'
  // Resultado de una verificación (US-22, migración `us22_notificar_verificacion`). Los de identidad llegan
  // con `rol_destino` 'locatario' y sin ids; los de propiedad, con 'locador' e `id_inmueble`.
  | 'identidad_aprobada'
  | 'identidad_rechazada'
  | 'propiedad_aprobada'
  | 'propiedad_rechazada';

export type EstadoFiltroNotificacionDTO = 'todas' | 'no_leidas';

/** Categorías para filtrar la lista (US-23). Agrupan los tipos como las pastillas de la pantalla. */
export type CategoriaNotificacionDTO = 'cobros' | 'reclamos' | 'contratos' | 'mensajes' | 'solicitudes';

/**
 * Tipos que contiene cada categoría. Cada tipo está en una sola, así ningún aviso queda fuera de los
 * filtros. En "solicitudes" van también:
 * - Una propiedad pausada o eliminada, porque avisa sobre las solicitudes pendientes del postulante.
 * - El resultado de una verificación de identidad o de propiedad (criterio de US-23).
 */
export const TIPOS_POR_CATEGORIA: Readonly<Record<CategoriaNotificacionDTO, readonly TipoNotificacionDTO[]>> = {
  cobros: ['pago_registrado'],
  reclamos: ['reclamo_registrado', 'reclamo_en_proceso', 'reclamo_resuelto', 'reclamo_cancelado'],
  contratos: [
    'contrato_enviado_firma',
    'contrato_firmado_parte',
    'contrato_vigente',
    'contrato_rechazado',
    'contrato_reabierto',
    'contrato_descartado',
    'contrato_finalizado',
  ],
  mensajes: ['mensaje_nuevo'],
  solicitudes: [
    'solicitud_recibida',
    'solicitud_aceptada',
    'solicitud_rechazada',
    'solicitud_cancelada',
    'propiedad_pausada',
    'propiedad_eliminada',
    'identidad_aprobada',
    'identidad_rechazada',
    'propiedad_aprobada',
    'propiedad_rechazada',
  ],
};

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
  /** Sin categoría se listan todas. */
  categoria?: CategoriaNotificacionDTO;
  page?: number;
  limit?: number;
}

export interface NotificacionesResultadoDTO {
  items: NotificacionDTO[];
  /** Total de avisos que cumplen los filtros de estado y categoría (no solo los de esta página). */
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
