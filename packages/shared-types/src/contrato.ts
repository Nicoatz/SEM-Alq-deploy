/**
 * contrato.ts — el contrato de alquiler, tal como lo ven la pestaña Contratos
 * de la propiedad, el detalle y el alta en 4 pasos.
 *
 * Qué es: TIPOS DE VISTA DEL FRONT. Cubren US-05 Registrar contrato de
 * alquiler (listado, inicio desde una solicitud aceptada, alta y borrador) y
 * US-07 Firmar contrato de alquiler (detalle, firmantes y firma).
 * No confundir con `CondicionesContrato` de `propiedad.ts`: esas son las
 * condiciones que el locador cargó al PUBLICAR (US-01); acá están las del
 * contrato real con un locatario.
 *
 * Adaptador que los produce: `apps/web/src/services/adapters/contrato.adapter.ts`
 * (contra los DTO PROPUESTOS de `/contratos`, ver `docs/api-endpoints.md`,
 * "Contratos").
 *
 * NOTA de privacidad: el DNI de las partes y de los garantes se ve en el
 * alta (pasos 1 y 4), nunca en el listado: `ContratoResumen` no lo trae.
 *
 * Quién lo usa: `apps/web/src/services/contratos.service.ts`,
 * `apps/web/src/lib/contratos/*` y `apps/web/src/components/contratos/*`.
 */
import type { AdjustmentIndex, MedioPagoConRecargo, MedioPagoPreferido } from './propiedad'
import type { GarantiaOfrecida, GarantiaPdf } from './solicitud'
import type { ContractStatus, SignatureStatus } from './status'

/**
 * Índice de ajuste del contrato (US-05: "Sin ajuste, ICL, IPC o CAC").
 * NOTA: el de la publicación (`AdjustmentIndex`) no tiene CAC ni "sin ajuste".
 */
export type IndiceContrato = 'sin_ajuste' | 'ICL' | 'IPC' | 'CAC'

/**
 * Cada cuántos meses se ajusta: un entero de 1 a 12.
 * BUG-16 (SCRUM-258, 09/12): el contrato reutiliza el período que se cargó al
 * publicar la propiedad, que US-01 permite de 1 a 12 meses. Antes eran solo
 * "trimestral, semestral o anual" (3, 6 o 12).
 */
export type PeriodicidadAjuste = number

/** Una de las dos partes que firman: el locador o el locatario (US-05, paso 1: solo lectura). */
export interface ParteContrato {
  /** Id del usuario, como texto. */
  userId: string
  nombre: string
  apellido: string
  /** DNI; `null` si el perfil no lo tiene. Dato sensible: solo en el alta. */
  dni: string | null
  email: string
  /** E.164 (`+543515550101`); `null` si no tiene. */
  telefono: string | null
}

/**
 * Un garante (US-05: "nombre y apellido, DNI y correo electrónico; los tres
 * datos son obligatorios"). Decisión del PO: en el Sprint 3 es un dato del
 * contrato y NO firma.
 */
export interface GaranteContrato {
  /** Clave local para la lista (no la manda el back). */
  key: string
  fullName: string
  /** 7 u 8 dígitos. Dato sensible: solo en el alta. */
  dni: string
  email: string
}

/**
 * Condiciones del contrato (US-05, paso 2). En un borrador cualquier campo
 * puede faltar (`null`): se validan todas al avanzar del paso y al enviar.
 */
export interface CondicionesNuevoContrato {
  /** Fecha ISO de inicio; no anterior a hoy. */
  startDate: string | null
  /** Duración en meses, entero mayor a 0 (24 por defecto). */
  durationMonths: number | null
  /** Monto inicial mensual, entero mayor a 0 (por defecto, el precio publicado). */
  initialAmount: number | null
  /** Depósito en garantía, entero mayor o igual a 0 (por defecto, un mes). */
  deposit: number | null
  /** US-05: plazo de vencimiento del pago, en días, de 1 a 28 (10 por defecto). No es el día del mes. */
  paymentTermDays: number | null
  adjustmentIndex: IndiceContrato
  /** Solo si el índice no es `sin_ajuste`; si no, `null`. */
  adjustmentPeriod: PeriodicidadAjuste | null
  /**
   * BUG-17 (SCRUM-261): medios de pago del contrato, al menos uno. Arrancan con
   * los de la publicación (el back los copia al crear el borrador) y se pueden
   * cambiar sin tocar la propiedad.
   */
  paymentMethods: MedioPagoPreferido[]
  /** BUG-17: días de gracia antes del interés; obligatorio si hay interés. `null` si no se cargaron. */
  graceDays: number | null
  /** BUG-17: interés por día de atraso en %; `null` (o 0) si no se cobra. */
  dailyInterestPct: number | null
}

