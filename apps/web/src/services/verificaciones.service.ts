/**
 * verificaciones.service.ts — frontera con el backend para la acreditación de identidad y su revisión.
 *
 * Qué es:
 * - Del usuario (US-45 Acreditar identidad): enviar las fotos del frente y el dorso del DNI. El
 *   estado de la identidad se lee con el perfil (`perfil.service#getMiPerfil`, campo `identidad`).
 * - Del administrador (US-46 Consultar solicitudes de verificación y US-47 Aprobar o rechazar la
 *   identidad de un usuario): la lista, la cantidad de pendientes, el detalle y la decisión.
 * Cada función tiene dos ramas: la mock (`lib/mocks/verificaciones.mock.ts`) y la real (`apps/api`);
 * el interruptor es `NEXT_PUBLIC_USE_MOCKS`.
 * Quién lo usa: `components/perfil/IdentidadBloque.tsx` y `components/admin/verificaciones/*`.
 *
 * NOTA (fotos del DNI, modo real): son privadas (US-45: "solo las pueden ver los administradores").
 * No pasan por `apps/api` (Vercel no acepta cuerpos de más de 4,5 MB): el back da una URL firmada por
 * foto (`url-subida`), el navegador sube el archivo al bucket privado `documentos-verificacion` con
 * `uploadToSignedUrl` y al final se mandan las dos rutas. El back valida el contenido de cada archivo.
 * NOTA (modo mock): las fotos elegidas no se guardan (pesan hasta 5 MB y `localStorage` no alcanza):
 * se registran su nombre y su peso, y el detalle del administrador muestra un dibujo de prueba.
 */
import dayjs from 'dayjs'
import type {
  FiltrosVerificaciones,
  IdentidadUsuario,
  PaginaVerificaciones,
  PendientesVerificacion,
  VerificacionDetalle,
  VerificacionResumen,
} from '@rentar/shared-types'
import { PROPERTY_TYPE_LABEL } from '@/lib/catalogs/propiedad'
import { dniDePrueba, type PropiedadMock, type VerificacionMock } from '@/lib/mocks'
import { ahoraIso } from '@/lib/utils/fechas'
import { errorDeFotoDni, esImagenJpgOPngReal, MENSAJES_IDENTIDAD } from '@/lib/validation/identidad.rules'
import { formatExactAddress } from './adapters/direccion'
import {
  detalleDeDto,
  errorDeConsultarVerificaciones,
  errorDeEnviarIdentidad,
  errorDeResolverVerificacion,
  IDENTIDAD_EN_REVISION_MESSAGE,
  IDENTIDAD_FALTA_FOTO_MESSAGE,
  IDENTIDAD_FOTOS_IGUALES_MESSAGE,
  IDENTIDAD_NO_SUBIDA_MESSAGE,
  IDENTIDAD_PERFIL_INCOMPLETO_MESSAGE,
  IDENTIDAD_YA_ACREDITADA_MESSAGE,
  identidadDeDto,
  paginaDeDto,
  VERIFICACION_MOTIVO_LARGO_MESSAGE,
  VERIFICACION_MOTIVO_VACIO_MESSAGE,
  VERIFICACION_NO_ENCONTRADA_MESSAGE,
  VERIFICACION_SIN_PERMISO_MESSAGE,
  VERIFICACION_YA_RESUELTA_MESSAGE,
  IDENTIDAD_LOCADOR_NO_ACREDITADA_MESSAGE,
} from './adapters/verificacion.adapter'
import { guardarVerificacionMock, identidadMockDe, readVerificacionesMock, verificacionIdentidadMockDe } from './adapters/verificacion-mock.adapter'
import { notificarVerificacionResueltaMock } from './adapters/notificacion-mock.adapter'
import { perfilMockDe } from './perfil.service'
import { readPropiedadesMockConBorradas } from './propiedades.service'
import { apiRequest } from './shared/apiClient'
import type {
  EnviarIdentidadRequest,
  FotoDniRequest,
  IdentidadDto,
  PendientesVerificacionDto,
  RechazarVerificacionRequest,
  UrlSubidaDniRequest,
  VerificacionDetalleDto,
  VerificacionesResultadoDto,
} from './shared/backend-dtos'
import { USE_MOCKS } from './shared/config'
import { saveMockRecord } from './shared/mockStore'
import { subirDocumentoVerificacion } from './shared/documentosVerificacion'
import { delay } from './shared/delay'
import { ServiceError } from './shared/errors'
import { requireSessionUserId, SESSION_EXPIRED_MESSAGE } from './shared/session'
import { readUsuariosMock } from './usuarios.service'

