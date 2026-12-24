/**
 * verificacion.adapter.ts — traduce los DTO de verificación del back a los tipos de vista, y sus
 * errores a mensajes en español.
 *
 * Qué es: la frontera entre `apps/api` (rutas `/verificaciones/identidad` y `/admin/verificaciones`,
 * ver `shared/backend-dtos.ts`) y los tipos de `@rentar/shared-types/verificacion`. Si el back cambia
 * la forma, se ajusta acá, nunca en la pantalla.
 * Cubre: US-45 Acreditar identidad, US-46 Consultar solicitudes de verificación y US-47 Aprobar o
 * rechazar la identidad de un usuario.
 * Quién lo usa: `services/verificaciones.service.ts` y `adapters/perfil.adapter.ts` (la identidad
 * llega también en `GET /usuarios/me`). Los mensajes los usa también la rama mock, así responde
 * igual que el back.
 */
import { MENSAJES_IDENTIDAD } from '@/lib/validation/identidad.rules'
import type { IdentidadUsuario, PaginaVerificaciones, VerificacionDetalle, VerificacionResumen } from '@rentar/shared-types'
import type {
  IdentidadDto,
  PersonaResumenDto,
  VerificacionDetalleDto,
  VerificacionesResultadoDto,
  VerificacionListadoItemDto,
} from '../shared/backend-dtos'
import { ServiceError } from '../shared/errors'

// ─── Mensajes (en español, listos para mostrar) ─────────────────────────

/** US-45: "las fotos deben estar en formato JPG o PNG". */
export const IDENTIDAD_FORMATO_MESSAGE = MENSAJES_IDENTIDAD.formato
/** US-45: "no superar los 5 MB cada una". */
export const IDENTIDAD_PESO_MESSAGE = MENSAJES_IDENTIDAD.peso
/** US-45: "se deben cargar dos fotos". */
export const IDENTIDAD_FALTA_FOTO_MESSAGE = 'Cargá las dos fotos: el frente y el dorso del DNI.'
export const IDENTIDAD_FOTOS_IGUALES_MESSAGE = 'El frente y el dorso tienen que ser dos fotos distintas.'
/** US-45: "no se puede enviar otra solicitud mientras haya una en revisión". */
export const IDENTIDAD_EN_REVISION_MESSAGE = 'Tu identidad ya está en revisión. Te avisamos cuando un administrador la revise.'
export const IDENTIDAD_YA_ACREDITADA_MESSAGE = 'Tu identidad ya está acreditada.'
/** US-45: "se deben tener cargados el nombre, el apellido, el DNI y la fecha de nacimiento". */
export const IDENTIDAD_PERFIL_INCOMPLETO_MESSAGE =
  'Antes de enviar las fotos, completá tu nombre, apellido, DNI y fecha de nacimiento en Datos personales.'
export const IDENTIDAD_NO_SUBIDA_MESSAGE = 'No pudimos subir las fotos. Probá de nuevo en unos minutos.'
export const IDENTIDAD_ERROR_GENERICO_MESSAGE = 'No pudimos enviar las fotos. Probá de nuevo en unos minutos.'

/** US-21: con la identidad en revisión no se cambian los datos que el administrador compara con el DNI. */
export const PERFIL_IDENTIDAD_EN_REVISION_MESSAGE =
  'Mientras tu identidad está en revisión no podés cambiar tu nombre, apellido, DNI ni fecha de nacimiento: son los que el administrador compara con las fotos.'

/** US-47: "si otro administrador ya resolvió la solicitud, se debe informar y no modificarla". */
export const VERIFICACION_YA_RESUELTA_MESSAGE = 'Otro administrador ya resolvió esta solicitud. Te mostramos cómo quedó.'
/**
 * US-48: el locador perdió la identidad acreditada después de cargar la propiedad. El back manda su
 * propio texto en `error`; este es el respaldo si llega vacío.
 */
export const IDENTIDAD_LOCADOR_NO_ACREDITADA_MESSAGE =
  'No se puede aprobar: el locador no tiene la identidad acreditada. Podés rechazarla o esperar a que la acredite.'
