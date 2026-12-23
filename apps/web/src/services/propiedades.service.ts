/**
 * propiedades.service.ts — frontera con el backend para las propiedades.
 *
 * Qué es: todo lo que las pantallas piden sobre propiedades pasa por acá.
 * Cada función tiene dos ramas: la mock (activa hoy, datos del elenco de
 * `lib/mocks/`) y la llamada real a `apps/api`; el interruptor es
 * `NEXT_PUBLIC_USE_MOCKS` (ver `shared/config.ts`).
 * Cubre: US-34 Consultar propiedades a alquilar, US-41 Consultar detalle de
 * propiedad, US-02 Consultar mis propiedades y US-01 Registrar mis
 * propiedades (y deja firmadas US-03 Modificar y US-04 Eliminar, tanda 3
 * del Sprint 2).
 *
 * NOTA: `/buscar` y el panel llaman a este service desde el navegador (no
 * desde el servidor), así en modo mock también ven las propiedades creadas
 * en el alta, que viven en `localStorage` (ver `shared/mockStore.ts`).
 * Quién lo usa: la landing (`app/(public)/page.tsx`), `/buscar`,
 * `/propiedad/[id]`, `/panel`, `/panel/propiedades` y
 * `/panel/propiedades/nueva`.
 */
import type {
  BusquedaFiltros,
  CreateFotoPayload,
  FotoNueva,
  MisAlquileresItem,
  OrdenBusqueda,
  Paginado,
  PropiedadDetalle,
  PropiedadLocador,
  ResumenMisAlquileresLocador,
  PropiedadNueva,
  PropiedadResumen,
  UbicacionOpciones,
  PropiedadLocadorDetalle,
} from '@rentar/shared-types'
import { buscarEnLista, FILTROS_INICIALES, ordenar, PAGE_SIZE, ubicacionesDe } from '@/lib/search/busqueda'
import { propiedades as propiedadesElenco, solicitudes as solicitudesElenco, type PropiedadMock, type SolicitudMock } from '@/lib/mocks'
import { ahoraIso, esDelMesActual, hoy } from '@/lib/utils/fechas'
import { DESCRIPCION_MAXIMO, MENSAJES_ALTA, seRechazaAlEliminar } from '@/lib/validation/propiedad.rules'
import {
  aplicarCambiosMock,
  isSearchable,
  propiedadMockToDetalle,
  propiedadMockToDetalleLocador,
  propiedadMockToLocador,
  propiedadMockToResumen,
  propiedadNuevaToMock,
  estaAlquiladaMock,
} from './adapters/propiedad-mock.adapter'
import {
  consultaDeDisponibles,
  disponiblesToPaginado,
  inmuebleDetalleToPropiedadDetalle,
  nombresDeBarrio,
  inmuebleDisponibleToPropiedadResumen,
  misAlquileresItemToPropiedadLocador,
  propiedadNuevaToCreateInmueble,
  cambiosToUpdateInmueble,
  errorDeActualizarPropiedad,
  cambiaLaDireccion,
  fotosCambiaron,
  hayCambiosEnElInmueble,
  misAlquileresDetalleToPropiedadLocadorDetalle,
  misAlquileresItemToDetalleResponse,
  errorDeEliminarPropiedad,
  MI_PROPIEDAD_NO_ENCONTRADA_MESSAGE,
  PROPIEDAD_ALQUILADA_NO_EDITABLE_MESSAGE,
  PROPIEDAD_CON_CONTRATO_MESSAGE,
  PROPIEDAD_CON_CONTRATO_PENDIENTE_FIRMA_MESSAGE,
  PROPIEDAD_EN_REVISION_EDITAR_MESSAGE,
  PROPIEDAD_EN_REVISION_ELIMINAR_MESSAGE,
  TITULARIDAD_REQUERIDA_MESSAGE,
  errorDeCambiarPublicacion,
  errorDeRegistrarPropiedad,
  PROPIEDAD_EN_REVISION_PUBLICAR_MESSAGE,
  PROPIEDAD_RECHAZADA_PUBLICAR_MESSAGE,
  TITULARIDAD_NO_SUBIDA_MESSAGE,
  PUBLICACION_ALQUILADA_MESSAGE,
  PUBLICACION_ERROR_MESSAGE,
} from './adapters/propiedad.adapter'
import { readContratosMock } from './adapters/contrato-mock.adapter'
import { filasDeLocadorMock } from './adapters/cobro-mock.adapter'
import { apiRequest } from './shared/apiClient'
import { esReclamoAbiertoMock, readReclamosMock } from './adapters/reclamo-mock.adapter'
import { borrarFotosDeBucket, subirFotoABucket, subirFotosABucket, type FotoEnStorage } from './shared/fotosStorage'
import { subirDocumentoVerificacion } from './shared/documentosVerificacion'
import { crearVerificacionPropiedadMock, exigirIdentidadMock, reabrirVerificacionPropiedadMock } from './adapters/verificacion-mock.adapter'
import { formatExactAddress } from './adapters/direccion'
import { errorDeDocumentoTitularidad, errorDeListaTitularidad, formatoTitularidad } from '@/lib/validation/titularidad.rules'
import type {
  ContratosInmuebleResponse,
  CrearInmuebleRequest,
  DisponiblesQuery,
  DocumentoTitularidadRequest,
  UpdateInmueblePayload,
  InmuebleConValidacionResponse,
  UrlSubidaTitularidadRequest,
  InmuebleDetalleResponse,
  InmueblesDisponiblesResponse,
  SolicitudResponse,
} from './shared/backend-dtos'
import { USE_MOCKS } from './shared/config'
import { delay } from './shared/delay'
import { ServiceError } from './shared/errors'
import { readMockCollection, saveMockRecord } from './shared/mockStore'
import { requireSessionUserId } from './shared/session'
import { readUsuariosMock } from './usuarios.service'

// ─── Helpers de la rama mock ────────────────────────────────────────────

/**
 * Todas las propiedades mock vigentes: el elenco más las creadas en el alta
 * (guardadas en el navegador), sin las eliminadas (US-04).
 * NOTA: del lado del servidor devuelve solo el elenco (ver `shared/mockStore.ts`).
 * La comparte `solicitudes.service.ts` (dueño y disponibilidad de la propiedad solicitada).
 */
export function readPropiedadesMock(): PropiedadMock[] {
  return readPropiedadesMockConBorradas().filter((propiedad) => !propiedad.deletedAt)
}

/**
 * Todas las propiedades mock, INCLUIDAS las eliminadas (US-04, borrado
 * lógico). Solo para mostrar el historial: las solicitudes de una propiedad
 * eliminada siguen mostrando su dirección y su foto.
 * La comparte `solicitudes.service.ts`.
 */
export function readPropiedadesMockConBorradas(): PropiedadMock[] {
  return readMockCollection('propiedades', propiedadesElenco)
}

/**
 * Propiedades mock de un locador, ya como filas de US-02: cada una con su
 * cobro del mes (de `lib/mocks/periodos.mock.ts`, la misma fuente que cobros) y sus
 * reclamos abiertos o en proceso (de `lib/mocks/reclamos.mock.ts` más los
 * registrados en el navegador).
 * La comparte `panel.service.ts` para los conteos del panel.
 */
export function misPropiedadesMock(ownerId: string): PropiedadLocador[] {
  const hoyIso = hoy().format('YYYY-MM-DD')
  const delMes = filasDeLocadorMock(ownerId, hoyIso).filter((fila) => fila.periodo === hoyIso.slice(0, 7))
  const reclamos = readReclamosMock()
  return readPropiedadesMock()
    .filter((propiedad) => propiedad.ownerId === ownerId)
    .map((propiedad) => {
      const fila = delMes.find((item) => item.propiedadId === propiedad.id)
      return propiedadMockToLocador(propiedad, {
        cobro: fila ? { period: fila.periodo, dueDate: fila.vencimiento, paidAt: fila.fechaPago } : null,
        openClaims: reclamos.filter((reclamo) => reclamo.propertyId === propiedad.id && esReclamoAbiertoMock(reclamo)).length,
      })
    })
}

// ─── Búsqueda pública (US-34) ───────────────────────────────────────────

/**
 * Cuántas propiedades devuelve el back por pedido, como máximo: desde
 * c80e716 (08/12) corta `limit` en 10, que es también la página de `/buscar`
 * (US-34: "paginar cuando haya más de 10 resultados").
 * TODO(backend): 07e53f9 (08/12) bajó el tope del back a 9. El PO confirmó 10
 * (09/12): hasta que el back vuelva a 10, en real cada página trae 9 y la
 * paginación usa el `limit` que devuelve el back (ver `disponiblesToPaginado`).
 */
