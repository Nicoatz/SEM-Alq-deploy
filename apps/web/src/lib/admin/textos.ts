/**
 * textos.ts — los textos de "Uso de la plataforma" (US-29).
 *
 * Qué es: funciones puras que arman lo que se lee en pantalla a partir del
 * reporte, igual en modo mock y en real.
 * Quién lo usa: `components/admin/UsoPlataforma.tsx` y `ActividadMensual.tsx`.
 */
import type { ReporteUso } from './tipos'

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

/** "septiembre" de `2026-09`. */
export function nombreDelMes(mes: string): string {
  return MESES[Number(mes.slice(5, 7)) - 1] ?? mes
}

/** "Sep" de `2026-09`, para el eje del gráfico. */
export function mesCorto(mes: string): string {
  const nombre = nombreDelMes(mes)
  return nombre.charAt(0).toUpperCase() + nombre.slice(1, 3)
}

/** "Abril a septiembre de 2026" (o "Noviembre de 2026 a abril de 2027" si cambia el año). */
export function textoDelPeriodo({ desde, hasta }: Pick<ReporteUso['periodo'], 'desde' | 'hasta'>): string {
  const anioDesde = desde.slice(0, 4)
  const anioHasta = hasta.slice(0, 4)
  const inicio = nombreDelMes(desde)
  const texto = anioDesde === anioHasta ? `${inicio} a ${nombreDelMes(hasta)} de ${anioHasta}` : `${inicio} de ${anioDesde} a ${nombreDelMes(hasta)} de ${anioHasta}`
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}

/**
 * La variación del último mes contra el anterior, para el `delta` de una tarjeta
 * ("+18 % vs agosto"). Sin base (el mes anterior en 0), lo dice: no se inventa un %.
 */
export function deltaDeVariacion(variacion: number | null, mesAnterior: string | undefined): { label: string; trend: 'up' | 'down' | 'neutral' } {
  const contra = mesAnterior ? ` vs ${nombreDelMes(mesAnterior)}` : ''
  if (variacion === null) return { label: `Sin base para comparar${contra}`, trend: 'neutral' }
  const numero = Math.round(variacion).toLocaleString('es-AR')
  if (variacion > 0) return { label: `+${numero} %${contra}`, trend: 'up' }
  if (variacion < 0) return { label: `${numero} %${contra}`, trend: 'down' }
  return { label: `Igual que${contra.replace(' vs', '')}`, trend: 'neutral' }
}

/**
 * Nombre de cada fuente de `fuentes_no_instrumentadas` (los eventos de
 * `plataforma_uso_fuente`). Una fuente nueva que el front no conoce se muestra
 * con su código, tal cual: no se inventa un nombre.
 */
const NOMBRE_FUENTE: Record<string, string> = {
  busqueda_exitosa: 'búsquedas',
  usuario_registrado: 'altas de usuarios',
  propiedad_publicada: 'publicaciones',
  solicitud_enviada: 'solicitudes enviadas',
  solicitud_aceptada: 'solicitudes aceptadas',
  contrato_firmado: 'contratos firmados',
}

/** "búsquedas, altas de usuarios y publicaciones". */
export function textoDeFuentes(fuentes: readonly string[]): string {
  const nombres = fuentes.map((fuente) => NOMBRE_FUENTE[fuente] ?? fuente)
  if (nombres.length <= 1) return nombres.join('')
  return `${nombres.slice(0, -1).join(', ')} y ${nombres.at(-1)}`
}

/** Un número entero con separador de miles ("4.812"). */
export function cantidad(valor: number): string {
  return valor.toLocaleString('es-AR')
}
