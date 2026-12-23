/**
 * verificaciones.ts — textos y filtros de las pantallas de verificación del administrador.
 *
 * Qué es: funciones puras que comparten la lista y el detalle (US-46 y US-47): el nombre de cada
 * tipo, el del solicitante, las fechas y la lectura de los filtros de la URL.
 * Quién lo usa: `components/admin/verificaciones/*`.
 */
import type { EstadoVerificacion, FiltrosVerificaciones, PersonaVerificacion, TipoVerificacion } from '@rentar/shared-types'
import { formatDate } from '@rentar/ui'

/** Nombre de cada tipo de solicitud, como lo lee el administrador. */
export const ETIQUETA_TIPO: Record<TipoVerificacion, string> = {
  identidad: 'Identidad',
  propiedad: 'Propiedad',
}

/** Opciones del filtro de estado, en el orden de la pantalla (por defecto, pendientes: US-46). */
export const ESTADOS_FILTRO: { value: EstadoVerificacion; label: string }[] = [
  { value: 'pendiente', label: 'Pendientes' },
  { value: 'aprobada', label: 'Aprobadas' },
  { value: 'rechazada', label: 'Rechazadas' },
]

/** "Nombre Apellido", o un texto claro si el back no encontró a la persona. */
export function nombrePersona(persona: PersonaVerificacion | null): string {
  return persona ? `${persona.nombre} ${persona.apellido}`.trim() : 'Usuario no encontrado'
}

/** Fecha y hora ISO → "dd/mm/aaaa hh:mm". */
export function fechaHora(fechaIso: string): string {
  return formatDate(fechaIso, 'DD/MM/YYYY HH:mm')
}

/**
 * Filtros de la lista a partir de la URL (`?estado=&tipo=&pagina=`). Así, al volver del detalle, la
 * lista queda como estaba. Un valor que no se reconoce vale como el de por defecto.
 */
export function filtrosDeUrl(parametros: URLSearchParams): FiltrosVerificaciones {
  const estado = parametros.get('estado')
  const tipo = parametros.get('tipo')
  const pagina = Number(parametros.get('pagina'))
  return {
    estado: estado === 'aprobada' || estado === 'rechazada' ? estado : 'pendiente',
    tipo: tipo === 'identidad' || tipo === 'propiedad' ? tipo : undefined,
    pagina: Number.isInteger(pagina) && pagina > 1 ? pagina : 1,
  }
}

/** Filtros → query de la URL, sin los valores por defecto (la lista sin filtros queda en `/panel/admin/verificaciones`). */
export function filtrosAUrl(filtros: FiltrosVerificaciones): string {
  const parametros = new URLSearchParams()
  if (filtros.estado !== 'pendiente') parametros.set('estado', filtros.estado)
  if (filtros.tipo) parametros.set('tipo', filtros.tipo)
  if (filtros.pagina > 1) parametros.set('pagina', String(filtros.pagina))
  return parametros.toString()
}

/**
 * Valor de `?aviso=` con el que el detalle manda a la lista cuando la solicitud ya no existe (404 al
 * aprobar o rechazar, indicaciones del back de US-47). No es un filtro: al filtrar se va.
 */
export const AVISO_NO_EXISTE = 'no-existe'