/** La lista del administrador se muestra de a 20 (criterio de US-46). */
export const VERIFICACIONES_POR_PAGINA = 20

/** Largo máximo del motivo de rechazo (criterio de US-47). */
export const MAX_MOTIVO_RECHAZO = 500

/** Vigencia de los enlaces a los documentos en el back (5 minutos). El mock la imita. */
const MINUTOS_ENLACE_DOCUMENTO = 5

const MOCK_STORAGE_FULL_MESSAGE = 'No pudimos guardar los cambios en este navegador. Tocá "Reiniciar datos de prueba" y probá de nuevo.'

// ─── Validación común (US-45) ───────────────────────────────────────────

/**
 * Revisa las dos fotos antes de subirlas, en las dos ramas: que estén las dos, que sean JPG o PNG de
 * verdad (no solo por la extensión), de hasta 5 MB, y que no sean el mismo archivo.
 * @throws {ServiceError} `validation` con el mensaje de la primera que no cumple.
 */
async function validarFotos(frente: File | null, dorso: File | null): Promise<{ frente: File; dorso: File }> {
  if (!frente || !dorso) throw new ServiceError('validation', IDENTIDAD_FALTA_FOTO_MESSAGE)
  for (const foto of [frente, dorso]) {
    const error = errorDeFotoDni(foto)
    if (error) throw new ServiceError('validation', error)
    if (!(await esImagenJpgOPngReal(foto))) throw new ServiceError('validation', MENSAJES_IDENTIDAD.noEsImagen)
  }
  if (frente.name === dorso.name && frente.size === dorso.size && frente.lastModified === dorso.lastModified) {
    throw new ServiceError('validation', IDENTIDAD_FOTOS_IGUALES_MESSAGE)
  }
  return { frente, dorso }
}

// ─── Usuario: enviar el DNI (US-45) ─────────────────────────────────────

/**
 * US-45 Acreditar identidad — envía el frente y el dorso del DNI a revisión. La identidad pasa a
 * "En revisión". Después de un rechazo se usa la misma función: reabre la solicitud y las fotos
 * nuevas reemplazan a las anteriores (sin límite de reintentos).
 * @backend POST /api/v1/verificaciones/identidad/url-subida   (existe) body UrlSubidaDniRequest → UrlSubidaDniResponse
 *          (una vez por foto) + Supabase Storage `uploadToSignedUrl` al bucket `documentos-verificacion`
 * @backend POST /api/v1/verificaciones/identidad   (existe) body EnviarIdentidadRequest → 201 (primer envío) / 200 (reenvío) IdentidadDto
 * @returns la identidad actualizada (`pendiente`).
 * @throws {ServiceError}
 *   - `validation`: falta una foto, no es JPG/PNG (ni por extensión ni por contenido), pesa más de 5 MB
 *     o las dos son la misma.
 *   - `conflict` con `apiCode` `IDENTIDAD_EN_REVISION`, `IDENTIDAD_YA_ACREDITADA` o `PERFIL_INCOMPLETO`
 *     (falta nombre, apellido, DNI o fecha de nacimiento).
 *   - `unauthorized` sin sesión; `forbidden` si la cuenta es de administrador; `server` / `network`.
 * NOTA: si una subida a Storage sale bien y el envío falla, la foto queda en el bucket privado; el
 * front no la puede borrar (no hay política de DELETE para el usuario) y el próximo envío la reemplaza.
 * TODO(backend): limpiar en el bucket las fotos subidas que nunca se enviaron.
 */
