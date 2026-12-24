/**
 * shared/backend-dtos.ts — copias de DTOs del back que `@rentar/shared-types`
 * todavía no exporta.
 *
 * Qué es: la forma exacta de algunas respuestas y cuerpos de `apps/api` que
 * viven solo en `apps/api/src/` (controllers o `dtos/`). El frontend no puede
 * importar de `apps/api`, así que se copian acá, campo por campo. Lo que sí
 * exporta `@rentar/shared-types` (`Inmueble`, `MisAlquileresItem`,
 * `CreateInmuebleCompletoPayload`, `Usuario`) se importa de ahí, no se copia.
 * TODO(backend): mover estos DTOs a `@rentar/shared-types` y reemplazar esta
 * copia por un import.
 *
 * Quién lo usa: la rama real de los services y los adaptadores.
 */
import type { CreateFotoPayload, CreateInmuebleCompletoPayload, EstadoAlquiler, Inmueble, Mensaje, MisAlquileresItem } from '@rentar/shared-types'

/**
/**
 * Respuesta de `GET /api/v1/usuarios/me` (existe): el usuario del token con
 * sus roles. Copia del `data` que arma `usuarioController.obtenerMiPerfil`
 * (`apps/api/src/controllers/usuario.controller.ts`). Desde el Sprint 3 trae
 * también los datos personales (US-20); la sesión usa solo id, nombre,
 * apellido, email y roles, y el perfil usa todo (ver `PerfilResponse`).
 */
export interface UsuarioMeResponse {
  id: number
  nombre: string
  apellido?: string | null
  email: string
  /** 7 u 8 dígitos (la columna es única). */
  numero_documento?: string | null
  /**
   * Solo dígitos, sin "+" (el back valida `^[1-9]\d{9,14}$`). Los usuarios
   * del seed tienen 10 dígitos SIN código de país ("3511112233").
   */
  telefono?: string | null
  /** `YYYY-MM-DD`. */
  fecha_nacimiento?: string | null
  /** Descripciones de la tabla `rol`: `'locatario'`, `'locador'` o `'administrador'`. */
  roles: string[]
}

/** Un valor de catálogo como lo devuelve el back (`tipo_inmueble`, `tipo_indice`, `tags_inmueble`). */
export interface CatalogoRef {
  id: number
  descripcion: string
}

/**
 * Un tipo de garantía como lo devuelve el back (`TipoGarantiaItem`, 872d821):
 * en `garantias_exigidas` del detalle, `/mis-alquileres` y el contrato.
 */
export interface TipoGarantiaDto {
  id: number
  /** `propietaria`, `caucion`, `recibo_sueldo` u `otra`. */
  codigo: string
  nombre: string
}

/**
 * Un item de `GET /api/v1/inmuebles/disponibles` (existe). Copia de
 * `InmuebleDisponibleDTO` de `apps/api/src/dtos/inmueble.dto.ts`.
 * NOTA: `precio`, `expensas` e `indice_ajuste` salen del contrato del
 * inmueble; el back solo lista los inmuebles que tienen contrato.
 */
export interface InmuebleDisponibleResponse {
  id: number
  tipo: CatalogoRef
  direccion: string
  numero: number
  piso?: string | null
  ciudad: string
  barrio: string
  provincia: string
  ambientes: number
  dormitorios: number
  banos: number
  m2_totales: number
  m2_cubiertos: number
  descripcion?: string | null
  precio: number
  /** `null` sin contrato (desde el 29/09); antes `0` o `-1`. */
  expensas: number | null
  indice_ajuste: CatalogoRef | null
  fecha_disponible?: string | null
  tags: CatalogoRef[]
  /** URL de la foto principal (o de la primera); `null` si no tiene fotos. */
  foto_principal: string | null
}

/**
 * Respuesta de `GET /api/v1/inmuebles/disponibles` (existe, paginada desde el
 * 26/09). Copia de `InmueblesDisponiblesResultadoDTO`.
 */
export interface InmueblesDisponiblesResponse {
  items: InmuebleDisponibleResponse[]
  total: number
  page: number
  limit: number
  totalPages: number
}

/**
 * Query params de `GET /api/v1/inmuebles/disponibles`, con los nombres del
 * back. Todos van como texto en la URL; las listas, separadas por coma.
 * Desde c80e716 y ae7de03 (08/12) el back resuelve toda la búsqueda de
 * `/buscar`: los arma `propiedad.adapter.ts#consultaDeDisponibles`.
 * NOTA: los números tienen un tope de 999.999.999 (52d9b93): con más, 400.
 */
export interface DisponiblesQuery {
  /** Nombres de barrio como los guarda la base (texto exacto), separados por coma. */
  barrio?: string
  /** Texto exacto de `inmueble.provincia`. */
  provincia?: string
  /** Texto exacto de `inmueble.ciudad` (la capital es "Córdoba"). */
  ciudad?: string
  precioMin?: string
  precioMax?: string
  /** Ids de `tipo_inmueble`, separados por coma. */
  tipo?: string
  /** Cantidades separadas por coma; el 4 es "4 o más". */
  dormitorios?: string
  /** Cantidades separadas por coma; el 4 es "4 o más". */
  ambientes?: string
  superficieMin?: string
  superficieMax?: string
  /** Ids de `tags_inmueble` separados por coma; el back devuelve las que tengan TODOS. */
  tags?: string
  /** `tipo_indice.id`. */
  indiceAjuste?: string
  /** Desde 1. Una página que no existe es un 400 ("La página solicitada no existe."). */
  page?: string
  /** Hasta 10: el back no devuelve más por pedido (c80e716). */
  limit?: string
  /** `precio` ordena por `inmueble.precio_publicado`; `recientes`, por `publicado_en` (siempre descendente). */
  orden?: 'precio' | 'dormitorios' | 'm2' | 'recientes'
  direccion?: 'asc' | 'desc'
}

/**
 * Respuesta de `GET /api/v1/inmuebles/disponibles/:id` (existe; antes
 * `GET /inmuebles/:id`). Copia del detalle que arma
 * `inmuebleService.getById` (`apps/api/src/services/inmueble.service.ts`).
 * Incluye los datos públicos mínimos del locador para iniciar una conversación
 * desde el detalle de la publicación; no contiene email ni teléfono.
 */
export interface InmuebleDetalleResponse {
  id: number
  locador: { id: number; nombre: string; apellido: string | null } | null
  tipo: CatalogoRef
  direccion: string
  numero: number
  piso?: string | null
  ciudad: string
  barrio: string
  provincia: string
  ambientes: number
  dormitorios: number
  banos: number
  m2_totales: number
  m2_cubiertos: number
  descripcion?: string | null
  /** `null` sin contrato (desde el 29/09); antes `-1`. */
  precio: number | null
  /** `null` sin contrato (desde el 29/09); antes `-1`. */
  expensas: number | null
  indice_ajuste: CatalogoRef | null
  fecha_disponible?: string | null
  tags: CatalogoRef[]
  servicio: { id: number; nombre: string; descripcion?: string | null } | null
  /** Garantías que exige el locador (872d821, SCRUM-256); vacío = ninguna. */
  garantias_exigidas?: TipoGarantiaDto[]
  fotos: Array<{ id: number; url: string; es_principal: boolean; orden: number | null }>
}

/**
 * Cuerpo de `POST /api/v1/registrar-usuario` (existe). Las claves con ñ
 * (`contraseña`) son las que espera el back, tal cual.
 * NOTA: no lleva rol. El back registra a todos como locatario (regla del
 * equipo, 27/09/2026); el PR #2, que aceptaba `rol`, se cerró sin mergear.
 */
export interface RegistrarUsuarioRequest {
  nombre: string
  apellido: string
  email: string
  contraseña: string
  confirmar_contraseña: string
  telefono: string
  numero_documento: string
  /** Formato ISO `YYYY-MM-DD`. */
  fecha_nacimiento: string
  acepta_terminos: boolean
}

// ─── Solicitudes (US-35 a US-38) ────────────────────────────────────────
// NOTA: copias de `apps/api/src/dtos/solicitud.dto.ts` (en `develop` desde el
// 12/10). Si el back cambia la forma, se cambia acá y en
// `adapters/solicitud.adapter.ts`, nunca en las pantallas.

/** Ocupación del postulante, con los códigos que usa el back (`situacion_ocupacional`). */
export type OcupacionDto = 'sin_informar' | 'relacion_dependencia' | 'monotributista' | 'autonoma' | 'estudiante' | 'jubilada'

/** Garantía ofrecida o exigida, con los códigos que usa el back (`tipo_garantia`). */
export type GarantiaDto = 'propietaria' | 'caucion' | 'recibo_sueldo' | 'otra'

