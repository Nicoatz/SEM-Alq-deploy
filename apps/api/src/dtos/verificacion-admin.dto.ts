/**
 * DTOs de la revisión de verificaciones por el administrador (US-46 Consultar solicitudes de verificación,
 * US-47 y US-48 Aprobar o rechazar la identidad o el alta de una propiedad).
 */
import type { EstadoIdentidadDTO } from './verificacion.dto';
import type { EstadoValidacionInmuebleDTO } from './inmueble.dto';

export type TipoVerificacionDTO = 'identidad' | 'propiedad';
export type EstadoVerificacionDTO = 'pendiente' | 'aprobada' | 'rechazada';
export type TipoDocumentoVerificacionDTO = 'dni_frente' | 'dni_dorso' | 'titularidad';

/** Decisión del administrador sobre una solicitud pendiente (US-47). */
export type DecisionVerificacionDTO = 'aprobar' | 'rechazar';

/** Largo máximo del motivo de rechazo (US-47). */
export const MAX_MOTIVO_RECHAZO = 500;

/** Filtros de `GET /admin/verificaciones`, ya validados. */
export interface FiltrosVerificacionesDTO {
  /** Sin tipo se listan las de identidad y las de propiedades juntas. */
  tipo?: TipoVerificacionDTO;
  estado: EstadoVerificacionDTO;
  page: number;
}

export interface PersonaResumenDTO {
  id: number;
  nombre: string;
  apellido: string;
}

/** Una fila de la lista. No incluye el DNI: solo se muestra en el detalle. */
export interface VerificacionListadoItemDTO {
  id: number;
  tipo: TipoVerificacionDTO;
  estado: EstadoVerificacionDTO;
  solicitante: PersonaResumenDTO | null;
  /** Solo en las de propiedad. */
  direccion: string | null;
  /** Último envío: una solicitud reenviada aparece una sola vez, con esta fecha. */
  fecha_envio: string;
  fecha_resolucion: string | null;
  cantidad_envios: number;
  /** Administrador que la resolvió. Null si está pendiente o si se rechazó sola. */
  revisor: PersonaResumenDTO | null;
  /**
   * True si se rechazó sola, sin administrador: la propiedad se dio de baja mientras estaba en revisión
   * (US-48). Desde US-04 una propiedad en revisión no se puede eliminar, así que solo queda en solicitudes
   * de antes de ese bloqueo.
   */
  rechazo_automatico: boolean;
  /** Solo si está rechazada. En una aprobada el motivo anterior queda como historial y no se muestra. */
  motivo_rechazo: string | null;
}

export interface PendientesVerificacionDTO {
  total: number;
  identidad: number;
  propiedad: number;
}

export interface VerificacionesResultadoDTO {
  items: VerificacionListadoItemDTO[];
  /** Total que cumple los filtros (no solo esta página). */
  total: number;
  page: number;
  limit: number;
  /** Pendientes de toda la plataforma, sin importar los filtros. */
  pendientes: PendientesVerificacionDTO;
}

export interface DocumentoVerificacionDTO {
  id: number;
  tipo: TipoDocumentoVerificacionDTO;
  nombre_original: string;
  formato: 'jpg' | 'png' | 'pdf';
  tamano_bytes: number;
  subido_en: string;
  /** Enlace temporal de descarga. */
  url: string;
  url_vence_en: string;
}

export interface SolicitanteDetalleDTO {
  id: number;
  nombre: string;
  apellido: string;
  numero_documento: string | null;
  fecha_nacimiento: string | null;
  email: string;
  /**
   * Estado actual de su identidad (`usuario.estado_verificacion`). En las de propiedad, el administrador lo
   * necesita para saber si puede aprobarla: sin la identidad acreditada no se aprueba (US-48).
   */
  estado_identidad: EstadoIdentidadDTO;
}

export interface FotoPropiedadDTO {
  url: string;
  es_principal: boolean;
  orden: number;
}

export interface PropiedadVerificacionDTO {
  id: number;
  tipo: string | null;
  direccion_completa: string;
  provincia: string;
  ciudad: string;
  barrio: string;
  direccion: string;
  numero: number;
  piso: string | null;
  descripcion: string | null;
  m2_totales: number;
  m2_cubiertos: number;
  ambientes: number;
  dormitorios: number;
  banos: number;
  antiguedad: number | null;
  precio_publicado: number;
  /** Mientras no está aprobada, siempre 'pausado' (US-01). */
  estado_alquiler: string;
  fecha_disponible: string | null;
  fotos: FotoPropiedadDTO[];
  /** US-01/US-48: pendiente (en revisión), aprobada o rechazada. */
  estado_validacion: EstadoValidacionInmuebleDTO;
  /**
   * Estado que eligió el locador en el alta y que la propiedad toma al aprobarla: 'publicado' (se publica
   * sola) o 'pausado'. Null una vez aprobada.
   */
  estado_al_aprobar: 'publicado' | 'pausado' | null;
}

export interface VerificacionDetalleDTO {
  id: number;
  tipo: TipoVerificacionDTO;
  estado: EstadoVerificacionDTO;
  cantidad_envios: number;
  fecha_creacion: string;
  fecha_envio: string;
  /** Usuario que pidió la verificación (en las de propiedad, el locador). */
  solicitante: SolicitanteDetalleDTO | null;
  /** Solo en las de propiedad. */
  propiedad: PropiedadVerificacionDTO | null;
  /** En las de identidad: frente y dorso. En las de propiedad: la documentación de titularidad. */
  documentos: DocumentoVerificacionDTO[];
  /** Solo si está pendiente después de un reenvío: el rechazo que motivó el reenvío. */
  rechazo_anterior: { motivo: string; fecha: string | null } | null;
  /** Solo si está aprobada o rechazada. */
  resolucion: {
    revisor: PersonaResumenDTO | null;
    fecha: string;
    motivo_rechazo: string | null;
  } | null;
}