export async function enviarIdentidad(frenteElegido: File | null, dorsoElegido: File | null): Promise<IdentidadUsuario> {
  const { frente, dorso } = await validarFotos(frenteElegido, dorsoElegido)

  if (USE_MOCKS) {
    await delay(700)
    return enviarIdentidadMock(frente, dorso)
  }

  try {
    const [fotoFrente, fotoDorso] = await Promise.all([subirFotoDni(frente), subirFotoDni(dorso)])
    const body: EnviarIdentidadRequest = { frente: fotoFrente, dorso: fotoDorso }
    return identidadDeDto(await apiRequest<IdentidadDto>('/verificaciones/identidad', { method: 'POST', body }))
  } catch (error) {
    throw errorDeEnviarIdentidad(error)
  }
}

/** Pide la URL firmada y sube una foto al bucket privado. Devuelve lo que espera el back. */
function subirFotoDni(foto: File): Promise<FotoDniRequest> {
  const formato: UrlSubidaDniRequest['formato'] = foto.type === 'image/png' ? 'png' : 'jpg'
  return subirDocumentoVerificacion('/verificaciones/identidad/url-subida', formato, foto, IDENTIDAD_NO_SUBIDA_MESSAGE)
}

/**
 * Rama mock de {@link enviarIdentidad}, con las reglas de la función SQL `enviar_identidad`: perfil
 * completo, sin otra en revisión ni ya acreditada; crea la solicitud o reabre la misma (suma un envío
 * y conserva el rechazo anterior para el administrador).
 */
function enviarIdentidadMock(frente: File, dorso: File): IdentidadUsuario {
  const userId = requireSessionUserId()
  const perfil = perfilMockDe(userId)
  if (!perfil) throw new ServiceError('unauthorized', SESSION_EXPIRED_MESSAGE)
  if (perfil.roles.includes('admin')) throw new ServiceError('forbidden', 'Las cuentas de administrador no acreditan identidad.')
  const { estado } = identidadMockDe(userId)
  if (estado === 'pendiente') throw new ServiceError('conflict', IDENTIDAD_EN_REVISION_MESSAGE, 'IDENTIDAD_EN_REVISION')
  if (estado === 'aprobada') throw new ServiceError('conflict', IDENTIDAD_YA_ACREDITADA_MESSAGE, 'IDENTIDAD_YA_ACREDITADA')
  if (!perfil.nombre.trim() || !perfil.apellido.trim() || !perfil.dni || !perfil.fechaNacimiento) {
    throw new ServiceError('conflict', IDENTIDAD_PERFIL_INCOMPLETO_MESSAGE, 'PERFIL_INCOMPLETO')
  }

  const ahora = ahoraIso()
  const nombre = `${perfil.nombre} ${perfil.apellido}`
  const existente = verificacionIdentidadMockDe(userId)
  const id = existente?.id ?? `ver-${userId}-${Date.now()}`
  const documentos: VerificacionMock['documentos'] = [
    { id: `${id}-frente-${Date.now()}`, tipo: 'dni_frente', nombreOriginal: frente.name, formato: frente.type === 'image/png' ? 'png' : 'jpg', tamanoBytes: frente.size, subidoEn: ahora, url: dniDePrueba('frente', nombre) },
    { id: `${id}-dorso-${Date.now()}`, tipo: 'dni_dorso', nombreOriginal: dorso.name, formato: dorso.type === 'image/png' ? 'png' : 'jpg', tamanoBytes: dorso.size, subidoEn: ahora, url: dniDePrueba('dorso', nombre) },
  ]
  const verificacion: VerificacionMock = existente
    ? { ...existente, estado: 'pendiente', invalidada: false, cantidadEnvios: existente.cantidadEnvios + 1, fechaEnvio: ahora, documentos }
    : {
        id,
        tipo: 'identidad',
        estado: 'pendiente',
        userId,
        propertyId: null,
        cantidadEnvios: 1,
        fechaCreacion: ahora,
        fechaEnvio: ahora,
        fechaResolucion: null,
        motivoRechazo: null,
        revisorId: null,
        documentos,
      }
  if (!guardarVerificacionMock(verificacion)) throw new ServiceError('server', MOCK_STORAGE_FULL_MESSAGE)
  return identidadMockDe(userId)
}

// ─── Administrador: consultar (US-46) ───────────────────────────────────

