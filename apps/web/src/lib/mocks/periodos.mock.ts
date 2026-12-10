/**
 * periodos.mock.ts — períodos y cobros del elenco para `/panel/cobros`.
 *
 * Qué es: agosto, septiembre y octubre de 2026 de los 6 contratos vigentes.
 * Agosto está cobrado, septiembre tiene los tres estados y octubre es futuro:
 * no se muestra ni se puede cobrar. Es la única fuente de los cobros del mock:
 * la leen `/panel`, `/panel/cobros`, Mis propiedades y Mis pagos.
 * Cubre US-08, US-09 y US-10.
 *
 * NOTA: los ids de período no llevan el formato `RC-`: ese es el de los
 * comprobantes.
 *
 * Quién lo usa: `services/adapters/cobro-mock.adapter.ts`. Ninguna pantalla lo
 * importa.
 *
 * TODO(db): son filas de `periodo_cobro` y `cobro`.
 */
import type { MedioCobro } from '@rentar/shared-types'
import dayjs from 'dayjs'

/** Un período de un contrato. El estado se calcula contra hoy. */
export interface PeriodoMock {
  id: string
  contractId: string
  propertyId: string
  /** Mes `AAAA-MM`. */
  period: string
  /** Alquiler del período. */
  amount: number
  /** Plazo de vencimiento, si no está en {@link PLAZO_POR_CONTRATO}. */
  termDays?: number
  /** Fecha ISO de inicio, si no es el primero del mes (los contratos firmados en el navegador). */
  startDate?: string
  /** Fecha ISO de fin, si no es el último día del mes (los contratos firmados en el navegador). */
  endDate?: string
  /**
   * Fecha ISO en que firmaron todos, si cae dentro del período ya empezado: el
   * plazo se cuenta desde ahí (como el back, fe7d158).
   */
  signedAt?: string
}

/** Un cobro registrado. El id es el número del comprobante (US-10). */
export interface CobroRegistradoMock {
  id: string
  periodoId: string
  /** Fecha ISO del cobro. */
  fecha: string
  medio: MedioCobro
  nota: string | null
  registradoPor: string
  /** Fecha y hora ISO de la carga. */
  registradoEl: string
  /** Solo el nombre: el archivo no se guarda en `localStorage`. */
  adjuntoNombre: string | null
}

/**
 * Plazo de vencimiento de cada contrato, en días desde el inicio del período
 * (la misma regla que Mi alquiler, S4-2). Con estos plazos, al 23/09 Laprida
 * lleva 19 días de atraso y Belgrano 7, como en el resto del elenco.
 */
export const PLAZO_POR_CONTRATO: Record<string, number> = {
  'CT-2026-0102': 3,
  'CT-2026-0115': 15,
  'CT-2026-0121': 27,
  'CT-2026-0133': 4,
  'CT-2026-0148': 10,
  'CT-2026-0161': 27,
}

/** Contrato, propiedad y alquiler de cada vigente del elenco. */
const CONTRATOS: { contractId: string; propertyId: string; amount: number }[] = [
  { contractId: 'CT-2026-0102', propertyId: 'prop-laprida-340', amount: 520000 },
  { contractId: 'CT-2026-0115', propertyId: 'prop-belgrano-1120', amount: 460000 },
  { contractId: 'CT-2026-0121', propertyId: 'prop-colon-2450', amount: 440000 },
  { contractId: 'CT-2026-0133', propertyId: 'prop-mariano-moreno-285', amount: 510000 },
  { contractId: 'CT-2026-0148', propertyId: 'prop-obispo-trejo-1250', amount: 470000 },
  { contractId: 'CT-2026-0161', propertyId: 'prop-ituzaingo-870', amount: 420000 },
]

/** Id de un período: `PER-0102-2026-09`. */
function idDePeriodo(contractId: string, period: string): string {
  return `PER-${contractId.slice(-4)}-${period}`
}

export const periodos: PeriodoMock[] = [
  // Un período de 2025, para filtrar por año en Mis pagos (US-09), antes de los ajustes de 2026.
  { id: idDePeriodo('CT-2026-0133', '2025-12'), contractId: 'CT-2026-0133', propertyId: 'prop-mariano-moreno-285', period: '2025-12', amount: 430000 },
  ...CONTRATOS.flatMap(({ contractId, propertyId, amount }) =>
    ['2026-08', '2026-09', '2026-10'].map((period) => ({
      id: idDePeriodo(contractId, period),
      contractId,
      propertyId,
      period,
      amount,
    })),
  ),
]