export const VERIFICACION_NO_ENCONTRADA_MESSAGE = 'No encontramos esta solicitud de verificación.'
export const VERIFICACION_MOTIVO_VACIO_MESSAGE = 'Para rechazar, escribí el motivo.'
export const VERIFICACION_MOTIVO_LARGO_MESSAGE = 'El motivo puede tener hasta 500 caracteres.'
export const VERIFICACION_SIN_PERMISO_MESSAGE = 'Esta sección es solo para administradores.'
const VERIFICACION_ERROR_GENERICO_MESSAGE = 'No pudimos traer las solicitudes. Probá de nuevo en unos minutos.'
const VERIFICACION_RESOLVER_ERROR_MESSAGE = 'No pudimos guardar la decisión. Probá de nuevo en unos minutos.'
const SIN_RED_MESSAGE = 'No pudimos conectarnos con el servidor. Revisá tu conexión y probá de nuevo.'

/** Código del 403 del back cuando una acción pide la identidad acreditada (US-35, más adelante US-01). */
export const CODIGO_IDENTIDAD_NO_VERIFICADA = 'IDENTIDAD_NO_VERIFICADA'

/** Lo que pide la identidad acreditada (US-35; US-01 y US-03 usan el mismo texto de publicar): completa los textos de {@link mensajeIdentidadRequerida}. */
export type AccionConIdentidad = 'solicitar un alquiler' | 'publicar una propiedad'

/**
 * Qué le falta al usuario para una acción que pide la identidad acreditada, según su estado. Mismo
 * texto que `apps/api/src/services/identidad-acreditada.ts`: lo usa la rama mock para responder igual
 * que el back (en real, el mensaje llega en el 403).
 */
export function mensajeIdentidadRequerida(estado: IdentidadUsuario['estado'], accion: AccionConIdentidad): string {
  switch (estado) {
    case 'pendiente':
      return `Tu identidad está en revisión. Vas a poder ${accion} cuando un administrador la apruebe.`
    case 'rechazada':
      return `Tu identidad fue rechazada. Para ${accion}, revisá el motivo en Mi perfil y volvé a cargar las fotos de tu DNI.`
    default:
      return `Para ${accion} tenés que acreditar tu identidad. Cargá las fotos de tu DNI en Mi perfil.`
  }
}

// ─── DTO → vista ────────────────────────────────────────────────────────

/** `IdentidadDto` → `IdentidadUsuario`. Campo por campo, sin cambios de significado. */
export function identidadDeDto(dto: IdentidadDto): IdentidadUsuario {
  return {
    estado: dto.estado,
    motivoRechazo: dto.motivo_rechazo,
    fechaEnvio: dto.fecha_envio,
    fechaResolucion: dto.fecha_resolucion,
  }
}

function personaDeDto(dto: PersonaResumenDto | null): VerificacionResumen['solicitante'] {
  return dto ? { id: String(dto.id), nombre: dto.nombre, apellido: dto.apellido } : null
}

function itemDeDto(dto: VerificacionListadoItemDto): VerificacionResumen {
  return {
    id: String(dto.id),
    tipo: dto.tipo,
    estado: dto.estado,
    solicitante: personaDeDto(dto.solicitante),
    direccion: dto.direccion,
    fechaEnvio: dto.fecha_envio,
    fechaResolucion: dto.fecha_resolucion,
    cantidadEnvios: dto.cantidad_envios,
    // Una API anterior al 24/12 no manda estos tres: la fila se muestra sin revisor ni motivo.
    revisor: personaDeDto(dto.revisor ?? null),
    rechazoAutomatico: dto.rechazo_automatico ?? false,
    motivoRechazo: dto.estado === 'rechazada' ? dto.motivo_rechazo ?? null : null,
  }
}

/** Respuesta de `GET /admin/verificaciones` → página de la lista. */
export function paginaDeDto(dto: VerificacionesResultadoDto): PaginaVerificaciones {
  return {
    items: dto.items.map(itemDeDto),
    total: dto.total,
    pagina: dto.page,
    porPagina: dto.limit,
    pendientes: dto.pendientes,
  }
}

/**
 * Detalle del back → vista. Las fotos de la propiedad se ordenan como las cargó el locador, con la
 * principal primero.
 */