/**
 * Cuerpo de `POST /api/v1/solicitudes` (existe): `CrearSolicitudRequest` del
 * back. El postulante sale del token.
 */
export interface CrearSolicitudRequest {
  id_inmueble: number
  /** Opcional, hasta 600 caracteres (US-35 actualizada). */
  mensaje?: string | null
  /**
   * E.164: "+" + código de país + número, de 10 a 15 dígitos (US-35). El back
   * lo guarda sin el "+" y lo devuelve así (ver `SolicitudResponse`).
   */
  telefono: string
  email: string
  ocupacion: OcupacionDto
  /**
   * Entero mayor que 0, o `null` si no lo informa. NOTA: el back convierte un
   * 0 en `null` por compatibilidad; el adaptador ya manda `null`.
   */
  ingresos: number | null
  /** Mínimo 1 (US-35). */
  convivientes: number
  mascotas: boolean
  /** Hasta 300 caracteres; `null` si no tiene mascotas. */
  detalle_mascotas: string | null
  /**
   * Histórico: desde 872d821 el postulante no marca garantías y el back
   * rechaza la lista si llega con algo. El front no lo manda.
   */
  garantias?: GarantiaDto[]
  /**
   * PDF de garantía ya subidos a `garantias-solicitud` (SCRUM-256): al menos
   * uno si el inmueble exige garantías, hasta 10.
   */
  garantias_pdf?: { path: string; nombre: string }[]
  /** Siempre `true` desde el front (US-35: aceptación obligatoria). */
  acepta_condiciones: true
}

/**
 * Cuerpo de `PATCH /api/v1/solicitudes/:id/rechazar` (existe):
 * `RechazarSolicitudRequest` del back. Opcional: sin motivo, el `PATCH` va
 * sin cuerpo.
 */
export interface RechazarSolicitudRequest {
  /** Motivo del rechazo, ya sin espacios en los bordes; hasta 200 caracteres (US-37). */
  mensaje_rechazo: string
}

/**
 * Una solicitud, como la devuelven `POST /solicitudes`, `GET /solicitudes/mias`,
 * `GET /solicitudes/recibidas` y los `PATCH` de cambio de estado (existen):
 * `SolicitudResponse` del back, armada en `solicitudRepository.findByIdWithRelations`.
 */
export interface SolicitudResponse {
  id: number
  /**
   * `nombre` de la tabla `estado_solicitud`: hoy `pendiente`, `aceptada`,
   * `rechazada` o `cancelada`. El back lo tipa como texto libre, así que el
   * adaptador lo valida antes de usarlo.
   */
  estado: string
  mensaje: string | null
  /** Motivo del rechazo (US-37), hasta 200 caracteres; `null` (o sin el campo) si no tiene. */
  mensaje_rechazo?: string | null
  /** Fecha y hora ISO de envío. */
  fecha_creacion: string
  /**
   * Fecha y hora ISO en que dejó de estar pendiente (aceptada, rechazada o
   * cancelada); `null` mientras está pendiente.
   */
  fecha_respuesta: string | null
  inmueble: {
    id: number
    direccion: string
    numero: number
    piso?: string | null
    barrio: string
    /** URL de la foto principal; `null` si no tiene fotos. */
    foto_principal: string | null
  }
  postulante: {
    id: number
    nombre: string
    apellido?: string | null
    /**
     * DNI (`usuario.numero_documento`), teléfono y email de la solicitud.
     * NOTA: el back los manda SIEMPRE, también en `/mias` y en las respuestas
     * de los `PATCH` (brecha anotada en HANDOFF §7). El adaptador los descarta
     * salvo en el detalle del postulante.
     * NOTA: el teléfono llega solo con dígitos, sin el "+".
     */
    dni?: string | null
    telefono?: string | null
    email?: string | null
  }
  /**
   * Legajo de la solicitud (US-35 actualizada). El back lo manda siempre
   * (también en `/mias`); se deja `null` posible por las solicitudes viejas.
   */
  legajo: {
    ocupacion: OcupacionDto
    /** Entero mayor que 0, o `null` si no lo informó. */
    ingresos: number | null
    convivientes: number
    mascotas: boolean
    detalle_mascotas: string | null
    garantias: GarantiaDto[]
  } | null
  /** PDF de garantía adjuntos (872d821), con URL firmada que vence a los 5 minutos. */
  garantias_pdf?: GarantiaPdfDto[]
}

/** Un PDF de garantía como lo manda el back (`GarantiaPdfResponse`, 872d821). */
export interface GarantiaPdfDto {
  id: number
  nombre: string
  tamano_bytes: number
  subido_en: string
  /** URL firmada: vence a los 5 minutos (`SEGUNDOS_URL_GARANTIA_PDF`). */
  url: string
}

/** Respuesta de `POST /api/v1/solicitudes/garantias/url-subida` (872d821): dónde subir un PDF. */
export interface UrlSubidaGarantiaResponse {
  /** `<carpeta del usuario>/<uuid>.pdf` en el bucket `garantias-solicitud`. */
  path: string
  token: string
  url_firmada: string
  tamano_maximo_bytes: number
}

/** Query de `GET /solicitudes/mias` y `GET /solicitudes/recibidas` (existen). */
export interface FiltrosSolicitudesQuery {
  estado?: 'pendiente' | 'aceptada' | 'rechazada' | 'cancelada'
  /** Id del inmueble (entero positivo; en el front, texto). */
  inmueble?: string
}

/**
 * Respuesta de `GET /api/v1/solicitudes/preparar?id_inmueble=` (existe):
 * `SolicitudPreparacionResponse` del back, la precarga del modal (US-35).
 * 403 si es su propia propiedad, 404 si no existe, 409 si ya no recibe solicitudes.
 */
export interface SolicitudPreparacionResponse {
  usuario: {
    id: number
    nombre: string
    apellido?: string | null
    dni?: string | null
    /** Solo dígitos, sin el "+" (como lo guarda la tabla `usuario`). */
    telefono?: string | null
    email: string
  }
  /** Catálogo de ocupaciones. NOTA: el front no lo usa; tiene sus etiquetas (`OCUPACION_LABEL`). */
  situaciones_ocupacionales: { id: number; codigo: OcupacionDto; nombre: string }[]
  /** Catálogo de garantías. NOTA: el front no lo usa; tiene sus etiquetas (`GARANTIA_LABEL`). */
  garantias: { id: number; codigo: GarantiaDto; nombre: string }[]
  /** Ids (de `garantias`) que exige el inmueble (872d821). */
  garantias_exigidas: number[]
  /** Las exigidas con su código (872d821); incluye las que el catálogo ya no ofrece. */
  garantias_exigidas_detalle?: { id: number; codigo: GarantiaDto; nombre: string }[]
  /** `true` si exige alguna: hay que adjuntar al menos un PDF. */
  requiere_garantia_pdf?: boolean
  /** NOTA: el front no lo usa: arma los suyos con `valoresIniciales` (mismos valores por defecto). */
  valores_iniciales: {
    telefono: string
    email: string
    ocupacion: 'sin_informar'
    ingresos: null
    convivientes: number
    mascotas: boolean
    detalle_mascotas: null
    garantias: GarantiaDto[]
    acepto: boolean
  }
}

// ─── Mis propiedades con la revisión del administrador (US-02) ─────────
// Copia de `MisAlquileresDTO` y `EstadoPublicacionDTO` de `apps/api/src/dtos/inmueble.dto.ts`
// (`develop`, 22/12, migración `20261222000004_us02_mis_propiedades_validacion.sql`).
// TODO(backend): sumar los cuatro campos a `MisAlquileresItem` en `@rentar/shared-types` (lo pide
// el mismo back); no se tocan acá porque `apps/api` arma `MisAlquileresItem` sin ellos.

/**
 * Estado a mostrar en "Mis propiedades" (US-02). Una propiedad sin aprobar sigue `pausado` en
 * `estado_alquiler`, pero acá llega `en_revision` o `rechazada`.
 */
export type EstadoPublicacionDto = EstadoAlquiler | 'en_revision' | 'rechazada'

/** Revisión del administrador de una propiedad (US-48). */
export type EstadoValidacionInmuebleDto = 'pendiente' | 'aprobada' | 'rechazada'

/**
 * Una fila de `GET /api/v1/mis-alquileres` desde US-02.
 * NOTA: los cuatro campos van opcionales a propósito: si la base todavía no tiene la migración, el
 * back no los manda y el adaptador vuelve a leer `estado_alquiler` como antes.
 */