/**
 * Condiciones de cobro que el locador cargó en la propiedad. NOTA: desde
 * BUG-17 (SCRUM-261) el alta del contrato las edita en `CondicionesNuevoContrato`;
 * esto queda para el detalle y la ficha, que las muestran en solo lectura.
 */
export interface CondicionesCobroPropiedad {
  paymentMethods: MedioPagoConRecargo[]
  /** Días de gracia; `null` si no se cargaron. */
  graceDays: number | null
  /** Interés por día de atraso en %; `null` si no se cobra. */
  dailyInterestPct: number | null
}

/** La propiedad del contrato, con lo que necesita el alta. */
export interface PropiedadDelContrato {
  id: string
  /** Dirección EXACTA con el piso (es del locador): "Rondeau 480, PB". */
  address: string
  neighborhoodName: string
  /** Precio publicado: el monto inicial por defecto (US-05). `null` si no tiene. */
  priceMonthly: number | null
  /** Índice de la publicación: se precarga en el paso 2 (decisión del PO). */
  adjustmentIndex: AdjustmentIndex | null
  cobro: CondicionesCobroPropiedad
  /** Foto principal (URL); `null` si no tiene. La muestra la ficha del locatario (US-27). */
  photoSrc: string | null
}

/** El PDF del contrato (US-05, paso 3). */
export interface PdfContrato {
  nombre: string
  tamanoBytes: number
  /** Fecha y hora ISO de la subida; `null` si no se registró. */
  subidoEl: string | null
  /** URL para verlo. En real es firmada y vence a los 5 minutos. */
  url: string
}

/**
 * Un contrato en el alta: lo que se carga en los 4 pasos, guardado o no.
 * `id` es `null` hasta guardar el primer borrador.
 */
export interface ContratoBorrador {
  id: string | null
  /** `CT-AAAA-NNNN`; `null` mientras es borrador (se asigna al enviar a firmar). */
  code: string | null
  status: ContractStatus
  /** Solicitud aceptada de la que nace (US-05: "una solicitud aceptada puede originar un solo contrato"). */
  solicitudId: string
  /** Fecha ISO en que se aceptó la solicitud (aviso del paso 1). */
  solicitudAceptadaEl: string | null
  propiedad: PropiedadDelContrato
  locador: ParteContrato
  locatario: ParteContrato
  /**
   * Garantías que el locatario marcó en su solicitud. Histórico: desde el
   * 09/12 (SCRUM-256) no se marcan; solo las solicitudes viejas las traen.
   */
  garantiasOfrecidas: GarantiaOfrecida[]
  /** Garantías que exige la propiedad (SCRUM-256): se toman de la publicación, no se cargan acá. */
  garantiasExigidas: GarantiaOfrecida[]
  /** PDF de garantía que el locatario adjuntó a la solicitud y que pasan al contrato (SCRUM-256). */
  garantiasPdf: GarantiaPdf[]
  /**
   * `true` si la propiedad exige "Garante con recibo de sueldo": solo entonces el
   * contrato lleva garantes (al menos uno). Si no, no se pueden cargar (el back
   * responde `FALTAN_GARANTES` o `GARANTES_NO_EXIGIDOS`).
   */
  requiereGarantes: boolean
  garantes: GaranteContrato[]
  condiciones: CondicionesNuevoContrato
  /** Paso en que quedó (0 a 3), para retomarlo (US-05: "un borrador se puede retomar desde el paso en que quedó"). */
  ultimoPaso: number
  /** El PDF cargado en el paso 3; `null` si todavía no hay. */
  pdf: PdfContrato | null
  /** US-06: la fecha de inicio guardada quedó en el pasado: hay que pedir una nueva antes de volver a enviar. */
  fechaInicioVencida: boolean
  /** Fecha ISO de fin (inicio + duración); `null` si faltan datos. */
  endDate: string | null
}

