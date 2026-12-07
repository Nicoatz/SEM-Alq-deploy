/**
 * notificaciones.service.ts — frontera con el backend para las notificaciones
 * (US-22 Recibir notificación y US-23 Consultar notificación).
 *
 * Qué es: listar los avisos del usuario en sesión y marcarlos como leídos. Cada
 * función tiene dos ramas: la mock (elenco de `lib/mocks/notificaciones.mock.ts`
 * más lo leído en el navegador) y la real contra `apps/api`; el interruptor es
 * `NEXT_PUBLIC_USE_MOCKS`.
 *
 * NOTA: el front no crea avisos: los crea la base con triggers (migración
 * `20261201000000_us22_notificaciones.sql`, en `develop` desde el 01/12, 7b34d77).
 * Las rutas son `apps/api/src/routes/v1/notificaciones.routes.ts`. No hay tiempo
 * real: `NotificacionesProvider` vuelve a pedir la lista (ver ahí cuándo).
 * NOTA: la lista trae los avisos de los DOS roles de la cuenta, no solo los del
 * rol activo; cada uno dice el suyo en `rolDestino`.
 *
 * Quién lo usa: `lib/notificaciones/NotificacionesProvider.tsx` y
 * `components/notificaciones/Notificaciones.tsx`.
 */
import { categoriaDeNotificacion } from '@/lib/notificaciones/enlace'
import type { CategoriaNotificacion, FiltroNotificaciones, PaginaNotificaciones } from '@/lib/notificaciones/tipos'
import { errorDeNotificaciones, MARCAR_LEIDAS_ERROR_MESSAGE, NOTIFICACIONES_ERROR_MESSAGE, paginaDeDto } from './adapters/notificacion.adapter'
import { notificacionMockToVista, readNotificacionesMock } from './adapters/notificacion-mock.adapter'
import { apiRequest } from './shared/apiClient'
import type { MarcarTodasLeidasResponse, NotificacionesResultadoResponse, NotificacionResponse } from './shared/backend-dtos'
import { USE_MOCKS } from './shared/config'
import { delay } from './shared/delay'
import { ServiceError } from './shared/errors'
import { saveMockRecord } from './shared/mockStore'
import { requireSessionUserId } from './shared/session'

export { MARCAR_LEIDAS_ERROR_MESSAGE, NOTIFICACIONES_ERROR_MESSAGE } from './adapters/notificacion.adapter'

/** Máximo que acepta la API por página (`limit`). */
const LIMITE_MAXIMO = 100

/** Opciones de {@link listarNotificaciones}. */
export interface OpcionesListarNotificaciones {
  /** Por defecto, `'todas'`. */
  filtro?: FiltroNotificaciones
  /** Tipo de aviso; sin valor (o `null`), todos los tipos. */
  categoria?: CategoriaNotificacion | null
  /** Desde 1. */
  pagina?: number
  /** Por defecto 20 (como la API); máximo 100. */
  limite?: number
}

/**
 * US-23 — los avisos del usuario en sesión, el más reciente primero (por
 * `fecha_actualizacion`), con el total de los filtros y el total sin leer.
 * Los dos filtros se combinan: "No leídas" + "Reclamos" trae los reclamos sin leer.
 * @backend GET /api/v1/notificaciones?estado=todas|no_leidas&categoria=&page=&limit=   (existe; `categoria` en `develop` desde el 02/12, aad67a6) → NotificacionesResultadoDTO
 * `total` respeta el estado y la categoría; `no_leidas` es siempre el total del usuario.
 * @throws {ServiceError} `unauthorized` sin sesión; `network` / `server` con {@link NOTIFICACIONES_ERROR_MESSAGE}.
 */
