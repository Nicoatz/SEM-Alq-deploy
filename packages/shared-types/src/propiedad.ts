/**
 * propiedad.ts — propiedades tal como las muestra el frontend.
 *
 * Qué es: TIPOS DE VISTA DEL FRONT. El back guarda una propiedad repartida
 * en varias tablas (`inmueble`, `publicacion`, `contrato`, catálogos de
 * tipo/tag/servicio — ver los modelos del back en `index.ts`). Las pantallas
 * no conocen esas tablas: reciben estos tipos ya armados por los adaptadores
 * de `apps/web/src/services/adapters/propiedad.adapter.ts`.
 *
 * Quién lo usa: `@rentar/ui` (`PropertyCard`, `HeroSearch`, `SearchSidebarFilters`) y las
 * pantallas de la landing, `/buscar` (US-34), `/propiedad/[id]` (US-41),
 * `/panel/propiedades` (US-02) y `/panel/propiedades/nueva` (US-01).
 */
import type { GarantiaOfrecida } from './solicitud'
import type { PropertyStatus } from './status'

/**
 * Tipología de la propiedad (US-01: casa, departamento, monoambiente; el
 * back además tiene PH).
 * Adaptador: `propiedad.adapter.ts#propertyTypeFromTipoId` ↔ `tipo_inmueble.id`.
 */
export type PropertyType = 'departamento' | 'casa' | 'ph' | 'monoambiente'

/**
 * Índice legal de ajuste periódico del alquiler en Argentina: IPC (INDEC) o
 * ICL (BCRA) — los dos únicos índices habilitados para contratos de alquiler.
 * El back lo guarda en `contrato.indice_aumento` (id de `tipo_indice`: ICL 1,
 * IPC 2). NOTA: la base además tiene CAC (3), que el front no ofrece.
 */
export type AdjustmentIndex = 'IPC' | 'ICL'

/**
 * Clave de una característica opcional de la propiedad (los "tags" de US-01).
 * Adaptador: `propiedad.adapter.ts#characteristicFromTagId` ↔ `tag_inmueble.id`.
 * NOTA: son las 5 de `tags_inmueble`. "Gas natural" (id 5) se sumó en la base
 * el 09/12 (BUG-10, SCRUM-250). No hay "Apto profesional": RentAR es solo
 * alquiler residencial, no de locales ni oficinas.
 */
export type CharacteristicKey = 'amoblado' | 'mascotas' | 'cochera' | 'balcon' | 'gas'

/** Opción de característica tal como se muestra en filtros y tarjetas. */
export interface CharacteristicOption {
  key: CharacteristicKey
  label: string
}

/**
 * Medio de pago que el locador acepta para el alquiler (US-01: "métodos de
 * pago preferidos", al menos uno).
 * NOTA: las dos opciones de MercadoPago (débito y crédito, marcadas como
 * "Simulado") se sacaron del front el 09/12 por pedido del PO: la pasarela
 * no está integrada. La tabla `medio_pago` del back sigue teniendo
 * "Mercado Pago" (id 3) y "Débito automático" (id 4); el front los descarta
 * al leer (ver `propiedad.adapter.ts#medioPagoFromId`) y nunca los manda.
 * TODO(db): la tabla `medio_pago` no guarda el recargo.
 */
export type MedioPagoPreferido = 'transferencia' | 'efectivo'

/**
 * Un medio de pago habilitado, con el recargo que se le traslada al
 * locatario si lo elige (Alta de propiedad · 04: "Cómo acepta que te paguen").
 */
export interface MedioPagoConRecargo {
  method: MedioPagoPreferido
  /** Recargo en %, de 0 a 3. `0` = el medio se ofrece sin costo extra. */
  surchargePct: number
}

/** Estado del pago del alquiler de una propiedad alquilada (US-02). */
export type EstadoPago = 'al_dia' | 'pago_pendiente' | 'retrasada'

/**
 * Una propiedad buscable, tal como se ve en una tarjeta de la landing y de
 * `/buscar` (US-34).
 *
 * Adaptador: `propiedad.adapter.ts#inmuebleDisponibleToPropiedadResumen`
 * (cada item de `GET /inmuebles/disponibles` → `PropiedadResumen`). Los
 * campos que el back todavía no devuelve están marcados en ese adaptador.
 */