/** Rama mock: la sesión tiene que ser del administrador (el back responde 403 si no). */
function exigirAdminMock(): string {
  const userId = requireSessionUserId()
  const usuario = readUsuariosMock().find((item) => item.id === userId)
  if (!usuario) throw new ServiceError('unauthorized', SESSION_EXPIRED_MESSAGE)
  if (!usuario.roles.includes('admin')) throw new ServiceError('forbidden', VERIFICACION_SIN_PERMISO_MESSAGE)
  return userId
}

/** Nombre y apellido de una cuenta mock, o `null` si no existe. */
function personaMock(userId: string | null): VerificacionResumen['solicitante'] {
  const usuario = userId ? readUsuariosMock().find((item) => item.id === userId) : undefined
  return usuario ? { id: usuario.id, nombre: usuario.nombre, apellido: usuario.apellido } : null
}

/** "Av. Colón 2450, Alto Alberdi, Córdoba", como `direccionCompleta` del back. */
function direccionMock(propertyId: string | null): string | null {
  const propiedad = propertyId ? readPropiedadesMockConBorradas().find((item) => item.id === propertyId) : undefined
  if (!propiedad) return null
  return `${formatExactAddress(propiedad.street, propiedad.streetNumber, propiedad.floor)}, ${propiedad.neighborhoodName}, ${propiedad.city}`
}

function pendientesMock(todas: readonly VerificacionMock[]): PendientesVerificacion {
  const identidad = todas.filter((item) => item.estado === 'pendiente' && item.tipo === 'identidad').length
  const propiedad = todas.filter((item) => item.estado === 'pendiente' && item.tipo === 'propiedad').length
  return { total: identidad + propiedad, identidad, propiedad }
}

/**
 * US-46 — una página de solicitudes de verificación, de identidad y de propiedades juntas.
 * Pendientes de la más antigua a la más reciente (por último envío); resueltas, de la más reciente a la
 * más antigua (por resolución). De a 20. Trae también la cantidad de pendientes de toda la plataforma.
 * @backend GET /api/v1/admin/verificaciones?tipo&estado&page   (existe · Bearer + rol `administrador`) → VerificacionesResultadoDto
 * @throws {ServiceError} `forbidden` sin el rol; `unauthorized` sin sesión; `server` / `network`.
 */
export async function listarVerificaciones(filtros: FiltrosVerificaciones): Promise<PaginaVerificaciones> {
  if (USE_MOCKS) {
    await delay(400)
    exigirAdminMock()
    const todas = readVerificacionesMock()
    const filtradas = todas
      .filter((item) => item.estado === filtros.estado && (!filtros.tipo || item.tipo === filtros.tipo))
      .sort((a, b) =>
        filtros.estado === 'pendiente'
          ? a.fechaEnvio.localeCompare(b.fechaEnvio)
          : (b.fechaResolucion ?? '').localeCompare(a.fechaResolucion ?? ''),
      )
    const desde = (filtros.pagina - 1) * VERIFICACIONES_POR_PAGINA
    return {
      items: filtradas.slice(desde, desde + VERIFICACIONES_POR_PAGINA).map((item) => ({
        id: item.id,
        tipo: item.tipo,
        estado: item.estado,
        solicitante: personaMock(item.userId),
        direccion: direccionMock(item.propertyId),
        fechaEnvio: item.fechaEnvio,
        fechaResolucion: item.estado === 'pendiente' ? null : item.fechaResolucion,
        cantidadEnvios: item.cantidadEnvios,
        // Como el back (24/12): el revisor solo en las resueltas; sin revisor, una rechazada se rechazó
        // sola (la baja de la propiedad, US-48); el motivo, solo en las rechazadas.
        revisor: item.estado === 'pendiente' ? null : personaMock(item.revisorId),
        rechazoAutomatico: item.estado === 'rechazada' && item.revisorId === null,
        motivoRechazo: item.estado === 'rechazada' ? item.motivoRechazo : null,
      })),
      total: filtradas.length,
      pagina: filtros.pagina,
      porPagina: VERIFICACIONES_POR_PAGINA,
      pendientes: pendientesMock(todas),
    }
  }
  try {
    const dto = await apiRequest<VerificacionesResultadoDto>('/admin/verificaciones', {
      query: { tipo: filtros.tipo, estado: filtros.estado, page: filtros.pagina },
    })
    return paginaDeDto(dto)
  } catch (error) {
    throw errorDeConsultarVerificaciones(error)
  }
}

