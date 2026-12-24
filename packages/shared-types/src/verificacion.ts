/**
 * verificacion.ts — tipos de vista de la acreditación de identidad y de la revisión del administrador.
 *
 * Cubre:
 * - US-45 Acreditar identidad: el estado de la identidad del usuario (lo muestra "Mi perfil").
 * - US-46 Consultar solicitudes de verificación: la lista y el detalle del administrador.
 * - US-47 Aprobar o rechazar la identidad de un usuario.
 *
 * De dónde salen: `apps/web/src/services/adapters/verificacion.adapter.ts` (DTO del back → vista) y
 * la rama mock de `apps/web/src/services/verificaciones.service.ts`.
 * Quién los usa: `components/perfil/IdentidadBloque.tsx` y `components/admin/verificaciones/*`.
 */

/**
 * Estado de la identidad del usuario (`usuario.estado_verificacion`).
 * En pantalla: `pendiente` = "En revisión" y `aprobada` = "Acreditada" (criterio de US-45).
 */
export type EstadoIdentidad = 'sin_acreditar' | 'pendiente' | 'aprobada' | 'rechazada'

/** La identidad del usuario en sesión, como la ve él (sin las fotos: solo las ve un administrador). */
export interface IdentidadUsuario {
  estado: EstadoIdentidad
  /** Solo si el estado es `rechazada`: lo que tiene que corregir (US-47). */
  motivoRechazo: string | null
  /** Último envío (ISO); `null` si nunca envió las fotos. */
  fechaEnvio: string | null
  /** Cuándo la aprobó o la rechazó el administrador (ISO); `null` en los otros estados. */
  fechaResolucion: string | null
}

/** Qué se verifica: la identidad de un usuario (US-45) o el alta de una propiedad (US-01, US-48). */
export type TipoVerificacion = 'identidad' | 'propiedad'

/** Estado de una solicitud de verificación, del lado del administrador. */
export type EstadoVerificacion = 'pendiente' | 'aprobada' | 'rechazada'

/** Nombre y apellido de una persona (el solicitante o el administrador que resolvió). */
export interface PersonaVerificacion {
  id: string
  nombre: string
  apellido: string
}

/** Una fila de la lista del administrador (US-46). No incluye el DNI: solo se ve en el detalle. */
export interface VerificacionResumen {
  id: string
  tipo: TipoVerificacion
  estado: EstadoVerificacion
  /** `null` si el back no encontró al usuario (no debería pasar). */
  solicitante: PersonaVerificacion | null
  /** Solo en las de propiedad. */
  direccion: string | null
  /** Último envío (ISO): una solicitud reenviada aparece una sola vez, con esta fecha. */
  fechaEnvio: string
  fechaResolucion: string | null
  cantidadEnvios: number
  /** Administrador que la resolvió. `null` si está pendiente o si se rechazó sola. */
  revisor: PersonaVerificacion | null
  /**
   * `true` si se rechazó sola, sin administrador: la propiedad se dio de baja mientras estaba en
   * revisión (US-48). Desde US-04 eso ya no pasa; solo queda en solicitudes anteriores.
   */
  rechazoAutomatico: boolean
  /** Solo en las rechazadas: el motivo que escribió el administrador. */
  motivoRechazo: string | null
}

/** Cantidad de solicitudes pendientes de toda la plataforma (US-46), sin importar el filtro. */
export interface PendientesVerificacion {
  total: number
  identidad: number
  propiedad: number
}

/** Filtros de la lista (US-46). Por defecto, las pendientes de los dos tipos. */
export interface FiltrosVerificaciones {
  /** Sin tipo, las de identidad y las de propiedad juntas. */
  tipo?: TipoVerificacion
  estado: EstadoVerificacion
  /** Desde 1. */
  pagina: number
}

/** Una página de la lista (de a 20, US-46). */
export interface PaginaVerificaciones {
  items: VerificacionResumen[]
  /** Total que cumple los filtros (no solo esta página). */
  total: number
  pagina: number
  porPagina: number
  pendientes: PendientesVerificacion
}

/** Un documento presentado: el frente o el dorso del DNI, o la documentación de titularidad. */
export interface DocumentoVerificacion {
  id: string
  tipo: 'dni_frente' | 'dni_dorso' | 'titularidad'
  nombreOriginal: string
  formato: 'jpg' | 'png' | 'pdf'
  tamanoBytes: number
  subidoEn: string
  /** Enlace temporal (US-46: "los documentos se deben abrir con un enlace temporal"). */
  url: string
  /** Cuándo deja de servir {@link url} (ISO). */
  urlVenceEn: string
}

/** Datos de la propiedad de una solicitud de propiedad (US-46). */
export interface PropiedadVerificacion {
  id: string
  tipo: string | null
  direccionCompleta: string
  descripcion: string | null
  m2Totales: number
  m2Cubiertos: number
  ambientes: number
  dormitorios: number
  banos: number
  antiguedad: number | null
  precioPublicado: number
  fotos: string[]
  /** US-01/US-48: la revisión de la propiedad (acompaña al estado de la solicitud). */
  estadoValidacion: EstadoVerificacion
  /**
   * US-48: el estado que eligió el locador en el alta y que la propiedad toma al aprobarla
   * (`publicado`: se publica sola; `pausado`: queda pausada). `null` una vez aprobada.
   */
  estadoAlAprobar: 'publicado' | 'pausado' | null
}

/** El detalle de una solicitud (US-46), con lo que hace falta para resolverla (US-47). */
export interface VerificacionDetalle {
  id: string
  tipo: TipoVerificacion
  estado: EstadoVerificacion
  cantidadEnvios: number
  fechaCreacion: string
  fechaEnvio: string
  solicitante: {
    id: string
    nombre: string
    apellido: string
    /** Dato sensible: solo se muestra en este detalle (US-46). */
    dni: string | null
    fechaNacimiento: string | null
    email: string
    /** US-48: el estado actual de su identidad. Sin `aprobada` no se aprueba una propiedad. */
    estadoIdentidad: EstadoIdentidad
  } | null
  /** Solo en las de propiedad. */
  propiedad: PropiedadVerificacion | null
  /** De identidad: frente y dorso. De propiedad: la documentación de titularidad. */
  documentos: DocumentoVerificacion[]
  /** Solo si está pendiente después de un reenvío: el rechazo que motivó el reenvío. */
  rechazoAnterior: { motivo: string; fecha: string | null } | null
  /** Solo si está aprobada o rechazada: quién la resolvió y cuándo (US-46, US-47). */
  resolucion: {
    revisor: PersonaVerificacion | null
    fecha: string
    motivoRechazo: string | null
  } | null
}