export interface PropiedadResumen {
  id: string
  /** Título de la publicación, ej. "Monoambiente luminoso a metros de Plaza España". */
  title: string
  /**
   * Calle y altura, ej. "Rondeau 480" (US-34: dirección visible). El piso va
   * aparte, en el detalle. NOTA: hasta el 10/12 era la aproximada ("Rondeau
   * al 400"); se sacó porque el back ya manda la altura y confundía.
   */
  address: string
  province: string
  city: string
  neighborhoodSlug: string
  neighborhoodName: string
  type: PropertyType
  /** Monto mensual del alquiler, en pesos (US-34: precio visible). */
  priceMonthly: number
  /**
   * Expensas mensuales, en pesos (US-34: expensas visibles). `0` = sin
   * expensas; `null` = no informadas (el back todavía no las devuelve): en
   * ese caso no se muestra nada, en vez de decir "Sin expensas".
   */
  expenses: number | null
  bedrooms: number
  rooms: number
  /** Superficie total en m² (US-34: m² visibles). */
  areaM2: number
  /** `null` si el locador no cargó índice (es opcional en US-01). */
  adjustmentIndex: AdjustmentIndex | null
  characteristics: CharacteristicKey[]
  /** Descripción libre (US-34: descripción visible). */
  description: string
  /**
   * Fecha ISO desde la que se puede alquilar (US-34: fecha de
   * disponibilidad visible). `null` = disponible ya.
   */
  availableFrom: string | null
  /** URL de la foto principal (US-01: la primera foto cargada, cambiable). */
  imageSrc: string
  /** Todas las fotos, empezando por la principal (el carrusel de la tarjeta). */
  photoSrcs: string[]
  /** Fecha ISO de publicación; se usa para ordenar por "más recientes". */
  publishedAt: string
  /** Solo los dos estados buscables: una propiedad `alquilada` o `pausada` nunca llega acá. */
  status: Extract<PropertyStatus, 'publicada' | 'alquilada_publicada'>
}

/**
 * Si la publicación se puede solicitar (US-41 y US-35). `disponible` =
 * `publicada` o `alquilada_publicada` (esta última muestra "Disponible desde
 * dd/mm"); `no_disponible` = `alquilada` sin fecha o `pausada` (el detalle
 * muestra "Ya no está disponible").
 */
export type DisponibilidadPropiedad = 'disponible' | 'no_disponible'

/**
 * El dueño de una publicación, tal como lo ve el detalle público (US-41).
 * Sin teléfono ni email: el contacto se habilita recién cuando acepta la
 * solicitud (Flujo de solicitudes · 07, "Privacidad").
 */
export interface DuenoPropiedad {
  id: string
  /**
   * Nombre y apellido. `null` si no se conoce: la pantalla dice "el dueño" y
   * la tarjeta va sin nombre (nunca se inventa uno).
   */
  fullName: string | null
}

/**
 * Condiciones del contrato que el locador cargó en el alta (US-01, paso 4),
 * tal como las muestra el detalle (US-41: "Condiciones del contrato"). Cada
 * campo es `null` si no se cargó.
 */
export interface CondicionesContrato {
  /** Duración del contrato en meses. */
  contractMonths: number | null
  /** Cada cuántos meses se ajusta por el índice (1 a 12). */
  adjustmentEveryMonths: number | null
  /** Depósito, en pesos. */
  depositAmount: number | null
}

/**
 * Una publicación vista en su página de detalle, `/propiedad/[id]` (US-41
 * Consultar detalle de propiedad). Reutiliza los campos de
 * {@link PropiedadResumen} (título, barrio, tipo, m², índice,
 * características, descripción, fotos y disponibilidad) y suma lo que solo
 * muestra el detalle.
 *
 * `address` es la dirección con el piso ("Rondeau 480, PB"), con o sin sesión
 * (US-41; desde el 10/12, ver `services/adapters/direccion.ts`).
 *
 * Adaptadores: `propiedad.adapter.ts#inmuebleDetalleToPropiedadDetalle`
 * (rama real, `GET /inmuebles/disponibles/:id`) y
 * `propiedad-mock.adapter.ts#propiedadMockToDetalle` (elenco).
 */