/**
 * US-46 — cantidad de solicitudes pendientes, en total y por tipo (no depende de ningún filtro).
 * @backend GET /api/v1/admin/verificaciones/pendientes   (existe · Bearer + rol `administrador`) → PendientesVerificacionDto
 * @throws {ServiceError} Los mismos que {@link listarVerificaciones}.
 */
export async function contarVerificacionesPendientes(): Promise<PendientesVerificacion> {
  if (USE_MOCKS) {
    await delay(200)
    exigirAdminMock()
    return pendientesMock(readVerificacionesMock())
  }
  try {
    return await apiRequest<PendientesVerificacionDto>('/admin/verificaciones/pendientes')
  } catch (error) {
    throw errorDeConsultarVerificaciones(error)
  }
}

/**
 * US-46 — el detalle de una solicitud: datos del solicitante (con DNI y fecha de nacimiento), de la
 * propiedad si corresponde, los documentos con enlaces temporales (5 minutos), el rechazo anterior si
 * fue reenviada y quién la resolvió y cuándo si está resuelta.
 * @backend GET /api/v1/admin/verificaciones/:id   (existe · Bearer + rol `administrador`) → VerificacionDetalleDto
 * @throws {ServiceError} `not_found` si no existe; `forbidden` sin el rol; `unauthorized` sin sesión.
 */
export async function getVerificacion(id: string): Promise<VerificacionDetalle> {
  if (USE_MOCKS) {
    await delay(400)
    exigirAdminMock()
    const verificacion = readVerificacionesMock().find((item) => item.id === id)
    if (!verificacion) throw new ServiceError('not_found', VERIFICACION_NO_ENCONTRADA_MESSAGE)
    return detalleMock(verificacion)
  }
  try {
    return detalleDeDto(await apiRequest<VerificacionDetalleDto>(`/admin/verificaciones/${encodeURIComponent(id)}`))
  } catch (error) {
    throw errorDeConsultarVerificaciones(error)
  }
}

/** Rama mock del detalle, con la misma lógica que `VerificacionAdminService#obtenerDetalle`. */
function detalleMock(verificacion: VerificacionMock): VerificacionDetalle {
  const perfil = perfilMockDe(verificacion.userId)
  const propiedad = verificacion.propertyId ? readPropiedadesMockConBorradas().find((item) => item.id === verificacion.propertyId) : undefined
  const venceEn = dayjs().add(MINUTOS_ENLACE_DOCUMENTO, 'minute').toISOString()
  const reenviada = verificacion.estado === 'pendiente' && verificacion.cantidadEnvios > 1 && verificacion.motivoRechazo !== null
  return {
    id: verificacion.id,
    tipo: verificacion.tipo,
    estado: verificacion.estado,
    cantidadEnvios: verificacion.cantidadEnvios,
    fechaCreacion: verificacion.fechaCreacion,
    fechaEnvio: verificacion.fechaEnvio,
    solicitante: perfil
      ? {
          id: perfil.id,
          nombre: perfil.nombre,
          apellido: perfil.apellido,
          dni: perfil.dni,
          fechaNacimiento: perfil.fechaNacimiento,
          email: perfil.email,
          estadoIdentidad: identidadMockDe(verificacion.userId).estado,
        }
      : null,
    propiedad: propiedad
      ? {
          id: propiedad.id,
          tipo: PROPERTY_TYPE_LABEL[propiedad.type],
          direccionCompleta: direccionMock(propiedad.id) ?? '',
          descripcion: propiedad.description,
          m2Totales: propiedad.totalAreaM2,
          m2Cubiertos: propiedad.coveredAreaM2,
          ambientes: propiedad.rooms,
          dormitorios: propiedad.bedrooms,
          banos: propiedad.bathrooms,
          antiguedad: propiedad.ageYears,
          precioPublicado: propiedad.priceMonthly,
          fotos: propiedad.photos.map((foto) => foto.src),
          estadoValidacion: propiedad.validacion?.estado ?? 'aprobada',
          estadoAlAprobar: alAprobarDto(propiedad),
        }
      : null,
    documentos: verificacion.documentos.map((doc) => ({ ...doc, urlVenceEn: venceEn })),
    rechazoAnterior: reenviada ? { motivo: verificacion.motivoRechazo ?? '', fecha: verificacion.fechaResolucion } : null,
    resolucion:
      verificacion.estado === 'pendiente' || !verificacion.fechaResolucion
        ? null
        : {
            revisor: personaMock(verificacion.revisorId),
            fecha: verificacion.fechaResolucion,
            motivoRechazo: verificacion.estado === 'rechazada' ? verificacion.motivoRechazo : null,
          },
  }
}

