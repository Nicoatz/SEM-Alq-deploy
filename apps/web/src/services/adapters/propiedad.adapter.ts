/**
 * propiedad.adapter.ts — traduce los inmuebles del back a los tipos de vista
 * de propiedad, y el alta del front al cuerpo que espera el back.
 *
 * Qué es: la frontera entre `Inmueble` / `MisAlquileresItem` /
 * `CreateInmuebleCompletoPayload` (modelos del back, `@rentar/shared-types`)
 * y `PropiedadResumen` / `PropiedadLocador` / `PropiedadNueva` (tipos de
 * vista). Cada función comenta, campo por campo, lo que el back todavía no
 * devuelve o guarda distinto.
 * Cubre: US-34 (`PropiedadResumen`), US-41 (`PropiedadDetalle`), US-02
 * (`PropiedadLocador`), US-01 (`PropiedadNueva` → cuerpo de `POST /inmuebles`)
 * y US-03/US-04 (`PropiedadLocadorDetalle`, por ahora con el puente desde
 * `/mis-alquileres`; la edición → cuerpo PARCIAL de `PUT /inmuebles/:id`, y
 * los errores de ese `PUT` y de `DELETE /inmuebles/:id`).
 * Quién lo usa: la rama real de `services/propiedades.service.ts`.
 */
import type {
  AdjustmentIndex,
  BusquedaFiltros,
  CharacteristicKey,
  CreateFotoPayload,
  CreateInmuebleCompletoPayload,
  EstadoAlquiler,
  GarantiaOfrecida,
  MedioPagoPreferido,
  OrdenBusqueda,
  Paginado,
  PropertyStatus,
  PropertyType,
  PropiedadLocador,
  PropiedadDetalle,
  PropiedadNueva,
  PropiedadResumen,
  PropiedadLocadorDetalle,
  RevisionPropiedad,
  FotoNueva,
  MedioPagoConRecargo,
} from '@rentar/shared-types'
import { GARANTIA_ID, garantiaDeCodigo, garantiaDeId } from '@/lib/catalogs/garantias'
import { neighborhoods } from '@/lib/catalogs/neighborhoods'
import { PLACEHOLDER_PHOTO_SRC } from '@/lib/imagenes/fotoConRespaldo'
import type {
  DisponiblesQuery,
  InmuebleDetalleResponse,
  InmuebleDisponibleResponse,
  InmueblesDisponiblesResponse,
  EstadoPublicacionDto,
  MisAlquileresDetalleResponse,
  MisAlquileresItemConRevision,
  TipoGarantiaDto,
  UpdateInmueblePayload,
} from '../shared/backend-dtos'
import { ServiceError } from '../shared/errors'
import { formatExactAddress, formatFloorUnit, separarPisoDepto } from './direccion'
import { tituloDePublicacion } from './titulo'
import { mensajeIdentidadRequerida } from './verificacion.adapter'

/**
 * Foto que se muestra cuando el inmueble no tiene fotos (o el endpoint no
 * las devuelve). Vive en
 * `lib/imagenes/fotoConRespaldo.ts`, que también la usa cuando una foto no carga.
 */
export { PLACEHOLDER_PHOTO_SRC }

// ─── Catálogos: id del back ↔ clave del front ───────────────────────────

/** `tipo_inmueble.id` → `PropertyType`. Mismos ids que la tabla `tipo_inmueble`. */
const PROPERTY_TYPE_BY_TIPO_ID: Record<number, PropertyType> = {
  1: 'departamento',
  2: 'casa',
  3: 'ph',
  4: 'monoambiente',
}

/** Traduce `inmueble.tipo` al `PropertyType` del front. Un id desconocido se muestra como departamento. */
export function propertyTypeFromTipoId(tipoId: number): PropertyType {
  return PROPERTY_TYPE_BY_TIPO_ID[tipoId] ?? 'departamento'
}

/** `PropertyType` → `tipo_inmueble.id` (para el alta, US-01). */
export function tipoIdFromPropertyType(type: PropertyType): number {
  const entry = Object.entries(PROPERTY_TYPE_BY_TIPO_ID).find(([, value]) => value === type)
  return Number(entry?.[0] ?? 1)
}

/**
 * `tags_inmueble.id` → `CharacteristicKey`. Mismos ids que la tabla.
 * NOTA: el id 4 del back, "Balcón con vista abierta", se muestra como `balcon`.
 */
const CHARACTERISTIC_BY_TAG_ID: Record<number, CharacteristicKey> = {
  1: 'mascotas',
  2: 'cochera',
  3: 'amoblado',
  4: 'balcon',
  // BUG-10 (SCRUM-250): sumado en la base real el 09/12.
  // TODO(db): no está en ninguna migración ni en `seed.sql`; una base nueva no lo tendría.
  5: 'gas',
}

/**
 * `CharacteristicKey` → `tags_inmueble.id`.
 * NOTA: hoy las 4 claves tienen id; el `null` queda por si el front suma una
 * clave antes que la base.
 */
export function tagIdFromCharacteristic(key: CharacteristicKey): number | null {
  const entry = Object.entries(CHARACTERISTIC_BY_TAG_ID).find(([, value]) => value === key)
  return entry ? Number(entry[0]) : null
}

/**
 * Descripción de un tag (`tags_inmueble.descripcion`, como la devuelven
 * `/mis-alquileres` y `/inmuebles/disponibles`) → `CharacteristicKey`. `null` si no
 * tiene equivalente.
 * NOTA: se compara por el comienzo del texto, sin tildes ni mayúsculas, para
 * no romperse si backend retoca la descripción ("Balcón con vista abierta").
 */
export function characteristicFromTagDescripcion(descripcion: string): CharacteristicKey | null {
  const texto = sinTildes(descripcion)
  if (texto.includes('mascota')) return 'mascotas'
  if (texto.includes('cochera')) return 'cochera'
  if (texto.startsWith('amoblado') || texto.startsWith('amueblado')) return 'amoblado'
  if (texto.startsWith('balcon')) return 'balcon'
  if (texto.startsWith('gas')) return 'gas'
  return null
}

/**
 * `MisAlquileresItem.tipo_inmueble` (la descripción del tipo, ej. "Departamento") → `PropertyType`. Una
 * descripción desconocida se muestra como departamento.
 */
function propertyTypeFromDescripcion(descripcion: string): PropertyType {
  const texto = sinTildes(descripcion)
  if (texto.startsWith('casa')) return 'casa'
  if (texto.startsWith('ph')) return 'ph'
  if (texto.startsWith('mono')) return 'monoambiente'
  return 'departamento'
}

/**
 * `tipo_indice.id` ↔ `AdjustmentIndex`. Mismos ids que la tabla.
 * NOTA: el back además tiene CAC (id 3, Cámara Argentina de la
 * Construcción), que el front no ofrece: US-01 habla solo de ICL e IPC. Un
 * contrato con CAC se muestra sin índice.
 */
const INDICE_ID: Record<AdjustmentIndex, number> = { ICL: 1, IPC: 2 }

/** `tipo_indice.id` → `AdjustmentIndex`; `null` para CAC o un id desconocido. */
function adjustmentIndexFromId(id: number): AdjustmentIndex | null {
  const entry = Object.entries(INDICE_ID).find(([, value]) => value === id)
  return entry ? (entry[0] as AdjustmentIndex) : null
}

/**
 * Descripción del índice (`MisAlquileresItem.contrato.indice_aumento`, ej.
 * "ICL (Índice de Contratos de Locación)") → `AdjustmentIndex`; `null` para
 * CAC o un índice desconocido.
 */
function adjustmentIndexFromDescripcion(descripcion: string | null | undefined): AdjustmentIndex | null {
  const texto = descripcion?.trim().toUpperCase() ?? ''
  if (texto.startsWith('ICL')) return 'ICL'
  if (texto.startsWith('IPC')) return 'IPC'
  return null
}

/**
 * Medio de pago del front → `medio_pago.id` del back.
 *
 * NOTA: los catálogos no coinciden:
 * - Front: transferencia y efectivo.
 * - Back: Transferencia bancaria (1), Efectivo (2), Mercado Pago (3) y
 *   Débito automático (4).
 * "Mercado Pago" y "Débito automático" no se ofrecen en el front: las dos
 * opciones de MercadoPago se sacaron el 09/12 (pedido del PO, la pasarela no
 * está integrada). Si una propiedad vieja del back trae el id 3 o el 4,
 * {@link medioPagoFromId} lo descarta, y al editarla ya no se vuelve a mandar.
 * NOTA: no hay recargo por medio de pago (SCRUM-259, 09/12, decisión del PO):
 * `surchargePct` del tipo de `shared-types` va siempre en 0.
 */
const MEDIO_PAGO_ID: Record<MedioPagoPreferido, number> = {
  transferencia: 1,
  efectivo: 2,
}

/** Saca tildes y pasa a minúsculas, para comparar textos del back. */
function sinTildes(texto: string): string {
  return texto.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
}