export type MisAlquileresItemConRevision = MisAlquileresItem & {
  estado_publicacion?: EstadoPublicacionDto
  estado_validacion?: EstadoValidacionInmuebleDto
  /** En una en revisión o rechazada: si se publica sola al aprobarla. */
  estado_al_aprobar?: 'publicado' | 'pausado' | null
  /** Solo en las rechazadas: el motivo que escribió el administrador y cuándo. */
  rechazo?: { motivo: string | null; fecha: string | null } | null
}

// ─── Detalle de la propiedad del locador (US-03, US-04) · PROPUESTO ─────
// NOTA: `GET /mis-alquileres/:id` no existe. Es la propuesta del front (ver
// `docs/api-endpoints.md`, "Detalle de mi propiedad"): queda en la familia
// de rutas que ya filtra por dueño y no se confunde con el detalle público.

/**
 * Un número que una columna `numeric` de Postgres puede mandar como texto
 * ("360000.00"). Lo normaliza el adaptador.
 */
type NumericDto = number | string

/**
 * `GET /api/v1/mis-alquileres/:id` (no existe — propuesto): una propiedad
 * del locador del token, con todo lo que cargó el alta. 404 si no es suya.
 * Los nombres son los mismos que el cuerpo de `POST /inmuebles`
 * (`CreateInmuebleCompletoPayload`), así el detalle y el alta hablan el
 * mismo idioma.
 */
export interface MisAlquileresDetalleResponse {
  id_inmueble: number
  tipo: number
  descripcion: string | null
  provincia: string
  ciudad: string
  barrio: string
  /** Calle (dirección EXACTA: la ve solo el dueño). */
  direccion: string
  numero: number
  piso: string | null
  m2_totales: number
  m2_cubiertos: number
  ambientes: number
  dormitorios: number
  banos: number
  antiguedad: number | null
  precio_publicado: NumericDto
  estado_alquiler: EstadoAlquiler
  fecha_disponible: string | null
  /** Fecha ISO de alta de la publicación. */
  fecha_publicacion: string | null
  /** US-02: el estado a mostrar (con `en_revision` y `rechazada`). Sin el dato, sale de `estado_alquiler`. */
  estado_publicacion?: EstadoPublicacionDto
  /** US-02: si se publica sola al aprobarla (en revisión o rechazada). */
  estado_al_aprobar?: 'publicado' | 'pausado' | null
  /** US-02/US-03: el motivo del rechazo del administrador, solo en las rechazadas. */
  rechazo?: { motivo: string | null; fecha: string | null } | null
  /** Ids de `tipo_garantia` que exige (872d821, SCRUM-256); vacío = ninguna. */
  garantias_exigidas?: number[]
  /** Ids de `tags_inmueble`. */
  tags: number[]
  /**
   * Fotos en orden, con la principal marcada. El peso y el formato hacen
   * falta para reenviarlas en la edición (US-03, `PUT /inmuebles/:id`).
   */
  fotos: { url: string; es_principal: boolean; orden: number; peso_kb: number; formato: string }[]
  /** Las condiciones que cargó el alta (fila de `contrato` + medios de pago). */
  condiciones_contrato: {
    monto_alquiler: NumericDto
    expensas: NumericDto
    indice_aumento: number | null
    frecuencia_ajuste: string | null
    duracion_meses: number | null
    deposito: NumericDto | null
    interes_por_dia: NumericDto | null
    dias_gracia: number | null
    medios_pago: number[]
  }
  /** El contrato VIGENTE (estado "vigente"), o `null`. */
  contrato_vigente: {
    id: number | string
    /**
     * Nombre y apellido del locatario; `null` si el contrato no tiene
     * locatario cargado (pasa en los datos de prueba).
     */
    locatario: string | null
    /**
     * Fecha ISO de fin. NOTA: el puente desde `GET /mis-alquileres`
     * (`propiedad.adapter.ts#misAlquileresItemToDetalleResponse`) la manda
     * en `null` porque esa ruta no la devuelve.
     */
    fecha_fin: string | null
    proximo_ajuste: string | null
    monto_actual: NumericDto | null
  } | null
}

/**
 * Cuerpo de `PUT /api/v1/inmuebles/:id` (US-03 Modificar mis propiedades).
 * Existe desde el 10/10 (`develop` b5acfa7): es el `UpdateInmuebleDTO` del back
 * y lo procesa la función SQL `actualizar_propiedad_completa`.
 *
 * - Actualización PARCIAL: la clave que no se manda conserva su valor. El
 *   front manda solo lo que cambió (`propiedad.adapter.ts#cambiosToUpdateInmueble`).
 * - `fotos` y `tags`, si se mandan, REEMPLAZAN la lista completa. `fotos`
 *   pide de 3 a 50, con URL, formato y peso mayor que 0; `tags: []` borra todos.
 * - No acepta `estado_alquiler` ni ningún dato del contrato (400).
 * - `servicios` existe en el back, pero el formulario no lo pide: no se manda.
 */
export interface UpdateInmueblePayload {
  tipo?: number
  descripcion?: string | null
  provincia?: string
  ciudad?: string
  barrio?: string
  direccion?: string
  numero?: number
  piso?: string | null
  m2_totales?: number
  m2_cubiertos?: number
  ambientes?: number
  dormitorios?: number
  banos?: number
  antiguedad?: number | null
  precio_publicado?: number
  fecha_disponible?: string | null
  fotos?: CreateFotoPayload[]
  tags?: number[]
  /** Lista COMPLETA de ids de `tipo_garantia` que exige (`[]` = ninguna). El back la reemplaza (872d821). */
  garantias_exigidas?: number[]
  /**
   * US-03 (desde el 22/12): los documentos de titularidad, con los mismos `{ path, nombre }` del alta.
   * Solo cuando la modificación vuelve a revisión: obligatorio si cambia la dirección de una aprobada,
   * opcional al reenviar una rechazada (sin documentos se mantienen los anteriores). En otro caso, 400.
   */
  documentos_titularidad?: DocumentoTitularidadRequest[]
}

// ─── Perfil (US-20, US-21) ──────────────────────────────────────────────
// NOTA: `GET` y `PATCH /usuarios/me` existen desde el Sprint 3 (develop,
// 917e8ff); el bloqueo de identidad y el correo, desde el 06/11 (8d2a46c).
// El legajo salió de US-20 y US-21 ese mismo día: no hay legajo del perfil.

/**
 * Contrato vigente o pendiente de firma que bloquea nombre, apellido y DNI
 * (US-21). Lo manda el back desde el 06/11 (8d2a46c), en `GET` y `PATCH
 * /usuarios/me`. `codigo` puede venir `null` (contrato sin código asignado).
 */
export interface BloqueoIdentidadDto {
  codigo: string | null
  estado: 'vigente' | 'pendiente_firma'
}

/**
 * Respuesta de `GET /api/v1/usuarios/me` y de `PATCH /api/v1/usuarios/me`
 * (existen) tal como la usa el perfil. Solo el usuario del token: no hay
 * forma de pedir el perfil de otro (US-20).
 */
export interface PerfilResponse extends UsuarioMeResponse {
  /** `null` = puede cambiar nombre, apellido y DNI. */
  bloqueo_identidad: BloqueoIdentidadDto | null
  /**
   * Acreditación de identidad (US-20, US-45; desde el 12/12 en `develop`). Los
   * mismos datos que `GET /verificaciones/identidad`. `null` para el administrador.
   * NOTA: opcional por si el back que responde es anterior a ese cambio.
   */
  identidad?: IdentidadDto | null
}

// ─── Verificación de identidad (US-45) ─────────────────────────────────
// Copia de `apps/api/src/dtos/verificacion.dto.ts` (existe en `develop` desde el 11/12).

/** `usuario.estado_verificacion`. `pendiente` es "En revisión"; `aprobada`, "Acreditada". */
export type EstadoIdentidadDto = 'sin_acreditar' | 'pendiente' | 'aprobada' | 'rechazada'

/** Respuesta de `GET` y `POST /api/v1/verificaciones/identidad`. */
export interface IdentidadDto {
  estado: EstadoIdentidadDto
  /** Solo si el estado es `rechazada`. */
  motivo_rechazo: string | null
  fecha_envio: string | null
  fecha_resolucion: string | null
}

/** Cuerpo de `POST /api/v1/verificaciones/identidad/url-subida`. */
export interface UrlSubidaDniRequest {
  formato: 'jpg' | 'png'
}

/** Respuesta de `POST /api/v1/verificaciones/identidad/url-subida`: subir con `uploadToSignedUrl(path, token, archivo)`. */
export interface UrlSubidaDniResponse {
  path: string
  token: string
  url_firmada: string
  tamano_maximo_bytes: number
}

