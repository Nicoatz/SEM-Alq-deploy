/**
 * Shared Types for RentAR (Alineado con US-01)
 */

import type { EstadoPago } from './propiedad';

export interface Rol {
  id: number;
  descripcion: string;
}

export interface Usuario {
  id: number;
  nombre: string;
  apellido?: string | null;
  email: string;
  numero_documento: string;
  telefono?: string | null;
  fecha_nacimiento?: string | null;
}

export interface CreateUsuarioPayload {
  nombre: string;
  apellido: string;
  email: string;
  contraseña: string;
  confirmar_contraseña: string;
  telefono: string;
  numero_documento: string;
  fecha_nacimiento: string;
  acepta_terminos: boolean;
}

export interface UpdateUsuarioPayload {
  nombre?: string;
  /** US-21: se aplica de inmediato (sin enlace de confirmación). */
  email?: string;
  apellido?: string;
  numero_documento?: string;
  telefono?: string;
  fecha_nacimiento?: string;
}

export interface UsuarioXRol {
  id_usuario: number;
  id_rol: number;
}

export interface TipoInmueble {
  id: number;
  descripcion: string;
}

export interface TagInmueble {
  id: number;
  descripcion: string;
  estado?: boolean;
}

export interface Servicio {
  id: number;
  nombre: string;
  descripcion: string;
}

export interface TipoIndice {
  id: number;
  descripcion: string;
  valor?: number;
}

export interface TipoGarantiaItem {
  id: number;
  codigo: string;
  nombre: string;
}

export interface EstadoContrato {
  id: number;
  descripcion: string;
  valor?: boolean;
}

export interface MedioPago {
  id: number;
  nombre: string;
  descripcion?: string;
}

export interface MedioPagoXContrato {
  id: number;
  id_contrato: number;
  id_medio_pago: number;
}

export type EstadoAlquiler = 'publicado' | 'pausado' | 'alquilado' | 'publicado/alquilado';

/**
 * Estado a mostrar en "Mis propiedades" (US-02). Una propiedad sin aprobar por el administrador (US-48)
 * tiene `estado_alquiler: 'pausado'`, pero se muestra como 'en_revision' o 'rechazada'.
 */
export type EstadoPublicacionInmueble = EstadoAlquiler | 'en_revision' | 'rechazada';

/** Revisión de la titularidad de una propiedad por el administrador (US-48). */
export type EstadoValidacionInmueble = 'pendiente' | 'aprobada' | 'rechazada';

export interface Inmueble {
  id: number;
  id_locador: number;
  tipo: number;
  descripcion?: string | null;
  provincia: string;
  ciudad: string;
  barrio: string;
  direccion: string;
  numero: number;
  piso?: string | null;
  m2_totales: number;
  m2_cubiertos: number;
  ambientes: number;
  dormitorios: number;
  banos: number;
  antiguedad?: number | null;
  precio_publicado: number;
  estado_alquiler: EstadoAlquiler;
  fecha_disponible?: string | null;
  servicios?: number | null;
}

export interface FotoInmueble {
  id: number;
  id_inmueble: number;
  url: string;
  es_principal: boolean;
  peso_kb: number;
  formato: string;
  orden: number;
}

export interface EstadoReclamo {
  id: number;
  nombre: string;
}

export interface Reclamo {
  id: number;
  id_inmueble: number;
  titulo: string;
  descripcion: string;
  id_estado_reclamo: number;
}

export interface InmuebleXTag {
  id: number;
  id_inmueble: number;
  id_tag: number;
}

export interface Contrato {
  id: number;
  id_inmueble: number;
  /** `null` solo en un borrador (estado 5): se puede guardar incompleto. */
  monto_alquiler: number | null;
  expensas: number;
  indice_aumento?: number | null;
  frecuencia_ajuste?: string | null;
  duracion_meses?: number | null;
  deposito?: number | null;
  interes_por_dia?: number | null;
  dias_gracia?: number | null;
  fecha_inicio_contrato?: string | null;
  fecha_fin_contrato?: string | null;
  estado?: number | null;
  /** Día del mes en que vence el pago (1 a 28). Ver US-05 (paso 2) y US-27. */
  dias_para_vencimiento?: number | null;
  /** Código CT-AAAA-NNNN: se asigna al enviar a firmar, el borrador no lo tiene. */
  codigo?: string | null;
  /** Solicitud aceptada que originó el contrato (US-05). La oferta no la tiene. */
  id_solicitud?: number | null;
  /** Último paso del alta (1 a 4) para retomar el borrador. */
  ultimo_paso_borrador?: number | null;
  activo?: boolean;
  /** PDF del contrato (US-05, paso 3), en el bucket privado `contratos-pdf`. */
  pdf_storage_path?: string | null;
  pdf_sha256?: string | null;
  pdf_nombre_original?: string | null;
  pdf_tamano_bytes?: number | null;
  pdf_subido_en?: string | null;
}