const LIMITE_POR_PEDIDO = PAGE_SIZE

/**
 * Pide `/inmuebles/disponibles` con los params del back.
 * NOTA: desde c80e716 y ae7de03 (08/12) el back filtra, ordena y pagina toda la
 * búsqueda, con un máximo de 10 por pedido, y responde en ~0,3 s (antes, ~16 s).
 * Sin `orden`, ordena por id descendente. Probado contra la API real el 08/12.
 */
function pedirDisponibles(query: DisponiblesQuery): Promise<InmueblesDisponiblesResponse> {
  return apiRequest<InmueblesDisponiblesResponse>('/inmuebles/disponibles', { query: { ...query } })
}

/** El pedido de {@link todasLasDisponibles} que está en curso, si hay uno. */
let disponiblesEnCurso: Promise<PropiedadResumen[]> | null = null

/**
 * Todas las páginas de `/disponibles`, sin filtros: la primera (que dice
 * cuántas hay) y después las demás en paralelo.
 * NOTA: si alguien publica entre un pedido y otro, una propiedad puede
 * aparecer en dos páginas: se dejan una sola vez.
 */
async function pedirTodasLasPaginas(): Promise<PropiedadResumen[]> {
  const primera = await pedirDisponibles({ page: '1', limit: String(LIMITE_POR_PEDIDO) })
  const paginas = Array.from({ length: Math.max(0, primera.totalPages - 1) }, (_, indice) => indice + 2)
  const resto = await Promise.all(paginas.map((pagina) => pedirDisponibles({ page: String(pagina), limit: String(LIMITE_POR_PEDIDO) })))
  const porId = new Map<number, InmueblesDisponiblesResponse['items'][number]>()
  for (const respuesta of [primera, ...resto]) for (const item of respuesta.items) porId.set(item.id, item)
  return [...porId.values()].map(inmuebleDisponibleToPropiedadResumen)
}

/**
 * Rama real: todas las disponibles, página por página. Solo para las opciones
 * de ubicación (ver {@link listarUbicaciones}); la búsqueda la resuelve el back.
 *
 * NOTA: `/buscar` puede pedir la lista más de una vez a la vez (las opciones de
 * ubicación y los nombres de un barrio fuera del catálogo). Mientras hay un
 * pedido en curso, los demás esperan esa misma respuesta en vez de hacer otro.
 * No es un caché: cuando termina (bien o mal), la próxima llamada vuelve a
 * pedir. Cada quien recibe su propia copia del arreglo.
 * NOTA: con N publicadas son N/10 pedidos. Sirve para el piloto; con muchas
 * propiedades conviene `GET /catalogos/ubicaciones` (ver {@link listarUbicaciones}).
 */
async function todasLasDisponibles(): Promise<PropiedadResumen[]> {
  disponiblesEnCurso ??= pedirTodasLasPaginas().finally(() => {
    disponiblesEnCurso = null
  })
  return [...(await disponiblesEnCurso)]
}

/**
 * La query de `/disponibles` para una búsqueda de `/buscar`. Si eligieron un
 * barrio que no está en el catálogo del piloto, su nombre sale de las
 * ubicaciones con publicaciones (el back compara el nombre exacto).
 * @returns `null` si la búsqueda no puede dar resultados (ver `consultaDeDisponibles`).
 */
async function consultaReal(filtros: BusquedaFiltros, orden: OrdenBusqueda, pagina: number, pageSize: number): Promise<DisponiblesQuery | null> {
  const slugs = filtros.neighborhoodSlugs
  let nombres = nombresDeBarrio(slugs, [])
  if (nombres.size < slugs.length) {
    const ubicaciones = await listarUbicaciones()
    const barrios = ubicaciones.provinces.flatMap((provincia) => provincia.cities.flatMap((ciudad) => ciudad.neighborhoods))
    nombres = nombresDeBarrio(slugs, barrios)
  }
  return consultaDeDisponibles(filtros, orden, pagina, pageSize, nombres)
}

/**
 * US-34 Consultar propiedades a alquilar — todas las buscables, sin filtros
 * ni paginación (de acá salen las opciones de ubicación, ver {@link listarUbicaciones}).
 * @backend GET /api/v1/inmuebles/disponibles?page=N&limit=10   (existe · todas las páginas, ver `todasLasDisponibles`)
 * @returns PropiedadResumen[]
 */
export async function listarPropiedadesPublicadas(): Promise<PropiedadResumen[]> {
  if (USE_MOCKS) {
    await delay()
    return readPropiedadesMock().filter(isSearchable).map(propiedadMockToResumen)
  }
  return todasLasDisponibles()
}

/**
 * US-34 Consultar propiedades a alquilar — las `cantidad` publicaciones más
 * recientes, para "Recién publicadas" de la landing.
 * @backend GET /api/v1/inmuebles/disponibles?page=1&limit=<cantidad>&orden=recientes   (existe · hasta 10)
 * @returns PropiedadResumen[]
 *
 * NOTA: `orden=recientes` ordena por `inmueble.publicado_en` (y después por id
 * descendente). En modo mock, por `publishedAt`.
 * TODO(db): las publicadas antes de la migración de US-29 tienen `publicado_en`
 * vacío (las 9 de la base real, al 08/12): entre ellas el orden es por id.
 * La landing la muestra con `Suspense`, así el resto de la página no la espera.
 */
export async function listarPropiedadesRecientes(cantidad: number): Promise<PropiedadResumen[]> {
  if (USE_MOCKS) {
    await delay()
    const publicadas = readPropiedadesMock().filter(isSearchable).map(propiedadMockToResumen)
    return ordenar(publicadas, 'recientes').slice(0, cantidad)
  }
  const respuesta = await pedirDisponibles({ page: '1', limit: String(Math.min(cantidad, LIMITE_POR_PEDIDO)), orden: 'recientes' })
  return respuesta.items.slice(0, cantidad).map(inmuebleDisponibleToPropiedadResumen)
}

/**
 * US-34 Consultar propiedades a alquilar — la búsqueda de `/buscar`: filtros,
 * orden y una página de 10 resultados.
 * @backend GET /api/v1/inmuebles/disponibles?<filtros>&orden=&direccion=&page=&limit=10   (existe · filtra, ordena y pagina desde c80e716 y ae7de03)
 * @returns Paginado<PropiedadResumen>
 * @throws {ServiceError} `network`, `server` o `validation` si falla el pedido.
 *
 * NOTA: el back resuelve la búsqueda completa con las mismas reglas que el modo
 * mock (`lib/search/busqueda.ts`); la traducción de los filtros está en
 * `propiedad.adapter.ts#consultaDeDisponibles`.
 * NOTA: una página que no existe (un link viejo con `pagina=5` después de que
 * se despublicó algo) es un 400 en el back. Como en el mock (`paginar`), se
 * muestra la última que hay: se pide la 1 para saber cuántas son.
 */
export async function buscarPropiedades(filtros: BusquedaFiltros, orden: OrdenBusqueda, pagina: number): Promise<Paginado<PropiedadResumen>> {
  if (USE_MOCKS) {
    await delay()
    const publicadas = readPropiedadesMock().filter(isSearchable).map(propiedadMockToResumen)
    return buscarEnLista(publicadas, filtros, orden, pagina)
  }
  const query = await consultaReal(filtros, orden, pagina, PAGE_SIZE)
  if (!query) return { items: [], page: 1, pageSize: PAGE_SIZE, total: 0 }
  try {
    return disponiblesToPaginado(await pedirDisponibles(query))
  } catch (error) {
    if (!(error instanceof ServiceError) || error.code !== 'validation' || pagina <= 1) throw error
    const primera = await pedirDisponibles({ ...query, page: '1' })
    const ultima = Math.max(1, primera.totalPages)
    return disponiblesToPaginado(ultima === 1 ? primera : await pedirDisponibles({ ...query, page: String(ultima) }))
  }
}

/**
 * US-34 — cuántas propiedades da una combinación de filtros, sin mostrarlas
 * (el "Ver N propiedades" del Drawer de filtros en móvil, que se calcula
 * mientras se eligen los filtros, antes de aplicarlos).
 * @backend GET /api/v1/inmuebles/disponibles?<filtros>&page=1&limit=1   (existe · se usa solo `total`)
 * @returns number
 */