/** Una foto ya subida al bucket privado `documentos-verificacion`. */
export interface FotoDniRequest {
  /** La ruta que devolvió `url-subida`. */
  path: string
  /** Nombre del archivo, hasta 255 caracteres. */
  nombre: string
}

/** Cuerpo de `POST /api/v1/verificaciones/identidad` (201 primer envío, 200 reenvío). */
export interface EnviarIdentidadRequest {
  frente: FotoDniRequest
  dorso: FotoDniRequest
}

// ─── Titularidad de una propiedad (US-01) ──────────────────────────────
// Copia de `apps/api/src/dtos/verificacion.dto.ts` e `inmueble.dto.ts` (`develop` 6fdb585, 22/12).

/** Cuerpo de `POST /api/v1/verificaciones/titularidad/url-subida` (uno por archivo). */
export interface UrlSubidaTitularidadRequest {
  formato: 'pdf' | 'jpg' | 'png'
}

/** Un documento de titularidad ya subido al bucket privado: la ruta de `url-subida` y el nombre del archivo. */
export interface DocumentoTitularidadRequest {
  path: string
  /** Hasta 255 caracteres. */
  nombre: string
}

/** Cuerpo de `POST /api/v1/inmuebles` desde US-01: el alta de siempre más la titularidad (1 a 5). */
export type CrearInmuebleRequest = CreateInmuebleCompletoPayload & {
  documentos_titularidad: DocumentoTitularidadRequest[]
}

/**
 * Respuesta de `POST /api/v1/inmuebles` desde US-01: la propiedad en revisión (`pendiente`), pausada,
 * y con el estado elegido en `estado_al_aprobar`.
 */
export type InmuebleConValidacionResponse = Inmueble & {
  estado_validacion: 'pendiente' | 'aprobada' | 'rechazada'
  estado_al_aprobar: 'publicado' | 'pausado' | null
}

/**
 * Códigos de negocio de la verificación (en el `codigo` del sobre):
 * - 409 `IDENTIDAD_EN_REVISION`, `IDENTIDAD_YA_ACREDITADA`, `PERFIL_INCOMPLETO` (US-45).
 * - 403 `IDENTIDAD_NO_VERIFICADA` al solicitar un alquiler (US-35).
 * - 409 `VERIFICACION_YA_RESUELTA` al resolver (US-47 y US-48) e `IDENTIDAD_LOCADOR_NO_ACREDITADA` al
 *   aprobar una propiedad de un locador sin la identidad acreditada (US-48).
 */
export type CodigoErrorVerificacion =
  | 'IDENTIDAD_EN_REVISION'
  | 'IDENTIDAD_YA_ACREDITADA'
  | 'PERFIL_INCOMPLETO'
  | 'IDENTIDAD_NO_VERIFICADA'
  | 'VERIFICACION_YA_RESUELTA'
  | 'IDENTIDAD_LOCADOR_NO_ACREDITADA'

// ─── Revisión del administrador (US-46, US-47) ─────────────────────────
// Copia de `apps/api/src/dtos/verificacion-admin.dto.ts` (existe en `develop` desde el 12/12).

export interface PersonaResumenDto {
  id: number
  nombre: string
  apellido: string
}

/** Una fila de `GET /api/v1/admin/verificaciones`. */
export interface VerificacionListadoItemDto {
  id: number
  tipo: 'identidad' | 'propiedad'
  estado: 'pendiente' | 'aprobada' | 'rechazada'
  solicitante: PersonaResumenDto | null
  direccion: string | null
  fecha_envio: string
  fecha_resolucion: string | null
  cantidad_envios: number
  /**
   * Desde el 24/12 (`develop` 0a92be5): el administrador que la resolvió (`null` si está pendiente o si
   * se rechazó sola), si se rechazó sola por la baja de la propiedad (US-48) y el motivo (solo en las
   * rechazadas). Opcionales para leer igual una API anterior.
   */
  revisor?: PersonaResumenDto | null
  rechazo_automatico?: boolean
  motivo_rechazo?: string | null
}

export interface PendientesVerificacionDto {
  total: number
  identidad: number
  propiedad: number
}

/** Respuesta de `GET /api/v1/admin/verificaciones?tipo&estado&page`. */
export interface VerificacionesResultadoDto {
  items: VerificacionListadoItemDto[]
  total: number
  page: number
  limit: number
  pendientes: PendientesVerificacionDto
}

export interface DocumentoVerificacionDto {
  id: number
  tipo: 'dni_frente' | 'dni_dorso' | 'titularidad'
  nombre_original: string
  formato: 'jpg' | 'png' | 'pdf'
  tamano_bytes: number
  subido_en: string
  /** Enlace temporal (5 minutos). */
  url: string
  url_vence_en: string
}

export interface PropiedadVerificacionDto {
  id: number
  tipo: string | null
  direccion_completa: string
  descripcion: string | null
  m2_totales: number
  m2_cubiertos: number
  ambientes: number
  dormitorios: number
  banos: number
  antiguedad: number | null
  precio_publicado: number
  fotos: { url: string; es_principal: boolean; orden: number }[]
  /** US-01/US-48 (`develop` 8cfdfc9, 22/12). */
  estado_validacion: 'pendiente' | 'aprobada' | 'rechazada'
  /** US-48: estado que toma al aprobarla; `null` una vez aprobada. */
  estado_al_aprobar: 'publicado' | 'pausado' | null
}

/** Respuesta de `GET /api/v1/admin/verificaciones/:id` y de `POST .../aprobar` y `.../rechazar`. */
export interface VerificacionDetalleDto {
  id: number
  tipo: 'identidad' | 'propiedad'
  estado: 'pendiente' | 'aprobada' | 'rechazada'
  cantidad_envios: number
  fecha_creacion: string
  fecha_envio: string
  solicitante: {
    id: number
    nombre: string
    apellido: string
    numero_documento: string | null
    fecha_nacimiento: string | null
    email: string
    /** US-48 (`develop` 8cfdfc9, 22/12): estado actual de su identidad. */
    estado_identidad: 'sin_acreditar' | 'pendiente' | 'aprobada' | 'rechazada'
  } | null
  propiedad: PropiedadVerificacionDto | null
  documentos: DocumentoVerificacionDto[]
  rechazo_anterior: { motivo: string; fecha: string | null } | null
  resolucion: {
    revisor: PersonaResumenDto | null
    fecha: string
    motivo_rechazo: string | null
  } | null
}

/** Cuerpo de `POST /api/v1/admin/verificaciones/:id/rechazar`. */
export interface RechazarVerificacionRequest {
  /** Hasta 500 caracteres (US-47). */
  motivo: string
}

/**
 * Cuerpo de `PATCH /api/v1/usuarios/me` (existe). Solo los campos que
 * cambian: un campo de más, un body vacío o un valor vacío es un 400 (no se
 * puede borrar un dato mandando `""` ni `null`).
 */
export interface ActualizarPerfilRequest {
  nombre?: string
  apellido?: string
  numero_documento?: string
  /**
   * Correo nuevo (desde el 06/11, 8d2a46c). El back lo aplica en el momento,
   * en `usuario.email` y en el login de Supabase Auth, sin enlace de
   * confirmación. Lo guarda en minúsculas; tiene que ser único (409
   * `EMAIL_DUPLICADO`).
   */
  email?: string
  /** Sin el "+" ni separadores, 10 a 15 dígitos (`^[1-9]\d{9,14}$`). */
  telefono?: string
  /** `YYYY-MM-DD`, mayor de 18 años. */
  fecha_nacimiento?: string
}

/**
 * Código de los 409 de `PATCH /usuarios/me`, en el sobre
 * (`{ success: false, error, codigo }`, desde el 06/11, 8d2a46c). Lo lee
 * `apiClient` y lo guarda en `ServiceError.apiCode`; el adaptador decide
 * solo por él (`perfil.adapter.ts`).
 */
export type CodigoErrorPerfil = 'DNI_DUPLICADO' | 'EMAIL_DUPLICADO' | 'IDENTIDAD_BLOQUEADA_POR_CONTRATO' | 'IDENTIDAD_EN_REVISION'

// ─── Contratos (US-05) · PROPUESTA DEL SPRINT 3 ─────────────────────────
// NOTA: el back ya implementó sus rutas con otra forma (05/11): estos DTO son
// la propuesta del Sprint 3 y se reemplazan al conectar (Tandas 1 y 2 del
// Sprint 4). Estado real y nombres front → back en `docs/api-endpoints.md`
// ("Estado real de los endpoints"). Contrato
// completo en `docs/api-endpoints.md` ("Contratos") y `HANDOFF-BACKEND.md`
// §7 (US-05). Códigos de garantía igual que las solicitudes; medios de pago
// con los ids de `medio_pago`, igual que `/mis-alquileres`.