/** Lo que cambió de un borrador: solo eso viaja al back (reenviar una fecha vencida da 400). */
export interface CambiosBorrador {
  /** Paso en que quedó, de 0 a 3. */
  paso?: number
  condiciones?: Partial<CondicionesNuevoContrato>
  /** Reemplaza la lista completa. */
  garantes?: GaranteContrato[]
}

/** Base de una fila de Mis alquileres (US-27) y de la rama mock de US-43. Sin DNI ni datos de contacto. */
export interface ContratoResumen {
  id: string
  /** `null` en los borradores. */
  code: string | null
  status: ContractStatus
  propertyId: string
  /** Dirección exacta con el piso (el listado es del locador). */
  propertyAddress: string
  neighborhoodName: string
  /** Nombre y apellido del locatario. */
  tenantName: string
  /** Monto mensual actual; en un borrador, el inicial cargado (o `null`). */
  currentAmount: number | null
  startDate: string | null
  endDate: string | null
  adjustmentIndex: IndiceContrato | null
  /** Fecha ISO del próximo ajuste; `null` si no hay (sin ajuste, finalizado o borrador incompleto). */
  nextAdjustmentDate: string | null
  /** Solicitud de origen; `null` en los contratos anteriores a US-05. */
  solicitudId: string | null
}

/** Una firma en la pestaña Contratos (US-43: quién firmó, con fecha y hora, y quién falta). */
export type FirmaDePropiedad = Pick<FirmanteContrato, 'key' | 'rol' | 'nombre' | 'estado' | 'firmadoEl'>

/** Un contrato en la pestaña Contratos de una propiedad (US-43). Sin DNI ni datos de contacto. */
export interface ContratoDePropiedad {
  id: string
  /** `null` en un borrador sin código ("Borrador sin código"). */
  code: string | null
  status: ContractStatus
  /** Nombre y apellido del locatario; `null` si no hay uno cargado. */
  tenantName: string | null
  /** Alquiler actual; `null` en un borrador sin monto. */
  currentAmount: number | null
  startDate: string | null
  endDate: string | null
  /** `null` si un borrador todavía no lo tiene. */
  adjustmentIndex: IndiceContrato | null
  /** Fecha ISO del próximo ajuste; `null` si no hay. */
  nextAdjustmentDate: string | null
  /** `false` si no hay registro de las firmas: no se inventan. */
  firmasRegistradas: boolean
  /** Locador, locatario y garantes (US-07: los garantes firman, decisión del PO del 11/11). */
  firmantes: FirmaDePropiedad[]
  /** Fecha y hora ISO de la última firma, con el contrato vigente; `null` si no se registró. */
  firmadoPorTodasEl: string | null
  /** La URL no viaja acá: vence a los 5 minutos y se pide al usarla. */
  tienePdf: boolean
}

/** La pestaña Contratos de una propiedad (US-43). */
export interface ContratosDePropiedad {
  /** Borrador, pendiente de firma o vigente: como máximo uno. */
  actual: ContratoDePropiedad | null
  /** Finalizados, del más reciente al más antiguo por fecha de inicio. */
  anteriores: ContratoDePropiedad[]
  /** Solicitud aceptada que todavía no originó un contrato ("Iniciar contrato"); `null` si no hay. */
  solicitudParaContrato: string | null
}

/** Resultado de enviar a firmar (US-05, paso 4). */
export interface ContratoEnviado {
  id: string
  code: string
  status: 'pendiente_firma'
  /** Quiénes firman: el locador, el locatario y cada garante (US-07, decisión del PO del 11/11). */
  firmantes: { rol: RolFirmante; nombre: string }[]
}

