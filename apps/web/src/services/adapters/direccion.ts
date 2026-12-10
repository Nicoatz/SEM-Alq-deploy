/**
 * direccion.ts — formatos de dirección.
 *
 * Qué es: la dirección ("Rondeau 480, PB") y el piso/depto del alta ("7" +
 * "B" → "7° B").
 *
 * NOTA (10/12): ya no hay dirección aproximada. Antes la zona pública mostraba
 * la cuadra ("Rondeau al 400") y el detalle sin sesión también; era solo
 * cosmético (el back manda altura y piso sin token) y confundía: la misma
 * propiedad aparecía con dos alturas. US-41 pide "la dirección, altura, número
 * de piso (si corresponde) y barrio". Ahora las tarjetas muestran calle y
 * altura, y el detalle, la dirección con el piso, con o sin sesión.
 *
 * Quién lo usa: `propiedad-mock.adapter.ts`, `propiedad.adapter.ts` y los
 * adaptadores de solicitudes.
 */

/**
 * Dirección: "Rondeau 480" o, con piso, "Rondeau 480, PB". Las tarjetas de
 * `/buscar` la usan sin piso; el detalle, con piso (US-41).
 */
export function formatExactAddress(street: string, streetNumber: number, floor?: string | null): string {
  const base = `${street} ${streetNumber}`
  return floor?.trim() ? `${base}, ${floor.trim()}` : base
}

/**
 * Inversa de {@link formatFloorUnit}, para cargar el formulario de edición
 * (US-03) con lo que guardó el alta: "7° B" → ("7", "B"); "7°" → ("7",
 * null); "Depto B" → (null, "B"); "PB" → ("PB", null). Si no se entiende,
 * todo va al piso.
 */
export function separarPisoDepto(piso: string | null | undefined): { floor: string | null; unit: string | null } {
  const texto = piso?.trim()
  if (!texto) return { floor: null, unit: null }
  const soloDepto = texto.match(/^Depto\s+(.+)$/i)
  if (soloDepto) return { floor: null, unit: soloDepto[1] ?? null }
  const conNumero = texto.match(/^(\d+)\s*°\s*(.*)$/)
  if (conNumero) return { floor: conNumero[1] ?? null, unit: conNumero[2]?.trim() || null }
  const [primero, ...resto] = texto.split(/\s+/)
  return { floor: primero ?? null, unit: resto.join(' ') || null }
}

/**
 * Piso y departamento del alta (US-01) en el formato del elenco:
 * ("7", "B") → "7° B"; ("7", null) → "7°"; (null, "B") → "Depto B";
 * "PB" se deja tal cual. `null` si no se cargó ninguno de los dos.
 */
export function formatFloorUnit(floor: string | null, unit: string | null): string | null {
  const piso = floor?.trim() || null
  const depto = unit?.trim() || null
  if (!piso && !depto) return null
  if (!piso) return `Depto ${depto}`
  const pisoTexto = /^\d+$/.test(piso) ? `${piso}°` : piso
  return depto ? `${pisoTexto} ${depto}` : pisoTexto
}