export async function contarPropiedades(filtros: BusquedaFiltros): Promise<number> {
  if (USE_MOCKS) {
    const resultado = await buscarPropiedades(filtros, 'predeterminado', 1)
    return resultado.total
  }
  const query = await consultaReal(filtros, 'predeterminado', 1, 1)
  if (!query) return 0
  const respuesta = await pedirDisponibles(query)
  return respuesta.total
}

/**
 * US-34 — provincias, ciudades y barrios con propiedades publicadas (las
 * opciones de los filtros de ubicación).
 * @backend GET /api/v1/catalogos/ubicaciones   (no existe — propuesto)
 * @returns UbicacionOpciones
 * TODO(backend): crear la ruta (o sumar las ubicaciones a un catálogo general).
 * Mientras tanto se arman a partir de las propiedades disponibles.
 */
export async function listarUbicaciones(): Promise<UbicacionOpciones> {
  return ubicacionesDe(await listarPropiedadesPublicadas())
}

// ─── Detalle público (US-41) ────────────────────────────────────────────

/** Mensaje si la publicación no existe o ya no se muestra (Detalle de propiedad · 04). */
export const PROPIEDAD_NO_ENCONTRADA_MESSAGE = 'Esta publicación ya no está disponible.'

/** Cuántas "Propiedades similares" muestra el detalle (Detalle de propiedad · 01). */
const CANTIDAD_SIMILARES = 3

/**
 * US-41 Consultar detalle de propiedad — una publicación con todo lo que
 * muestra `/propiedad/[id]`. Accesible con y sin sesión.
 * @backend GET /api/v1/inmuebles/disponibles/:id   (existe · público; 400 id inválido, 404 si no existe o no está disponible)
 * @returns PropiedadDetalle
 * @throws {ServiceError} `not_found` con {@link PROPIEDAD_NO_ENCONTRADA_MESSAGE}
 *   si no existe (o el id no es válido); `network` / `server` si falla la red
 *   o el back (la pantalla ofrece "Reintentar").
 * TODO(backend): faltan dueño, estado, condiciones del contrato, medios de
 * pago y "si el usuario ya la solicitó" (ver
 * `propiedad.adapter.ts#inmuebleDetalleToPropiedadDetalle` y
 * `HANDOFF-BACKEND.md` §7, US-41).
 *
 * NOTA: con sesión, el request lleva `Authorization: Bearer …` (lo agrega
 * `apiClient`); la ruta es pública y lo ignora. La dirección (con altura y
 * piso) es la misma con o sin sesión desde el 10/12 (US-41, ver `direccion.ts`).
 *
 * NOTA (PROP-14): como el back (`GET /inmuebles/disponibles/:id` solo trae
 * `publicado` y `publicado/alquilado`), en mock una pausada o una alquilada sin
 * fecha de disponibilidad también da `not_found`. Antes el mock la abría con
 * "Ya no está disponible".
 */
export async function getPropiedad(id: string): Promise<PropiedadDetalle> {
  if (USE_MOCKS) {
    await delay()
    const propiedad = readPropiedadesMock().find((item) => item.id === id)
    if (!propiedad || (propiedad.status !== 'publicada' && propiedad.status !== 'alquilada_publicada')) {
      throw new ServiceError('not_found', PROPIEDAD_NO_ENCONTRADA_MESSAGE)
    }
    // Dueño: nombre solo si está en el elenco de cuentas (Nicolás, Sofía); si no, "el dueño".
    const cuenta = readUsuariosMock().find((usuario) => usuario.id === propiedad.ownerId)
    const fullName = cuenta ? `${cuenta.nombre} ${cuenta.apellido}` : null
    return propiedadMockToDetalle(propiedad, { id: propiedad.ownerId, fullName })
  }
  try {
    const dto = await apiRequest<InmuebleDetalleResponse>(`/inmuebles/disponibles/${encodeURIComponent(id)}`)
    return inmuebleDetalleToPropiedadDetalle(dto)
  } catch (error) {
    // 400 (id que no es un número, ej. un link viejo de modo mock) y 404 se ven igual: no existe.
    if (error instanceof ServiceError && (error.code === 'not_found' || error.code === 'validation')) {
      throw new ServiceError('not_found', PROPIEDAD_NO_ENCONTRADA_MESSAGE)
    }
    throw error
  }
}

/**
 * US-41 — "Propiedades similares": otras publicadas del mismo barrio (hasta
 * {@link CANTIDAD_SIMILARES}), sin la que se está mirando.
 * @backend GET /api/v1/inmuebles/disponibles?barrio=<nombre>&page=1&limit=10   (existe · ver `buscarPropiedades`)
 * @returns PropiedadResumen[] (vacío si no hay o la propiedad no tiene barrio)
 *
 * NOTA: reutiliza la búsqueda de `/buscar` (mismo filtro por barrio, orden
 * predeterminado, primera página). La pantalla la pide aparte, sin frenar el detalle.
 */
export async function listarSimilares(propiedad: Pick<PropiedadDetalle, 'id' | 'neighborhoodSlug'>): Promise<PropiedadResumen[]> {
  if (!propiedad.neighborhoodSlug) return []
  const filtros = { ...FILTROS_INICIALES, neighborhoodSlugs: [propiedad.neighborhoodSlug] }
  const resultado = await buscarPropiedades(filtros, 'predeterminado', 1)
  return resultado.items.filter((item) => item.id !== propiedad.id).slice(0, CANTIDAD_SIMILARES)
}

// ─── Mis propiedades (US-02) ────────────────────────────────────────────

/**
 * US-02 Consultar mis propiedades — TODAS las propiedades del locador en
 * sesión (alquiladas o no, publicadas o no), con locatario, estado del pago,
 * reclamos abiertos y próximo ajuste.
 * @backend GET /api/v1/mis-alquileres   (existe · token + rol locador; el locador sale del token)
 * @returns PropiedadLocador[]
 * TODO(backend): le faltan locatario, estado de pago, reclamos, próximo
 * ajuste y fecha de alta (ver `propiedad.adapter.ts#misAlquileresItemToPropiedadLocador`).
 * @throws {ServiceError} `unauthorized` sin sesión; `forbidden` si la cuenta no es locadora.
 *
 * NOTA: los filtros de US-02 (barrio, tipo, estado, reclamos) y la búsqueda
 * se aplican en el cliente (`lib/mis-propiedades/`): un locador tiene pocas
 * propiedades y la pantalla necesita la lista completa igual, para los
 * contadores de cada pestaña y para ofrecer solo los barrios de sus
 * propiedades. Si algún día hace falta, el back puede aceptar
 * `?barrio=&tipo=&estado=&reclamos=&q=` con esos mismos nombres.
 */
export async function listarMisPropiedades(): Promise<PropiedadLocador[]> {
  if (USE_MOCKS) {
    await delay()
    return misPropiedadesMock(requireSessionUserId())
  }
  const items = await apiRequest<MisAlquileresItem[]>('/mis-alquileres')
  return items.map(misAlquileresItemToPropiedadLocador)
}

/** Pedido de `/mis-alquileres/resumen` en vuelo: ver la NOTA de `obtenerResumenMisPropiedades`. */
let resumenMisPropiedadesEnCurso: Promise<ResumenMisAlquileresLocador> | null = null

/**
 * Conteos de propiedades del locador (cargadas, alquiladas, publicadas y
 * nuevas este mes) para las StatCards del inicio y el resumen por rol.
 * Cubre: sin US en Sprint 0 (mapa A3, inicio del locador).
 * @backend GET /api/v1/mis-alquileres/resumen   (existe · token + rol locador) → ResumenMisAlquileresLocador
 * @returns ResumenMisAlquileresLocador (en mock, contado sobre el elenco del locador)
 * @throws {ServiceError} `unauthorized` sin sesión; `forbidden` si la cuenta no es locadora.
 *
 * NOTA: solo trae cantidades, sin fotos ni contratos, para no bajar todo
 * `/mis-alquileres` en el inicio. El panel y el resumen por rol lo piden a la
 * vez: si ya hay un pedido en vuelo se reutiliza, así sale uno solo.
 */
export async function obtenerResumenMisPropiedades(): Promise<ResumenMisAlquileresLocador> {
  if (USE_MOCKS) {
    await delay()
    const propiedades = misPropiedadesMock(requireSessionUserId())
    return {
      total: propiedades.length,
      alquiladas: propiedades.filter((item) => item.status === 'alquilada' || item.status === 'alquilada_publicada').length,
      publicadas: propiedades.filter((item) => item.status === 'publicada').length,
      nuevas_este_mes: propiedades.filter((item) => item.publishedAt && esDelMesActual(item.publishedAt)).length,
    }
  }
  if (!resumenMisPropiedadesEnCurso) {
    resumenMisPropiedadesEnCurso = apiRequest<ResumenMisAlquileresLocador>('/mis-alquileres/resumen')
      .finally(() => { resumenMisPropiedadesEnCurso = null })
  }
  return resumenMisPropiedadesEnCurso
}

