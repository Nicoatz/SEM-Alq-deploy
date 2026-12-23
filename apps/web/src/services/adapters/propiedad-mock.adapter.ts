/**
 * propiedad-mock.adapter.ts — traduce una propiedad del elenco mock a los
 * tipos de vista, y el alta (US-01) a una propiedad del elenco.
 *
 * Qué es: el equivalente, en modo mock, de `propiedad.adapter.ts`. El elenco
 * guarda cada propiedad completa (`PropiedadMock`, como la guardaría el
 * back); las pantallas reciben solo lo que muestran.
 * Cubre: US-34 (`PropiedadResumen`), US-41 (`PropiedadDetalle`), US-02
 * (`PropiedadLocador`) y US-01 (`PropiedadNueva` → `PropiedadMock`).
 * Quién lo usa: la rama mock de `services/propiedades.service.ts` y el
 * catálogo `/design-system`.
 */
import type {
  DisponibilidadPropiedad,
  DuenoPropiedad,
  EstadoPago,
  PropertyStatus,
  PropiedadDetalle,
  PropiedadLocador,
  PropiedadNueva,
  PropiedadResumen,
  PropiedadLocadorDetalle,
  RevisionPropiedad,
} from '@rentar/shared-types'
import type { PropiedadMock } from '@/lib/mocks'
import { neighborhoods } from '@/lib/catalogs/neighborhoods'
import { diasDesde } from '@/lib/utils/fechas'
import { formatExactAddress, formatFloorUnit, separarPisoDepto } from './direccion'
import { estadoDePropiedadNueva, tituloDePropiedadNueva } from './propiedad.adapter'

/** Dirección exacta: "Calle 123, 7° B". Solo para el locador (US-02), nunca en la zona pública. */
export function formatAddress(propiedad: Pick<PropiedadMock, 'street' | 'streetNumber' | 'floor'>): string {
  const base = `${propiedad.street} ${propiedad.streetNumber}`
  return propiedad.floor ? `${base}, ${propiedad.floor}` : base
}

/** URL de la foto principal (US-01: la elegida como principal; si falta, la primera). */
export function mainPhotoSrc(propiedad: Pick<PropiedadMock, 'photos' | 'mainPhotoIndex'>): string {
  return propiedad.photos[propiedad.mainPhotoIndex]?.src ?? propiedad.photos[0]?.src ?? ''
}

/** Todas las fotos, con la principal primero (para el carrusel de la tarjeta). */
export function photosMainFirst(propiedad: Pick<PropiedadMock, 'photos' | 'mainPhotoIndex'>): string[] {
  const principal = mainPhotoSrc(propiedad)
  return [principal, ...propiedad.photos.map((foto) => foto.src).filter((src, index) => index !== propiedad.mainPhotoIndex)]
}

/**
 * `true` si la propiedad aparece en `/buscar` (US-34: "publicadas o
 * publicadas/alquiladas"). Una `alquilada` a secas o una `pausada`, nunca.
 */
export function isSearchable(propiedad: PropiedadMock): propiedad is PropiedadMock & { status: PropiedadResumen['status'] } {
  return propiedad.status === 'publicada' || propiedad.status === 'alquilada_publicada'
}

/**
 * `PropiedadMock` → `PropiedadResumen` (tarjeta de la landing y de `/buscar`).
 * Solo acepta propiedades buscables: filtrar antes con {@link isSearchable}.
 */
export function propiedadMockToResumen(propiedad: PropiedadMock & { status: PropiedadResumen['status'] }): PropiedadResumen {
  return {
    id: propiedad.id,
    title: propiedad.title,
    // Calle y altura, sin piso (ver la NOTA de direccion.ts).
    address: formatExactAddress(propiedad.street, propiedad.streetNumber),
    province: propiedad.province,
    city: propiedad.city,
    neighborhoodSlug: propiedad.neighborhoodSlug,
    neighborhoodName: propiedad.neighborhoodName,
    type: propiedad.type,
    priceMonthly: propiedad.priceMonthly,
    expenses: propiedad.expenses,
    bedrooms: propiedad.bedrooms,
    rooms: propiedad.rooms,
    areaM2: propiedad.totalAreaM2,
    adjustmentIndex: propiedad.adjustmentIndex,
    characteristics: propiedad.characteristics,
    description: propiedad.description,
    availableFrom: propiedad.availableFrom,
    imageSrc: mainPhotoSrc(propiedad),
    photoSrcs: photosMainFirst(propiedad),
    publishedAt: propiedad.publishedAt,
    status: propiedad.status,
  }
}