/**
 * El contrato que originó una solicitud aceptada (vista del locador): lo usa
 * "Iniciar contrato" / "Continuar contrato" (US-05).
 */
export interface ContratoDeSolicitud {
  id: string
  status: ContractStatus
}

// ─── US-07 Firmar contrato de alquiler ──────────────────────────────────

/**
 * Quién firma. Decisión del PO del 11/11 (se acepta lo que hizo el back): el
 * locador, el locatario y cada garante. Los garantes firman sin cuenta, con
 * un enlace temporal que les pasa el locador.
 */
export type RolFirmante = 'locador' | 'locatario' | 'garante'

/** Un firmante del contrato, con el estado de su firma. */
export interface FirmanteContrato {
  /**
   * Identifica la fila en la lista: `locador`, `locatario` o `garante-<n>`
   * (puede haber varios garantes, así que `rol` no alcanza).
   */
  key: string
  rol: RolFirmante
  /** Id del usuario (locador y locatario); vacío en los garantes, que no tienen cuenta. */
  userId: string
  /**
   * Id del garante, para pedir su enlace de firma (Tanda B); `null` en el
   * locador y el locatario, o si el back no lo informa.
   */
  garanteId: string | null
  /** Nombre y apellido. */
  nombre: string
  /**
   * US-07: "pendiente o firmado (con fecha y hora)". Es el dominio `firma` de `StatusTag`.
   * NOTA: `rechazado` solo puede venir en datos viejos: desde la firma con
   * DocuSign, rechazar vuelve el contrato a borrador y borra todas las firmas.
   */
  estado: SignatureStatus
  /** Fecha y hora ISO de la firma; `null` si no firmó. */
  firmadoEl: string | null
  /** Fecha y hora ISO del rechazo (solo datos viejos); `null` si no rechazó. */
  rechazadoEl: string | null
  /** Motivo del rechazo (solo datos viejos); `null` si no dio uno. */
  motivoRechazo: string | null
}

/**
 * Cómo vuelve el usuario de la firma en DocuSign (`?event=` en la URL de
 * regreso). Son los valores que la pantalla sabe tratar; cualquier otro se
 * descarta y se muestra un mensaje genérico (`lib/contratos/eventoFirma.ts`).
 */
export type EventoFirma = 'signing_complete' | 'decline' | 'cancel' | 'session_timeout' | 'ttl_expired' | 'exception' | 'otro'

/**
 * El enlace de firma de un garante (US-07), recién generado por el locador.
 * NOTA: la URL se muestra una sola vez y vive solo en el estado de la pantalla:
 * el back guarda el hash del token y no la puede volver a dar.
 */
export interface EnlaceGarante {
  /** `{WEB_URL}/firma-garante/<token>`. Nunca se guarda en el navegador. */
  url: string
  /** Fecha y hora ISO en que vence (48 h después de generarlo). */
  venceEl: string
}

/**
 * Lo que ve el garante al abrir su enlace (`/firma-garante/[token]`, US-07):
 * solo su nombre, el código y la propiedad. Nunca DNI, montos ni datos de las partes.
 */
export interface FirmaGarantePublica {
  /** Nombre y apellido del garante. */
  nombre: string
  /** `CT-AAAA-NNNN`; `null` si el back no lo manda. */
  codigo: string | null
  /** Dirección de la propiedad, como la arma el back ("Colón 100, Centro"). */
  propiedad: string
  /** Fecha y hora ISO en que vence el enlace; `null` si el back no la manda. */
  venceEl: string | null
}

/**
 * El detalle de un contrato (`/panel/contratos/[id]`, US-07): lo del alta
 * más los firmantes.
 */