/**
 * Payload completo para el registro atómico de propiedad (US-01)
 */
export interface CreateFotoPayload {
  url: string;
  peso_kb: number;
  formato: string;
  es_principal?: boolean;
}

export interface CreateContratoCondicionesPayload {
  monto_alquiler: number;
  expensas: number;
  indice_aumento?: number | null;
  frecuencia_ajuste?: string | null;
  duracion_meses?: number | null;
  deposito?: number | null;
  interes_por_dia?: number | null;
  dias_gracia?: number | null;
  medios_pago: number[]; // Obligatorio: al menos un medio de pago
}

export interface CreateInmuebleCompletoPayload {
  tipo: number;
  descripcion?: string | null;
  provincia: string;
  ciudad: string;
  barrio: string;
  direccion: string;
  numero: number;
  piso?: string | null;
  m2_totales: number;
  m2_cubiertos: number;
  ambientes: number;
  dormitorios: number;
  banos: number;
  antiguedad?: number | null;
  precio_publicado: number;
  estado_alquiler: EstadoAlquiler;
  fecha_disponible?: string | null;
  servicios?: number | null;
  tags?: number[];
  garantias_exigidas?: number[];
  fotos: CreateFotoPayload[];
  condiciones_contrato: CreateContratoCondicionesPayload;
}

/** US-02: estado del pago de una propiedad alquilada. Lo calcula el back con los períodos de cobro (US-08). */
export interface PagoAlquiler {
  estado: EstadoPago;
  /**
   * Mes (`AAAA-MM`) en que empieza el período que define el estado: el más viejo sin pagar o, al día,
   * el último cobrado. El vencimiento puede caer en el mes siguiente.
   */
  periodo: string;
  /** Vencimiento de ese mismo período. */
  fecha_vencimiento: string;
  /** Días desde el vencimiento; solo si está `retrasada`. */
  dias_atraso: number | null;
}

/**
 * Item para la vista "Mis Propiedades / Mis Alquileres" del Locador
 */
export interface MisAlquileresItem {
  id_inmueble: number;
  titulo_direccion: string; // Dirección formateada utilizada como título
  provincia: string;
  ciudad: string;
  barrio: string;
  direccion: string;
  numero: number;
  piso?: string | null;
  m2_totales: number;
  m2_cubiertos: number;
  ambientes: number;
  dormitorios: number;
  banos: number;
  antiguedad?: number | null;
  descripcion?: string | null;
  tipo_inmueble: string;
  precio_publicado: number;
  estado_alquiler: EstadoAlquiler;
  fecha_disponible?: string | null;
  servicio?: string | null;
  tags: string[];
  garantias_exigidas?: TipoGarantiaItem[];
  foto_principal: string | null;
  fotos: FotoInmueble[];
  posee_reclamos_no_resueltos: boolean;
  /**
   * Revisión del administrador (US-02 y US-48). `GET /mis-alquileres` los manda siempre desde la migración
   * `20261222000004`; son opcionales para no obligar a cargarlos en los datos de prueba del front.
   * - `estado_publicacion`: el estado a mostrar. Reemplaza a `estado_alquiler` en pantalla y en el filtro.
   * - `estado_al_aprobar`: en una en revisión o rechazada, si se publica sola al aprobarla.
   * - `rechazo`: solo en las rechazadas, el motivo que escribió el administrador y cuándo.
   */
  estado_publicacion?: EstadoPublicacionInmueble;
  estado_validacion?: EstadoValidacionInmueble;
  estado_al_aprobar?: 'publicado' | 'pausado' | null;
  rechazo?: { motivo: string | null; fecha: string | null } | null;
  contrato: {
    id: number;
    locatario: {
      id: number;
      nombre: string;
      apellido?: string | null;
    } | null;
    monto_alquiler: number;
    expensas: number;
    indice_aumento?: string | null;
    fecha_proximo_ajuste?: string | null;
    frecuencia_ajuste?: string | null;
    duracion_meses?: number | null;
    deposito?: number | null;
    interes_por_dia?: number | null;
    dias_gracia?: number | null;
    medios_pago: string[];
    /** `null` si la propiedad no está alquilada o su contrato todavía no tiene períodos empezados. */
    pago?: PagoAlquiler | null;
  };
}

export interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data?: T;
  error?: string | null;
  /**
   * Identifica el motivo de un error de negocio (hoy, los 409 de contratos: `SOLICITUD_NO_ACEPTADA`,
   * `CONTRATO_NO_EDITABLE`...) para que el cliente no tenga que leer el texto de `error`.
   */
  codigo?: string;
}