// ─── Alta (US-01) ───────────────────────────────────────────────────────

/**
 * Lo que devuelve el alta (US-01, desde el 22/12): el id nuevo y qué pasa cuando la aprueben. La
 * propiedad queda siempre en revisión y pausada hasta que un administrador apruebe la titularidad
 * (US-48); `alAprobar` es el estado que eligió el locador y que toma al aprobarla.
 */
export interface PropiedadRegistrada {
  id: string
  alAprobar: 'publicada' | 'pausada'
}

/** Mensaje si el navegador no pudo guardar la propiedad en modo mock (por ejemplo, fotos muy pesadas). */
const MOCK_STORAGE_FULL_MESSAGE =
  'No pudimos guardar la propiedad en este navegador: se llenó el espacio de los datos de prueba. Probá con fotos más livianas o tocá "Reiniciar datos de prueba".'

/**
 * Mensaje si una foto no se pudo subir a Storage (red, servidor o una foto que
 * el bucket rechazó). La pantalla agrega "Tus datos siguen acá: no perdiste
 * nada." (el formulario conserva lo escrito en memoria).
 */
export const FOTOS_NO_SUBIDAS_MESSAGE = 'No pudimos subir las fotos. Revisá tu conexión e intentá de nuevo.'

/** Mensaje si una foto no es JPG/PNG o pesa más de 350 KB (la pantalla ya lo valida al cargarla). */
export const FOTO_INVALIDA_MESSAGE = 'Una de las fotos no es JPG o PNG, o pesa más de 350 KB. Cambiala y volvé a intentar.'

/**
 * Mensaje si `POST /inmuebles` responde 403 a una cuenta locataria.
 * Regla del equipo (27/09/2026): cualquier usuario con sesión puede publicar,
 * y al publicar la primera el back le suma el rol locador.
 * NOTA: desde el 29/09 (`develop` d88deca) la ruta ya no tiene
 * `requireRole("locador")` y un locatario recibe 201 (probado en real). El
 * mensaje queda como respaldo, por si vuelve el 403.
 * La pantalla agrega "Tus datos siguen acá: no perdiste nada."
 */
export const PUBLICAR_SIN_ROL_MESSAGE = 'Todavía no podés publicar desde esta cuenta, estamos terminando este cambio.'

// ─── Fotos del alta en Supabase Storage (US-01) ────────────────────────
// NOTA: la subida en sí vive en `shared/fotosStorage.ts` (la comparte el
// registro de reclamos, US-14); acá queda lo propio del alta.

/** Bucket de las fotos (lo versiona `supabase/migrations/20260929000002_bucket_fotos_propiedades.sql`). */
const BUCKET_FOTOS = 'fotos-propiedades'

/** Textos de error de la subida en el alta y la edición. */
const MENSAJES_SUBIDA = { invalida: FOTO_INVALIDA_MESSAGE, noSubida: FOTOS_NO_SUBIDAS_MESSAGE }

/** Una foto ya subida: lo que pide el back más la ruta en el bucket (para borrarla si el alta falla). */
type FotoSubida = FotoEnStorage

/**
 * US-01 — sube una foto del alta a Supabase Storage y devuelve lo que el
 * back necesita para guardarla (URL pública, peso y formato).
 * @backend Supabase Storage, bucket `fotos-propiedades`, ruta
 *          `<auth.uid>/<uuid>.<jpg|png>`, con la sesión del usuario (no pasa
 *          por `apps/api`). Políticas: INSERT y DELETE solo en la carpeta propia.
 * @returns FotoSubida (sin `es_principal`: lo marca quien llama)
 * @throws {ServiceError} `validation` con {@link FOTO_INVALIDA_MESSAGE} si no es
 *   JPG/PNG o pesa más de 350 KB; `unauthorized` sin sesión; `server` con
 *   {@link FOTOS_NO_SUBIDAS_MESSAGE} si Storage la rechaza o no responde.
 *
 * NOTA: la foto llega como data URL (así la guarda el formulario, ver
 * `FotosField`). Las reglas de la subida están en `subirFotoABucket`.
 */
export function subirFotoPropiedad(foto: FotoNueva): Promise<FotoSubida> {
  return subirFotoABucket(BUCKET_FOTOS, foto.src, MENSAJES_SUBIDA)
}

/**
 * Borra fotos ya subidas (cuando el alta no se completó), para no dejar
 * archivos sueltos en el bucket. La política "ver fotos propias" que necesita
 * `remove()` (migración `20260930000000_bucket_fotos_select_propias.sql`) está
 * aplicada desde el 30/09 y el borrado se probó en real.
 */
function borrarFotosSubidas(paths: string[]): Promise<void> {
  return borrarFotosDeBucket(BUCKET_FOTOS, paths)
}

/**
 * Sube todas las fotos del alta, en el orden en que se cargaron, y marca la
 * principal (US-01: "la primera, cambiable").
 * NOTA: se suben en paralelo. Si falla alguna, se borran las que sí subieron
 * y se tira el error: o suben todas o no queda ninguna.
 */
async function subirFotosPropiedad(nueva: PropiedadNueva): Promise<(FotoSubida & { es_principal: boolean })[]> {
  const subidas = await subirFotosABucket(BUCKET_FOTOS, nueva.photos.map((foto) => foto.src), MENSAJES_SUBIDA)
  return subidas.map((foto, index) => ({ ...foto, es_principal: index === nueva.mainPhotoIndex }))
}

/**
 * Rama mock de la regla del equipo (27/09/2026): al publicar la primera
 * propiedad, la cuenta pasa a tener `['locador', 'locatario']` (locador abarca
 * a locatario, igual que lo va a devolver `/usuarios/me`). Se guarda en
 * `rentar:mock:usuarios`, así sobrevive a recargar. La sesión se actualiza
 * igual que en modo real: la pantalla llama a `useAuth().refrescarUsuario`.
 * NOTA: si no se puede guardar (`localStorage` lleno), la propiedad ya quedó
 * creada; la cuenta sigue como estaba y el alta muestra el éxito sin
 * "Ir a mis propiedades".
 */
function sumarRolLocadorMock(userId: string): void {
  const usuario = readUsuariosMock().find((item) => item.id === userId)
  if (!usuario || usuario.roles.includes('locador')) return
  saveMockRecord('usuarios', { ...usuario, roles: ['locador', 'locatario'] })
}

/**
 * Rechaza, sin llamar al back, una descripción que supera el tope de la base
 * (`VARCHAR(500)`, PROP-04). No recorta el texto: tira `validation` con
 * "Usá hasta 500 caracteres." para que nadie pierda texto sin enterarse. Se
 * aplica en las dos ramas para que el mock se comporte igual que el real.
 * NOTA: el formulario ya lo frena (`reglasDescripcion`); esto es el respaldo
 * para que en real no viaje un alta o una edición que la base rechazaría con un 500.
 * TODO(backend): validar el largo en `POST` y `PUT /inmuebles` y responder 400.
 */
function validarDescripcion(propiedad: PropiedadNueva): void {
  if (propiedad.description.trim().length > DESCRIPCION_MAXIMO) {
    throw new ServiceError('validation', MENSAJES_ALTA.descripcionLarga)
  }
}

/**
 * Rechaza, sin llamar al back, un alta como alquilada: desde af0e4d6 (08/12,
 * bug 02) el back y un trigger de la base solo aceptan una propiedad nueva
 * publicada o pausada (400). En las dos ramas, para que el mock se comporte
 * igual. NOTA: el formulario ya no la ofrece (`ESTADO_ALTA_OPTIONS`); esto es
 * el respaldo por un borrador viejo.
 */
function validarEstadoInicial(propiedad: PropiedadNueva): void {
  if (propiedad.status === 'alquilada') {
    throw new ServiceError('validation', MENSAJES_ALTA.estadoAlquilada)
  }
}

/**
 * Valida la documentación de titularidad antes de subir nada (US-01): de 1 a 5 archivos, PDF, JPG o PNG,
 * de hasta 5 MB. En las dos ramas. El formulario ya lo frena; esto es el respaldo.
 */