export interface ContratoDetalle extends ContratoBorrador {
  /** Fecha y hora ISO en que se envió a firmar; `null` si es borrador o no se registró. */
  enviadoEl: string | null
  /**
   * Fecha y hora ISO de la última firma, cuando firmaron todas las partes
   * (US-07: "Firmado por todas las partes el dd/mm/aaaa"); `null` si faltan
   * firmas o no se registró.
   */
  firmadoPorTodasEl: string | null
  /**
   * `false` en los contratos anteriores a RentAR (los vigentes y el
   * finalizado del elenco): no hay registro de firmas, y no se
   * inventan.
   */
  firmasRegistradas: boolean
  /** `acciones.modificar` del back (US-06); `null` en mock y en la ficha del locatario. */
  modificarDelBack: boolean | null
  /**
   * `acciones.finalizar` del back (68b847a): `true` solo con el contrato vigente.
   * La pantalla muestra "Finalizar contrato" solo con `true` (no lo deduce del
   * estado). En mock lo arma `getDetalleContrato` igual que el back; `null` en la
   * ficha del locatario (Mi alquiler), que no finaliza.
   */
  finalizarDelBack: boolean | null
  /** Locador, locatario y garantes, en ese orden. Vacío si `firmasRegistradas` es `false`. */
  firmantes: FirmanteContrato[]
  /**
   * `true` si quien mira puede firmar ahora: en real, `acciones.firmar` del
   * detalle del locador o `puede_firmar` de Mi alquiler; en mock, se calcula
   * con las mismas reglas (pendiente de firma y su firma pendiente).
   */
  puedoFirmar: boolean
  /**
   * Monto mensual actual, con los ajustes aplicados (US-27: "monto actual");
   * `null` si no se sabe. NOTA: en mock, en los contratos hechos en RentAR es
   * el inicial (los ajustes no se calculan).
   */
  montoActual: number | null
  /**
   * Cada cuántos meses se ajusta (3, 6 o 12 en los contratos de RentAR; los
   * del elenco pueden ajustar cada 4). `null` sin ajuste o si no se sabe.
   */
  ajusteCadaMeses: number | null
  /**
   * Lo que la ficha del locatario recibe de la API real (US-27,
   * `GET /alquileres-locatario/:id`) y no tiene lugar en el resto del tipo.
   * `null` en modo mock. Cuando viene, la ficha usa estas fechas en lugar de
   * calcularlas y el PDF es el del back, no uno armado en el navegador.
   */
  datosApi: DatosAlquilerApi | null
}

/**
 * Datos de la ficha del locatario que manda `GET /alquileres-locatario/:id`
 * (US-27). Las fechas son ISO (`YYYY-MM-DD`) y ya vienen calculadas por el back.
 */
export interface DatosAlquilerApi {
  /** URL firmada y temporal del PDF guardado en el bucket privado; `null` si todavía no hay PDF. */
  pdfUrl: string | null
  /**
   * Plazo en días para pagar, contado desde que el monto está disponible en
   * cada período. `null` si no se cargó.
   */
  diasParaVencimiento: number | null
  /** Próximo vencimiento del pago; `null` si no hay (sin plazo, finalizado o después del fin). */
  proximoVencimientoPago: string | null
  /** Próximo ajuste; `null` sin ajuste o finalizado. El monto es "a definir" (decisión del PO). */
  proximoAjuste: string | null
  /** Último ajuste aplicado; `null` si nunca se ajustó. */
  ultimoAjuste: string | null
  /** Frecuencia del ajuste tal como la guarda el back ("Semestral", "Bimestral"…); `null` si no tiene. */
  frecuenciaAjuste: string | null
  /** Expensas mensuales, en pesos. */
  expensas: number
  /** Medios de pago del contrato, con el nombre del back ("Transferencia bancaria"). */
  mediosPago: string[]
}

/**
 * Una fila de Mis alquileres (`/panel/alquileres`, US-27): lo del listado
 * del locador más el nombre del locador. Sin DNI ni contacto.
 */
export interface AlquilerResumen extends ContratoResumen {
  /** Nombre y apellido del locador. */
  landlordName: string
}

/**
 * Lo que abre Mi alquiler (`/panel/alquiler`, US-27): ninguno, la ficha del
 * único, o "varios" (va al listado `/panel/alquileres`).
 */
export type MiAlquiler = { tipo: 'ninguno' } | { tipo: 'uno'; contrato: ContratoDetalle } | { tipo: 'varios'; cantidad: number }