// ─── Detalle público (US-41) ────────────────────────────────────────────

/**
 * Si una propiedad se puede solicitar (US-41 y US-35): lo mismo que aparece
 * en `/buscar` (publicada o alquilada con fecha de disponibilidad). Una
 * alquilada sin fecha o pausada muestra "Ya no está disponible".
 */
export function disponibilidadDeEstado(status: PropertyStatus): DisponibilidadPropiedad {
  return status === 'publicada' || status === 'alquilada_publicada' ? 'disponible' : 'no_disponible'
}

/**
 * `PropiedadMock` → `PropiedadDetalle` (`/propiedad/[id]`, US-41).
 *
 * - `address` y `floor`: la dirección con el piso, con o sin sesión (US-41;
 *   la aproximada se sacó el 10/12, ver `direccion.ts`).
 *   NOTA: es solo cosmético mientras el back mande la altura y el piso sin
 *   token (HANDOFF §10).
 * - `requiredGuarantees`: las que exige el locador, si el elenco las define.
 * - `owner`: lo arma el service con el elenco de cuentas. Los dueños fuera
 *   del elenco (`otros-locadores`) van con `fullName: null` ("el dueño"): no
 *   se inventan locadores.
 * - `conditions`: plazo, ajuste y depósito (meses × precio) del alta; `null`
 *   si no se cargó ninguno.
 * - `paymentMethods`: los del alta; `null` si no hay ninguno.
 */
export function propiedadMockToDetalle(propiedad: PropiedadMock, owner: DuenoPropiedad): PropiedadDetalle {
  const depositAmount = propiedad.depositMonths === null ? null : propiedad.depositMonths * propiedad.priceMonthly
  const hayCondiciones = propiedad.contractMonths !== null || propiedad.adjustmentEveryMonths !== null || depositAmount !== null
  return {
    id: propiedad.id,
    title: propiedad.title,
    // Con el piso, con o sin sesión (US-41, ver la NOTA de direccion.ts).
    address: formatAddress(propiedad),
    province: propiedad.province,
    city: propiedad.city,
    neighborhoodSlug: propiedad.neighborhoodSlug,
    neighborhoodName: propiedad.neighborhoodName,
    type: propiedad.type,
    priceMonthly: propiedad.priceMonthly,
    expenses: propiedad.expenses,
    bedrooms: propiedad.bedrooms,
    rooms: propiedad.rooms,
    bathrooms: propiedad.bathrooms,
    areaM2: propiedad.totalAreaM2,
    coveredAreaM2: propiedad.coveredAreaM2,
    adjustmentIndex: propiedad.adjustmentIndex,
    characteristics: propiedad.characteristics,
    description: propiedad.description,
    availableFrom: propiedad.availableFrom,
    imageSrc: mainPhotoSrc(propiedad),
    photoSrcs: photosMainFirst(propiedad),
    publishedAt: propiedad.publishedAt,
    status: propiedad.status,
    availability: disponibilidadDeEstado(propiedad.status),
    owner,
    conditions: hayCondiciones
      ? { contractMonths: propiedad.contractMonths, adjustmentEveryMonths: propiedad.adjustmentEveryMonths, depositAmount }
      : null,
    paymentMethods: propiedad.paymentMethods.length > 0 ? propiedad.paymentMethods : null,
    floor: propiedad.floor,
    requiredGuarantees: propiedad.requiredGuarantees ?? [],
  }
}

// ─── Mis propiedades (US-02) ────────────────────────────────────────────

/** Estado del pago de un período, calculado contra hoy (ver `lib/mocks/periodos.mock.ts`). */
export interface EstadoPagoCalculado {
  status: EstadoPago
  /** Días de atraso; solo si está `retrasada`. */
  daysOverdue: number | null
}

/** El cobro del mes de una propiedad, de `periodos.mock.ts`. */
export interface CobroDelMes {
  /** Mes ("AAAA-MM") en que empieza el período. */
  period: string
  /** Fecha ISO de vencimiento. */
  dueDate: string
  /** Fecha ISO del pago; `null` = sin pagar. */
  paidAt: string | null
}

/**
 * Estado del pago del cobro del período (US-02: "al día, con pago
 * pendiente, retrasada"): pagado → al día; sin pagar y sin vencer → con pago
 * pendiente; sin pagar y vencido → retrasada, con los días de atraso.
 */