function validarTitularidad(documentos: readonly File[]): void {
  const errorLista = errorDeListaTitularidad(documentos.map((file, indice) => ({ uid: String(indice), file })))
  if (errorLista) throw new ServiceError('validation', errorLista)
  for (const file of documentos) {
    const error = errorDeDocumentoTitularidad(file)
    if (error) throw new ServiceError('validation', `${file.name}: ${error}`)
  }
}

/**
 * Documentos de titularidad ya subidos en esta visita, por archivo. Indicaciones del back: si el alta
 * falla por otro dato, se pueden reenviar las mismas rutas sin volver a subir. Se olvidan cuando el back
 * rechaza la documentación (400 que nombra la titularidad: ese archivo se borra del bucket).
 */
const titularidadSubida = new WeakMap<File, DocumentoTitularidadRequest>()

/** Sube los documentos de titularidad que todavía no se subieron (en paralelo) y devuelve sus rutas. */
async function subirTitularidad(documentos: readonly File[]): Promise<DocumentoTitularidadRequest[]> {
  return Promise.all(
    documentos.map(async (file) => {
      const yaSubido = titularidadSubida.get(file)
      if (yaSubido) return yaSubido
      const formato: UrlSubidaTitularidadRequest['formato'] = formatoTitularidad(file) ?? 'pdf'
      const subido = await subirDocumentoVerificacion('/verificaciones/titularidad/url-subida', formato, file, TITULARIDAD_NO_SUBIDA_MESSAGE)
      titularidadSubida.set(file, subido)
      return subido
    }),
  )
}

/**
 * US-01 Registrar mis propiedades — da de alta una propiedad del usuario en sesión, locatario o
 * locador, con sus condiciones de contrato, sus fotos y la documentación de titularidad.
 * Desde el 22/12 (`develop` 6fdb585):
 * - Hace falta la identidad acreditada (US-45): si no, 403 `IDENTIDAD_NO_VERIFICADA`.
 * - La propiedad queda **en revisión** y pausada aunque se elija "publicada": el estado elegido se aplica
 *   cuando un administrador aprueba la titularidad (US-48). Mientras tanto no aparece en la búsqueda.
 * @backend POST /api/v1/verificaciones/titularidad/url-subida   (existe · uno por archivo) body UrlSubidaTitularidadRequest
 * @backend Supabase Storage, bucket privado `documentos-verificacion` (`uploadToSignedUrl`)
 * @backend POST /api/v1/inmuebles   (existe · token, cualquier rol con la identidad acreditada) body CrearInmuebleRequest → InmuebleConValidacionResponse
 *          Crea todo en una transacción, suma el rol locador y crea la solicitud de verificación.
 * @returns PropiedadRegistrada
 * @throws {ServiceError} `unauthorized` sin sesión; `forbidden` con `apiCode` `IDENTIDAD_NO_VERIFICADA` y
 *   el texto del back (en `url-subida` o en el alta); `forbidden` con {@link PUBLICAR_SIN_ROL_MESSAGE}
 *   (respaldo, si vuelve el 403 por rol); `validation` si el back rechaza un dato o un documento (con su
 *   texto), si una foto no es válida, si la descripción supera los 500 caracteres, si llega como alquilada
 *   o si la titularidad no cumple (ver `validarTitularidad`); `server` si las fotos o los documentos no
 *   se pueden subir.
 *
 * NOTA: primero se suben las fotos (bucket público) y los documentos (bucket privado), y después se manda
 * el alta con sus rutas. Si falla el alta, se borran las fotos subidas (ver `borrarFotosSubidas`); los
 * documentos no se pueden borrar desde el front (el bucket es privado y sin política de borrado) y se
 * reusan si se reintenta (ver {@link titularidadSubida}).
 * TODO(backend): limpiar los documentos de titularidad subidos que nunca se usaron en un alta.
 * NOTA: esta función no actualiza la sesión. Después del 201 la pantalla relee los roles con
 * `useAuth().refrescarUsuario` (ver `AltaPropiedad`).
 */
export async function registrarPropiedad(nueva: PropiedadNueva, titularidad: readonly File[]): Promise<PropiedadRegistrada> {
  validarDescripcion(nueva)
  validarEstadoInicial(nueva)
  validarTitularidad(titularidad)
  const alAprobar = nueva.status === 'pausada' ? 'pausada' : 'publicada'
  if (USE_MOCKS) {
    await delay(900)
    const ownerId = requireSessionUserId()
    exigirIdentidadMock(ownerId, 'publicar una propiedad')
    const base = propiedadNuevaToMock(nueva, {
      id: `prop-${Date.now()}`,
      ownerId,
      publishedAt: hoy().format('YYYY-MM-DD'),
    })
    // US-01: en revisión y pausada; al aprobarla (US-48) toma el estado elegido.
    const propiedad: PropiedadMock = { ...base, status: 'pausada', validacion: { estado: 'pendiente', alAprobar } }
    if (!saveMockRecord('propiedades', propiedad)) {
      throw new ServiceError('server', MOCK_STORAGE_FULL_MESSAGE)
    }
    if (!crearVerificacionPropiedadMock(ownerId, propiedad.id, formatExactAddress(propiedad.street, propiedad.streetNumber), titularidad)) {
      throw new ServiceError('server', MOCK_STORAGE_FULL_MESSAGE)
    }
    sumarRolLocadorMock(ownerId)
    return { id: propiedad.id, alAprobar }
  }

  const fotos = await subirFotosPropiedad(nueva)
  const paraElBack: CreateFotoPayload[] = fotos.map(({ url, peso_kb, formato, es_principal }) => ({ url, peso_kb, formato, es_principal }))
  try {
    const documentos = await subirTitularidad(titularidad)
    const body: CrearInmuebleRequest = { ...propiedadNuevaToCreateInmueble(nueva, paraElBack), documentos_titularidad: documentos }
    const inmueble = await apiRequest<InmuebleConValidacionResponse>('/inmuebles', { method: 'POST', body })
    const elegido = inmueble.estado_al_aprobar
    return { id: String(inmueble.id), alAprobar: elegido === 'pausado' ? 'pausada' : elegido === 'publicado' ? 'publicada' : alAprobar }
  } catch (error) {
    // El alta no se creó (el back la hace en una transacción): las fotos subidas sobran.
    await borrarFotosSubidas(fotos.map((foto) => foto.path))
    // Un 400 sobre la titularidad: el back borró ese documento; se vuelven a subir todos al reintentar.
    if (error instanceof ServiceError && error.code === 'validation' && /titularidad/i.test(error.message)) {
      titularidad.forEach((file) => titularidadSubida.delete(file))
    }
    const traducido = errorDeRegistrarPropiedad(error)
    // Respaldo: si el back vuelve a exigir el rol locador, un locatario recibe 403 sin `codigo` (ver el mensaje).
    if (traducido instanceof ServiceError && traducido.code === 'forbidden' && !traducido.apiCode) throw new ServiceError('forbidden', PUBLICAR_SIN_ROL_MESSAGE)
    throw traducido
  }
}

// ─── Detalle, modificar y eliminar (US-03, US-04) ───────────────────────

// NOTA: los mensajes del detalle, de editar y de eliminar viven en el adaptador
// (los usan `errorDeActualizarPropiedad` y `errorDeEliminarPropiedad`); se
// re-exportan acá para que las pantallas los sigan tomando del service.
export { MI_PROPIEDAD_NO_ENCONTRADA_MESSAGE, PROPIEDAD_ALQUILADA_NO_EDITABLE_MESSAGE, PROPIEDAD_CON_CONTRATO_MESSAGE, cambiaLaDireccion }

/** 400 del back si se adjunta titularidad sin que la modificación vaya a revisión (US-03). */
const TITULARIDAD_SIN_REVISION_MESSAGE =
  'La documentación de titularidad solo se adjunta al cambiar la dirección o al reenviar una propiedad rechazada.'

/** Rama mock: una propiedad vigente del locador en sesión, o `not_found`. */
function miPropiedadMock(propiedadId: string): PropiedadMock {
  const ownerId = requireSessionUserId()
  const propiedad = readPropiedadesMock().find((item) => item.id === propiedadId && item.ownerId === ownerId)
  if (!propiedad) throw new ServiceError('not_found', MI_PROPIEDAD_NO_ENCONTRADA_MESSAGE)
  return propiedad
}

/** "Ahora" en el elenco: el reloj único (`ahora()`: el "hoy" fijo con la hora real). */
function ahoraMock(): string {
  return ahoraIso()
}