/** "Nueva Córdoba" → "nueva-cordoba". */
function slugDe(nombre: string): string {
  return sinTildes(nombre)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/**
 * Barrio del back (texto libre, `inmueble.barrio`) → slug y nombre del front.
 * Si está en el catálogo del piloto (`lib/catalogs/neighborhoods.ts`), se
 * usa ese; si no (ej. "Alberdi"), se arma el slug a partir del nombre.
 * TODO(db): acordar un catálogo de barrios (id + nombre) en vez de texto libre.
 * Lo usa también `solicitud.adapter.ts` (barrio de la propiedad solicitada).
 */
export function barrioDe(barrio: string | null | undefined): { slug: string; name: string } {
  const nombre = barrio?.trim() ?? ''
  if (!nombre) return { slug: '', name: '' }
  const slug = slugDe(nombre)
  const delCatalogo = neighborhoods.find((item) => item.slug === slug)
  return delCatalogo ? { slug: delCatalogo.slug, name: delCatalogo.name } : { slug, name: nombre }
}

/**
 * NOTA: el back guarda la capital como "Córdoba" (`inmueble.ciudad`) y el
 * front usa "Córdoba Capital" (el nombre del diseño y del filtro
 * preseleccionado). Sin esto, la búsqueda contra el back real saldría vacía.
 * TODO(db): acordar un catálogo de ciudades (id + nombre) en vez de texto libre.
 */
function normalizarCiudad(ciudad: string): string {
  return sinTildes(ciudad) === 'cordoba' ? 'Córdoba Capital' : ciudad
}

/** Inversa de {@link normalizarCiudad}, para el alta. */
function ciudadParaBack(ciudad: string): string {
  return ciudad === 'Córdoba Capital' ? 'Córdoba' : ciudad
}

/**
 * Numéricos del back: la API los devuelve como número, pero una columna
 * `numeric` de Postgres puede llegar como texto ("360000.00") según cómo se
 * lea. Se normaliza acá para no mostrar `NaN`.
 */
function aNumero(valor: number | string | null | undefined): number {
  const numero = typeof valor === 'string' ? Number(valor) : valor
  return typeof numero === 'number' && Number.isFinite(numero) ? numero : 0
}

// ─── Estados ────────────────────────────────────────────────────────────

/**
 * `estado_alquiler` (+ `fecha_disponible`) → `PropertyStatus`.
 * Una alquilada CON fecha de disponibilidad es `alquilada_publicada`: se
 * vuelve a ofrecer para el próximo inquilino (US-02, US-34).
 * `publicado/alquilado` (nombre acordado con el back el 29/09) también es
 * `alquilada_publicada`; `alquilado` con fecha se sigue leyendo igual, por las
 * que se guardaron antes de ese acuerdo.
 * NOTA: `pausado` lo acepta la validación del back y se mapea por si aparece.
 */
function statusDeInmueble(estado: EstadoAlquiler, fechaDisponible: string | null | undefined): PropertyStatus {
  if (estado === 'publicado/alquilado') return 'alquilada_publicada'
  if (estado === 'alquilado') return fechaDisponible ? 'alquilada_publicada' : 'alquilada'
  if (estado === 'pausado') return 'pausada'
  return 'publicada'
}

/**
 * `estado_publicacion` de `GET /mis-alquileres` (US-02, desde el 22/12) → `PropertyStatus`.
 * Una propiedad sin aprobar sigue `pausado` en `estado_alquiler`: el estado a mostrar es
 * `en_revision` o `rechazada`. El resto se lee igual que {@link statusDeInmueble}.
 * NOTA: sin `estado_publicacion` (la base sin la migración de US-02) se vuelve a leer
 * `estado_alquiler`, como antes.
 */
function statusDePublicacion(
  publicacion: EstadoPublicacionDto | undefined,
  estado: EstadoAlquiler,
  fechaDisponible: string | null | undefined,
): PropertyStatus {
  if (publicacion === 'en_revision' || publicacion === 'rechazada') return publicacion
  return statusDeInmueble(publicacion ?? estado, fechaDisponible)
}

/**
 * La revisión del administrador (US-02 con US-48): `estado_al_aprobar` y `rechazo`, solo si la
 * propiedad está en revisión o rechazada. Una aprobada → `null`.
 */
function revisionDe(
  status: PropertyStatus,
  alAprobar: 'publicado' | 'pausado' | null | undefined,
  rechazo: { motivo: string | null; fecha: string | null } | null | undefined,
): RevisionPropiedad | null {
  if (status !== 'en_revision' && status !== 'rechazada') return null
  return {
    alAprobar: alAprobar === 'publicado' ? 'publicada' : alAprobar === 'pausado' ? 'pausada' : null,
    rechazo: status === 'rechazada' ? { motivo: rechazo?.motivo?.trim() || null, fecha: rechazo?.fecha ?? null } : null,
  }
}

/** Estado del alta (US-01) → `estado_alquiler` del back (sin contar la fecha: ver {@link estadoAlquilerDeAlta}). */
const ESTADO_ALQUILER_DE_ALTA: Record<PropiedadNueva['status'], EstadoAlquiler> = {
  publicada: 'publicado',
  pausada: 'pausado',
  alquilada: 'alquilado',
}

/**
 * `estado_alquiler` que manda el alta. Una alquilada CON fecha de
 * disponibilidad va como `publicado/alquilado`: así la devuelve
 * `/disponibles` (que busca `publicado` y `publicado/alquilado`) y aparece en
 * `/buscar` con "Disponible desde" (US-34). Sin fecha, `alquilado`: no se ofrece.
 * NOTA: nombre acordado con el back el 29/09 (`develop` 2264372). Antes el
 * alta mandaba `alquilado` + fecha y esas no aparecían en la búsqueda.
 */
function estadoAlquilerDeAlta(nueva: Pick<PropiedadNueva, 'status' | 'availableFrom'>): EstadoAlquiler {
  return nueva.status === 'alquilada' && nueva.availableFrom ? 'publicado/alquilado' : ESTADO_ALQUILER_DE_ALTA[nueva.status]
}

// ─── Títulos ────────────────────────────────────────────────────────────

/** Nombre del tipo para armar el título ("Departamento de 2 ambientes"). */
const TYPE_TITLE: Record<PropertyType, string> = {
  departamento: 'Departamento',
  casa: 'Casa',
  ph: 'PH',
  monoambiente: 'Monoambiente',
}

/**
 * Título de la publicación armado con el tipo y los ambientes (Alta · 01:
 * "Con esto armamos el título de la publicación"): "Departamento de 2
 * ambientes", "Monoambiente", "Casa de 3 ambientes".
 * NOTA: el back no guarda un título; se arma igual en el alta y al leer.
 */
export function tituloDePropiedadNueva(nueva: Pick<PropiedadNueva, 'type' | 'rooms'>): string {
  if (nueva.type === 'monoambiente') return TYPE_TITLE.monoambiente
  return `${TYPE_TITLE[nueva.type]} de ${nueva.rooms} ${nueva.rooms === 1 ? 'ambiente' : 'ambientes'}`
}

// ─── Disponibles → PropiedadResumen (US-34) ─────────────────────────────

/**
 * Item de `GET /inmuebles/disponibles` → `PropiedadResumen` (tarjeta de la
 * landing y de `/buscar`, US-34).
 *
 * Campo por campo, lo que el back todavía no devuelve (brechas en
 * `docs/HANDOFF-BACKEND.md`):
 * - `title`: el back no tiene título; se arma con tipo + dormitorios + barrio
 *   (`titulo.ts#tituloDePublicacion`), igual que en el detalle pero sin el
 *   barrio (`conBarrio: false`): la tarjeta ya muestra "barrio · título".
 *   Nunca la dirección.
 * - `address`: calle y altura ("Rondeau 480"), sin piso (ver la NOTA de direccion.ts).
 * - `priceMonthly`, `expenses` y `adjustmentIndex`: del contrato del inmueble
 *   (`precio`, `expensas`, `indice_ajuste`). CAC → `null` (el front no lo ofrece).
 * - `expenses`: `null` (sin contrato) → `null`, y la tarjeta no muestra nada;
 *   `0` → `0`, que la tarjeta muestra como "Sin expensas"; negativo (el `-1`
 *   que mandaba el back sin contrato) → `null`. Nunca "$0".
 *   NOTA: desde el 29/09 (`develop` ce677a4) el listado vuelve a pedir contrato
 *   (`contrato!inner`), así que un `0` es "sin expensas" de verdad, y el back
 *   manda `null` sin contrato (8f9bf8c).
 * - `characteristics`: de los ids de `tags` (un tag sin equivalente se descarta).
 * - `imageSrc` / `photoSrcs`: solo la `foto_principal`; si no tiene fotos,
 *   {@link PLACEHOLDER_PHOTO_SRC}.
 * - `publishedAt`: `''`. TODO(backend): la base ya guarda `inmueble.publicado_en`
 *   (migración de US-29), pero `/disponibles` no la devuelve.
 * - `status`: el listado no devuelve `estado_alquiler`. Una con
 *   `fecha_disponible` se muestra como alquilada/publicada ("Disponible
 *   desde"). TODO(backend): sumar `estado_alquiler` al item.
 */
export function inmuebleDisponibleToPropiedadResumen(item: InmuebleDisponibleResponse): PropiedadResumen {
  const type = propertyTypeFromTipoId(item.tipo.id)
  const barrio = barrioDe(item.barrio)
  const characteristics = item.tags
    .map((tag) => CHARACTERISTIC_BY_TAG_ID[tag.id] ?? characteristicFromTagDescripcion(tag.descripcion))
    .filter((key): key is CharacteristicKey => Boolean(key))
  const foto = item.foto_principal ?? PLACEHOLDER_PHOTO_SRC

  return {
    id: String(item.id),
    title: tituloDePublicacion({ type, bedrooms: item.dormitorios, neighborhoodName: barrio.name }, { conBarrio: false }),
    address: formatExactAddress(item.direccion, item.numero),
    province: item.provincia,
    city: normalizarCiudad(item.ciudad),
    neighborhoodSlug: barrio.slug,
    neighborhoodName: barrio.name,
    type,
    priceMonthly: aNumero(item.precio),
    expenses: item.expensas === null || aNumero(item.expensas) < 0 ? null : aNumero(item.expensas),
    bedrooms: item.dormitorios,
    rooms: item.ambientes,
    areaM2: aNumero(item.m2_totales),
    adjustmentIndex: item.indice_ajuste ? adjustmentIndexFromId(item.indice_ajuste.id) : null,
    characteristics: [...new Set(characteristics)],
    description: item.descripcion ?? '',
    availableFrom: item.fecha_disponible ?? null,
    imageSrc: foto,
    photoSrcs: [foto],
    publishedAt: '',
    status: item.fecha_disponible ? 'alquilada_publicada' : 'publicada',
  }
}

/** Una página de `/inmuebles/disponibles` → `Paginado<PropiedadResumen>` de `/buscar`. */
export function disponiblesToPaginado(respuesta: InmueblesDisponiblesResponse): Paginado<PropiedadResumen> {
  return {
    items: respuesta.items.map(inmuebleDisponibleToPropiedadResumen),
    page: respuesta.page,
    pageSize: respuesta.limit,
    total: respuesta.total,
  }
}

// ─── Filtros de /buscar → query de /inmuebles/disponibles (US-34) ───────

/**
 * Tope de cualquier número que recibe el back (52d9b93): con más, responde 400.
 * Los campos de precio y superficie de `/buscar` son de `@rentar/ui` y no lo
 * limitan, así que el valor se recorta al armar el pedido. Recortar no cambia
 * el resultado: ninguna propiedad pasa de ese precio ni de esa superficie.
 */
export const TOPE_NUMERO_BACK = 999_999_999

/** Número de un filtro → texto del param, dentro del tope del back. */
function numeroParaBack(valor: number): string {
  return String(Math.min(Math.max(0, valor), TOPE_NUMERO_BACK))
}

/** Orden del front → `orden` y `direccion` del back. `predeterminado` no manda nada (id descendente). */
const ORDEN_PARA_BACK: Record<OrdenBusqueda, Pick<DisponiblesQuery, 'orden' | 'direccion'>> = {
  predeterminado: {},
  precio_asc: { orden: 'precio', direccion: 'asc' },
  precio_desc: { orden: 'precio', direccion: 'desc' },
  dormitorios_asc: { orden: 'dormitorios', direccion: 'asc' },
  dormitorios_desc: { orden: 'dormitorios', direccion: 'desc' },
  m2_asc: { orden: 'm2', direccion: 'asc' },
  m2_desc: { orden: 'm2', direccion: 'desc' },
  recientes: { orden: 'recientes' },
}

/**
 * Traduce los filtros, el orden y la página de `/buscar` a los query params
 * de `GET /inmuebles/disponibles`. Es el ÚNICO lugar donde se mapean los
 * nombres de la URL del front (`lib/search/busquedaParams.ts`) a los del back.
 * Desde c80e716 y ae7de03 (08/12) el back resuelve la búsqueda completa de
 * US-34, con las mismas reglas que el modo mock (`lib/search/busqueda.ts`).
 *
 * | Front (`BusquedaFiltros` / orden) | Back                                                  |
 * |-----------------------------------|-------------------------------------------------------|
 * | `province` / `city`               | `provincia` / `ciudad` ("Córdoba Capital" → "Córdoba") |
 * | `neighborhoodSlugs`               | `barrio` (nombres, ver {@link nombresDeBarrio})       |
 * | `minPrice` / `maxPrice`           | `precioMin` / `precioMax`                             |
 * | `types`                           | `tipo` (ids)                                          |
 * | `bedrooms` / `rooms`              | `dormitorios` / `ambientes` (4 = "4 o más")           |
 * | `minAreaM2` / `maxAreaM2`         | `superficieMin` / `superficieMax`                     |
 * | `characteristics`                 | `tags` (ids; las que tengan todos)                    |
 * | `adjustmentIndex`                 | `indiceAjuste` (id)                                   |
 * | orden                             | `orden` + `direccion` (ver {@link ORDEN_PARA_BACK})   |
 *
 * @param nombres slug → nombre del barrio como lo guarda la base: el back
 *   compara el texto exacto y el front solo tiene el slug.
 * @returns la query, o `null` si la búsqueda no puede dar resultados en el
 *   back: una característica sin id en `tags_inmueble` o barrios sin
 *   ninguna publicación.
 */
export function consultaDeDisponibles(
  filtros: BusquedaFiltros,
  orden: OrdenBusqueda,
  pagina: number,
  pageSize: number,
  nombres: ReadonlyMap<string, string>,
): DisponiblesQuery | null {
  const query: DisponiblesQuery = { page: String(Math.max(1, pagina)), limit: String(pageSize), ...ORDEN_PARA_BACK[orden] }

  if (filtros.province) query.provincia = filtros.province
  if (filtros.city) query.ciudad = ciudadParaBack(filtros.city)

  if (filtros.neighborhoodSlugs.length > 0) {
    // NOTA: un barrio sin nombre conocido no tiene publicaciones (las opciones
    // salen de las disponibles): se saca. Si no queda ninguno, no hay resultados.
    const barrios = filtros.neighborhoodSlugs.map((slug) => nombres.get(slug)).filter((nombre): nombre is string => Boolean(nombre))
    if (barrios.length === 0) return null
    query.barrio = barrios.join(',')
  }

  if (filtros.minPrice !== null) query.precioMin = numeroParaBack(filtros.minPrice)
  if (filtros.maxPrice !== null) query.precioMax = numeroParaBack(filtros.maxPrice)
  if (filtros.types.length > 0) query.tipo = filtros.types.map(tipoIdFromPropertyType).join(',')
  if (filtros.bedrooms.length > 0) query.dormitorios = filtros.bedrooms.join(',')
  if (filtros.rooms.length > 0) query.ambientes = filtros.rooms.join(',')
  if (filtros.minAreaM2 !== null) query.superficieMin = numeroParaBack(filtros.minAreaM2)
  if (filtros.maxAreaM2 !== null) query.superficieMax = numeroParaBack(filtros.maxAreaM2)

  if (filtros.characteristics.length > 0) {
    const tags = filtros.characteristics.map(tagIdFromCharacteristic)
    // NOTA: una clave sin id en `tags_inmueble` (hoy no hay ninguna) no la
    // tiene ninguna propiedad real: pedirla da cero resultados.
    if (tags.some((id) => id === null)) return null
    query.tags = tags.join(',')
  }

  if (filtros.adjustmentIndex !== null) query.indiceAjuste = String(INDICE_ID[filtros.adjustmentIndex])

  return query
}

/**
 * Slug → nombre de cada barrio elegido, con lo que el front ya conoce: el
 * catálogo del piloto (`lib/catalogs/neighborhoods.ts`) y las ubicaciones con
 * publicaciones (`propiedades.service.ts#listarUbicaciones`). El back filtra
 * por el texto exacto de `inmueble.barrio`.
 * TODO(db): acordar un catálogo de barrios (id + nombre): con texto libre, un
 * barrio cargado distinto ("alta cordoba") no coincide con el del catálogo.
 */
export function nombresDeBarrio(slugs: string[], ubicaciones: { slug: string; name: string }[]): Map<string, string> {
  const nombres = new Map<string, string>()
  for (const slug of slugs) {
    const nombre = neighborhoods.find((item) => item.slug === slug)?.name ?? ubicaciones.find((item) => item.slug === slug)?.name
    if (nombre) nombres.set(slug, nombre)
  }
  return nombres
}

// ─── Detalle → PropiedadDetalle (US-41) ─────────────────────────────────

/**
 * Un monto del detalle (`precio`, `expensas`) → número o `null`.
 * TODO(backend): sin contrato, el back mandaba `-1` y desde el 29/09 manda
 * `null` (`inmuebleService.getById`). Se aceptan los dos (y cualquier
 * negativo) como "no informado" hasta que el back confirme que ya no manda
 * `-1`. La pantalla muestra "Consultar" en vez del precio.
 */
function montoONull(valor: number | string | null | undefined): number | null {
  if (valor === null || valor === undefined) return null
  const numero = aNumero(valor)
  return numero < 0 ? null : numero
}

/**
 * Respuesta de `GET /api/v1/inmuebles/disponibles/:id` → `PropiedadDetalle`
 * (`/propiedad/[id]`, US-41).
 *
 * Campo por campo:
 * - `title`: el back no tiene título; se arma con tipo + dormitorios +
 *   barrio (`titulo.ts#tituloDePublicacion`), igual que la tarjeta de
 *   `/buscar`. Nunca la dirección: se ve en las migas.
 * - `address`: calle y altura ("Rondeau 480"), sin piso (ver la NOTA de direccion.ts).
 * - `priceMonthly` / `expenses`: `null` si no vienen o vienen en `-1` (ver
 *   {@link montoONull}).
 * - `photoSrcs`: todas las fotos, la principal primero y el resto por
 *   `orden`; si no tiene, el placeholder.
 * - `status`: TODO(backend): el detalle no devuelve `estado_alquiler`. La
 *   ruta solo responde las disponibles (404 si no), así que se deduce: con
 *   `fecha_disponible` → `alquilada_publicada`; sin fecha → `publicada`. Por
 *   eso, con el back real, una que ya no está disponible llega como 404
 *   (pantalla "Esta publicación ya no está disponible").
 * - `publishedAt`: `''`. TODO(backend): la base ya guarda `inmueble.publicado_en`,
 *   pero `/disponibles/:id` no la devuelve.
 * - `owner`: de `locador` (id, nombre y apellido), que el detalle trae desde que se
 *   cerró la brecha 16 (SOL-14). Con él, el front sabe si la publicación es propia.
 * - `conditions`: TODO(backend): faltan plazo, frecuencia de ajuste y
 *   depósito del contrato (`duracion_meses`, `frecuencia_ajuste`,
 *   `deposito`). Con `null`, la sección "Condiciones del contrato" no se muestra.
 * - `paymentMethods`: TODO(backend): faltan los medios de pago del contrato
 *   (con su recargo). Con `null`, la sección "Cómo se paga" no se muestra.
 * - `address` y `floor`: la dirección con el piso, con o sin sesión (US-41;
 *   la aproximada se sacó el 10/12, ver `direccion.ts`).
 * - `requiredGuarantees`: `garantias_exigidas` del back (872d821, SCRUM-256), por código.
 */
export function inmuebleDetalleToPropiedadDetalle(dto: InmuebleDetalleResponse): PropiedadDetalle {
  const type = propertyTypeFromTipoId(dto.tipo.id)
  const barrio = barrioDe(dto.barrio)
  const characteristics = dto.tags
    .map((tag) => CHARACTERISTIC_BY_TAG_ID[tag.id] ?? characteristicFromTagDescripcion(tag.descripcion))
    .filter((key): key is CharacteristicKey => Boolean(key))
  const fotos = [...dto.fotos]
    .sort((a, b) => Number(b.es_principal) - Number(a.es_principal) || (a.orden ?? 0) - (b.orden ?? 0))
    .map((foto) => foto.url)
  const photoSrcs = fotos.length > 0 ? fotos : [PLACEHOLDER_PHOTO_SRC]
  const status: PropertyStatus = dto.fecha_disponible ? 'alquilada_publicada' : 'publicada'

  return {
    id: String(dto.id),
    title: tituloDePublicacion({ type, bedrooms: dto.dormitorios, neighborhoodName: barrio.name }),
    address: formatExactAddress(dto.direccion, dto.numero, dto.piso),
    province: dto.provincia,
    city: normalizarCiudad(dto.ciudad),
    neighborhoodSlug: barrio.slug,
    neighborhoodName: barrio.name,
    type,
    priceMonthly: montoONull(dto.precio),
    expenses: montoONull(dto.expensas),
    bedrooms: dto.dormitorios,
    rooms: dto.ambientes,
    bathrooms: dto.banos,
    areaM2: aNumero(dto.m2_totales),
    coveredAreaM2: aNumero(dto.m2_cubiertos),
    adjustmentIndex: dto.indice_ajuste ? adjustmentIndexFromId(dto.indice_ajuste.id) : null,
    characteristics: [...new Set(characteristics)],
    description: dto.descripcion ?? '',
    availableFrom: dto.fecha_disponible ?? null,
    imageSrc: photoSrcs[0],
    photoSrcs,
    publishedAt: '',
    status,
    availability: 'disponible',
    owner: dto.locador
      ? {
          id: String(dto.locador.id),
          fullName: [dto.locador.nombre, dto.locador.apellido].filter(Boolean).join(' ').trim() || null,
        }
      : null,
    conditions: null,
    paymentMethods: null,
    floor: dto.piso ?? null,
    requiredGuarantees: garantiasDeCatalogo(dto.garantias_exigidas ?? []),
  }
}

// ─── MisAlquileresItem → PropiedadLocador (US-02) ───────────────────────

/**
 * `MisAlquileresItem` (respuesta de `GET /api/v1/mis-alquileres`) →
 * `PropiedadLocador` (fila de `/panel/propiedades`, US-02).
 *
 * Campo por campo:
 * - `title`: el back no tiene título; se arma con el tipo y los ambientes.
 * - `address`: exacta (la ve solo su dueño): calle, altura y piso.
 * - `status`: de `estado_alquiler` y `fecha_disponible` (ver `statusDeInmueble`).
 * - `priceMonthly`: alquilada → `contrato.monto_alquiler`; si no, `precio_publicado`.
 * - `expenses`: `contrato.expensas`.
 * - `imageSrc`: `foto_principal`, o el placeholder si no tiene fotos.
 * - `adjustmentIndex`: de `contrato.indice_aumento` (CAC → `null`).
 * - `publishedAt`: `''`. TODO(backend): la base ya guarda `inmueble.publicado_en`,
 *   pero `/mis-alquileres` no la devuelve.
 * - `tenantName`: "Nombre Apellido" de `contrato.locatario` (desde el 29/09);
 *   `null` si no hay locatario.
 * - `nextAdjustment`: `contrato.fecha_proximo_ajuste` (lo calcula el back) +
 *   el índice + cada cuántos meses (de `frecuencia_ajuste`, ver
 *   {@link mesesDeFrecuencia}). Si falta alguno de los tres (sin fecha, índice
 *   CAC o una frecuencia que no se entiende), `null`: se muestra "—", sin inventar.
 * - `status`: de `estado_publicacion` (US-02, 22/12), con `en_revision` y `rechazada`
 *   ({@link statusDePublicacion}); `revision`: `estado_al_aprobar` y `rechazo` ({@link revisionDe}).
 * - `hasOpenClaims`: `posee_reclamos_no_resueltos` (desde el 29/09). El back
 *   no manda la cantidad, así que `openClaims` es `null` (la columna dice
 *   "Con reclamos").
 * - `paymentStatus`, `paymentDueDate`, `paymentPeriod`, `daysOverdue`: de
 *   `contrato.pago` (desde el 10/12; lo calcula el back con los períodos de cobro, US-08). `null` si no
 *   está alquilada o el contrato no tiene períodos empezados: se muestra "—".
 */
export function misAlquileresItemToPropiedadLocador(item: MisAlquileresItemConRevision): PropiedadLocador {
  const type = propertyTypeFromDescripcion(item.tipo_inmueble)
  const status = statusDePublicacion(item.estado_publicacion, item.estado_alquiler, item.fecha_disponible)
  const alquilada = status === 'alquilada' || status === 'alquilada_publicada'
  const barrio = barrioDe(item.barrio)
  const adjustmentIndex = adjustmentIndexFromDescripcion(item.contrato.indice_aumento)
  const locatario = item.contrato.locatario
  const mesesAjuste = mesesDeFrecuencia(item.contrato.frecuencia_ajuste)
  const fechaAjuste = item.contrato.fecha_proximo_ajuste

  return {
    id: String(item.id_inmueble),
    title: tituloDePropiedadNueva({ type, rooms: item.ambientes }),
    address: item.piso ? `${item.direccion} ${item.numero}, ${item.piso}` : `${item.direccion} ${item.numero}`,
    neighborhoodSlug: barrio.slug,
    neighborhoodName: barrio.name || normalizarCiudad(item.ciudad),
    type,
    rooms: item.ambientes,
    status,
    priceMonthly: aNumero(alquilada ? item.contrato.monto_alquiler : item.precio_publicado),
    expenses: aNumero(item.contrato.expensas),
    imageSrc: item.foto_principal ?? PLACEHOLDER_PHOTO_SRC,
    publishedAt: '',
    tenantName: locatario ? `${locatario.nombre} ${locatario.apellido ?? ''}`.trim() : null,
    // NOTA: hoy `contrato` también guarda las condiciones de la publicación
    // (bloqueante del esquema, HANDOFF §7 US-05): solo es un contrato real si está alquilada.
    // TODO(backend): confirmar que `contrato.id` es el que va a abrir `GET /contratos/:id` (US-07).
    contractId: alquilada ? String(item.contrato.id) : null,
    paymentStatus: item.contrato.pago?.estado ?? null,
    paymentDueDate: item.contrato.pago?.fecha_vencimiento ?? null,
    paymentPeriod: item.contrato.pago?.periodo ?? null,
    daysOverdue: item.contrato.pago?.dias_atraso ?? null,
    hasOpenClaims: item.posee_reclamos_no_resueltos,
    openClaims: null,
    adjustmentIndex,
    nextAdjustment: fechaAjuste && adjustmentIndex && mesesAjuste ? { date: fechaAjuste, index: adjustmentIndex, everyMonths: mesesAjuste } : null,
    availableFrom: item.fecha_disponible ?? null,
    revision: revisionDe(status, item.estado_al_aprobar, item.rechazo),
  }
}

// ─── PropiedadNueva → cuerpo del alta (US-01) ───────────────────────────

/**
 * Estado con que queda la propiedad del alta. Una alquilada CON fecha de
 * disponibilidad pasa a `alquilada_publicada`: se publica para el próximo
 * inquilino y aparece en `/buscar` con "Disponible desde" (US-02, US-34 y la
 * nota de `PropertyStatus`). Sin fecha queda `alquilada` y no se ve.
 */
export function estadoDePropiedadNueva(nueva: Pick<PropiedadNueva, 'status' | 'availableFrom'>): PropertyStatus {
  return nueva.status === 'alquilada' && nueva.availableFrom ? 'alquilada_publicada' : nueva.status
}

/** `true` si la propiedad del alta aparece en `/buscar` (publicada, o alquilada con fecha). */
export function seVeEnBusqueda(nueva: Pick<PropiedadNueva, 'status' | 'availableFrom'>): boolean {
  const estado = estadoDePropiedadNueva(nueva)
  return estado === 'publicada' || estado === 'alquilada_publicada'
}

/**
 * Cada cuántos meses se ajusta (1 a 12) → `contrato.frecuencia_ajuste`.
 * NOTA: el back guarda la frecuencia como texto libre ("Semestral", "Anual"
 * en los datos de prueba). Se usan esos nombres para los valores habituales
 * y "<n> meses" para el resto.
 * TODO(db): guardar la frecuencia como un entero (meses).
 */
const NOMBRE_FRECUENCIA: Record<number, string> = {
  1: 'Mensual',
  2: 'Bimestral',
  3: 'Trimestral',
  4: 'Cuatrimestral',
  6: 'Semestral',
  12: 'Anual',
}

export function frecuenciaAjusteTexto(everyMonths: number): string {
  return NOMBRE_FRECUENCIA[everyMonths] ?? `${everyMonths} meses`
}

/**
 * Inversa de {@link frecuenciaAjusteTexto}: `contrato.frecuencia_ajuste`
 * ("Semestral", "Anual", "5 meses"…) → cada cuántos meses. `null` si no se
 * entiende (texto libre en la base, ver el TODO(db) de arriba).
 */
function mesesDeFrecuencia(texto: string | null | undefined): number | null {
  if (!texto) return null
  const limpio = sinTildes(texto)
  const porNombre = Object.entries(NOMBRE_FRECUENCIA).find(([, nombre]) => sinTildes(nombre) === limpio)
  if (porNombre) return Number(porNombre[0])
  const meses = limpio.match(/^(\d{1,2})\s*mes(es)?$/)
  return meses ? Number(meses[1]) : null
}

/**
 * `PropiedadNueva` → cuerpo de `POST /api/v1/inmuebles`
 * (`CreateInmuebleCompletoPayload`). El back crea inmueble, fotos, tags,
 * contrato y medios de pago juntos (con rollback si algo falla).
 *
 * @param fotos Las fotos ya subidas a Storage, en orden y con la principal
 *   marcada (las arma `propiedades.service.ts#subirFotosPropiedad`).
 *
 * Lo que el front carga y el back guarda distinto o no guarda:
 * - `paymentMethods`: van como ids de `medio_pago` (ver {@link MEDIO_PAGO_ID}).
 * - `depositMonths`: el back guarda el depósito como MONTO, no en meses. Se
 *   manda meses × precio. TODO(db): guardar los meses (o confirmar el monto).
 * - `adjustmentEveryMonths`: el back lo guarda como texto (ver
 *   {@link frecuenciaAjusteTexto}). TODO(db): guardarlo como entero (meses).
 * - `floor` + `unit`: el back tiene un solo campo `piso`; van juntos ("7° B").
 * - `servicios`: el alta no los pide (no están en US-01); `null`.
 */
export function propiedadNuevaToCreateInmueble(nueva: PropiedadNueva, fotos: CreateFotoPayload[]): CreateInmuebleCompletoPayload {
  const tags = nueva.characteristics.map(tagIdFromCharacteristic).filter((id): id is number => id !== null)
  const mediosPago = nueva.paymentMethods.map((medio) => MEDIO_PAGO_ID[medio.method])
  const barrio = neighborhoods.find((item) => item.slug === nueva.neighborhoodSlug)

  return {
    tipo: tipoIdFromPropertyType(nueva.type),
    descripcion: nueva.description.trim() || null,
    provincia: nueva.province,
    ciudad: ciudadParaBack(nueva.city),
    barrio: barrio?.name ?? nueva.neighborhoodSlug,
    direccion: nueva.street.trim(),
    numero: nueva.streetNumber,
    piso: formatFloorUnit(nueva.floor, nueva.unit),
    m2_totales: nueva.totalAreaM2,
    m2_cubiertos: nueva.coveredAreaM2,
    ambientes: nueva.rooms,
    dormitorios: nueva.bedrooms,
    banos: nueva.bathrooms,
    antiguedad: nueva.ageYears,
    precio_publicado: nueva.priceMonthly,
    estado_alquiler: estadoAlquilerDeAlta(nueva),
    // SCRUM-256: los ids de las garantías que exige (`[]` = ninguna).
    garantias_exigidas: nueva.requiredGuarantees.map((garantia) => GARANTIA_ID[garantia]),
    fecha_disponible: nueva.availableFrom,
    servicios: null,
    tags: [...new Set(tags)],
    fotos,
    condiciones_contrato: {
      monto_alquiler: nueva.priceMonthly,
      expensas: nueva.expenses,
      indice_aumento: nueva.adjustmentIndex ? INDICE_ID[nueva.adjustmentIndex] : null,
      frecuencia_ajuste: nueva.adjustmentEveryMonths ? frecuenciaAjusteTexto(nueva.adjustmentEveryMonths) : null,
      duracion_meses: nueva.contractMonths,
      deposito: nueva.depositMonths ? nueva.depositMonths * nueva.priceMonthly : null,
      interes_por_dia: nueva.dailyInterestPct,
      dias_gracia: nueva.graceDays,
      medios_pago: [...new Set(mediosPago)],
    },
  }
}

// ─── Detalle del locador y edición (US-03, US-04) ───────────────────────

/**
 * `medio_pago.id` → medio del front. `null` para los que el front no ofrece
 * (Mercado Pago, 3, y Débito automático, 4: ver {@link MEDIO_PAGO_ID}).
 * Lo usa también `contrato.adapter.ts` (condiciones de cobro del paso 2, US-05).
 */
export function medioPagoFromId(id: number): MedioPagoConRecargo | null {
  const entry = Object.entries(MEDIO_PAGO_ID).find(([, value]) => value === id)
  // Sin recargo por medio de pago (SCRUM-259): siempre 0.
  return entry ? { method: entry[0] as MedioPagoConRecargo['method'], surchargePct: 0 } : null
}

/** Medio del front → `medio_pago.id`. Lo usa también el contrato (BUG-17, `contrato.adapter.ts#patchDeCambios`). */
export function idDeMedioPago(medio: MedioPagoPreferido): number {
  return MEDIO_PAGO_ID[medio]
}

/** `estado_alquiler` → estado del alta (US-01). Una alquilada con fecha es `alquilada` + `availableFrom`. */
function estadoAltaDeInmueble(estado: EstadoAlquiler): PropiedadNueva['status'] {
  if (estado === 'pausado') return 'pausada'
  if (estado === 'alquilado' || estado === 'publicado/alquilado') return 'alquilada'
  return 'publicada'
}

/** Número que puede venir `null`: `null` se mantiene. */
function numeroONull(valor: number | string | null | undefined): number | null {
  return valor === null || valor === undefined ? null : aNumero(valor)
}

/**
 * Nombre de un medio de pago (`medio_pago.nombre`, como lo devuelve
 * `/mis-alquileres`) → `medio_pago.id`. `null` si no se reconoce.
 * NOTA: se compara por el comienzo del texto, sin tildes ni mayúsculas, como
 * {@link characteristicFromTagDescripcion}. "Mercado Pago" (3) y "Débito
 * automático" (4) no se ofrecen en el front: {@link medioPagoFromId} los descarta.
 */
function medioPagoIdFromNombre(nombre: string): number | null {
  const texto = sinTildes(nombre)
  if (texto.startsWith('transferencia')) return 1
  if (texto.startsWith('efectivo')) return 2
  if (texto.startsWith('mercado')) return 3
  if (texto.startsWith('debito')) return 4
  return null
}

/**
 * PUENTE: un item de `GET /mis-alquileres` (existe) → la forma propuesta de
 * `GET /mis-alquileres/:id` (`MisAlquileresDetalleResponse`), para armar el
 * detalle y la edición del locador (US-04, US-03) mientras esa ruta no exista.
 * Así el resto del camino ({@link misAlquileresDetalleToPropiedadLocadorDetalle})
 * es el mismo que va a usar la ruta definitiva.
 *
 * Campo por campo, lo que `/mis-alquileres` manda distinto:
 * - `tipo`, `tags`, `indice_aumento` y `medios_pago` llegan como TEXTO (la
 *   descripción del catálogo) y se vuelven a ids con los mismos mapeos del
 *   Sprint 1. Un tag o un medio sin equivalente se descarta; CAC queda sin
 *   índice ({@link adjustmentIndexFromDescripcion}). Lo que se pierde en la
 *   precarga de `/editar` está en la NOTA de
 *   {@link misAlquileresDetalleToPropiedadLocadorDetalle}.
 * - `fecha_publicacion`: no existe en la base. TODO(db): guardar la fecha de
 *   alta del inmueble.
 * - `contrato_vigente`: la ruta no manda `contrato.estado`, así que se deduce
 *   de `estado_alquiler` (`alquilado` o `publicado/alquilado` = hay contrato
 *   vigente), la misma regla que usa US-02 para la columna "Locatario".
 *   NOTA: no se usa el locatario para deducirlo: hay contratos vigentes sin
 *   locatario cargado (inmueble 3 de los datos de prueba).
 * - `contrato_vigente.fecha_fin`: `null`. TODO(backend): `/mis-alquileres` no
 *   devuelve `fecha_fin_contrato` (la tabla la tiene).
 * - `contrato_vigente.monto_actual`: `contrato.monto_alquiler`.
 * TODO(backend): crear `GET /mis-alquileres/:id` y borrar este puente.
 */
export function misAlquileresItemToDetalleResponse(item: MisAlquileresItemConRevision): MisAlquileresDetalleResponse {
  const contrato = item.contrato
  const alquilada = item.estado_alquiler === 'alquilado' || item.estado_alquiler === 'publicado/alquilado'
  const tags = item.tags
    .map(characteristicFromTagDescripcion)
    .map((key) => (key ? tagIdFromCharacteristic(key) : null))
    .filter((id): id is number => id !== null)
  const indice = adjustmentIndexFromDescripcion(contrato.indice_aumento)
  const locatario = contrato.locatario ? `${contrato.locatario.nombre} ${contrato.locatario.apellido ?? ''}`.trim() : null

  return {
    id_inmueble: item.id_inmueble,
    tipo: tipoIdFromPropertyType(propertyTypeFromDescripcion(item.tipo_inmueble)),
    descripcion: item.descripcion ?? null,
    provincia: item.provincia,
    ciudad: item.ciudad,
    barrio: item.barrio,
    direccion: item.direccion,
    numero: item.numero,
    piso: item.piso ?? null,
    m2_totales: item.m2_totales,
    m2_cubiertos: item.m2_cubiertos,
    ambientes: item.ambientes,
    dormitorios: item.dormitorios,
    banos: item.banos,
    antiguedad: item.antiguedad ?? null,
    precio_publicado: item.precio_publicado,
    estado_alquiler: item.estado_alquiler,
    fecha_disponible: item.fecha_disponible ?? null,
    fecha_publicacion: null,
    estado_publicacion: item.estado_publicacion,
    estado_al_aprobar: item.estado_al_aprobar ?? null,
    rechazo: item.rechazo ?? null,
    tags: [...new Set(tags)],
    garantias_exigidas: (item.garantias_exigidas ?? []).map((garantia) => garantia.id),
    fotos: item.fotos.map((foto) => ({ url: foto.url, es_principal: foto.es_principal, orden: foto.orden, peso_kb: foto.peso_kb, formato: foto.formato })),
    condiciones_contrato: {
      monto_alquiler: contrato.monto_alquiler,
      expensas: contrato.expensas,
      indice_aumento: indice ? INDICE_ID[indice] : null,
      frecuencia_ajuste: contrato.frecuencia_ajuste ?? null,
      duracion_meses: contrato.duracion_meses ?? null,
      deposito: contrato.deposito ?? null,
      interes_por_dia: contrato.interes_por_dia ?? null,
      dias_gracia: contrato.dias_gracia ?? null,
      medios_pago: contrato.medios_pago.map(medioPagoIdFromNombre).filter((id): id is number => id !== null),
    },
    contrato_vigente:
      alquilada
        ? {
            id: contrato.id,
            locatario,
            fecha_fin: null,
            proximo_ajuste: contrato.fecha_proximo_ajuste ?? null,
            monto_actual: contrato.monto_alquiler,
          }
        : null,
  }
}

/**
 * `MisAlquileresDetalleResponse` (propuesto; hoy llega por el puente
 * {@link misAlquileresItemToDetalleResponse}) → `PropiedadLocadorDetalle`.
 *
 * Campo por campo:
 * - `address`: dirección EXACTA ("Rondeau 480, PB"): la ve solo el dueño.
 * - `values`: los datos con la forma del alta (`PropiedadNueva`), para la
 *   ficha y para el formulario de edición. `piso` se separa en piso y depto
 *   (`separarPisoDepto`); los tags vuelven a características; el depósito
 *   vuelve a meses (el back guarda el MONTO, ver `propiedadNuevaToCreateInmueble`).
 * - `priceMonthly`: `precio_publicado`, la columna del inmueble que guarda la
 *   edición (US-03). NOTA: no sale de `condiciones_contrato.monto_alquiler`:
 *   si saliera de ahí, un precio editado volvería con el valor viejo. El
 *   depósito se pasa a meses sobre `monto_alquiler`, porque es del contrato.
 *   TODO(backend): `/buscar` y el detalle público siguen mostrando
 *   `contrato.monto_alquiler`: el precio editado no se ve ahí (HANDOFF §10).
 * - Fotos: en orden; cada una con un id local (`foto-<n>`) para el formulario,
 *   y con su peso y formato (`sizeKb`, `format`), que la edición reenvía.
 * - `activeContract`: el contrato vigente, si hay. Si no viene, `null`. El
 *   locatario y la fecha de fin pueden venir en `null` (la pantalla los omite).
 *
 * NOTA: la precarga de `/editar` (US-03) no muestra dos datos que el front no
 * ofrece: el medio de pago "Débito automático" (`medio_pago.id` 4,
 * {@link medioPagoFromId} lo descarta) y el índice CAC (`tipo_indice.id` 3,
 * {@link adjustmentIndexFromId} lo deja en `null`). Ya NO hay riesgo de
 * borrarlos: en `/editar` las condiciones son de solo lectura y el
 * `PUT /inmuebles/:id` no toca el contrato (la función SQL rechaza esas claves
 * con 400). Ver {@link cambiosToUpdateInmueble}.
 * TODO(backend): crear la ruta (`GET /mis-alquileres/:id`, 404 si no es del que llama).
 */
export function misAlquileresDetalleToPropiedadLocadorDetalle(dto: MisAlquileresDetalleResponse): PropiedadLocadorDetalle {
  const barrio = barrioDe(dto.barrio)
  const { floor, unit } = separarPisoDepto(dto.piso)
  const condiciones = dto.condiciones_contrato
  const precio = aNumero(dto.precio_publicado)
  const montoContrato = aNumero(condiciones.monto_alquiler ?? dto.precio_publicado)
  const fotos = [...dto.fotos].sort((a, b) => a.orden - b.orden)
  const photos: FotoNueva[] = fotos.map((foto, index) => ({
    id: `foto-${index + 1}`,
    src: foto.url,
    name: `Foto ${index + 1}`,
    sizeKb: foto.peso_kb,
    format: foto.formato,
  }))
  const deposito = numeroONull(condiciones.deposito)
  const mediosPago = [...new Set(condiciones.medios_pago)].map(medioPagoFromId).filter((medio): medio is MedioPagoConRecargo => medio !== null)
  const type = propertyTypeFromTipoId(dto.tipo)

  const values: PropiedadNueva = {
    type,
    street: dto.direccion,
    streetNumber: dto.numero,
    floor,
    unit,
    neighborhoodSlug: barrio.slug,
    city: normalizarCiudad(dto.ciudad),
    province: dto.provincia,
    rooms: dto.ambientes,
    bedrooms: dto.dormitorios,
    bathrooms: dto.banos,
    ageYears: dto.antiguedad,
    totalAreaM2: dto.m2_totales,
    coveredAreaM2: dto.m2_cubiertos,
    characteristics: [...new Set(dto.tags.map((id) => CHARACTERISTIC_BY_TAG_ID[id]).filter((key): key is CharacteristicKey => key !== undefined))],
    description: dto.descripcion ?? '',
    status: estadoAltaDeInmueble(dto.estado_alquiler),
    availableFrom: dto.fecha_disponible,
    photos,
    mainPhotoIndex: Math.max(0, fotos.findIndex((foto) => foto.es_principal)),
    priceMonthly: precio,
    expenses: aNumero(condiciones.expensas),
    dailyInterestPct: numeroONull(condiciones.interes_por_dia),
    graceDays: condiciones.dias_gracia,
    paymentMethods: mediosPago,
    adjustmentIndex: condiciones.indice_aumento ? adjustmentIndexFromId(condiciones.indice_aumento) : null,
    adjustmentEveryMonths: mesesDeFrecuencia(condiciones.frecuencia_ajuste),
    depositMonths: deposito && montoContrato ? Math.round(deposito / montoContrato) : null,
    contractMonths: condiciones.duracion_meses,
    requiredGuarantees: (dto.garantias_exigidas ?? []).map(garantiaDeId).filter((garantia): garantia is GarantiaOfrecida => garantia !== null),
  }

  const contrato = dto.contrato_vigente
  const status = statusDePublicacion(dto.estado_publicacion, dto.estado_alquiler, dto.fecha_disponible)
  return {
    id: String(dto.id_inmueble),
    title: tituloDePublicacion({ type, bedrooms: dto.dormitorios, neighborhoodName: barrio.name }),
    address: formatExactAddress(dto.direccion, dto.numero, dto.piso),
    neighborhoodName: barrio.name,
    status,
    publishedAt: dto.fecha_publicacion,
    values,
    activeContract: contrato
      ? {
          id: String(contrato.id),
          tenantName: contrato.locatario,
          endDate: contrato.fecha_fin,
          nextAdjustmentDate: contrato.proximo_ajuste,
          currentAmount: numeroONull(contrato.monto_actual),
        }
      : null,
    revision: revisionDe(status, dto.estado_al_aprobar, dto.rechazo),
  }
}

// ─── Modificar (US-03) ──────────────────────────────────────────────────

/**
 * Las columnas de `inmueble` que guarda `PUT /inmuebles/:id` y que `/editar`
 * deja cambiar. Quedan afuera `estado_alquiler` y las condiciones del
 * contrato (el `PUT` las rechaza con 400; en `/editar` son de solo lectura) y
 * `servicios` (el formulario no lo pide).
 * NOTA: ciudad y provincia están, pero el formulario las tiene fijas (Córdoba
 * Capital): nunca salen como cambio.
 */
type CampoDelInmueble = Exclude<keyof UpdateInmueblePayload, 'fotos' | 'tags' | 'garantias_exigidas' | 'documentos_titularidad'>

/**
 * Los datos del inmueble de una propiedad, con la forma del back y las mismas
 * traducciones que el alta ({@link propiedadNuevaToCreateInmueble}). Se arma
 * para lo guardado y para lo editado, y se comparan.
 */
function inmuebleEditableDe(values: PropiedadNueva): Required<Pick<UpdateInmueblePayload, CampoDelInmueble>> {
  const completo = propiedadNuevaToCreateInmueble(values, [])
  return {
    tipo: completo.tipo,
    descripcion: completo.descripcion ?? null,
    provincia: completo.provincia,
    ciudad: completo.ciudad,
    barrio: completo.barrio,
    direccion: completo.direccion,
    numero: completo.numero,
    piso: completo.piso ?? null,
    m2_totales: completo.m2_totales,
    m2_cubiertos: completo.m2_cubiertos,
    ambientes: completo.ambientes,
    dormitorios: completo.dormitorios,
    banos: completo.banos,
    antiguedad: completo.antiguedad ?? null,
    precio_publicado: completo.precio_publicado,
    fecha_disponible: completo.fecha_disponible ?? null,
  }
}

/** Los seis campos de la dirección que, si cambian, mandan una propiedad aprobada a revisión (US-03). */
const CAMPOS_DE_DIRECCION = ['provincia', 'ciudad', 'barrio', 'direccion', 'numero', 'piso'] as const

/** Como la función SQL `actualizar_propiedad_con_revision`: sin espacios alrededor ni mayúsculas, y vacío = sin dato. */
function normalizarCampoDireccion(valor: string | number | null | undefined): string | null {
  const texto = valor === null || valor === undefined ? '' : String(valor).trim().toLowerCase()
  return texto === '' ? null : texto
}

/**
 * `true` si la edición cambia la dirección (provincia, ciudad, barrio, calle, altura o piso), con el
 * mismo criterio que el back (US-03): se arman los valores que viajarían en el `PUT` y se comparan
 * sin espacios alrededor ni mayúsculas. En una propiedad aprobada, eso la manda a revisión y pide
 * la documentación de titularidad.
 */
export function cambiaLaDireccion(guardada: PropiedadNueva, editada: PropiedadNueva): boolean {
  const antes = inmuebleEditableDe(guardada)
  const despues = inmuebleEditableDe(editada)
  return CAMPOS_DE_DIRECCION.some((campo) => normalizarCampoDireccion(antes[campo]) !== normalizarCampoDireccion(despues[campo]))
}

/** Ids de `tags_inmueble` de una propiedad, sin repetir y ordenados (para comparar como conjunto). */
function tagsDe(values: PropiedadNueva): number[] {
  const ids = values.characteristics.map(tagIdFromCharacteristic).filter((id): id is number => id !== null)
  return [...new Set(ids)].sort((a, b) => a - b)
}

/** Las fotos como las ve el back: la lista ordenada de URLs y cuál es la principal. */
function firmaDeFotos(values: PropiedadNueva): string {
  return `${values.photos.map((foto) => foto.src).join('|')}#${values.mainPhotoIndex}`
}

/**
 * `true` si la edición cambió las fotos: agregó, sacó o reordenó, o cambió la
 * principal. Solo entonces se suben las nuevas y se manda `fotos`.
 */
export function fotosCambiaron(guardada: PropiedadNueva, editada: PropiedadNueva): boolean {
  return firmaDeFotos(guardada) !== firmaDeFotos(editada)
}

/** Los campos del inmueble y los tags que cambiaron (sin las fotos), ya con la forma del back. */
function camposCambiados(guardada: PropiedadNueva, editada: PropiedadNueva): Omit<UpdateInmueblePayload, 'fotos'> {
  const antes = inmuebleEditableDe(guardada)
  const despues = inmuebleEditableDe(editada)
  const campos = Object.keys(despues) as CampoDelInmueble[]
  // NOTA: todos los valores son primitivos (texto, número o null): alcanza con `!==`.
  const distintos = campos.filter((campo) => antes[campo] !== despues[campo])
  // `Object.fromEntries` pierde el tipo de cada clave; cada valor sale de `despues[campo]`.
  const cambiados = Object.fromEntries(distintos.map((campo) => [campo, despues[campo]])) as Omit<UpdateInmueblePayload, 'fotos' | 'tags' | 'garantias_exigidas'>
  const tagsAntes = tagsDe(guardada)
  const tagsDespues = tagsDe(editada)
  const conTags = tagsAntes.join(',') === tagsDespues.join(',') ? cambiados : { ...cambiados, tags: tagsDespues }
  // SCRUM-256: las garantías exigidas, como conjunto de ids; si cambiaron, va la lista completa.
  const garantiasAntes = garantiasIdsDe(guardada)
  const garantiasDespues = garantiasIdsDe(editada)
  return garantiasAntes.join(',') === garantiasDespues.join(',') ? conTags : { ...conTags, garantias_exigidas: garantiasDespues }
}

/** Ids de las garantías exigidas, ordenados y sin repetir (para comparar). */
function garantiasIdsDe(propiedad: PropiedadNueva): number[] {
  return [...new Set((propiedad.requiredGuarantees ?? []).map((garantia) => GARANTIA_ID[garantia]))].sort((a, b) => a - b)
}

/**
 * `garantias_exigidas` del back (`{ id, codigo, nombre }`) → códigos del front.
 * Se toma el código y, si no llega, el id. Una que no se reconoce se descarta.
 */
export function garantiasDeCatalogo(lista: readonly TipoGarantiaDto[]): GarantiaOfrecida[] {
  return lista.map((garantia) => garantiaDeCodigo(garantia.codigo) ?? garantiaDeId(garantia.id)).filter((garantia): garantia is GarantiaOfrecida => garantia !== null)
}

/**
 * `true` si la edición tiene algo para mandar al back. Si no (por ejemplo, solo
 * se tocó una característica que el back no tiene), no se llama al `PUT`.
 */
export function hayCambiosEnElInmueble(guardada: PropiedadNueva, editada: PropiedadNueva): boolean {
  return Object.keys(camposCambiados(guardada, editada)).length > 0 || fotosCambiaron(guardada, editada)
}

/**
 * La edición (US-03) → cuerpo PARCIAL de `PUT /api/v1/inmuebles/:id`: solo lo
 * que cambió entre lo guardado (la precarga de la pantalla) y lo editado.
 *
 * Por qué contra la precarga y no contra la base (decisión del PO): si otra
 * pestaña cambió un campo que acá no se tocó, el formulario tiene el valor
 * viejo; comparado contra la base saldría distinto y el `PUT` lo pisaría.
 *
 * - Campos del inmueble: se traducen los dos lados con las reglas del alta
 *   ({@link inmuebleEditableDe}) y van solo los distintos. Así un dato que pasa
 *   por una transformación (piso + depto, barrio) no sale como cambio si no se tocó.
 * - `tags`: se comparan como conjunto de ids. Si cambió, va la lista completa
 *   (el back la reemplaza; `[]` borra todos).
 * - `fotos`: si cambió la lista o la principal ({@link fotosCambiaron}), va la
 *   lista COMPLETA en el orden final (el back la reemplaza). Las ya guardadas
 *   viajan con su URL, peso y formato (`sizeKb`, `format`); las nuevas (data
 *   URL), con lo que devolvió la subida a Storage.
 * - Nunca van `estado_alquiler` ni condiciones del contrato: el `PUT` las
 *   rechaza con 400 y en `/editar` son de solo lectura.
 * @param subidas Las fotos nuevas ya subidas, en el orden en que aparecen en
 *   `editada.photos`. Vacío si las fotos no cambiaron.
 * NOTA: una foto guardada sin peso (no debería pasar: en la base todas tienen
 * `peso_kb` > 0) iría con 0, y el back respondería 400 ("Cada foto debe tener
 * URL, formato y peso válido.").
 */
export function cambiosToUpdateInmueble(
  guardada: PropiedadNueva,
  editada: PropiedadNueva,
  subidas: Omit<CreateFotoPayload, 'es_principal'>[],
): UpdateInmueblePayload {
  const cambios: UpdateInmueblePayload = camposCambiados(guardada, editada)
  if (!fotosCambiaron(guardada, editada)) return cambios

  let siguienteNueva = 0
  const fotos = editada.photos.map((foto, index): CreateFotoPayload => {
    const es_principal = index === editada.mainPhotoIndex
    if (foto.src.startsWith('data:')) {
      const subida = subidas[siguienteNueva++]
      return { url: subida?.url ?? '', peso_kb: subida?.peso_kb ?? 0, formato: subida?.formato ?? 'jpg', es_principal }
    }
    const formato = foto.format ?? (/\.png($|\?)/i.test(foto.src) ? 'png' : 'jpg')
    return { url: foto.src, peso_kb: foto.sizeKb ?? 0, formato, es_principal }
  })
  return { ...cambios, fotos }
}

/** 409 de editar: el inmueble está `alquilado` o `publicado/alquilado` (US-03). */
export const PROPIEDAD_ALQUILADA_NO_EDITABLE_MESSAGE = 'No podés editar una propiedad alquilada.'

/** Texto del back (409 `PROPIEDAD_EN_REVISION`) al modificar una propiedad en revisión (US-03). */
export const PROPIEDAD_EN_REVISION_EDITAR_MESSAGE =
  'La propiedad está en revisión. Vas a poder modificarla cuando un administrador la apruebe o la rechace.'

/** 400 `TITULARIDAD_REQUERIDA` (US-03): cambió la dirección sin adjuntar la documentación. */
export const TITULARIDAD_REQUERIDA_MESSAGE = 'Como cambiaste la dirección, adjuntá la documentación de titularidad.'

/**
 * Error de `PUT /api/v1/inmuebles/:id` → el error que muestra `/editar`
 * (US-03). Mismo criterio que {@link errorDeEliminarPropiedad}:
 *
 * Primero los `codigo` de US-03 (22/12), con el texto del back y el `apiCode`:
 * - 409 `PROPIEDAD_EN_REVISION` → `conflict` (la pantalla vuelve al detalle).
 * - 403 `IDENTIDAD_NO_VERIFICADA` → `forbidden` (reenviar o cambiar la dirección piden la
 *   identidad acreditada: la pantalla muestra el aviso con "Ir a Mi perfil").
 * - 400 `TITULARIDAD_REQUERIDA` → `validation` (la pantalla marca el campo de titularidad).
 * - 413 → {@link TITULARIDAD_PESO_MESSAGE}.
 *
 * Después, los de siempre:
 * - 403 (es de otro locador o no tiene el rol) y 404 (no existe o está dada de
 *   baja) → `not_found` con {@link MI_PROPIEDAD_NO_ENCONTRADA_MESSAGE}, para no
 *   revelar que una propiedad ajena existe.
 * - Otro 409 → `conflict` con {@link PROPIEDAD_ALQUILADA_NO_EDITABLE_MESSAGE}. Solo
 *   llega si la pantalla quedó vieja: con contrato vigente, `/editar` no
 *   muestra el formulario.
 * - El resto pasa sin cambios. El 400 lleva el texto del back: los mensajes de
 *   la función SQL `actualizar_propiedad_completa` ya vienen en español ("La
 *   propiedad debe tener entre 3 y 50 fotos."), y un error de la base (de tipo
 *   o de clave foránea) llega con el texto de Postgres, que no se disfraza.
 */
export function errorDeActualizarPropiedad(error: unknown): unknown {
  if (!(error instanceof ServiceError)) return error
  const texto = error.message.trim()
  if (error.apiCode === 'PROPIEDAD_EN_REVISION') return new ServiceError('conflict', texto || PROPIEDAD_EN_REVISION_EDITAR_MESSAGE, error.apiCode)
  if (error.apiCode === 'IDENTIDAD_NO_VERIFICADA') {
    return new ServiceError('forbidden', texto || mensajeIdentidadRequerida('sin_acreditar', 'publicar una propiedad'), error.apiCode)
  }
  if (error.apiCode === 'TITULARIDAD_REQUERIDA') return new ServiceError('validation', texto || TITULARIDAD_REQUERIDA_MESSAGE, error.apiCode)
  if (error.status === 413) return new ServiceError('validation', TITULARIDAD_PESO_MESSAGE)
  if (error.code === 'forbidden' || error.code === 'not_found') return new ServiceError('not_found', MI_PROPIEDAD_NO_ENCONTRADA_MESSAGE)
  if (error.code === 'conflict') return new ServiceError('conflict', PROPIEDAD_ALQUILADA_NO_EDITABLE_MESSAGE)
  return error
}

// ─── Eliminar (US-04) ───────────────────────────────────────────────────

/** 404 del detalle del locador: no existe, se eliminó o no es suya (mismo mensaje, para no revelar cuál). */
export const MI_PROPIEDAD_NO_ENCONTRADA_MESSAGE = 'No encontramos esta propiedad.'

/** 409 de eliminar: tiene contrato vigente (decisión del PO, tanda 3 del Sprint 2). */
export const PROPIEDAD_CON_CONTRATO_MESSAGE = 'No podés eliminar una propiedad con contrato vigente.'

/**
 * 409 de eliminar: tiene un contrato enviado a firmar (`contrato.estado = 4`,
 * migración `20261207000000_us04_baja_rechaza_solicitudes.sql`). PROP-08.
 */
export const PROPIEDAD_CON_CONTRATO_PENDIENTE_FIRMA_MESSAGE =
  'No podés eliminar una propiedad con un contrato pendiente de firma. Mientras se firma, la propiedad se conserva.'

/** Texto del back (409 `PROPIEDAD_EN_REVISION`) al eliminar una propiedad en revisión (US-04, 22/12). */
export const PROPIEDAD_EN_REVISION_ELIMINAR_MESSAGE =
  'La propiedad está en revisión. Vas a poder eliminarla cuando un administrador la apruebe o la rechace.'

/** 409 de eliminar en otro estado que el back no deja dar de baja (respaldo: hoy no hay otro). */
export const PROPIEDAD_NO_ELIMINABLE_MESSAGE = 'En el estado en que está, esta propiedad no se puede eliminar.'

/**
 * Error de `DELETE /api/v1/inmuebles/:id` → el error que muestra el modal de
 * eliminar (US-04), con el mensaje en español del front en vez del texto del back.
 *
 * - 409 `PROPIEDAD_EN_REVISION` (US-04, 22/12) → `conflict` con el texto del back (o
 *   {@link PROPIEDAD_EN_REVISION_ELIMINAR_MESSAGE}) y el `apiCode`. Se mira antes que el texto.
 * - 403 y 404 → `not_found` con {@link MI_PROPIEDAD_NO_ENCONTRADA_MESSAGE}.
 *   NOTA: el back responde 403 si el inmueble es de otro locador (o si el
 *   usuario no tiene el rol locador) y 404 si no existe o ya estaba dado de
 *   baja. Se muestran igual para no revelar que una propiedad ajena existe
 *   (mismo criterio que el detalle del locador).
 * - 409 → `conflict`, con un texto por caso (PROP-08). La función SQL
 *   `eliminar_inmueble_logico` no manda `codigo`, así que se distingue por el texto:
 *   - "…un contrato pendiente de firma." → {@link PROPIEDAD_CON_CONTRATO_PENDIENTE_FIRMA_MESSAGE}.
 *     El modal ya lo bloquea antes (`prepararBajaDePropiedad`); esto cubre una pantalla vieja.
 *   - "…que está alquilado." (`alquilado` o `publicado/alquilado`) →
 *     {@link PROPIEDAD_CON_CONTRATO_MESSAGE}: es la misma regla con la que el
 *     front deduce el contrato vigente, así que solo llega si la pantalla quedó vieja.
 *   - "El estado del inmueble no permite eliminarlo." → {@link PROPIEDAD_NO_ELIMINABLE_MESSAGE}.
 *   TODO(backend): mandar un `codigo` por caso y compararlo en vez del texto.
 * - El resto pasa sin cambios. NOTA: el 400 NO se traduce a "no encontrada":
 *   un error de la base también sale como 400 (HANDOFF §10.4) y quedaría
 *   disfrazado. Lo mismo `unauthorized`, `network` y `server`.
 */
export function errorDeEliminarPropiedad(error: unknown): unknown {
  if (!(error instanceof ServiceError)) return error
  if (error.apiCode === 'PROPIEDAD_EN_REVISION') {
    return new ServiceError('conflict', error.message.trim() || PROPIEDAD_EN_REVISION_ELIMINAR_MESSAGE, error.apiCode)
  }
  if (error.code === 'forbidden' || error.code === 'not_found') return new ServiceError('not_found', MI_PROPIEDAD_NO_ENCONTRADA_MESSAGE)
  if (error.code === 'conflict') {
    if (error.message.includes('pendiente de firma')) return new ServiceError('conflict', PROPIEDAD_CON_CONTRATO_PENDIENTE_FIRMA_MESSAGE)
    if (error.message.includes('no permite eliminarlo')) return new ServiceError('conflict', PROPIEDAD_NO_ELIMINABLE_MESSAGE)
    return new ServiceError('conflict', PROPIEDAD_CON_CONTRATO_MESSAGE)
  }
  return error
}

// ─── Pausar y reanudar (PROP-01) ────────────────────────────────────────

/** 409: está alquilada (`alquilado` o `publicado/alquilado`): no se pausa ni se reanuda. */
export const PUBLICACION_ALQUILADA_MESSAGE = 'No podés pausar ni reanudar una propiedad alquilada.'

/** 409 por otro estado, y el respaldo de un 400 o un 5xx. */
export const PUBLICACION_ERROR_MESSAGE = 'No pudimos cambiar el estado de la publicación. Probá de nuevo en un momento.'

// ─── Alta (US-01) ───────────────────────────────────────────────────────

/** Texto del back (409 `PROPIEDAD_EN_REVISION`) al publicar o pausar una propiedad sin aprobar (US-01). */
export const PROPIEDAD_EN_REVISION_PUBLICAR_MESSAGE = 'La propiedad está en revisión. Vas a poder publicarla cuando un administrador la apruebe.'
/** Texto del back (409 `PROPIEDAD_RECHAZADA`) al publicar o pausar una propiedad rechazada (US-01). */
export const PROPIEDAD_RECHAZADA_PUBLICAR_MESSAGE = 'La propiedad fue rechazada. Corregila y reenviala a revisión para poder publicarla.'

/** 413 del alta: un documento de titularidad pesa más de 5 MB (el front ya lo frena al elegirlo). */
export const TITULARIDAD_PESO_MESSAGE = 'Un documento de titularidad supera los 5 MB. Cambialo y volvé a intentar.'
/** Si un documento de titularidad no se pudo subir a Storage. */
export const TITULARIDAD_NO_SUBIDA_MESSAGE = 'No pudimos subir la documentación de titularidad. Revisá tu conexión e intentá de nuevo.'

/**
 * Error de `POST /verificaciones/titularidad/url-subida` o de `POST /inmuebles` (US-01), antes de los
 * respaldos de siempre del alta.
 * - 403 `IDENTIDAD_NO_VERIFICADA` → `forbidden` con el texto del back (dice si falta cargar el DNI, está
 *   en revisión o fue rechazada) y el `apiCode`: la pantalla muestra el aviso con "Ir a Mi perfil".
 * - 413 → {@link TITULARIDAD_PESO_MESSAGE}.
 * - 400 → el texto del back (nombra el documento por su posición: "el documento de titularidad 2").
 * - El resto pasa igual (lo resuelve `registrarPropiedad`).
 */
export function errorDeRegistrarPropiedad(error: unknown): unknown {
  if (!(error instanceof ServiceError)) return error
  if (error.apiCode === 'IDENTIDAD_NO_VERIFICADA') {
    return new ServiceError('forbidden', error.message.trim() || mensajeIdentidadRequerida('sin_acreditar', 'publicar una propiedad'), error.apiCode)
  }
  if (error.status === 413) return new ServiceError('validation', TITULARIDAD_PESO_MESSAGE)
  return error
}

/**
 * Error de `PATCH /api/v1/inmuebles/:id/publicacion` (PROP-01, `a4a973e`) → el
 * que muestra el modal de pausar o reanudar.
 * - 403 (sin el rol locador) y 404 (no existe, dada de baja o ajena) →
 *   `not_found` con {@link MI_PROPIEDAD_NO_ENCONTRADA_MESSAGE}, como en editar y eliminar.
 * - 409 `PROPIEDAD_EN_REVISION` / `PROPIEDAD_RECHAZADA` (US-01, 22/12) → el texto del back, con el `apiCode`.
 * - Otro 409 → `conflict`, por el texto (la función SQL `cambiar_estado_publicacion`
 *   no manda `codigo`): "…de una propiedad alquilada." →
 *   {@link PUBLICACION_ALQUILADA_MESSAGE}; "…no se encuentra en un estado
 *   publicable." → {@link PUBLICACION_ERROR_MESSAGE}.
 *   TODO(backend): mandar un `codigo` por caso y compararlo en vez del texto.
 * - 400 (id o `activa` inválidos: un error del front) y 5xx → el genérico.
 * - 401 ya llega con "Tu sesión venció" (`apiClient`); `network` pasa igual.
 */
export function errorDeCambiarPublicacion(error: unknown): unknown {
  if (!(error instanceof ServiceError)) return error
  // US-01 (desde el 22/12): una propiedad sin aprobar no se publica ni se pausa; el back manda `codigo`
  // y su texto ("La propiedad está en revisión…" / "La propiedad fue rechazada…").
  if (error.apiCode === 'PROPIEDAD_EN_REVISION' || error.apiCode === 'PROPIEDAD_RECHAZADA') {
    return new ServiceError('conflict', error.message.trim() || PUBLICACION_ERROR_MESSAGE, error.apiCode)
  }
  if (error.code === 'forbidden' || error.code === 'not_found') return new ServiceError('not_found', MI_PROPIEDAD_NO_ENCONTRADA_MESSAGE)
  if (error.code === 'conflict') {
    return new ServiceError('conflict', error.message.includes('alquilada') ? PUBLICACION_ALQUILADA_MESSAGE : PUBLICACION_ERROR_MESSAGE)
  }
  if (error.code === 'validation' || error.code === 'server') return new ServiceError(error.code, PUBLICACION_ERROR_MESSAGE)
  return error
}