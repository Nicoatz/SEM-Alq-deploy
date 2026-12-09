/**
 * catalogs/garantias.ts — los tipos de garantía de alquiler: sus textos y sus
 * ids en la base.
 *
 * Qué es: el catálogo `tipo_garantia` (SCRUM-256, "Alterar flujo de garantías"):
 * el locador marca en la propiedad cuáles exige (US-01 y US-03), el locatario
 * adjunta los PDF al solicitar (US-35) y el contrato los toma de ahí (US-05).
 * Ids y códigos iguales a la base desde la migración `20261209000001`
 * (`GET /api/v1/inmuebles/garantias` devuelve los activos).
 * NOTA: "Otra" (id 3) quedó inactiva: no se ofrece, pero las solicitudes viejas
 * que la marcaron la siguen mostrando.
 * Quién lo usa: el alta y la edición, el detalle público, la solicitud, las
 * solicitudes recibidas, el contrato y los adaptadores.
 */
import type { GarantiaOfrecida } from '@rentar/shared-types'

/** Las garantías que el locador puede exigir, con la ayuda de cada una (en el orden del catálogo). */
export const GARANTIAS_EXIGIBLES: { value: GarantiaOfrecida; label: string; ayuda: string }[] = [
  { value: 'propietaria', label: 'Garantía propietaria', ayuda: 'Una persona con una propiedad a su nombre en Córdoba.' },
  { value: 'caucion', label: 'Seguro de caución', ayuda: 'El locatario lo contrata con una aseguradora.' },
  {
    value: 'recibo_sueldo',
    label: 'Garante con recibo de sueldo',
    ayuda: 'Una persona con ingresos demostrables. Al armar el contrato cargás sus datos y también firma.',
  },
]

/** Texto de cada garantía, también de "Otra", que ya no se ofrece. */
export const GARANTIA_LABEL: Record<GarantiaOfrecida, string> = {
  propietaria: 'Garantía propietaria',
  caucion: 'Seguro de caución',
  recibo_sueldo: 'Garante con recibo de sueldo',
  otra: 'Otra garantía',
}

/** Código → `tipo_garantia.id`. */
export const GARANTIA_ID: Record<GarantiaOfrecida, number> = { propietaria: 1, caucion: 2, otra: 3, recibo_sueldo: 4 }

/** `tipo_garantia.id` → código; `null` si no lo conoce. */
export function garantiaDeId(id: number): GarantiaOfrecida | null {
  const entrada = Object.entries(GARANTIA_ID).find(([, valor]) => valor === id)
  return entrada ? (entrada[0] as GarantiaOfrecida) : null
}

/** Código del back (`tipo_garantia.codigo`) → código del front; `null` si no lo conoce. */
export function garantiaDeCodigo(codigo: string | null | undefined): GarantiaOfrecida | null {
  return codigo && codigo in GARANTIA_ID ? (codigo as GarantiaOfrecida) : null
}

/**
 * `true` si alguna de las garantías exigidas es "Garante con recibo de sueldo":
 * solo entonces el contrato lleva garantes (el back: `requiere_garantes`).
 */
export function exigeGarantes(exigidas: readonly GarantiaOfrecida[]): boolean {
  return exigidas.includes('recibo_sueldo')
}

/** "garantía propietaria o seguro de caución": las exigidas en una frase, en minúscula. */
export function garantiasEnFrase(garantias: readonly GarantiaOfrecida[], conector: 'o' | 'y' = 'o'): string {
  const nombres = garantias.map((garantia) => GARANTIA_LABEL[garantia].toLowerCase())
  if (nombres.length <= 1) return nombres.join('')
  return `${nombres.slice(0, -1).join(', ')} ${conector} ${nombres[nombres.length - 1]}`
}

/** "Garantía propietaria · Seguro de caución": las garantías como lista, con su texto. */
export function listaGarantias(garantias: readonly GarantiaOfrecida[]): string {
  return garantias.map((garantia) => GARANTIA_LABEL[garantia]).join(' · ')
}