/**
 * US-03 y US-04 — una propiedad del locador en sesión, con todo lo que cargó
 * el alta, para su detalle (`/panel/propiedades/[id]`) y su edición.
 * @backend GET /api/v1/mis-alquileres   (existe · token + rol locador; el locador sale del token)
 *          Se usa como PUENTE: trae todas las propiedades del dueño y se busca
 *          la pedida. La ruta definitiva es GET /api/v1/mis-alquileres/:id
 *          (no existe — propuesto) → MisAlquileresDetalleResponse, con 404 si
 *          el inmueble no existe, está eliminado o no es del que llama.
 * @returns PropiedadLocadorDetalle (dirección EXACTA: la ve solo el dueño)
 * @throws {ServiceError} `not_found` con {@link MI_PROPIEDAD_NO_ENCONTRADA_MESSAGE}
 *   si no está entre las suyas (no existe o es de otro: mismo mensaje, para
 *   no revelar cuál); `unauthorized` sin sesión; `forbidden` sin rol locador
 *   (la página ya lo frena con `RequireRole`, como el resto del panel).
 * NOTA: el puente no escala (trae todas las propiedades del dueño para
 * mostrar una) y deja sin datos la fecha de fin del contrato y la de
 * publicación (ver `propiedad.adapter.ts#misAlquileresItemToDetalleResponse`).
 * TODO(backend): crear `GET /mis-alquileres/:id` y pedir solo esa (ver
 * `docs/api-endpoints.md`, "Detalle de mi propiedad").
 */
export async function getMiPropiedad(propiedadId: string): Promise<PropiedadLocadorDetalle> {
  if (USE_MOCKS) {
    await delay()
    return propiedadMockToDetalleLocador(miPropiedadMock(propiedadId))
  }
  const items = await apiRequest<MisAlquileresItem[]>('/mis-alquileres')
  const item = items.find((propiedad) => String(propiedad.id_inmueble) === propiedadId)
  if (!item) throw new ServiceError('not_found', MI_PROPIEDAD_NO_ENCONTRADA_MESSAGE)
  return misAlquileresDetalleToPropiedadLocadorDetalle(misAlquileresItemToDetalleResponse(item))
}

/**
 * Sube a Storage las fotos nuevas de la edición (data URL del formulario), en
 * el orden en que aparecen, como en el alta. Las que ya estaban no se tocan.
 * NOTA: si falla alguna, se borran las que sí subieron y se tira el error: o
 * suben todas o no queda ninguna.
 */
async function subirFotosNuevas(editada: PropiedadNueva): Promise<FotoSubida[]> {
  const nuevas = editada.photos.filter((foto) => foto.src.startsWith('data:'))
  const resultados = await Promise.allSettled(nuevas.map(subirFotoPropiedad))
  const subidas = resultados.flatMap((resultado) => (resultado.status === 'fulfilled' ? [resultado.value] : []))
  const fallo = resultados.find((resultado): resultado is PromiseRejectedResult => resultado.status === 'rejected')
  if (fallo) {
    await borrarFotosSubidas(subidas.map((foto) => foto.path))
    throw fallo.reason instanceof ServiceError ? fallo.reason : new ServiceError('server', FOTOS_NO_SUBIDAS_MESSAGE)
  }
  return subidas
}

/**
 * US-03 Modificar mis propiedades — guarda lo que cambió en una propiedad del
 * locador en sesión. Solo datos del inmueble: las condiciones del alquiler no
 * se editan acá (decisión del front; desde el 04/11 el `PUT` también acepta
 * `condiciones_contrato`, ver `docs/api-endpoints.md`).
 *
 * Desde el 22/12 (verificación de la titularidad, US-01 y US-48):
 * - **En revisión:** no se modifica (409 `PROPIEDAD_EN_REVISION`).
 * - **Rechazada:** guardar la reenvía a revisión, aunque no cambie ningún dato. La titularidad es
 *   opcional: sin documentos se mantienen los anteriores; con documentos, los reemplazan.
 * - **Aprobada con cambio de dirección** ({@link cambiaLaDireccion}): pide la titularidad otra vez
 *   (400 `TITULARIDAD_REQUERIDA`), vuelve a revisión y deja de estar publicada hasta que la aprueben.
 * - En los dos casos que van a revisión hace falta la identidad acreditada (403 `IDENTIDAD_NO_VERIFICADA`).
 * - Cualquier otro cambio se guarda como siempre. Mandar titularidad en ese caso es un 400.
 *
 * @backend POST /api/v1/verificaciones/titularidad/url-subida   (existe · uno por archivo, como en el alta)
 * @backend PUT /api/v1/inmuebles/:id   (existe · `develop` 22/12, migración
 *          `20261222000003_us03_modificar_con_revision.sql` · token + rol locador)
 *          Cuerpo PARCIAL (`UpdateInmueblePayload`): solo lo que cambió, más `documentos_titularidad`
 *          si corresponde. → 200 con la propiedad (con `estado_validacion`); el `message` dice si quedó
 *          en revisión. 400 datos inválidos (o `TITULARIDAD_REQUERIDA`); 403 si no es suya (o
 *          `IDENTIDAD_NO_VERIFICADA`); 404 si no existe o está dada de baja; 409 si está alquilada (o
 *          `PROPIEDAD_EN_REVISION`); 413 si un documento supera los 5 MB.
 * @param guardada Lo que mostró la precarga de la pantalla (contra esto se compara).
 * @param editada El formulario al guardar.
 * @param opciones `titularidad`: los documentos elegidos (vacío = ninguno); `reenviar`: la propiedad
 *   está rechazada y guardar la reenvía (manda el `PUT` aunque no haya cambios).
 * @returns PropiedadLocadorDetalle (la propiedad como quedó: `en_revision` si volvió a revisión), o
 *   `null` si no había nada para mandar (no se llamó al back).
 * @throws {ServiceError} `not_found` con {@link MI_PROPIEDAD_NO_ENCONTRADA_MESSAGE}
 *   si no es suya o ya no existe; `conflict` con
 *   {@link PROPIEDAD_ALQUILADA_NO_EDITABLE_MESSAGE} si está alquilada, o con el texto del back y
 *   `apiCode` `PROPIEDAD_EN_REVISION`; `forbidden` con `apiCode` `IDENTIDAD_NO_VERIFICADA`;
 *   `validation` con el texto del back (con `apiCode` `TITULARIDAD_REQUERIDA` si falta la
 *   titularidad), si una foto nueva no es válida o si la titularidad no cumple; `server` si las fotos
 *   o los documentos no se pueden subir. Ver `propiedad.adapter.ts#errorDeActualizarPropiedad`.
 *
 * NOTA: se compara contra la precarga y no contra la base (decisión del PO):
 * así solo viaja lo que la persona cambió, y un cambio hecho en otra pestaña
 * en un campo que acá no se tocó no se pisa.
 * TODO(backend): las fotos que se sacan quedan en el bucket público
 * (`fotos-propiedades`); falta definir quién las borra (HANDOFF §10).
 * TODO(backend): los documentos de titularidad subidos que no se usan (el `PUT` falló por otro dato y
 *   no se reintentó) quedan en el bucket privado; el front no los puede borrar (como en el alta).
 * NOTA: el precio editado (`precio_publicado`) también actualiza la oferta
 * (`contrato.monto_alquiler`), que es lo que muestran `/buscar` y el detalle
 * público: `20261104000001_us03_modificar_oferta.sql` está aplicada (verificado
 * en la base el 08/12; antes S4-22).
 */
