export interface EstadoSolicitudDTO {
  id: number;
  nombre: string;
  mensaje?: string | null;
}

export interface SituacionOcupacionalDTO {
  id: number;
  nombre: string;
}

export type GarantiaCodigo = 'propietaria' | 'caucion' | 'recibo_sueldo' | 'otra';

export interface TipoGarantiaDTO {
  id: number;
  codigo?: GarantiaCodigo;
  nombre: string;
  activo?: boolean;
}

export interface GarantiaPdfInput {
  path: string;
  nombre: string;
}

export interface GarantiaPdfResponse {
  id: number;
  nombre: string;
  tamano_bytes: number;
  subido_en: string;
  url: string;
}

export interface UrlSubidaGarantiaPdfResponse {
  path: string;
  token: string;
  url_firmada: string;
  tamano_maximo_bytes: number;
}

export interface SolicitudDTO {
  id: number;
  id_inmueble: number;
  id_locador: number;
  id_locatario: number;
  id_estado_solicitud: number;
  id_situacion_ocupacional: number;
  mensaje?: string | null;
  mensaje_rechazo?: string | null;
  telefono: string;
  email: string;
  ingresos_aprox: number | null;
  cantidad_personas: number;
  posee_mascotas: boolean;
  detalles_mascotas?: string | null;
  acepta_condiciones: boolean;
  fecha_creacion: string;
  fecha_respuesta?: string | null;
  fecha_actualizacion: string;
}

export interface CrearSolicitudRequest {
  id_inmueble: number;
  mensaje?: string | null;
  telefono: string;
  email: string;
  ocupacion: 'sin_informar' | 'relacion_dependencia' | 'monotributista' | 'autonoma' | 'estudiante' | 'jubilada';
  ingresos: number | null;
  convivientes: number;
  mascotas: boolean;
  detalle_mascotas: string | null;
  /** Campo histórico: el locatario ya no marca garantías al solicitar; si llega no vacío se rechaza. */
  garantias?: GarantiaCodigo[];
  /** PDFs de garantías adjuntos (obligatorio al menos uno si el locador exige garantías). */
  garantias_pdf?: GarantiaPdfInput[];
  acepta_condiciones: boolean;
}

export interface SolicitudResponse {
  id: number;
  estado: string;
  mensaje: string | null;
  mensaje_rechazo?: string | null;
  fecha_creacion: string;
  fecha_respuesta: string | null;
  inmueble: {
    id: number;
    direccion: string;
    numero: number;
    piso?: string | null;
    barrio: string;
    foto_principal: string | null;
  };
  postulante: {
    id: number;
    nombre: string;
    apellido?: string | null;
    dni?: string | null;
    telefono?: string | null;
    email?: string | null;
  };
  legajo: {
    ocupacion: 'sin_informar' | 'relacion_dependencia' | 'monotributista' | 'autonoma' | 'estudiante' | 'jubilada';
    ingresos: number | null;
    convivientes: number;
    mascotas: boolean;
    detalle_mascotas: string | null;
    garantias: GarantiaCodigo[];
  } | null;
  garantias_pdf: GarantiaPdfResponse[];
}

export interface RechazarSolicitudRequest {
  mensaje_rechazo?: string | null;
}

export interface FiltrosMisSolicitudesDTO {
  estado?: 'pendiente' | 'aceptada' | 'rechazada' | 'cancelada';
  inmueble?: number;
}

export interface SolicitudPreparacionResponse {
  usuario: {
    id: number;
    nombre: string;
    apellido?: string | null;
    dni?: string | null;
    telefono?: string | null;
    email: string;
  };
  situaciones_ocupacionales: Array<{
    id: number;
    codigo: 'sin_informar' | 'relacion_dependencia' | 'monotributista' | 'autonoma' | 'estudiante' | 'jubilada';
    nombre: string;
  }>;
  garantias: Array<{
    id: number;
    codigo: GarantiaCodigo;
    nombre: string;
  }>;
  garantias_exigidas: number[];
  garantias_exigidas_detalle: Array<{
    id: number;
    codigo: GarantiaCodigo;
    nombre: string;
  }>;
  requiere_garantia_pdf: boolean;
  valores_iniciales: {
    telefono: string;
    email: string;
    ocupacion: 'sin_informar';
    ingresos: null;
    convivientes: 1;
    mascotas: false;
    detalle_mascotas: null;
    garantias: [];
    garantias_pdf: [];
    acepto: false;
  };
}