export function detalleDeDto(dto: VerificacionDetalleDto): VerificacionDetalle {
  const propiedad = dto.propiedad
  return {
    id: String(dto.id),
    tipo: dto.tipo,
    estado: dto.estado,
    cantidadEnvios: dto.cantidad_envios,
    fechaCreacion: dto.fecha_creacion,
    fechaEnvio: dto.fecha_envio,
    solicitante: dto.solicitante
      ? {
          id: String(dto.solicitante.id),
          nombre: dto.solicitante.nombre,
          apellido: dto.solicitante.apellido,
          dni: dto.solicitante.numero_documento,
          fechaNacimiento: dto.solicitante.fecha_nacimiento,
          email: dto.solicitante.email,
          estadoIdentidad: dto.solicitante.estado_identidad,
        }
      : null,
    propiedad: propiedad
      ? {
          id: String(propiedad.id),
          tipo: propiedad.tipo,
          direccionCompleta: propiedad.direccion_completa,
          descripcion: propiedad.descripcion,
          m2Totales: propiedad.m2_totales,
          m2Cubiertos: propiedad.m2_cubiertos,
          ambientes: propiedad.ambientes,
          dormitorios: propiedad.dormitorios,
          banos: propiedad.banos,
          antiguedad: propiedad.antiguedad,
          precioPublicado: propiedad.precio_publicado,
          fotos: [...propiedad.fotos]
            .sort((a, b) => Number(b.es_principal) - Number(a.es_principal) || a.orden - b.orden)
            .map((foto) => foto.url),
          estadoValidacion: propiedad.estado_validacion,
          estadoAlAprobar: propiedad.estado_al_aprobar,
        }
      : null,
    documentos: dto.documentos.map((doc) => ({
      id: String(doc.id),
      tipo: doc.tipo,
      nombreOriginal: doc.nombre_original,
      formato: doc.formato,
      tamanoBytes: doc.tamano_bytes,
      subidoEn: doc.subido_en,
      url: doc.url,
      urlVenceEn: doc.url_vence_en,
    })),
    rechazoAnterior: dto.rechazo_anterior,
    resolucion: dto.resolucion
      ? { revisor: personaDeDto(dto.resolucion.revisor), fecha: dto.resolucion.fecha, motivoRechazo: dto.resolucion.motivo_rechazo }
      : null,
  }
}

// ─── Errores ────────────────────────────────────────────────────────────

/** Saca el texto crudo del back de un error de servidor o de red. */
function sinTextoTecnico(error: ServiceError, generico: string): ServiceError {
  if (error.code === 'server') return new ServiceError('server', generico)
  if (error.code === 'network') return new ServiceError('network', SIN_RED_MESSAGE)
  return error
}

/**
 * Error de `POST /verificaciones/identidad/url-subida` o `POST /verificaciones/identidad` (US-45).
 * Se decide por el `codigo` del sobre; los 400 sin código se reconocen por el texto del back
 * (`apps/api/src/services/verificacion-documento.validacion.ts`).
 * - 409 `IDENTIDAD_EN_REVISION`, `IDENTIDAD_YA_ACREDITADA`, `PERFIL_INCOMPLETO` → su mensaje, con el `apiCode`.
 * - 413 (una foto de más de 5 MB, llega como `server`) → {@link IDENTIDAD_PESO_MESSAGE}.
 * - 400 → formato, fotos iguales o falta una foto; el resto, el genérico.
 * - 403 → la cuenta es de administrador (no acredita identidad).
 */