export interface PropiedadDetalle extends Omit<PropiedadResumen, 'priceMonthly' | 'status'> {
  /**
   * Alquiler mensual. `null` si el back no lo informa (publicación sin
   * contrato cargado): la pantalla muestra "Consultar".
   */
  priceMonthly: number | null
  /** Cualquiera de los cuatro estados: el detalle también se abre para una que ya no está disponible. */
  status: PropertyStatus
  /** Derivado de `status`: si se puede solicitar. */
  availability: DisponibilidadPropiedad
  bathrooms: number
  /** Superficie cubierta en m² (`areaM2`, heredado, es la total). */
  coveredAreaM2: number
  /** `null` si no se conoce (ver {@link DuenoPropiedad}). */
  owner: DuenoPropiedad | null
  /** `null` si no se conocen: la sección "Condiciones del contrato" no se muestra. */
  conditions: CondicionesContrato | null
  /** `null` si no se conocen: la sección "Cómo se paga" no se muestra. */
  paymentMethods: MedioPagoConRecargo[] | null
  /** Piso y depto ("7° B", "PB"); `null` si no tiene. */
  floor: string | null
  /**
   * Garantías que exige el locador (SCRUM-256). Si exige alguna, el
   * postulante tiene que adjuntar al menos un PDF al solicitar. Vacío = no
   * exige ninguna.
   */
  requiredGuarantees: GarantiaOfrecida[]
}

/**
 * Próximo ajuste del monto de un alquiler vigente (US-02: "fecha del
 * próximo ajuste y el tipo de ajuste").
 */
export interface ProximoAjuste {
  /** Fecha ISO del ajuste. */
  date: string
  index: AdjustmentIndex
  /** Cada cuántos meses se ajusta (US-01: de 1 a 12), ej. `12` = anual. */
  everyMonths: number
}

/**
 * Una propiedad del locador en sesión, tal como se ve en `/panel/propiedades`
 * (US-02): cualquier estado, con los datos del alquiler si está alquilada.
 *
 * Adaptador: `propiedad.adapter.ts#misAlquileresItemToPropiedadLocador`
 * (`MisAlquileresItem` → `PropiedadLocador`).
 */
export interface PropiedadLocador {
  id: string
  title: string
  /** Dirección EXACTA, ej. "Obispo Trejo 1250, 7° B": la ve solo su dueño. */
  address: string
  neighborhoodSlug: string
  neighborhoodName: string
  type: PropertyType
  rooms: number
  /** Estado de la publicación (US-02: publicada, pausada, alquilada, alquilada/publicada). */
  status: PropertyStatus
  priceMonthly: number
  expenses: number
  imageSrc: string
  /** Fecha ISO de alta; ordena "Más recientes". */
  publishedAt: string
  /** Nombre del locatario; solo para alquiladas (US-02). */
  tenantName: string | null
  /**
   * Id del contrato vigente, para "Ver contrato" (`/panel/contratos/[id]`,
   * US-07; tanda 4 del Sprint 3). `null` si no está alquilada o no se sabe.
   */
  contractId: string | null
  /** Estado del pago del período actual; solo para alquiladas (US-02). */
  paymentStatus: EstadoPago | null
  /** Vencimiento (fecha ISO) del período actual; solo para alquiladas. */
  paymentDueDate: string | null
  /**
   * Mes ("AAAA-MM") en que empieza ese período; solo para alquiladas. No se
   * deduce del vencimiento: puede caer en el mes siguiente (US-08).
   */
  paymentPeriod: string | null
  /** Días de atraso; solo si `paymentStatus` es `retrasada`. */
  daysOverdue: number | null
  /** Si tiene reclamos sin resolver (US-02: "si posee reclamos no resueltos"). */
  hasOpenClaims: boolean
  /**
   * Cuántos reclamos sin resolver tiene, si se sabe. `null` = hay (o no) pero
   * no se sabe la cantidad: el back real manda solo sí/no
   * (`posee_reclamos_no_resueltos`). En modo mock se sabe la cantidad.
   */
  openClaims: number | null
  /** Índice cargado en el alta (US-01, opcional); en las no alquiladas se aplica "al firmar". */
  adjustmentIndex: AdjustmentIndex | null
  /** Próximo ajuste; solo para alquiladas con contrato vigente (US-02). */
  nextAdjustment: ProximoAjuste | null
  /** Fecha ISO desde la que vuelve a estar disponible, si se cargó (US-01). */
  availableFrom: string | null
  /** US-02: la revisión del administrador, si está `en_revision` o `rechazada`; si no, `null`. */
  revision: RevisionPropiedad | null
}