/**
 * Períodos de un contrato que queda vigente en el navegador: el equivalente mock
 * del trigger `generar_periodos_contrato`, con la regla del back desde el 10/12
 * (fe7d158, migración `20261210000000`): uno por mes de duración, todos por el
 * alquiler completo, contados desde el día de inicio del contrato. `period` es
 * el mes en que empieza. Si el día no existe en un mes, se usa el último.
 *
 * Casos verificados:
 * - Inicio 23/09/2026, 2 meses → 23/09 al 22/10 y 23/10 al 22/11.
 * - Inicio 31/01/2027, 3 meses → 31/01 al 27/02, 28/02 al 30/03 y 31/03 al 30/04.
 *
 * @param firmadoEl Fecha y hora ISO en que firmaron todos: si cae dentro de un
 *   período ya empezado, ese período vence `termDays` después de la firma.
 */
export function periodosDeContrato({ contractId, propertyId, amount, termDays, inicio, fin, meses, firmadoEl }: {
  contractId: string
  propertyId: string
  amount: number
  termDays: number
  inicio: string
  fin: string
  meses: number
  firmadoEl?: string | null
}): PeriodoMock[] {
  const firma = firmadoEl?.slice(0, 10)
  return Array.from({ length: meses }, (_, k) => {
    // Se suma siempre desde el inicio original: un contrato del 31 pasa por el 28/02 y vuelve al 31/03.
    const desde = dayjs(inicio).add(k, 'month')
    const hasta = k === meses - 1 ? dayjs(fin) : dayjs(inicio).add(k + 1, 'month').subtract(1, 'day')
    const startDate = desde.format('YYYY-MM-DD')
    const endDate = hasta.format('YYYY-MM-DD')
    const period = desde.format('YYYY-MM')
    return {
      id: idDePeriodo(contractId, period),
      contractId,
      propertyId,
      period,
      amount,
      termDays,
      startDate,
      endDate,
      signedAt: firma && firma > startDate && firma <= endDate ? firma : undefined,
    }
  })
}

const NICOLAS = 'Nicolás Arrieta'
const SOFIA = 'Sofía Ledesma'

export const cobrosDePeriodos: CobroRegistradoMock[] = [
  {
    // Camila pagó 9 días tarde: con 5 de gracia, 4 días de mora ($8.600).
    id: 'RC-2025-1205',
    periodoId: 'PER-0133-2025-12',
    fecha: '2025-12-14',
    medio: 'mercadopago_externo',
    nota: null,
    registradoPor: SOFIA,
    registradoEl: '2025-12-14T19:20:00',
    adjuntoNombre: null,
  },
  {
    id: 'RC-2026-0801',
    periodoId: 'PER-0161-2026-08',
    fecha: '2026-08-20',
    medio: 'transferencia',
    nota: null,
    registradoPor: SOFIA,
    registradoEl: '2026-08-20T09:30:00',
    adjuntoNombre: null,
  },
  {
    // Tomás pagó 8 días tarde: con 5 de gracia, 3 días de mora ($7.800).
    id: 'RC-2026-0804',
    periodoId: 'PER-0102-2026-08',
    fecha: '2026-08-12',
    medio: 'efectivo',
    nota: null,
    registradoPor: NICOLAS,
    registradoEl: '2026-08-12T18:10:00',
    adjuntoNombre: null,
  },
  {
    id: 'RC-2026-0805',
    periodoId: 'PER-0133-2026-08',
    fecha: '2026-08-04',
    medio: 'transferencia',
    nota: null,
    registradoPor: SOFIA,
    registradoEl: '2026-08-04T10:25:00',
    adjuntoNombre: null,
  },
  {
    id: 'RC-2026-0811',
    periodoId: 'PER-0148-2026-08',
    fecha: '2026-08-05',
    medio: 'transferencia',
    nota: null,
    registradoPor: NICOLAS,
    registradoEl: '2026-08-05T09:40:00',
    adjuntoNombre: null,
  },
  {
    id: 'RC-2026-0816',
    periodoId: 'PER-0115-2026-08',
    fecha: '2026-08-14',
    medio: 'transferencia',
    nota: null,
    registradoPor: NICOLAS,
    registradoEl: '2026-08-14T12:05:00',
    adjuntoNombre: null,
  },
  {
    id: 'RC-2026-0828',
    periodoId: 'PER-0121-2026-08',
    fecha: '2026-08-20',
    medio: 'cheque',
    nota: null,
    registradoPor: NICOLAS,
    registradoEl: '2026-08-20T16:30:00',
    adjuntoNombre: null,
  },
  {
    // El cobro de septiembre de Sofía, el mismo del panel.
    id: 'RC-2026-0911',
    periodoId: 'PER-0148-2026-09',
    fecha: '2026-09-03',
    medio: 'transferencia',
    nota: null,
    registradoPor: NICOLAS,
    registradoEl: '2026-09-03T11:15:00',
    adjuntoNombre: 'transferencia-septiembre.pdf',
  },
]
