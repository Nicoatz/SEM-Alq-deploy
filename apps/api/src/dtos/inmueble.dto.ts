import type { CreateFotoDTO, FotoInmuebleDTO } from './foto-inmueble.dto';
import type { CreateContratoCondicionesDTO } from './contrato.dto';
import type {
  CreateInmuebleCompletoPayload,
  EstadoAlquiler as SharedEstadoAlquiler,
  Inmueble as SharedInmueble,
  InmuebleXTag as SharedInmuebleXTag,
  MisAlquileresItem,
  PagoAlquiler,
  ResumenMisAlquileresLocador as SharedResumenMisAlquileresLocador,
  TipoGarantiaItem,
} from '@rentar/shared-types';

export type EstadoAlquiler = SharedEstadoAlquiler;
export type InmuebleDTO = SharedInmueble;
export type InmuebleXTagDTO = SharedInmuebleXTag;
export type ResumenMisAlquileresLocadorDTO = SharedResumenMisAlquileresLocador;

export interface InmuebleDetalleDTO {
  id: number;
  locador: {
    id: number;
    nombre: string;
    apellido: string | null;
  } | null;

  tipo: {
    id: number;
    descripcion: string;
  };

  direccion: string;
  numero: number;
  piso?: string | null;
  ciudad: string;
  barrio: string;
  provincia: string;

  ambientes: number;
  dormitorios: number;
  banos: number;

  m2_totales: number;
  m2_cubiertos: number;

  descripcion?: string | null;

  precio: number | null;
  expensas: number | null;

  indice_ajuste: {
    id: number;
    descripcion: string;
  } | null;

  fecha_disponible?: string | null;

  tags: {
    id: number;
    descripcion: string;
  }[];

  garantias_exigidas: TipoGarantiaItem[];

  servicio: {
    id: number;
    nombre: string;
    descripcion?: string | null;
  } | null;

  fotos: {
    id: number;
    url: string;
    es_principal: boolean;
    orden: number;
  }[];
}

export interface CreateInmuebleDTO {
  tipo: number;
  descripcion?: string | null;
  provincia?: string;
  ciudad: string;
  barrio?: string;
  direccion: string;
  numero: number;
  piso?: string | null;
  m2?: number;
  m2_totales?: number;
  m2_cubiertos?: number;
  ambientes: number;
  dormitorios: number;
  banos: number;
  antiguedad?: number | null;
  precio_publicado?: number;
  estado_alquiler?: EstadoAlquiler;
  fecha_disponible?: string | null;
  servicios?: number | null;
  id_locador?: number;
  tags?: number | number[];
}

export interface UpdateInmuebleDTO {
  tipo?: number;
  descripcion?: string | null;
  provincia?: string;
  ciudad?: string;
  barrio?: string;
  direccion?: string;
  numero?: number;
  piso?: string | null;
  m2_totales?: number;
  m2_cubiertos?: number;
  ambientes?: number;
  dormitorios?: number;
  banos?: number;
  antiguedad?: number | null;
  precio_publicado?: number;
  fecha_disponible?: string | null;
  servicios?: number | null;

  /**
   * Condiciones comerciales de la OFERTA (lo que está publicado). Parciales: solo se cambia lo que
   * viene. `monto_alquiler` y `precio_publicado` son el mismo dato y deben coincidir si llegan los dos.
   * `medios_pago`, si se envía, reemplaza la lista completa. No toca el contrato en curso.
   */
  condiciones_contrato?: Partial<CreateContratoCondicionesDTO>;

  // Colecciones completas para reemplazar las existentes
  fotos?: CreateFotoDTO[];
  tags?: number[];
  garantias_exigidas?: number[];
}

export type CreateInmuebleCompletoDTO = CreateInmuebleCompletoPayload;

/** US-01/US-48: validación de una propiedad por el administrador (`inmueble.estado_validacion`). */
export type EstadoValidacionInmuebleDTO = 'pendiente' | 'aprobada' | 'rechazada';

/**
 * Cuerpo de `POST /inmuebles` (US-01): el alta completa más la documentación de titularidad.
 * NOTA: `documentos_titularidad` llega sin tipar (`unknown`) porque viene del cliente tal cual; lo
 * valida `validarDocumentosTitularidad`. TODO(front): sumarlo a `CreateInmuebleCompletoPayload` en
 * `@rentar/shared-types` (este cambio es solo del back).
 */
export type CrearInmuebleConTitularidadDTO = CreateInmuebleCompletoDTO & {
  documentos_titularidad?: unknown;
};