/**
 * La revisión del administrador de una propiedad que todavía no está aprobada (US-01, US-48,
 * US-02). `null` en una aprobada.
 * Adaptadores: `propiedad.adapter.ts#revisionDeItem` (de `estado_al_aprobar` y `rechazo` de
 * `GET /mis-alquileres`) y `propiedad-mock.adapter.ts` (de `validacion` del elenco).
 */
export interface RevisionPropiedad {
  /** Qué pasa cuando la aprueben: se publica sola o queda pausada (lo que eligió el locador). */
  alAprobar: 'publicada' | 'pausada' | null
  /** Solo en una rechazada: el motivo que escribió el administrador y cuándo (fecha ISO). */
  rechazo: { motivo: string | null; fecha: string | null } | null
}

/**
 * Conteos de propiedades del locador para las StatCards del panel de inicio
 * (sin US en Sprint 0, mapa A3). Es el DTO de `GET /mis-alquileres/resumen`
 * tal cual (por eso en snake_case): solo cuenta las propiedades activas.
 *
 * TODO(backend): `nuevas_este_mes` llega siempre `null` en real (el back dice
 * que falta la fecha de alta), así que el "+N este mes" solo se ve en mock.
 */
export interface ResumenMisAlquileresLocador {
  total: number
  alquiladas: number
  publicadas: number
  nuevas_este_mes: number | null
}

/**
 * Estado de la publicación que se elige en el alta (US-01: "publicado,
 * pausado o alquilado"). `alquilada_publicada` no se elige a mano: la
 * calcula el sistema (ver `PropertyStatus`).
 */
export type EstadoPublicacionAlta = Extract<PropertyStatus, 'publicada' | 'pausada' | 'alquilada'>

/**
 * Una foto cargada en el alta. `src` es una data URL en modo mock.
 * TODO(db): con el back real, cada foto se sube al bucket `fotos-propiedades`
 * de Supabase Storage (todavía no existe) y al back viaja su URL pública
 * (`propiedades.service.ts#subirFotoPropiedad`).
 */
export interface FotoNueva {
  id: string
  src: string
  /** Nombre del archivo original, para el texto alternativo y la revisión. */
  name: string
  /**
   * Peso en KB, solo en las fotos ya guardadas (vienen del back). La edición
   * (US-03) lo reenvía tal cual si cambia la lista de fotos: el `PUT` exige
   * peso mayor que 0. Las fotos nuevas no lo traen (lo da la subida).
   */
  sizeKb?: number
  /** Formato (`jpg` o `png`), solo en las fotos ya guardadas; ver {@link FotoNueva.sizeKb}. */
  format?: string
}

/**
 * Los datos del alta de una propiedad (US-01), tal como los arma el
 * formulario de `/panel/propiedades/nueva`. El service los traduce al
 * cuerpo que espera el back (`propiedad.adapter.ts#propiedadNuevaToCreateInmueble`).
 */
export interface PropiedadNueva {
  // Paso 1 · Tipo y ubicación
  type: PropertyType
  street: string
  streetNumber: number
  /** Piso, ej. "7". Opcional. */
  floor: string | null
  /** Departamento, ej. "B". Opcional. */
  unit: string | null
  neighborhoodSlug: string
  city: string
  province: string