/** Estado del contrato. `estado_contrato` ya tiene borrador y pendiente de firma; `rescindido` no existe en la base. */
export type EstadoContratoDto = 'borrador' | 'pendiente_firma' | 'vigente' | 'finalizado' | 'rescindido'

/** Índice del contrato (propuesto). `sin_ajuste` en lugar de `indice_aumento` en `NULL`. */
export type IndiceContratoDto = 'sin_ajuste' | 'ICL' | 'IPC' | 'CAC'

/**
 * Periodicidad del ajuste: texto, el mismo que guarda el alta de la propiedad
 * ("Mensual", "Bimestral", "Trimestral", "Cuatrimestral", "Semestral", "Anual"
 * o "N meses", de 1 a 12). Desde 153aea5 (09/12, BUG-16) el borrador acepta
 * cualquiera de esos (`frecuencia-ajuste.validacion.ts#mesesDeFrecuenciaAjuste`).
 */
export type PeriodicidadDto = string

/** La dirección del inmueble, como la manda `/solicitudes`. */
/** El contrato en PDF. `url` es firmada y vence a los 5 minutos. Copia de `ContratoPdfResponse` del back. */
export interface ContratoPdfDto {
  nombre: string
  tamano_bytes: number
  subido_en: string
  url: string
}

/** Un firmante, como lo manda el back (US-42, US-43). Copia de `FirmanteDetalleResponse`. */
export interface FirmanteApiDto {
  /**
   * Los garantes firman (decisión del PO del 11/11). NOTA: el firmante garante
   * no trae el id del garante: se empareja por posición con `garantes[]`.
   */
  rol: 'locador' | 'locatario' | 'garante'
  nombre: string
  apellido: string
  /**
   * `sin_registro`: contrato anterior a RentAR, no se inventa si firmó.
   * `rechazado` solo en datos viejos: rechazar ahora vuelve el contrato a borrador.
   */
  estado: 'pendiente' | 'firmado' | 'rechazado' | 'sin_registro'
  fecha_firma: string | null
  fecha_rechazo: string | null
  motivo_rechazo: string | null
}

/** Las firmas de un contrato (US-42, US-43). Copia de `ContratoDetalleResponse['firmas']` del back. */
export interface FirmasApiDto {
  registradas: boolean
  faltan: number | null
  firmado_por_todos_el: string | null
  firmantes: FirmanteApiDto[]
}

/** Una fila de `GET /inmuebles/:id/contratos` (existe, US-43). Copia de `ContratoResumenResponse` del back. */
export interface ContratoPropiedadResponse {
  id: number
  codigo: string | null
  estado: 'borrador' | 'pendiente_firma' | 'vigente' | 'finalizado'
  locatario: { nombre: string; apellido: string } | null
  monto_actual: number | null
  fecha_inicio_contrato: string | null
  fecha_fin_contrato: string | null
  indice: IndiceContratoDto
  proximo_ajuste: string | null
  id_solicitud: number | null
  /** `null` en un borrador y en un finalizado. */
  firmas: FirmasApiDto | null
  /** Solo en pendiente de firma y vigente con archivo. */
  pdf: ContratoPdfDto | null
}

/** Respuesta de `GET /inmuebles/:id/contratos` (existe, US-43). Copia de `ContratosInmuebleResponse` del back. */
export interface ContratosInmuebleResponse {
  contratos: ContratoPropiedadResponse[]
  solicitud_para_contrato: number | null
}

/** Una parte del contrato, como la manda el back. Copia de `ParteContratoResponse`. */
export interface ParteApiDto {
  id: number
  nombre: string
  apellido: string
  numero_documento: string
  email: string
  telefono: string | null
}

/** Un garante, como lo manda el back. Copia de `GaranteResponse`. */
export interface GaranteApiDto {
  id: number
  nombre: string
  apellido: string
  dni: string
  email: string
}

/**
 * `GET /contratos/:id` y respuesta de `PATCH /contratos/:id`, `PUT /contratos/:id/pdf` y
 * `POST /contratos/:id/reabrir` (existen, US-05, US-06). Copia de `ContratoBorradorResponse`.
 */
export interface ContratoBorradorApiResponse {
  id: number
  codigo: string | null
  estado: 'borrador' | 'pendiente_firma' | 'vigente' | 'finalizado'
  id_solicitud: number | null
  inmueble: { id: number; direccion: string; numero: number; piso: string | null; barrio: string; precio_publicado: number }
  locador: ParteApiDto | null
  locatario: ParteApiDto | null
  /** Nombres de `tipo_garantia` ("garantía propietaria"), no códigos. Histórico (SCRUM-256). */
  garantias_ofrecidas: string[]
  /** Garantías que exige la propiedad (872d821). */
  garantias_exigidas?: TipoGarantiaDto[]
  /** PDF de garantía de la solicitud, asociados al contrato (872d821); URL firmada de 5 minutos. */
  garantias_pdf?: GarantiaPdfDto[]
  /** `true` solo si la propiedad exige "Garante con recibo de sueldo" (872d821). */
  requiere_garantes?: boolean
  garantes: GaranteApiDto[]
  condiciones: {
    fecha_inicio_contrato: string | null
    fecha_fin_contrato: string | null
    duracion_meses: number | null
    monto_alquiler: number | null
    deposito: number | null
    /** Plazo en días (1 a 28), no el día del mes. */
    dias_para_vencimiento: number | null
    /** Id de `tipo_indice`; `null` = "Sin ajuste". */
    indice_aumento: number | null
    frecuencia_ajuste: string | null
    medios_pago: number[]
    dias_gracia: number | null
    interes_por_dia: number | null
  }
  pdf: ContratoPdfDto | null
  /** De 1 a 4. */
  ultimo_paso: number | null
  fecha_inicio_vencida: boolean
}

/** Respuesta de `POST /contratos` (existe): la fila creada. Solo se usa `id`. */
export interface ContratoCreadoResponse {
  id: number
}

/** Cuerpo de `PATCH /contratos/:id` (existe). Solo viaja lo que cambió. Copia de `GuardarBorradorRequest`. */
export interface GuardarBorradorRequest {
  /** De 1 a 4. */
  paso?: number
  condiciones?: {
    fecha_inicio_contrato?: string | null
    duracion_meses?: number | null
    monto_alquiler?: number | null
    deposito?: number | null
    dias_para_vencimiento?: number | null
    /** `null` = "Sin ajuste". */
    indice_aumento?: number | null
    frecuencia_ajuste?: PeriodicidadDto | null
    /** BUG-17 (back 9028710): tasa diaria; `null` desactiva el interés. */
    interes_por_dia?: number | null
    /** BUG-17: entero ≥ 0; el back lo exige al enviar si hay interés. */
    dias_gracia?: number | null
    /** BUG-17: ids de `medio_pago`, al menos uno; reemplaza la lista del contrato. */
    medios_pago?: number[]
  }
  garantes?: { nombre: string; apellido: string; dni: string; email: string }[]
}

/** Respuesta de `POST /contratos/:id/pdf/url-subida` (existe). Copia de `UrlSubidaPdfResponse`. */
export interface UrlSubidaPdfResponse {
  path: string
  token: string
  url_firmada: string
  tamano_maximo_bytes: number
}

/** Cuerpo de `PUT /contratos/:id/pdf` (existe). Copia de `RegistrarPdfRequest`. */
export interface RegistrarPdfRequest {
  path: string
  nombre: string
}