/**
 * Cuerpo de `PUT /inmuebles/:id` (US-03). `documentos_titularidad` (los mismos `{ path, nombre }` que en el
 * alta) solo se acepta cuando la modificación vuelve a revisión: cambio de dirección de una aprobada
 * (obligatorio) o reenvío de una rechazada (opcional: sin documentos se mantienen los anteriores). Se recibe
 * como `unknown` porque lo valida `validarDocumentosTitularidad`.
 * TODO(front): sumar el campo opcional en `@rentar/shared-types` (ver docs/indicaciones_front_verificacion.md).
 */
export type UpdateInmuebleConTitularidadDTO = UpdateInmuebleDTO & {
  documentos_titularidad?: unknown;
};

/**
 * Respuesta del alta (US-01): la propiedad con su estado de validación. Una propiedad nueva vuelve
 * `pendiente`, pausada, y con el estado elegido en `estado_al_aprobar`.
 * TODO(front): sumar los dos campos a `Inmueble` en `@rentar/shared-types`.
 */
export type InmuebleConValidacionDTO = InmuebleDTO & {
  estado_validacion: EstadoValidacionInmuebleDTO;
  estado_al_aprobar: 'publicado' | 'pausado' | null;
};
/**
 * US-02: estado a mostrar en "Mis propiedades" y valor del filtro `estado`. Una propiedad sin aprobar
 * (US-48) está pausada en `estado_alquiler`, pero se muestra como 'en_revision' o 'rechazada'.
 */
export type EstadoPublicacionDTO = EstadoAlquiler | 'en_revision' | 'rechazada';

/** Estados que acepta el filtro de `GET /mis-alquileres` (US-02). */
export const ESTADOS_PUBLICACION: readonly EstadoPublicacionDTO[] = [
  'en_revision',
  'rechazada',
  'publicado',
  'pausado',
  'alquilado',
  'publicado/alquilado',
];

/**
 * Una propiedad de "Mis propiedades" (US-02): lo de siempre más la verificación de la titularidad.
 * NOTA: `MisAlquileresItem` (`@rentar/shared-types`) tiene estos cuatro campos como opcionales; acá son
 * obligatorios porque la API los manda siempre.
 */
export type MisAlquileresDTO = MisAlquileresItem & {
  estado_publicacion: EstadoPublicacionDTO;
  estado_validacion: EstadoValidacionInmuebleDTO;
  estado_al_aprobar: 'publicado' | 'pausado' | null;
  /** Solo si está rechazada: el motivo que escribió el administrador y cuándo la rechazó. */
  rechazo: { motivo: string | null; fecha: string | null } | null;
};
export type PagoAlquilerDTO = PagoAlquiler;

/** Lo que se necesita de un período de cobro (US-08) para calcular el estado del pago. */
export interface PeriodoPagoDTO {
  id_contrato: number;
  fecha_inicio: string;
  fecha_vencimiento: string;
  estado: 'pendiente' | 'vencido' | 'pagado';
}

export type { Reclamo as ReclamoDTO } from '@rentar/shared-types';

export interface FiltrosMisAlquileresDTO {
  barrio?: string;
  tipo?: number;
  /** US-02: 'pausado' trae solo las que pausó el locador; 'en_revision' y 'rechazada', las sin aprobar. */
  estado?: EstadoPublicacionDTO;
  reclamos?: boolean;
}

export interface FiltrosInmueblesDisponiblesDTO {
  barrio?: string;
  barrios?: string[];
  provincia?: string;
  ciudad?: string;
  precioMin?: number;
  precioMax?: number;
  tipo?: number;
  tipos?: number[];
  dormitorios?: number;
  dormitoriosMin?: number;
  dormitoriosValores?: number[];
  ambientes?: number;
  ambientesMin?: number;
  ambientesValores?: number[];
  superficieMin?: number;
  superficieMax?: number;
  tags?: number[];
  indiceAjuste?: number;

  page?: number;
  limit?: number;

  orden?: 'precio' | 'dormitorios' | 'm2' | 'recientes';
  direccion?: 'asc' | 'desc';
}

export interface InmuebleDisponibleDTO {
  id: number;

  tipo: {
    id: number;
    descripcion: string;
  };

  direccion: string;
  numero: number;
  piso?: string | null;
  ciudad: string;
  barrio: string;
  provincia: string;

  ambientes: number;
  dormitorios: number;
  banos: number;

  m2_totales: number;
  m2_cubiertos: number;

  descripcion?: string | null;

  precio: number;
  expensas: number;

  indice_ajuste: {
    id: number;
    descripcion: string;
  } | null;

  fecha_disponible?: string | null;

  tags: {
    id: number;
    descripcion: string;
  }[];

  garantias_exigidas: TipoGarantiaItem[];

  foto_principal: string | null;
}

export interface InmueblesDisponiblesResultadoDTO {
  items: InmuebleDisponibleDTO[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}