export function estadoPagoDeCobro(cobro: CobroDelMes): EstadoPagoCalculado {
  if (cobro.paidAt) return { status: 'al_dia', daysOverdue: null }
  const atraso = diasDesde(cobro.dueDate)
  return atraso > 0 ? { status: 'retrasada', daysOverdue: atraso } : { status: 'pago_pendiente', daysOverdue: null }
}

/** Lo que el listado necesita de otros módulos para una propiedad: su cobro del período y sus reclamos. */
export interface DatosAlquilerMock {
  cobro: CobroDelMes | null
  openClaims: number
}

/**
 * El alquiler actual de la propiedad, o `null`. Uno finalizado (el locador lo
 * finalizó: `finalizarContrato`) queda en `rental` como historial del contrato,
 * pero ya no es el alquiler de la propiedad: sin inquilino ni cobro del mes.
 */
export function alquilerVigenteMock(propiedad: Pick<PropiedadMock, 'rental'>): PropiedadMock['rental'] {
  return propiedad.rental && propiedad.rental.contractStatus !== 'finalizado' ? propiedad.rental : null
}

/**
 * Estado a mostrar al dueño (US-02 con US-48), como `estado_publicacion` del back: una propiedad sin
 * aprobar está `pausada` en el elenco, pero se ve "En revisión" o "Rechazada".
 */
export function statusParaElDuenoMock(propiedad: Pick<PropiedadMock, 'status' | 'validacion'>): PropertyStatus {
  if (propiedad.validacion?.estado === 'pendiente') return 'en_revision'
  if (propiedad.validacion?.estado === 'rechazada') return 'rechazada'
  return propiedad.status
}

/** La revisión del administrador de una propiedad del elenco (US-02); `null` si está aprobada. */
function revisionMock(propiedad: Pick<PropiedadMock, 'validacion'>): RevisionPropiedad | null {
  const validacion = propiedad.validacion
  if (!validacion || validacion.estado === 'aprobada') return null
  return {
    alAprobar: validacion.alAprobar,
    rechazo: validacion.estado === 'rechazada' ? { motivo: validacion.rechazo?.motivo || null, fecha: validacion.rechazo?.fecha ?? null } : null,
  }
}

/** `PropiedadMock` → `PropiedadLocador` (fila de `/panel/propiedades`, US-02). */
export function propiedadMockToLocador(propiedad: PropiedadMock, { cobro, openClaims }: DatosAlquilerMock): PropiedadLocador {
  const rental = alquilerVigenteMock(propiedad)
  const pago = rental && cobro ? estadoPagoDeCobro(cobro) : null
  return {
    id: propiedad.id,
    title: propiedad.title,
    address: formatAddress(propiedad),
    neighborhoodSlug: propiedad.neighborhoodSlug,
    neighborhoodName: propiedad.neighborhoodName,
    type: propiedad.type,
    rooms: propiedad.rooms,
    status: statusParaElDuenoMock(propiedad),
    priceMonthly: rental?.currentAmount ?? propiedad.priceMonthly,
    expenses: propiedad.expenses,
    imageSrc: mainPhotoSrc(propiedad),
    publishedAt: propiedad.publishedAt,
    tenantName: rental?.tenantName ?? null,
    contractId: rental?.contractId ?? null,
    paymentStatus: pago?.status ?? null,
    paymentDueDate: rental && cobro ? cobro.dueDate : null,
    paymentPeriod: rental && cobro ? cobro.period : null,
    daysOverdue: pago?.daysOverdue ?? null,
    hasOpenClaims: openClaims > 0,
    openClaims,
    adjustmentIndex: propiedad.adjustmentIndex,
    nextAdjustment:
      rental && propiedad.adjustmentIndex
        ? { date: rental.nextAdjustmentDate, index: propiedad.adjustmentIndex, everyMonths: propiedad.adjustmentEveryMonths ?? 12 }
        : null,
    availableFrom: propiedad.availableFrom,
    revision: revisionMock(propiedad),
  }
}

// ─── Alta (US-01) ───────────────────────────────────────────────────────

/**
 * `PropiedadNueva` (formulario del alta) → `PropiedadMock` (lo que se guarda
 * en `localStorage`).
 *
 * El estado sale de `estadoDePropiedadNueva`: una alquilada con fecha de
 * disponibilidad queda `alquilada_publicada` (aparece en `/buscar`); sin
 * fecha, `alquilada` (no aparece).
 */