  // Paso 2 · Características
  rooms: number
  bedrooms: number
  bathrooms: number
  /** Antigüedad en años (opcional). */
  ageYears: number | null
  totalAreaM2: number
  coveredAreaM2: number
  characteristics: CharacteristicKey[]
  description: string
  status: EstadoPublicacionAlta
  /**
   * Fecha ISO desde la que vuelve a estar disponible (US-01: opcional). Una
   * `alquilada` con fecha queda `alquilada_publicada` y aparece en `/buscar`.
   */
  availableFrom: string | null

  // Paso 3 · Fotos
  photos: FotoNueva[]
  /** Índice de la principal dentro de `photos` (US-01: la primera, cambiable). */
  mainPhotoIndex: number

  // Paso 4 · Condiciones
  priceMonthly: number
  expenses: number
  /** Interés por día de atraso en %; `null` si no se cobra. */
  dailyInterestPct: number | null
  /** Días de gracia; obligatorios si hay interés por día (US-01). */
  graceDays: number | null
  paymentMethods: MedioPagoConRecargo[]
  adjustmentIndex: AdjustmentIndex | null
  /** Cada cuántos meses se ajusta (1 a 12); `null` si no se cargó. */
  adjustmentEveryMonths: number | null
  /** Depósito, en meses de alquiler; `null` si no se pide. */
  depositMonths: number | null
  /** Duración del contrato en meses; `null` si no se cargó. */
  contractMonths: number | null
  /**
   * Garantías que exige el locador (SCRUM-256: "al cargar o modificar la
   * propiedad"). Vacío = no exige ninguna.
   */
  requiredGuarantees: GarantiaOfrecida[]
}

/** El contrato vigente de una propiedad, para el encabezado del detalle del locador. */
export interface ContratoVigenteResumen {
  /** Ej. "CT-2026-0148". */
  id: string
  /**
   * Nombre del locatario (US-02); `null` si el back no lo informa (un
   * contrato vigente sin locatario cargado en `contrato_x_usuario`).
   */
  tenantName: string | null
  /**
   * Fecha ISO de fin del contrato; `null` si el back no la manda.
   * NOTA: hoy `GET /mis-alquileres` no devuelve `fecha_fin_contrato`, así que
   * con el back real siempre llega `null` (el elenco sí la trae).
   */
  endDate: string | null
  /** Fecha ISO del próximo ajuste por índice; `null` si no se conoce. */
  nextAdjustmentDate: string | null
  /** Monto mensual vigente; `null` si no se conoce. */
  currentAmount: number | null
}

/**
 * Una propiedad del locador en sesión, vista en su detalle,
 * `/panel/propiedades/[id]` (US-03 y US-04, numeración de Jira).
 *
 * NOTA: a diferencia del detalle público, acá la dirección es la EXACTA: la
 * ve solo su dueño.
 * Adaptador: `propiedad.adapter.ts#misAlquileresDetalleToPropiedadLocadorDetalle`
 * (rama real, `GET /mis-alquileres/:id`, propuesto) y
 * `propiedad-mock.adapter.ts#propiedadMockToDetalleLocador` (elenco).
 */
export interface PropiedadLocadorDetalle {
  id: string
  /** Título de la publicación, ej. "1 dormitorio en planta baja con cochera". */
  title: string
  /** Dirección EXACTA, ej. "Rondeau 480, PB". */
  address: string
  neighborhoodName: string
  /** Estado real de la publicación (con `alquilada_publicada`). */
  status: PropertyStatus
  /** Fecha ISO de alta; `null` si el back no la manda. */
  publishedAt: string | null
  /**
   * Los datos tal como los carga el alta (US-01). La ficha del detalle y el
   * formulario de edición (US-03) salen de acá, así nunca se contradicen.
   */
  values: PropiedadNueva
  /**
   * Contrato vigente, o `null`. Con contrato vigente no se puede modificar el
   * precio ni el ajuste (los fija el contrato) y no se puede eliminar la
   * propiedad (decisión del PO, tanda 3 del Sprint 2).
   */
  activeContract: ContratoVigenteResumen | null
  /** US-02/US-03: la revisión del administrador, si está `en_revision` o `rechazada`; si no, `null`. */
  revision: RevisionPropiedad | null
}
