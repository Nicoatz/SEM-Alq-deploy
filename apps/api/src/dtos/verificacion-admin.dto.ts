/**
 * DTOs de la revisión de verificaciones por el administrador (US-46 Consultar solicitudes de verificación).
 */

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
  estado_alquiler: string;
  fecha_disponible: string | null;
  fotos: FotoPropiedadDTO[];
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