/** Respuesta de `GET /contratos/:id/detalle` (existe, US-42). Copia de `ContratoDetalleResponse` del back. */
export interface ContratoDetalleApiResponse {
  /** Garantías que exige la propiedad (872d821). */
  garantias_exigidas?: TipoGarantiaDto[]
  /** PDF de garantía asociados al contrato (872d821); URL firmada de 5 minutos. */
  garantias_pdf?: GarantiaPdfDto[]
  /** `true` solo si la propiedad exige "Garante con recibo de sueldo" (872d821). */
  requiere_garantes?: boolean
  id: number
  codigo: string | null
  estado: 'pendiente_firma' | 'vigente' | 'finalizado'
  id_solicitud: number | null
  inmueble: { id: number; direccion: string; numero: number; piso: string | null; barrio: string; ciudad: string | null }
  locador: ParteApiDto | null
  locatario: ParteApiDto | null
  garantes: { id: number; nombre: string; apellido: string; dni: string; email: string }[]
  condiciones: {
    fecha_inicio_contrato: string | null
    fecha_fin_contrato: string | null
    duracion_meses: number | null
    monto_inicial: number | null
    monto_actual: number | null
    deposito: number | null
    /** Plazo en días, no el día del mes. TODO(backend): US-08 lo usa como día del mes (issue #27, punto 4). */
    dias_para_vencimiento: number | null
    /** `null` = "Sin ajuste". */
    indice: { id: number; descripcion: string } | null
    frecuencia_ajuste: string | null
    medios_pago: { id: number; nombre: string }[]
    dias_gracia: number | null
    interes_por_dia: number | null
  }
  /**
   * El calendario con el monto de cada ajuste ya aplicado (US-11, Argly desde 2a08a3d) y
   * `null` en los que faltan. `null` entero si el contrato es "Sin ajuste". Lo usa
   * `CalendarioAjustes` (COB-01).
   */
  calendario_ajustes: { fecha: string; tipo: 'inicio' | 'ajuste'; monto: number | null }[] | null
  firmas: FirmasApiDto
  pdf: ContratoPdfDto | null
  /** `finalizar` desde 68b847a: solo con el contrato vigente. */
  acciones: { modificar: boolean; firmar: boolean; finalizar: boolean; descargar_pdf: boolean }
}

/** Respuesta de `POST /api/v1/contratos/:id/finalizar` (68b847a). */
export interface FinalizarContratoResponse {
  id: number
  estado: 'finalizado'
}

/** Cuerpo de `POST /contratos/:id/enviar` (US-05, paso 4): la casilla de la Revisión. */
export interface EnviarContratoRequest {
  confirma_revision: true
}

/** Respuesta de `POST /contratos/:id/enviar`. El código lo genera el back. */
export interface ContratoEnviadoResponse {
  id: number
  codigo: string
  estado: 'pendiente_firma'
}

/**
 * Códigos de negocio de contratos (en el `codigo` del sobre, ver `CodigoErrorPerfil`).
 * Los de US-07 (firma con DocuSign, `apps/api/src/services/contrato-firma.service.ts`):
 * - 409 `CONTRATO_NO_PENDIENTE` (firmar o rechazar un contrato que no está pendiente
 *   de firma), `YA_FIRMO` (firmar dos veces, o rechazar después de firmar) y
 *   `SOBRE_NO_DISPONIBLE` (el sobre de DocuSign no está listo).
 * - 400 `FALTA_ACEPTAR_CONDICIONES`, `MOTIVO_MUY_LARGO` y `MOTIVO_INVALIDO`.
 * Los de US-05 al enviar (`contrato-envio.validacion.ts`): 400 `FALTA_CONFIRMAR_REVISION`,
 * `FALTA_PDF`, `FALTAN_CONDICIONES`, `FALTAN_PARTES`, `FECHA_INICIO_VENCIDA` y 409
 * `CONTRATO_NO_BORRADOR`.
 * Y uno que no es 409: 502 `FIRMAS_NO_VERIFICADAS` (desde 5dd1274, rechazar y reabrir
 * sincronizan con DocuSign antes de actuar y cortan si DocuSign no responde). CON-09.
 */
export type CodigoErrorContrato =
  | 'SOLICITUD_NO_ACEPTADA'
  | 'SOLICITUD_CON_CONTRATO'
  | 'PROPIEDAD_CON_CONTRATO'
  | 'PROPIEDAD_CON_BORRADOR'
  | 'PROPIEDAD_SIN_OFERTA'
  | 'CONTRATO_DUPLICADO'
  | 'CONTRATO_BORRADOR'
  | 'CONTRATO_VIGENTE'
  | 'CONTRATO_FINALIZADO'
  | 'CONTRATO_NO_VIGENTE'
  | 'CONTRATO_FIRMADO_POR_LOCATARIO'
  | 'CONTRATO_YA_EN_BORRADOR'
  | 'CONTRATO_NO_EDITABLE'
  | 'CONTRATO_NO_BORRADOR'
  | 'CONTRATO_NO_PENDIENTE'
  | 'YA_FIRMO'
  | 'SOBRE_NO_DISPONIBLE'
  | 'FIRMAS_NO_VERIFICADAS'

// ─── Firma de contratos (US-07) · EXISTE ────────────────────────────────
// Firma embebida en DocuSign (develop, 10/11). Copia de `apps/api/src/dtos/contrato.dto.ts`
// ("US-07: firma con DocuSign"). Contrato en `docs/api-endpoints.md`, "Firma de contratos".

/** Cuerpo de `POST /contratos/:id/firmar` (y de `POST /firma-garante/:token/firmar`). */
export interface FirmarContratoRequest {
  /** La casilla "Leí el contrato completo y acepto sus condiciones y cláusulas". Siempre `true`. */
  acepta_condiciones: true
}

/** Respuesta de las rutas de firma: la URL de DocuSign. Dura pocos minutos y se usa una sola vez. */
export interface IniciarFirmaResponse {
  url: string
}

/** Cuerpo de `POST /contratos/:id/rechazar`. */
export interface RechazarFirmaRequest {
  /** Opcional, hasta 300 caracteres; `null` sin motivo. */
  motivo: string | null
}

/** Respuesta de `POST /contratos/:id/rechazar`: el contrato volvió a borrador (no trae el detalle). */
export interface RechazarContratoResponse {
  id: number
  estado: 'borrador'
}

/**
 * Respuesta de `POST /contratos/:id/garantes/:idGarante/enlace-firma`. La `url` se da una sola vez
 * (la base guarda solo el hash del token); `vence_en` es ISO 8601 (48 h).
 */
export interface EnlaceFirmaGaranteResponse {
  url: string
  vence_en: string
}

/**
 * Respuesta de `GET /firma-garante/:token` (público, sin Bearer): lo mínimo para que el garante sepa
 * qué firma. Nunca DNI, montos ni datos del locador o del locatario.
 */
export interface ConsultaEnlaceGaranteResponse {
  garante: { nombre: string; apellido: string }
  contrato: { codigo: string | null; propiedad: string }
  vence_en: string | null
}

// ─── Alquileres del locatario (US-27) · EXISTE ──────────────────────────
// `GET /alquileres-locatario` y `GET /alquileres-locatario/:idContrato`
// (develop, 066c032, 26/10). Copia de `apps/api/src/dtos/alquiler-locatario.dto.ts`:
// si el back cambia algo, se actualiza acá y en `adapters/contrato.adapter.ts`.

/** Estado del contrato visto por el locatario. El back no manda borradores ni rescindidos. */
export type EstadoAlquilerLocatarioDto = 'pendiente_firma' | 'vigente' | 'finalizado'

/**
 * Estado de la firma de una parte. `desconocido`: relaciones cargadas antes
 * de la migración de US-27, sin registro de si hubo firma.
 */
export type EstadoFirmaLocatarioDto = 'pendiente' | 'firmado' | 'rechazado' | 'desconocido'

/** Query de `GET /alquileres-locatario`. Sin filtro, los tres estados. */
export interface AlquileresLocatarioQuery {
  estado?: EstadoAlquilerLocatarioDto
}

/** Una parte en las firmas del detalle (sin nombre: el del locador sale de `locador`). */
export interface FirmaAlquilerDto {
  tipo: 'locador' | 'locatario' | 'garante'
  estado: EstadoFirmaLocatarioDto
  /** Fecha y hora ISO en que dio conformidad al PDF (paso previo a firmar, US-07). */
  fecha_conformidad: string | null
  fecha_firma: string | null
  fecha_rechazo: string | null
  motivo_rechazo: string | null
}

/** Una fila de `GET /alquileres-locatario` (ya ordenada: pendiente → vigente → finalizado). */
export interface AlquilerLocatarioItemResponse {
  id_contrato: number
  /** Hoy es `String(id_contrato)`, no `CT-AAAA-NNNN`. */
  codigo: string
  estado: EstadoAlquilerLocatarioDto
  inmueble: {
    id: number
    direccion: string
    numero: number
    piso: string | null
    barrio: string
    ciudad: string
    /** URL pública del bucket de fotos; `null` si no tiene. */
    foto_principal: string | null
  }
  locador: {
    id: number
    nombre: string
    apellido: string | null
    email: string
    /** Solo dígitos, como lo guarda `usuario.telefono` (con o sin código de país). */
    telefono: string | null
  }
  monto_actual: number
  expensas: number
  fecha_inicio_contrato: string | null
  fecha_fin_contrato: string | null
  deposito: number | null
  /** Descripción de `tipo_indice` ("ICL (Índice de Contratos de Locación)"); `null` sin índice. */
  indice_ajuste: string | null
  /** Texto libre de `contrato.frecuencia_ajuste` ("Semestral", "Anual"…). */
  frecuencia_ajuste: string | null
  fecha_ultimo_ajuste: string | null
  fecha_proximo_ajuste: string | null
}