export async function actualizarPropiedad(
  propiedadId: string,
  guardada: PropiedadNueva,
  editada: PropiedadNueva,
  opciones: { titularidad?: readonly File[]; reenviar?: boolean } = {},
): Promise<PropiedadLocadorDetalle | null> {
  const titularidad = opciones.titularidad ?? []
  const reenviar = opciones.reenviar ?? false
  // Solo si la descripción cambió: si no, no viaja en el PUT.
  if (editada.description !== guardada.description) validarDescripcion(editada)
  if (titularidad.length > 0) validarTitularidad(titularidad)
  const hayCambios = hayCambiosEnElInmueble(guardada, editada)

  if (USE_MOCKS) {
    await delay(800)
    // Mismo orden que la rama real: sin cambios (ni reenvío) no hay "llamada"; después, las reglas del back.
    if (!hayCambios && !reenviar && titularidad.length === 0) return null
    const propiedad = miPropiedadMock(propiedadId)
    if (propiedad.validacion?.estado === 'pendiente') throw new ServiceError('conflict', PROPIEDAD_EN_REVISION_EDITAR_MESSAGE, 'PROPIEDAD_EN_REVISION')
    // Una alquilada no se edita (el 409 del back), tenga o no contrato (PROP-14).
    if (estaAlquiladaMock(propiedad)) throw new ServiceError('conflict', PROPIEDAD_ALQUILADA_NO_EDITABLE_MESSAGE)
    const reenvio = propiedad.validacion?.estado === 'rechazada'
    const vaARevision = reenvio || (hayCambios && cambiaLaDireccion(guardada, editada))
    if (titularidad.length > 0 && !vaARevision) throw new ServiceError('validation', TITULARIDAD_SIN_REVISION_MESSAGE)
    if (vaARevision) {
      exigirIdentidadMock(propiedad.ownerId, 'publicar una propiedad')
      if (!reenvio && titularidad.length === 0) throw new ServiceError('validation', TITULARIDAD_REQUERIDA_MESSAGE, 'TITULARIDAD_REQUERIDA')
    }
    const conCambios = hayCambios ? aplicarCambiosMock(propiedad, guardada, editada) : propiedad
    // Como la función SQL: sin aprobar queda pausada. Si estaba aprobada, al aprobarla recupera el
    // estado que tenía; si estaba rechazada, conserva el elegido en el alta.
    const actualizada: PropiedadMock = vaARevision
      ? {
          ...conCambios,
          status: 'pausada',
          validacion: {
            estado: 'pendiente',
            alAprobar: reenvio ? (propiedad.validacion?.alAprobar ?? null) : propiedad.status === 'publicada' ? 'publicada' : 'pausada',
            rechazo: null,
          },
        }
      : conCambios
    if (!saveMockRecord('propiedades', actualizada)) throw new ServiceError('server', MOCK_STORAGE_FULL_MESSAGE)
    if (vaARevision && !reabrirVerificacionPropiedadMock(propiedad.ownerId, propiedad.id, formatExactAddress(actualizada.street, actualizada.streetNumber), titularidad)) {
      throw new ServiceError('server', MOCK_STORAGE_FULL_MESSAGE)
    }
    return propiedadMockToDetalleLocador(actualizada)
  }

  if (!hayCambios && !reenviar && titularidad.length === 0) return null
  const subidas = fotosCambiaron(guardada, editada) ? await subirFotosNuevas(editada) : []
  try {
    const documentos = titularidad.length > 0 ? await subirTitularidad(titularidad) : []
    const body: UpdateInmueblePayload = {
      ...cambiosToUpdateInmueble(guardada, editada, subidas),
      ...(documentos.length > 0 ? { documentos_titularidad: documentos } : {}),
    }
    await apiRequest<unknown>(`/inmuebles/${encodeURIComponent(propiedadId)}`, { method: 'PUT', body })
  } catch (error) {
    // Como en el alta: si no se guardó, las fotos recién subidas sobran.
    await borrarFotosSubidas(subidas.map((foto) => foto.path))
    // Un 400 sobre un documento: el back lo borró; se vuelven a subir todos al reintentar.
    if (error instanceof ServiceError && error.code === 'validation' && error.apiCode !== 'TITULARIDAD_REQUERIDA' && /titularidad/i.test(error.message)) {
      titularidad.forEach((file) => titularidadSubida.delete(file))
    }
    throw errorDeActualizarPropiedad(error)
  }
  // NOTA: el PUT devuelve solo la fila de `inmueble`; la vista completa (con las
  // fotos nuevas ya como URL, peso y formato, y el estado a mostrar) se vuelve a pedir.
  return getMiPropiedad(propiedadId)
}

/**
 * Motivo con el que el back rechaza las solicitudes al dar de baja la
 * propiedad (`mensaje_rechazo` de `eliminar_inmueble_logico`). El mock usa el mismo.
 */
const MOTIVO_RECHAZO_POR_BAJA = 'La propiedad fue dada de baja.'

/** Rama mock: `true` si la propiedad tiene un contrato enviado a firmar (del elenco o hecho en RentAR). */
function tieneContratoPendienteDeFirmaMock(propiedad: PropiedadMock): boolean {
  if (propiedad.rental?.contractStatus === 'pendiente_firma') return true
  return readContratosMock().some((contrato) => contrato.propertyId === propiedad.id && contrato.status === 'pendiente_firma')
}

/** Rama mock: las solicitudes de la propiedad que se rechazan al darla de baja (`seRechazaAlEliminar`). */
function solicitudesQueSeRechazanMock(propertyId: string): SolicitudMock[] {
  const contratos = readContratosMock()
  return readMockCollection<SolicitudMock>('solicitudes', solicitudesElenco).filter((item) => {
    if (item.propertyId !== propertyId) return false
    const contrato = contratos.find((candidato) => candidato.solicitudId === item.id)
    return seRechazaAlEliminar(item.status, contrato?.status ?? null)
  })
}

/**
 * Rama mock de US-04: las solicitudes que el back rechaza al dar de baja la
 * propiedad pasan a `rechazada`, con el mismo motivo (SOL-03). Devuelve cuántas.
 * NOTA: se escribe sobre la colección de solicitudes acá, y no con
 * `solicitudes.service`, para no armar un import circular entre services.
 */
function rechazarSolicitudesDePropiedadMock(propertyId: string): number {
  const rechazadas = solicitudesQueSeRechazanMock(propertyId)
  const respondedAt = ahoraMock()
  rechazadas.forEach((item) =>
    saveMockRecord('solicitudes', { ...item, status: 'rechazada', rejectionMessage: MOTIVO_RECHAZO_POR_BAJA, respondedAt }),
  )
  return rechazadas.length
}

/**
 * Lo que el modal de eliminar necesita saber antes de confirmar (US-04).
 * Vive acá y no en `shared-types`: es un dato de esta pantalla, no del back.
 */
export interface PrevisionBaja {
  /** Cuántas solicitudes se van a rechazar (SOL-03). */
  solicitudesQueSeRechazan: number
  /** `true` si hay un contrato pendiente de firma: el back no deja dar de baja (PROP-08). */
  contratoPendienteDeFirma: boolean
}

/**
 * US-04 Eliminar mis propiedades — qué pasa si el locador da de baja la
 * propiedad: cuántas solicitudes se rechazan y si un contrato pendiente de
 * firma lo impide. El modal lo pide al abrirse.
 * @backend GET /api/v1/solicitudes/recibidas?inmueble=:id   (existe · rol locador) → SolicitudResponse[]
 *          GET /api/v1/inmuebles/:id/contratos               (existe · rol locador) → ContratosInmuebleResponse
 *          Con los dos se aplica la regla de la baja (`seRechazaAlEliminar`):
 *          el contrato de cada aceptada se busca por `id_solicitud`.
 * @returns PrevisionBaja
 * @throws {ServiceError} el error de cualquiera de los dos pedidos, sin traducir:
 *   si falla, el modal no avisa nada y deja confirmar (el back igual decide).
 *
 * NOTA: la regla es la de `eliminar_inmueble_logico` (migración
 * `20261207000000_us04_baja_rechaza_solicitudes.sql`): las pendientes y las
 * aceptadas sin contrato vigente ni finalizado pasan a **rechazada** con el
 * motivo "La propiedad fue dada de baja." y un aviso en las notificaciones de
 * cada postulante. No hay mail (ninguna US lo pide hoy).
 */
export async function prepararBajaDePropiedad(propiedadId: string): Promise<PrevisionBaja> {
  if (USE_MOCKS) {
    await delay()
    const propiedad = miPropiedadMock(propiedadId)
    return {
      solicitudesQueSeRechazan: solicitudesQueSeRechazanMock(propiedadId).length,
      contratoPendienteDeFirma: tieneContratoPendienteDeFirmaMock(propiedad),
    }
  }
  const [solicitudes, contratos] = await Promise.all([
    apiRequest<SolicitudResponse[]>('/solicitudes/recibidas', { query: { inmueble: propiedadId } }),
    apiRequest<ContratosInmuebleResponse>(`/inmuebles/${encodeURIComponent(propiedadId)}/contratos`),
  ])
  const seRechazan = solicitudes.filter((item) => {
    if (item.estado !== 'pendiente' && item.estado !== 'aceptada') return false
    // Una aceptada se conserva si alguno de sus contratos está vigente o finalizado.
    const deLaSolicitud = contratos.contratos.filter((contrato) => contrato.id_solicitud === item.id)
    const firmado = deLaSolicitud.find((contrato) => contrato.estado === 'vigente' || contrato.estado === 'finalizado')
    return seRechazaAlEliminar(item.estado, firmado?.estado ?? deLaSolicitud[0]?.estado ?? null)
  })
  return {
    solicitudesQueSeRechazan: seRechazan.length,
    contratoPendienteDeFirma: contratos.contratos.some((contrato) => contrato.estado === 'pendiente_firma'),
  }
}