// ─── Administrador: resolver (US-47 y US-48) ────────────────────────────────────

/**
 * US-47 y US-48 — aprueba una solicitud pendiente. Identidad: pasa a "Acreditada" y el usuario puede
 * publicar y solicitar alquileres sin volver a iniciar sesión. Propiedad: la titularidad queda aprobada y
 * la propiedad toma el estado que eligió el locador en el alta (publicada, y aparece en la búsqueda, o
 * pausada); hace falta que el locador tenga la identidad acreditada. El back registra el administrador
 * y la fecha, y la base le avisa al usuario (US-22).
 * @backend POST /api/v1/admin/verificaciones/:id/aprobar   (existe · Bearer + rol `administrador`) → VerificacionDetalleDto
 * @returns el detalle actualizado.
 * @throws {ServiceError} `conflict` con `apiCode` `VERIFICACION_YA_RESUELTA` (otro administrador ya la
 *   resolvió, o el locador dio de baja la propiedad) o `IDENTIDAD_LOCADOR_NO_ACREDITADA` (US-48);
 *   `not_found`; `forbidden`; `unauthorized`.
 */
export async function aprobarVerificacion(id: string): Promise<VerificacionDetalle> {
  if (USE_MOCKS) {
    await delay(500)
    return resolverMock(id, 'aprobar', null)
  }
  try {
    return detalleDeDto(await apiRequest<VerificacionDetalleDto>(`/admin/verificaciones/${encodeURIComponent(id)}/aprobar`, { method: 'POST' }))
  } catch (error) {
    throw errorDeResolverVerificacion(error)
  }
}

/**
 * US-47 y US-48 — rechaza una solicitud pendiente con un motivo (hasta 500 caracteres). Identidad: pasa
 * a "Rechazada", el usuario ve el motivo en su perfil y puede volver a cargar las fotos. Propiedad: sigue
 * sin publicarse; el locador ve el motivo y la puede modificar y reenviar (US-03) o eliminar (US-04). Se
 * puede rechazar aunque el locador no tenga la identidad acreditada.
 * @backend POST /api/v1/admin/verificaciones/:id/rechazar   (existe · Bearer + rol `administrador`) body RechazarVerificacionRequest → VerificacionDetalleDto
 * @returns el detalle actualizado.
 * @throws {ServiceError} `validation` si el motivo está vacío o supera los 500 caracteres; el resto,
 *   como {@link aprobarVerificacion}.
 */
export async function rechazarVerificacion(id: string, motivoEscrito: string): Promise<VerificacionDetalle> {
  const motivo = motivoEscrito.trim()
  if (!motivo) throw new ServiceError('validation', VERIFICACION_MOTIVO_VACIO_MESSAGE)
  if (motivo.length > MAX_MOTIVO_RECHAZO) throw new ServiceError('validation', VERIFICACION_MOTIVO_LARGO_MESSAGE)
  if (USE_MOCKS) {
    await delay(500)
    return resolverMock(id, 'rechazar', motivo)
  }
  try {
    const body: RechazarVerificacionRequest = { motivo }
    return detalleDeDto(await apiRequest<VerificacionDetalleDto>(`/admin/verificaciones/${encodeURIComponent(id)}/rechazar`, { method: 'POST', body }))
  } catch (error) {
    throw errorDeResolverVerificacion(error)
  }
}

/** `validacion.alAprobar` del elenco → el valor del back (`publicado` / `pausado`). */
function alAprobarDto(propiedad: PropiedadMock): 'publicado' | 'pausado' | null {
  const alAprobar = propiedad.validacion?.alAprobar ?? null
  return alAprobar === null ? null : alAprobar === 'publicada' ? 'publicado' : 'pausado'
}