export async function listarNotificaciones({ filtro = 'todas', categoria = null, pagina = 1, limite = 20 }: OpcionesListarNotificaciones = {}): Promise<PaginaNotificaciones> {
  const limiteValido = Math.min(Math.max(1, limite), LIMITE_MAXIMO)
  if (USE_MOCKS) {
    await delay(300)
    const userId = requireSessionUserId()
    const delUsuario = readNotificacionesMock()
      .filter((aviso) => aviso.userId === userId)
      .sort((a, b) => Date.parse(b.fecha) - Date.parse(a.fecha))
    // Como la API: se filtra antes de contar, y `noLeidas` sale de todos los del usuario.
    const porEstado = filtro === 'no_leidas' ? delUsuario.filter((aviso) => !aviso.leida) : delUsuario
    const filtrados = categoria ? porEstado.filter((aviso) => categoriaDeNotificacion(aviso.tipo) === categoria) : porEstado
    const desde = (pagina - 1) * limiteValido
    return {
      items: filtrados.slice(desde, desde + limiteValido).map(notificacionMockToVista),
      total: filtrados.length,
      noLeidas: delUsuario.filter((aviso) => !aviso.leida).length,
    }
  }
  try {
    const data = await apiRequest<NotificacionesResultadoResponse>('/notificaciones', {
      // `apiRequest` omite los `undefined`: sin categoría, el parámetro no viaja.
      query: { estado: filtro, categoria: categoria ?? undefined, page: pagina, limit: limiteValido },
    })
    return paginaDeDto(data)
  } catch (error) {
    throw errorDeNotificaciones(error, NOTIFICACIONES_ERROR_MESSAGE)
  }
}

/**
 * US-23 — marca un aviso como leído (al tocarlo). Una leída no vuelve a no
 * leída (Ajustes §7). Si ya estaba leído, no cambia nada.
 * @backend PATCH /api/v1/notificaciones/:id/leida   (existe; en `develop` desde el 01/12) → NotificacionDTO
 * @throws {ServiceError} `not_found` si es ajena o no existe; `unauthorized`; `network` / `server`.
 */
export async function marcarNotificacionLeida(id: string): Promise<void> {
  if (USE_MOCKS) {
    await delay(150)
    const userId = requireSessionUserId()
    const aviso = readNotificacionesMock().find((item) => item.id === id && item.userId === userId)
    if (!aviso) throw new ServiceError('not_found', 'No encontramos esta notificación.')
    if (!aviso.leida) saveMockRecord('notificaciones', { ...aviso, leida: true })
    return
  }
  try {
    // La respuesta (el aviso actualizado) no se usa: el provider vuelve a pedir la lista.
    await apiRequest<NotificacionResponse>(`/notificaciones/${encodeURIComponent(id)}/leida`, { method: 'PATCH' })
  } catch (error) {
    throw errorDeNotificaciones(error, MARCAR_LEIDAS_ERROR_MESSAGE)
  }
}

/**
 * US-23 — "Marcar todas como leídas": todos los avisos sin leer del usuario, de
 * los dos roles. Devuelve cuántos cambiaron.
 * @backend PATCH /api/v1/notificaciones/leidas   (existe; en `develop` desde el 01/12) → { actualizadas }
 * @throws {ServiceError} `unauthorized`; `network` / `server` con {@link MARCAR_LEIDAS_ERROR_MESSAGE}.
 */
export async function marcarTodasLasNotificacionesLeidas(): Promise<number> {
  if (USE_MOCKS) {
    await delay(250)
    const userId = requireSessionUserId()
    const sinLeer = readNotificacionesMock().filter((aviso) => aviso.userId === userId && !aviso.leida)
    sinLeer.forEach((aviso) => saveMockRecord('notificaciones', { ...aviso, leida: true }))
    return sinLeer.length
  }
  try {
    const data = await apiRequest<MarcarTodasLeidasResponse>('/notificaciones/leidas', { method: 'PATCH' })
    return data.actualizadas
  } catch (error) {
    throw errorDeNotificaciones(error, MARCAR_LEIDAS_ERROR_MESSAGE)
  }
}