/** `GET /alquileres-locatario/:idContrato`: la fila más lo de la ficha. Sin cláusulas. */
export interface AlquilerLocatarioDetalleResponse extends AlquilerLocatarioItemResponse {
  /** Garantías que exige la propiedad (872d821). */
  garantias_exigidas?: TipoGarantiaDto[]
  /** PDF de garantía asociados al contrato (872d821); URL firmada de 5 minutos. */
  garantias_pdf?: GarantiaPdfDto[]
  /** Plazo en días desde que el monto está disponible (no un día fijo del mes). */
  dias_para_vencimiento: number | null
  fecha_proximo_vencimiento_pago: string | null
  /** URL firmada y temporal del PDF (bucket privado `contratos-pdf`); `null` si no hay PDF. */
  pdf_url: string | null
  /** Nombres de `medio_pago` ("Transferencia bancaria", "Efectivo"…). */
  medios_pago: string[]
  garantes: { nombre: string; apellido: string | null; email: string; telefono: string | null }[]
  /**
   * Locador, locatario y garantes. NOTA: las firmas de tipo `garante` no
   * traen el nombre: se emparejan por posición con `garantes[]` (mismo orden).
   */
  firmas: FirmaAlquilerDto[]
  /** `true` si el contrato está pendiente de firma, tiene su sobre de DocuSign y el locatario no firmó (US-07). */
  puede_firmar: boolean
  monto_proximo_ajuste: 'a definir' | null
}

// ─── Cobros (US-08, US-09 y US-10) ────────────────────────────────────

/** Estado de un período. */
export type EstadoPeriodoDto = 'pendiente' | 'vencido' | 'pagado'

/** Medio de un cobro manual. */
export type MedioCobroDto = 'transferencia' | 'efectivo' | 'cheque' | 'mercadopago_externo' | 'otro'

/** Propiedad en las consultas de cobros. */
export interface PropiedadCobroResponse {
  id: number
  direccion: string
  numero: number
  piso: string | null
  barrio: string
  ciudad: string
}

/** Persona en las consultas de cobros. */
export interface PersonaCobroResponse {
  id: number
  nombre: string
  apellido: string | null
  email?: string
  telefono?: string | null
}

/** Línea de cargos. NOTA: `dias_mora`, `dias_interes` y `diasMora` son lo mismo según el endpoint. */
export interface CargoCobroResponse {
  concepto: 'alquiler' | 'intereses_mora'
  monto: number
  dias_mora?: number
  dias_interes?: number
  diasMora?: number
}

/** Fila de `GET /cobros-locador`: períodos que se pueden cobrar. */
export interface PeriodoCobroItemResponse {
  id_periodo: number
  id_contrato: number
  periodo: string
  inmueble: { id: number; direccion: string; numero: number; piso: string | null; barrio: string }
  locatario: { id: number; nombre: string; apellido: string | null } | null
  estado: EstadoPeriodoDto
  fecha_inicio: string
  fecha_fin: string
  fecha_vencimiento: string
  monto_base_alquiler: number
  intereses_mora: number
  monto_exigible: number
  expensas_snapshot: number
  saldo: number
}

/** `GET /cobros-locador`. */
export interface PeriodosCobroResponse {
  items: PeriodoCobroItemResponse[]
  total: number
  page: number
  limit: number
}

/** Fila de `GET /cobros-locador/historial`. */
export interface PeriodoCobroResumenResponse {
  id_periodo: number
  id_contrato: number
  codigo_contrato: string | null
  periodo: string
  estado: EstadoPeriodoDto
  fecha_inicio: string
  fecha_fin: string
  fecha_vencimiento: string
  propiedad: PropiedadCobroResponse
  locatario: PersonaCobroResponse | null
  monto_base_alquiler: number
  intereses_mora: number
  dias_atraso: number
  dias_interes: number
  monto_exigible: number
  total_cobrado: number
  saldo: number
  cantidad_cobros: number
  tiene_adjunto: boolean
  comprobante_url: string | null
}

/** `GET /cobros-locador/historial`. */
export interface HistorialCobrosResponse {
  items: PeriodoCobroResumenResponse[]
  total: number
  page: number
  limit: number
}

/** Cobro dentro de `GET /cobros/:id`. */
export interface CobroRegistradoResponse {
  id_cobro: number
  numero_comprobante: string
  fecha_cobro: string
  monto: number
  medio: MedioCobroDto
  nota: string | null
  created_at: string
  usuario_registro: { nombre: string; apellido: string | null }
  tiene_adjunto: boolean
  /** URL firmada del adjunto: vence a los 60 segundos. */
  adjunto_url: string | null
  comprobante_url: string
}

/** Evento del historial del período. */
export interface EventoPeriodoResponse {
  tipo: 'periodo_generado' | 'cobro_registrado' | 'periodo_pagado'
  fecha_hora: string
  usuario: { nombre: string; apellido: string | null } | null
}

/** `GET /cobros/:id`. */
export interface DetalleCobroResponse {
  id_periodo: number
  id_contrato: number
  propiedad: PropiedadCobroResponse
  locador: PersonaCobroResponse
  locatario: PersonaCobroResponse
  contrato: { codigo: string | null; fecha_inicio: string | null; fecha_fin: string | null }
  periodo: {
    periodo: string
    estado: EstadoPeriodoDto
    fecha_inicio: string
    fecha_fin: string
    fecha_vencimiento: string
  }
  cargos: CargoCobroResponse[]
  total_exigible: number
  total_cobrado: number
  saldo: number
  cobros: CobroRegistradoResponse[]
  historial: EventoPeriodoResponse[]
}

/** `POST /cobros-locador` (multipart). */
export interface RegistrarCobroResponse {
  cobro_id: number
  periodo_id: number
  monto: number
  intereses: number
  dias_interes: number
  numero_comprobante: string
  estado_periodo: 'pagado'
}

/** Persona del comprobante. */
export interface PersonaComprobanteResponse {
  id: number
  nombre: string
  apellido: string | null
  numero_documento: string | null
  email: string
  telefono: string | null
}

/** `GET /cobros/:id/comprobante`, con el id del cobro. */
export interface ComprobantePagoResponse {
  id_cobro: number
  numero_comprobante: string
  fecha_emision: string
  estado: 'pagado'
  locatario: PersonaComprobanteResponse
  locador: PersonaComprobanteResponse
  propiedad: PropiedadCobroResponse
  contrato: { id: number; codigo: string | null; fecha_inicio: string | null; fecha_fin: string | null }
  periodo: { id: number; periodo: string; fecha_inicio: string; fecha_fin: string; fecha_vencimiento: string }
  cargos: CargoCobroResponse[]
  total_pagado: number
  total_en_letras: string
  medio: MedioCobroDto
  fecha_cobro: string
  nota: string | null
}

/** Fila de `GET /cobros-locatario`: un pago, con los datos de su período. */
export interface PagoLocatarioResponse extends PeriodoCobroResumenResponse {
  fecha_pago: string
  monto_pagado: number
  medio: MedioCobroDto
  recargo_pagado: number
  pagos_a_termino: boolean
}

/**
 * `GET /cobros-locatario`.
 * NOTA: `proximo_periodo` es uno solo, aunque haya varios contratos, y `anio`
 * también lo filtra: se pide sin `anio` (issue #27, punto 17).
 */
export interface PagosLocatarioResponse {
  proximo_periodo: PeriodoCobroResumenResponse | null
  /**
   * Todos los pendientes y vencidos, sin paginar: llega igual en cada página
   * (back 7e25426, rama `cobros_pendientes`). Opcional mientras ese back no
   * esté en `develop`.
   */
  periodos_no_pagados?: PeriodoCobroResumenResponse[]
  total_periodos_no_pagados?: number
  items: PagoLocatarioResponse[]
  total: number
  page: number
  limit: number
}

// ─── Mensajería (US-18 y US-24, Sprint 5) ───────────────────────────────

/**
 * `MensajeResponse` de `apps/api` (`dtos/mensaje.dto.ts`): el `Mensaje` de
 * `@rentar/shared-types` más lo que arma el back para la vista. Si el mensaje se
 * eliminó, `contenido` llega como "Este mensaje fue eliminado" (el adaptador no
 * lo muestra: arma "Mensaje eliminado · hh:mm" con `fecha_eliminacion`).
 */