export function propiedadNuevaToMock(nueva: PropiedadNueva, ids: { id: string; ownerId: string; publishedAt: string }): PropiedadMock {
  const barrio = neighborhoods.find((item) => item.slug === nueva.neighborhoodSlug)
  return {
    id: ids.id,
    ownerId: ids.ownerId,
    status: estadoDePropiedadNueva(nueva),
    publishedAt: ids.publishedAt,
    availableFrom: nueva.availableFrom,
    title: tituloDePropiedadNueva(nueva),
    street: nueva.street.trim(),
    streetNumber: nueva.streetNumber,
    floor: formatFloorUnit(nueva.floor, nueva.unit),
    province: nueva.province,
    city: nueva.city,
    neighborhoodSlug: nueva.neighborhoodSlug,
    neighborhoodName: barrio?.name ?? nueva.neighborhoodSlug,
    type: nueva.type,
    description: nueva.description.trim(),
    totalAreaM2: nueva.totalAreaM2,
    coveredAreaM2: nueva.coveredAreaM2,
    rooms: nueva.rooms,
    bedrooms: nueva.bedrooms,
    bathrooms: nueva.bathrooms,
    ageYears: nueva.ageYears,
    characteristics: nueva.characteristics,
    photos: nueva.photos.map((foto) => ({ src: foto.src })),
    mainPhotoIndex: nueva.mainPhotoIndex,
    priceMonthly: nueva.priceMonthly,
    expenses: nueva.expenses,
    adjustmentIndex: nueva.adjustmentIndex,
    adjustmentEveryMonths: nueva.adjustmentEveryMonths,
    paymentMethods: nueva.paymentMethods,
    dailyInterestPct: nueva.dailyInterestPct,
    graceDays: nueva.graceDays,
    contractMonths: nueva.contractMonths,
    depositMonths: nueva.depositMonths,
    requiredGuarantees: nueva.requiredGuarantees,
    rental: null,
  }
}

// ─── Detalle del locador y edición (US-03, US-04) ───────────────────────

/**
 * `PropiedadMock` → los datos con la forma del alta (`PropiedadNueva`), para
 * la ficha del detalle y el formulario de edición. El piso guardado ("7° B")
 * se separa en piso y depto; cada foto recibe un id local (`foto-<n>`).
 */
function valoresDeAlta(propiedad: PropiedadMock): PropiedadNueva {
  const { floor, unit } = separarPisoDepto(propiedad.floor)
  return {
    type: propiedad.type,
    street: propiedad.street,
    streetNumber: propiedad.streetNumber,
    floor,
    unit,
    neighborhoodSlug: propiedad.neighborhoodSlug,
    city: propiedad.city,
    province: propiedad.province,
    rooms: propiedad.rooms,
    bedrooms: propiedad.bedrooms,
    bathrooms: propiedad.bathrooms,
    ageYears: propiedad.ageYears,
    totalAreaM2: propiedad.totalAreaM2,
    coveredAreaM2: propiedad.coveredAreaM2,
    characteristics: propiedad.characteristics,
    description: propiedad.description,
    // Una alquilada con fecha (`alquilada_publicada`) es, en el alta, `alquilada` + `availableFrom`.
    // NOTA: el elenco guarda las sin aprobar como `pausada` (la revisión va en `validacion`); los otros
    // dos estados se cubren igual, por si alguien los guarda a mano.
    status:
      propiedad.status === 'alquilada_publicada'
        ? 'alquilada'
        : propiedad.status === 'en_revision' || propiedad.status === 'rechazada'
          ? 'pausada'
          : propiedad.status,
    availableFrom: propiedad.availableFrom,
    photos: propiedad.photos.map((foto, index) => ({ id: `foto-${index + 1}`, src: foto.src, name: `Foto ${index + 1}` })),
    mainPhotoIndex: propiedad.mainPhotoIndex,
    priceMonthly: propiedad.priceMonthly,
    expenses: propiedad.expenses,
    dailyInterestPct: propiedad.dailyInterestPct,
    graceDays: propiedad.graceDays,
    paymentMethods: propiedad.paymentMethods,
    adjustmentIndex: propiedad.adjustmentIndex,
    adjustmentEveryMonths: propiedad.adjustmentEveryMonths,
    depositMonths: propiedad.depositMonths,
    contractMonths: propiedad.contractMonths,
    requiredGuarantees: propiedad.requiredGuarantees ?? [],
  }
}