// ─── Pausar y reanudar la publicación (PROP-01) ─────────────────────────

/**
 * Pausar o reanudar la publicación (sin US en Sprint 0, mapa US-40; PROP-01) —
 * alterna `publicada` y `pausada`. No toca los datos del inmueble ni la oferta.
 * @backend PATCH /api/v1/inmuebles/:id/publicacion   (existe desde `a4a973e` · token + rol locador)
 *          Body `{ activa: boolean }`. La función SQL `cambiar_estado_publicacion` (migración
 *          aplicada) bloquea la fila y solo cambia `estado_alquiler`. 200 sin `data`.
 * @param activa `true` reanuda (`publicado`); `false` pausa (`pausado`). Repetir el
 *   estado que ya tiene no hace nada.
 * @throws {ServiceError} `not_found` si no es suya o ya no existe; `conflict` con `apiCode`
 *   `PROPIEDAD_EN_REVISION` o `PROPIEDAD_RECHAZADA` si todavía no la aprobó un administrador (US-01,
 *   desde el 22/12); `conflict` si está alquilada o en un estado que no se puede publicar (ver
 *   `propiedad.adapter.ts#errorDeCambiarPublicacion`); `unauthorized`, `network` o `server`.
 *
 * NOTA: al pausar, las solicitudes pendientes **siguen pendientes** (y en real se
 * pueden aceptar igual, SOL-08: decisión del PO) y a cada postulante le llega el
 * aviso `propiedad_pausada` (trigger de la base; el mock no genera avisos). Al
 * reanudar no hay aviso; el back reinicia `publicado_en` y lo cuenta como otra
 * publicación en el reporte de uso (US-29).
 */
export async function cambiarEstadoPublicacion(propiedadId: string, activa: boolean): Promise<void> {
  if (USE_MOCKS) {
    await delay(600)
    // Mismas reglas y mismo orden que `cambiar_estado_publicacion`.
    const propiedad = miPropiedadMock(propiedadId)
    // US-01 (desde el 22/12): sin aprobar no se publica ni se pausa (mismos códigos y textos que el back).
    if (propiedad.validacion?.estado === 'pendiente') throw new ServiceError('conflict', PROPIEDAD_EN_REVISION_PUBLICAR_MESSAGE, 'PROPIEDAD_EN_REVISION')
    if (propiedad.validacion?.estado === 'rechazada') throw new ServiceError('conflict', PROPIEDAD_RECHAZADA_PUBLICAR_MESSAGE, 'PROPIEDAD_RECHAZADA')
    if (estaAlquiladaMock(propiedad)) throw new ServiceError('conflict', PUBLICACION_ALQUILADA_MESSAGE)
    if (propiedad.status !== 'publicada' && propiedad.status !== 'pausada') throw new ServiceError('conflict', PUBLICACION_ERROR_MESSAGE)
    const estado = activa ? 'publicada' : 'pausada'
    if (propiedad.status === estado) return
    // Como el back con `publicado_en`: reanudar cuenta como publicar de nuevo.
    const actualizada: PropiedadMock = { ...propiedad, status: estado, ...(activa ? { publishedAt: hoy().format('YYYY-MM-DD') } : {}) }
    if (!saveMockRecord('propiedades', actualizada)) throw new ServiceError('server', MOCK_STORAGE_FULL_MESSAGE)
    return
  }
  try {
    await apiRequest<unknown>(`/inmuebles/${encodeURIComponent(propiedadId)}/publicacion`, { method: 'PATCH', body: { activa } })
  } catch (error) {
    throw errorDeCambiarPublicacion(error)
  }
}

/**
 * Cuántas solicitudes pendientes tiene la propiedad: el modal de pausar lo
 * avisa ("siguen pendientes y a cada postulante le llega un aviso").
 * @backend GET /api/v1/solicitudes/recibidas?inmueble=:id&estado=pendiente   (existe · rol locador)
 * @returns la cantidad (0 si no hay)
 * @throws {ServiceError} el error del pedido, sin traducir: si falla, el modal no
 *   dice el número y deja confirmar igual.
 */
export async function contarPendientesDePropiedad(propiedadId: string): Promise<number> {
  if (USE_MOCKS) {
    await delay()
    miPropiedadMock(propiedadId)
    return readMockCollection<SolicitudMock>('solicitudes', solicitudesElenco).filter((item) => item.propertyId === propiedadId && item.status === 'pendiente').length
  }
  const solicitudes = await apiRequest<SolicitudResponse[]>('/solicitudes/recibidas', { query: { inmueble: propiedadId, estado: 'pendiente' } })
  return solicitudes.length
}

/**
 * US-04 Eliminar mis propiedades — elimina una propiedad del locador en
 * sesión. Borrado LÓGICO (decisión del PO): deja de verse en Mis
 * propiedades, en `/buscar` y en su detalle, pero se conservan contratos y
 * reclamos anteriores.
 * @backend DELETE /api/v1/inmuebles/:id   (existe · `develop` b7ebf48, 09/10 · token + rol
 *          locador; el dueño se valida en la función SQL `eliminar_inmueble_logico`)
 *          Baja LÓGICA: `inmueble.activo = false` y sus contratos `estado = 3`,
 *          `activo = false`. Desde el 07/12 (de99bd8) también **rechaza** las
 *          solicitudes pendientes y las aceptadas sin contrato firmado, con un
 *          aviso a cada postulante. 200 sin `data`; 403 si no es suya; 404 si no
 *          existe o ya estaba dada de baja; 409 si está `alquilado` o
 *          `publicado/alquilado`, o si tiene un contrato pendiente de firma; 409
 *          `PROPIEDAD_EN_REVISION` si está en revisión (desde el 22/12, migración
 *          `20261222000002_us04_no_eliminar_en_revision.sql`).
 * @returns void
 * @throws {ServiceError} `not_found` con {@link MI_PROPIEDAD_NO_ENCONTRADA_MESSAGE}
 *   si no es suya o ya no existe; `conflict` con
 *   {@link PROPIEDAD_CON_CONTRATO_MESSAGE} si está alquilada o
 *   {@link PROPIEDAD_CON_CONTRATO_PENDIENTE_FIRMA_MESSAGE} si tiene un contrato
 *   pendiente de firma (ver `propiedad.adapter.ts#errorDeEliminarPropiedad`); `unauthorized`,
 *   `validation`, `network` o `server` sin cambios.
 *
 * NOTA: en modo mock se aplica la misma regla que el back: se rechazan las
 * solicitudes de `seRechazaAlEliminar`, con el mismo motivo (SOL-03).
 * TODO(backend): el 409 sale de `estado_alquiler`, no del contrato vigente
 * (`contrato.estado = 2`): una publicada o pausada con un contrato vigente se
 * eliminaría y su contrato quedaría finalizado (HANDOFF §10).
 * TODO(backend): las fotos quedan en el bucket público (`fotos-propiedades`)
 * y sus URLs siguen abriendo; decidir si se borran o se mueven.
 */
export async function eliminarPropiedad(propiedadId: string): Promise<void> {
  if (USE_MOCKS) {
    await delay(800)
    const propiedad = miPropiedadMock(propiedadId)
    // US-04 (22/12): una propiedad en revisión no se elimina (mismo código y texto que el back).
    if (propiedad.validacion?.estado === 'pendiente') throw new ServiceError('conflict', PROPIEDAD_EN_REVISION_ELIMINAR_MESSAGE, 'PROPIEDAD_EN_REVISION')
    // Como el back: por el estado, no por el contrato (PROP-14).
    if (estaAlquiladaMock(propiedad)) throw new ServiceError('conflict', PROPIEDAD_CON_CONTRATO_MESSAGE)
    if (tieneContratoPendienteDeFirmaMock(propiedad)) throw new ServiceError('conflict', PROPIEDAD_CON_CONTRATO_PENDIENTE_FIRMA_MESSAGE)
    if (!saveMockRecord('propiedades', { ...propiedad, deletedAt: ahoraMock() })) throw new ServiceError('server', MOCK_STORAGE_FULL_MESSAGE)
    rechazarSolicitudesDePropiedadMock(propiedadId)
    return
  }
  try {
    await apiRequest<void>(`/inmuebles/${encodeURIComponent(propiedadId)}`, { method: 'DELETE' })
  } catch (error) {
    throw errorDeEliminarPropiedad(error)
  }
}