export interface MensajeResponse extends Mensaje {
  /** `true` si lo mandó quien hace el pedido. */
  es_propio: boolean
  emisor: { id: number; nombre: string; apellido?: string | null }
}

// ─── Notificaciones (US-22 y US-23, Sprint 6) ───────────────────────────

/**
 * Los 19 tipos de aviso que crea la base (migración `20261201000000_us22_notificaciones.sql`;
 * `contrato_finalizado`, de `20261209000006_notificar_contrato_finalizado.sql`).
 * Copia de `TipoNotificacionDTO` (`apps/api/src/dtos/notificacion.dto.ts`).
 */
export type TipoNotificacionResponse =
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
  /** El locador finalizó el contrato (cfa820b); le llega al locatario. */
  | 'contrato_finalizado'
  | 'pago_registrado'
  | 'mensaje_nuevo'
  | 'propiedad_pausada'
  | 'propiedad_eliminada'
  /**
   * US-22 con US-47 y US-48 (22/12, migración `20261222000005_us22_notificar_verificacion.sql`): el
   * administrador resolvió una solicitud de verificación. Los de identidad llegan con `rol_destino:
   * 'locatario'` (la tabla exige un rol), pero son de la cuenta: al abrirlos no se cambia el rol. Los de
   * propiedad llegan al locador con `id_inmueble`.
   */
  | 'identidad_aprobada'
  | 'identidad_rechazada'
  | 'propiedad_aprobada'
  | 'propiedad_rechazada'

/**
 * Un aviso de `GET /api/v1/notificaciones` (existe). Copia de `NotificacionDTO`.
 * `titulo` y `mensaje` ya vienen escritos en español: el front los muestra tal cual.
 */
export interface NotificacionResponse {
  id: number
  /** Rol con el que le llega el aviso, para cuentas que son locador y locatario. */
  rol_destino: 'locador' | 'locatario'
  tipo: TipoNotificacionResponse
  titulo: string
  mensaje: string
  /** Referencias para armar el enlace. En `null` si no aplican o si el registro se borró. */
  id_inmueble: number | null
  id_solicitud: number | null
  id_reclamo: number | null
  id_contrato: number | null
  id_cobro: number | null
  id_conversacion: number | null
  /** Cuántos hechos agrupa (mensajes sin leer de una conversación); en el resto, 1. */
  cantidad: number
  leida: boolean
  fecha_lectura: string | null
  fecha_creacion: string
  /** Fecha del último hecho agrupado. La lista se ordena por este campo. */
  fecha_actualizacion: string
}

/** `data` de `GET /api/v1/notificaciones`. Copia de `NotificacionesResultadoDTO`. */
export interface NotificacionesResultadoResponse {
  items: NotificacionResponse[]
  /** Total de avisos que cumplen el filtro (no solo los de esta página). */
  total: number
  /** Total de avisos sin leer del usuario, sin importar el filtro. */
  no_leidas: number
  page: number
  limit: number
}

/** `data` de `PATCH /api/v1/notificaciones/leidas`. Copia de `MarcarTodasLeidasDTO`. */
export interface MarcarTodasLeidasResponse {
  actualizadas: number
}

// ─── Reporte de cobros (US-28, Sprint 6) · EXISTE ─────────────────────────

/** `rango` de `GET /api/v1/reportes/cobros`. Copia de `TipoRangoReporteCobrosDTO`. */
export type TipoRangoReporteCobrosResponse = 'ultimos_12' | 'ultimos_6' | 'anio_actual' | 'personalizado'

/** Un mes del reporte. Copia de `MesReporteCobrosDTO`. */
export interface MesReporteCobrosResponse {
  /** `AAAA-MM`. */
  periodo: string
  cobrado: number
  pendiente: number
  vencido: number
  esperado: number
  estado: 'Pagado' | 'Pendiente' | 'Vencido' | 'Sin datos'
  cantidad_periodos: number
}

/** Una propiedad del reporte. Copia de `PropiedadReporteCobrosDTO`. */
export interface PropiedadReporteCobrosResponse {
  id_inmueble: number
  propiedad: {
    direccion: string
    numero: number
    piso: string | null
    barrio: string
    ciudad: string
  }
  cobrado: number
  esperado: number
  /** 0 a 100. */
  porcentaje_cobrado: number
  periodos_pagados: number
  periodos_totales: number
  periodos_vencidos: number
  periodos_pendientes: number
  /** Períodos con interés por mora mayor a 0. */
  periodos_recargados: number
  /** Siempre 0: no hay cobros anulados (decisión del PO, 05/11). */
  periodos_anulados: number
}

/**
 * `data` de `GET /api/v1/reportes/cobros` (existe desde el 01/12, `develop`
 * 6c09987). Copia de `ReporteCobrosDTO` (`apps/api/src/dtos/reporte-cobros.dto.ts`).
 */
export interface ReporteCobrosResponse {
  rango: {
    tipo: TipoRangoReporteCobrosResponse
    /** `AAAA-MM`. */
    desde: string
    /** `AAAA-MM`. */
    hasta: string
  }
  id_inmueble: number | null
  resumen: {
    cobrado_en_periodo: number
    no_cobrado: number
    promedio_mensual: number
    /** 0 a 100. */
    cobrabilidad: number
    /** Porcentaje contra el rango anterior del mismo largo; `null` si antes no se cobró nada. */
    variacion_cobrado: number | null
    /**
     * Períodos que el back dejó afuera por datos incoherentes (estado y cobro que no
     * cierran, o una fecha de cobro inválida), del rango y del anterior. Normalmente 0.
     */
    periodos_inconsistentes_omitidos: number
  }
  mensual: MesReporteCobrosResponse[]
  por_propiedad: PropiedadReporteCobrosResponse[]
  cantidad_propiedades: number
  sin_datos: boolean
  /** Texto para los meses posteriores al actual; `null` si el rango no llega más allá del mes en curso. */
  aclaracion_meses_futuros: string | null
}

// ─── Reporte de uso del administrador (US-29) · EXISTE ─────────────────────
// Copia de `apps/api/src/dtos/reporte-uso.dto.ts`. Contrato en `docs/api-endpoints.md`,
// "Reportes de uso (US-29)".

/**
 * `data` de `GET /api/v1/admin/reportes/uso` (Bearer + rol `administrador`). Sin
 * parámetros: el período (los últimos 6 meses, el actual incluido) lo arma el back.
 * Copia de `ReporteUsoDTO`.
 */
export interface ReporteUsoResponse {
  /** ISO del momento en que se calculó. */
  generado_en: string
  periodo: {
    /** `AAAA-MM`. */
    desde: string
    /** `AAAA-MM`: el mes en curso. */
    hasta: string
    dias_transcurridos_mes_actual: number
    dias_totales_mes_actual: number
    mes_actual_incompleto: boolean
    /** `true` si alguna métrica no tiene datos desde el inicio del período. */
    datos_historicos_incompletos: boolean
    /** Métricas que el back todavía no registra (por ejemplo, las búsquedas antes de USR-04). */
    fuentes_no_instrumentadas: string[]
  }
  totales: {
    usuarios_registrados: number
    propiedades_publicadas: number
    contratos_vigentes: number
    pagos_procesados_mes: number
  }
  actividad: {
    /** Último mes contra el anterior; `null` si el anterior fue 0 (y el último no). */
    variaciones: { altas_pct: number | null; publicaciones_pct: number | null; contratos_firmados_pct: number | null }
    /** Seis meses en orden, el último es el actual. */
    meses: { mes: string; altas: number; publicaciones: number; contratos_firmados: number }[]
  }
  beneficios: {
    /** `null` si no hay casos con las dos fechas. */
    dias_promedio_aceptacion_a_firma: number | null
    casos_con_fechas_validas: number
    contratos_firma_remota: number
    contratos_firmados: number
    /** 0 a 100, con dos decimales. */
    porcentaje_firma_remota: number
  }
  embudo: {
    visitantes_buscaron: number
    usuarios_registrados: number
    usuarios_con_solicitud: number
    solicitudes_aceptadas: number
    contratos_firmados: number
    contratos_con_garante: number
  }
}

/**
 * Cuerpo de `POST /api/v1/eventos/uso/busqueda` (público). Los dos son UUID (v1 a v8):
 * el back guarda solo un HMAC de `visitor_id` y deduplica por `idempotency_key` y por
 * visitante cada 30 minutos. Responde 202 sin `data`. Copia de lo que valida
 * `evento-uso.controller.ts`.
 */
export interface EventoBusquedaRequest {
  visitor_id: string
  idempotency_key: string
}