/**
 * `true` si la propiedad está alquilada (`alquilada` o `alquilada_publicada`, el
 * `alquilado` y `publicado/alquilado` de `estado_alquiler`), tenga o no un
 * contrato cargado. Es la regla del back para no dejar editar (US-03) ni
 * eliminar (US-04), y con la que el adaptador real arma `activeContract`.
 * NOTA (PROP-14): antes el mock miraba solo si había un contrato vigente, y una
 * propiedad dada de alta como "Alquilada" (sin contrato) se editaba y se
 * eliminaba, mientras en real daba 409.
 */
export function estaAlquiladaMock(propiedad: Pick<PropiedadMock, 'status'>): boolean {
  return propiedad.status === 'alquilada' || propiedad.status === 'alquilada_publicada'
}

/**
 * `PropiedadMock` → `PropiedadLocadorDetalle`, con las mismas reglas que la
 * rama real (`propiedad.adapter.ts#misAlquileresDetalleToPropiedadLocadorDetalle`):
 * dirección EXACTA y el contrato vigente, si lo hay.
 */
export function propiedadMockToDetalleLocador(propiedad: PropiedadMock): PropiedadLocadorDetalle {
  const rental = alquilerVigenteMock(propiedad)
  return {
    id: propiedad.id,
    title: propiedad.title,
    address: formatAddress(propiedad),
    neighborhoodName: propiedad.neighborhoodName,
    status: statusParaElDuenoMock(propiedad),
    publishedAt: propiedad.publishedAt || null,
    values: valoresDeAlta(propiedad),
    // Como el real (`misAlquileresItemToDetalleResponse`): sale del estado, y los datos del
    // contrato solo si el elenco lo tiene (una "Alquilada" del alta queda sin locatario ni fechas).
    activeContract: estaAlquiladaMock(propiedad)
      ? {
          id: rental?.contractId ?? '',
          tenantName: rental?.tenantName ?? null,
          endDate: rental?.endDate ?? null,
          nextAdjustmentDate: rental && propiedad.adjustmentIndex ? rental.nextAdjustmentDate : null,
          currentAmount: rental?.currentAmount ?? null,
        }
      : null,
    revision: revisionMock(propiedad),
  }
}

/**
 * Los datos del inmueble que deja cambiar `/editar` (US-03): los mismos que
 * guarda `PUT /inmuebles/:id` en real. Quedan afuera el estado y las
 * condiciones del contrato (solo lectura).
 */
const CAMPOS_EDITABLES: (keyof PropiedadNueva)[] = [
  'type', 'street', 'streetNumber', 'floor', 'unit', 'neighborhoodSlug', 'city', 'province',
  'rooms', 'bedrooms', 'bathrooms', 'ageYears', 'totalAreaM2', 'coveredAreaM2', 'characteristics',
  'description', 'availableFrom', 'photos', 'mainPhotoIndex', 'priceMonthly', 'requiredGuarantees',
]

/**
 * Aplica la edición (US-03) sobre una propiedad del elenco, con las mismas
 * reglas que el `PUT` real: de `editada` se toman solo los campos del inmueble
 * que cambiaron respecto de `guardada` (la precarga de la pantalla); el
 * estado, las condiciones y lo que no se tocó quedan como estaban guardados.
 * Se arma la propiedad completa con las reglas del alta (`propiedadNuevaToMock`)
 * y se conserva lo que el alta no maneja: id, dueño, fecha de alta, título y alquiler.
 * NOTA: el título no se recalcula: los del elenco son descriptivos ("1
 * dormitorio en planta baja con cochera") y no salen de los campos.
 */
export function aplicarCambiosMock(propiedad: PropiedadMock, guardada: PropiedadNueva, editada: PropiedadNueva): PropiedadMock {
  const cambiados = CAMPOS_EDITABLES.filter((campo) => JSON.stringify(guardada[campo]) !== JSON.stringify(editada[campo]))
  const cambios: Partial<PropiedadNueva> = Object.fromEntries(cambiados.map((campo) => [campo, editada[campo]]))
  const completa: PropiedadNueva = { ...valoresDeAlta(propiedad), ...cambios }
  const actualizada = propiedadNuevaToMock(completa, { id: propiedad.id, ownerId: propiedad.ownerId, publishedAt: propiedad.publishedAt })
  // La revisión (US-01, US-48) no la maneja el alta: se conserva (US-03 la cambia aparte, si corresponde).
  return { ...actualizada, title: propiedad.title, rental: propiedad.rental, validacion: propiedad.validacion }
}