/**
 * US-48 en mock: lo que la función SQL hace con la propiedad al resolver su solicitud. Aprobada, toma
 * el estado que eligió el locador en el alta (publicada aparece en la búsqueda); rechazada, sigue
 * pausada y sin publicar.
 * @returns la propiedad como quedó (para el aviso de US-22), o `null` si ya no existe.
 * @throws {ServiceError} `conflict` `IDENTIDAD_LOCADOR_NO_ACREDITADA` al aprobar si el locador no
 *   tiene la identidad acreditada.
 */
function resolverPropiedadMock(verificacion: VerificacionMock, decision: 'aprobar' | 'rechazar', motivo: string | null): PropiedadMock | null {
  const propiedad = readPropiedadesMockConBorradas().find((item) => item.id === verificacion.propertyId)
  if (!propiedad) return null
  if (decision === 'aprobar' && identidadMockDe(propiedad.ownerId).estado !== 'aprobada') {
    throw new ServiceError('conflict', IDENTIDAD_LOCADOR_NO_ACREDITADA_MESSAGE, 'IDENTIDAD_LOCADOR_NO_ACREDITADA')
  }
  const resuelta: PropiedadMock =
    decision === 'aprobar'
      ? { ...propiedad, status: propiedad.validacion?.alAprobar ?? propiedad.status, validacion: { estado: 'aprobada', alAprobar: null } }
      : {
          ...propiedad,
          status: 'pausada',
          // US-02: el locador ve el motivo en Mis propiedades y al editarla (US-03).
          validacion: { estado: 'rechazada', alAprobar: propiedad.validacion?.alAprobar ?? null, rechazo: { motivo: motivo ?? '', fecha: ahoraIso() } },
        }
  if (!saveMockRecord('propiedades', resuelta)) throw new ServiceError('server', MOCK_STORAGE_FULL_MESSAGE)
  return resuelta
}

/** Rama mock de la decisión, con las reglas de las funciones SQL `resolver_verificacion` (US-47 y US-48). */
function resolverMock(id: string, decision: 'aprobar' | 'rechazar', motivo: string | null): VerificacionDetalle {
  const adminId = exigirAdminMock()
  const verificacion = readVerificacionesMock().find((item) => item.id === id)
  if (!verificacion) throw new ServiceError('not_found', VERIFICACION_NO_ENCONTRADA_MESSAGE)
  if (verificacion.estado !== 'pendiente') throw new ServiceError('conflict', VERIFICACION_YA_RESUELTA_MESSAGE, 'VERIFICACION_YA_RESUELTA')
  const propiedad = verificacion.tipo === 'propiedad' ? resolverPropiedadMock(verificacion, decision, motivo) : null
  const resuelta: VerificacionMock = {
    ...verificacion,
    estado: decision === 'aprobar' ? 'aprobada' : 'rechazada',
    fechaResolucion: ahoraIso(),
    revisorId: adminId,
    // Al aprobar, el motivo de un rechazo anterior ya no corresponde (el detalle no lo muestra).
    motivoRechazo: decision === 'rechazar' ? motivo : verificacion.motivoRechazo,
  }
  if (!guardarVerificacionMock(resuelta)) throw new ServiceError('server', MOCK_STORAGE_FULL_MESSAGE)
  // US-22: el aviso que crea la base al resolver (mismos textos). Si no se puede guardar, la decisión
  // vale igual (en la base, un error del aviso tampoco deshace la resolución).
  const aprobada = decision === 'aprobar'
  if (verificacion.tipo === 'identidad') {
    notificarVerificacionResueltaMock({ tipo: 'identidad', userId: verificacion.userId, aprobada, motivo }, resuelta.fechaResolucion ?? ahoraIso())
  } else if (propiedad) {
    notificarVerificacionResueltaMock(
      {
        tipo: 'propiedad',
        userId: propiedad.ownerId,
        aprobada,
        motivo,
        propertyId: propiedad.id,
        direccion: `${propiedad.street} ${propiedad.streetNumber}`,
        publicada: propiedad.status === 'publicada',
      },
      resuelta.fechaResolucion ?? ahoraIso(),
    )
  }
  return detalleMock(resuelta)
}