export function errorDeEnviarIdentidad(error: unknown): unknown {
  if (!(error instanceof ServiceError)) return error
  if (error.apiCode === 'IDENTIDAD_EN_REVISION') return new ServiceError('conflict', IDENTIDAD_EN_REVISION_MESSAGE, error.apiCode)
  if (error.apiCode === 'IDENTIDAD_YA_ACREDITADA') return new ServiceError('conflict', IDENTIDAD_YA_ACREDITADA_MESSAGE, error.apiCode)
  if (error.apiCode === 'PERFIL_INCOMPLETO') return new ServiceError('conflict', IDENTIDAD_PERFIL_INCOMPLETO_MESSAGE, error.apiCode)
  if (error.status === 413) return new ServiceError('validation', IDENTIDAD_PESO_MESSAGE)
  if (error.code === 'validation') {
    const texto = error.message
    if (texto.includes('5 MB')) return new ServiceError('validation', IDENTIDAD_PESO_MESSAGE)
    if (texto.includes('JPG') || texto.includes('PNG')) return new ServiceError('validation', IDENTIDAD_FORMATO_MESSAGE)
    if (texto.includes('distintas')) return new ServiceError('validation', IDENTIDAD_FOTOS_IGUALES_MESSAGE)
    if (texto.startsWith('Falta la foto') || texto.startsWith('No encontramos la foto')) return new ServiceError('validation', IDENTIDAD_FALTA_FOTO_MESSAGE)
    return new ServiceError('validation', IDENTIDAD_ERROR_GENERICO_MESSAGE)
  }
  if (error.code === 'forbidden') return new ServiceError('forbidden', 'Las cuentas de administrador no acreditan identidad.')
  return sinTextoTecnico(error, IDENTIDAD_ERROR_GENERICO_MESSAGE)
}

/** Error de la lista, el contador o el detalle del administrador (US-46). */
export function errorDeConsultarVerificaciones(error: unknown): unknown {
  if (!(error instanceof ServiceError)) return error
  if (error.code === 'forbidden') return new ServiceError('forbidden', VERIFICACION_SIN_PERMISO_MESSAGE)
  if (error.code === 'not_found') return new ServiceError('not_found', VERIFICACION_NO_ENCONTRADA_MESSAGE)
  if (error.code === 'validation') return new ServiceError('not_found', VERIFICACION_NO_ENCONTRADA_MESSAGE)
  return sinTextoTecnico(error, VERIFICACION_ERROR_GENERICO_MESSAGE)
}

/**
 * Error de `POST /admin/verificaciones/:id/aprobar | rechazar` (US-47 y US-48).
 * - 409 `VERIFICACION_YA_RESUELTA` → {@link VERIFICACION_YA_RESUELTA_MESSAGE} (la pantalla vuelve a pedir el
 *   detalle). También llega si el locador dio de baja la propiedad mientras se revisaba.
 * - 409 `IDENTIDAD_LOCADOR_NO_ACREDITADA` (solo al aprobar una propiedad) → el texto del back, con el
 *   `apiCode` (la pantalla vuelve a pedir el detalle).
 * - 400 por el motivo → vacío o largo; el modal ya lo frena antes.
 */
export function errorDeResolverVerificacion(error: unknown): unknown {
  if (!(error instanceof ServiceError)) return error
  if (error.apiCode === 'VERIFICACION_YA_RESUELTA') return new ServiceError('conflict', VERIFICACION_YA_RESUELTA_MESSAGE, error.apiCode)
  if (error.apiCode === 'IDENTIDAD_LOCADOR_NO_ACREDITADA') {
    return new ServiceError('conflict', error.message.trim() || IDENTIDAD_LOCADOR_NO_ACREDITADA_MESSAGE, error.apiCode)
  }
  if (error.code === 'conflict') return new ServiceError('conflict', VERIFICACION_YA_RESUELTA_MESSAGE, 'VERIFICACION_YA_RESUELTA')
  if (error.code === 'validation') {
    if (error.message.includes('500')) return new ServiceError('validation', VERIFICACION_MOTIVO_LARGO_MESSAGE)
    if (error.message.includes('motivo')) return new ServiceError('validation', VERIFICACION_MOTIVO_VACIO_MESSAGE)
    return new ServiceError('not_found', VERIFICACION_NO_ENCONTRADA_MESSAGE)
  }
  if (error.code === 'forbidden') return new ServiceError('forbidden', VERIFICACION_SIN_PERMISO_MESSAGE)
  if (error.code === 'not_found') return new ServiceError('not_found', VERIFICACION_NO_ENCONTRADA_MESSAGE)
  return sinTextoTecnico(error, VERIFICACION_RESOLVER_ERROR_MESSAGE)
}