// ─── Tipos de vista del front (apps/web + packages/ui) ───────────────────────
// Archivos propios, uno por dominio. Qué es modelo del back y qué es tipo de
// vista, y qué adaptador los conecta: ver packages/shared-types/README.md.
export type {
  PropertyType,
  AdjustmentIndex,
  CharacteristicKey,
  CharacteristicOption,
  MedioPagoPreferido,
  MedioPagoConRecargo,
  EstadoPago,
  PropiedadResumen,
  DisponibilidadPropiedad,
  DuenoPropiedad,
  CondicionesContrato,
  PropiedadDetalle,
  ProximoAjuste,
  PropiedadLocador,
  ResumenMisAlquileresLocador,
  EstadoPublicacionAlta,
  FotoNueva,
  PropiedadNueva,
  ContratoVigenteResumen,
  PropiedadLocadorDetalle,
  RevisionPropiedad,
} from './propiedad';
export type { NeighborhoodTier, Neighborhood } from './neighborhood';
export type {
  BedroomsFilter,
  FilterState,
  BusquedaFiltros,
  OrdenBusqueda,
  Paginado,
  MisPropiedadesFiltros,
  EstadoFiltroMisPropiedades,
  ReclamosFiltro,
  OrdenMisPropiedades,
  UbicacionOpciones,
} from './filters';
export type {
  PropertyStatus,
  ContractStatus,
  SignatureStatus,
  PaymentStatus,
  ClaimStatus,
  SubscriptionStatus,
  SolicitudStatus,
  UsuarioStatus,
  FacturaStatus,
  UserRole,
  StatusDomain,
  StatusDomainMap,
} from './status';
export type { UsuarioSesion } from './usuario-sesion';
export type { BloqueoIdentidad, DatosPersonalesCambios, PerfilUsuario } from './perfil';
export type {
  DocumentoVerificacion,
  EstadoIdentidad,
  EstadoVerificacion,
  FiltrosVerificaciones,
  IdentidadUsuario,
  PaginaVerificaciones,
  PendientesVerificacion,
  PersonaVerificacion,
  PropiedadVerificacion,
  TipoVerificacion,
  VerificacionDetalle,
  VerificacionResumen,
} from './verificacion';
export type {
  AlquilerResumen,
  CondicionesCobroPropiedad,
  CondicionesNuevoContrato,
  ContratoBorrador,
  ContratoDeSolicitud,
  ContratoDetalle,
  ContratoEnviado,
  CambiosBorrador,
  ContratoDePropiedad,
  ContratoResumen,
  ContratosDePropiedad,
  PdfContrato,
  FirmaDePropiedad,
  DatosAlquilerApi,
  EnlaceGarante,
  EventoFirma,
  FirmaGarantePublica,
  FirmanteContrato,
  GaranteContrato,
  IndiceContrato,
  MiAlquiler,
  ParteContrato,
  PeriodicidadAjuste,
  PropiedadDelContrato,
  RolFirmante,
} from './contrato';
export type {
  ContactoSolicitud,
  EstadoSolicitud,
  GarantiaOfrecida,
  GarantiaPdf,
  LegajoSolicitud,
  OcupacionPostulante,
  PreparacionSolicitud,
  ResumenSolicitud,
  Solicitud,
  SolicitudNueva,
} from './solicitud';
export type {
  CobroPanel,
  ResumenCobros,
  ReclamoPanel,
  ResumenReclamos,
  EventoContratoPanel,
  SolicitudPanel,
  ResumenContextoRol,
} from './panel';

export type {
  CobroCreado,
  CobroRegistrado,
  Comprobante,
  CondicionesCobro,
  DatosPagos,
  FilaMisPagos,
  DetallePeriodo,
  EstadoPeriodo,
  EventoPeriodo,
  FiltroEstadoCobro,
  FiltrosCobros,
  FiltrosPagos,
  IndicadoresCobros,
  ListadoCobros,
  MedioCobro,
  MisPagos,
  PagoFila,
  ParteComprobante,
  PeriodoFila,
  PeriodoPendiente,
  PeriodoRegistrable,
  ProximoAlquiler,
  ProximoItem,
  RegistrarCobroDatos,
  VarianteProximo,
} from './cobro';

export type {
  RangoReporte,
  FiltrosReporteCobros,
  ResumenReporte,
  EstadoMesReporte,
  MesReporte,
  PropiedadReporte,
  ReporteCobros,
  PropiedadOpcionReporte,
} from './reporte';

export type {
  TipoTemaConversacion,
  Conversacion,
  Mensaje,
  ParticipanteConversacion,
  InmuebleConversacion,
  ConversacionResumen,
  ConversacionDetalle,
  CrearConversacionPayload,
  EnviarMensajePayload,
} from './mensaje';

export type {
  TipoReclamoNombre,
  TipoReclamo,
  FotoReclamo,
  FotoReclamoPayload,
  RegistrarReclamoPayload,
  ReclamoRegistrado,
  ReclamoResponse,
  ParticipanteReclamo,
  InmuebleReclamo,
  FiltrosReclamosPayload,
} from './reclamo';
