/**
 * eventos.service.ts — los eventos de uso que registra el front (US-29).
 *
 * Qué es: el registro de las búsquedas de `/buscar`, que es lo único del embudo
 * de US-29 que el back no puede ver solo (los demás eventos los registran
 * triggers de la base). Sin esto, "Visitantes que buscaron" siempre da 0 (USR-04).
 * Cubre: US-29 Generar y emitir reportes de uso de la plataforma (embudo).
 * Quién lo usa: `components/buscar/BuscarPropiedades.tsx`.
 *
 * NOTA: nunca lanza ni demora la pantalla: un evento que no se pudo registrar
 * no le importa a quien está buscando.
 */
import { apiRequest } from './shared/apiClient'
import type { EventoBusquedaRequest } from './shared/backend-dtos'
import { USE_MOCKS } from './shared/config'

/** Clave de `localStorage` del identificador anónimo del navegador. */
const CLAVE_VISITANTE = 'rentar:visitante'

/** Respaldo si `localStorage` no se puede usar (navegación privada, bloqueo): dura lo que dura la página. */
let visitanteEnMemoria: string | null = null

/** Las búsquedas ya registradas en esta página: así una búsqueda se manda una sola vez. */
const registradas = new Set<string>()

/**
 * El identificador anónimo de este navegador: un UUID que se guarda la primera
 * vez y se reusa. No tiene datos de la persona; el back guarda solo un HMAC.
 */
function idDeVisitante(): string {
  try {
    const guardado = window.localStorage.getItem(CLAVE_VISITANTE)
    if (guardado) return guardado
    const nuevo = crypto.randomUUID()
    window.localStorage.setItem(CLAVE_VISITANTE, nuevo)
    return nuevo
  } catch {
    visitanteEnMemoria ??= crypto.randomUUID()
    return visitanteEnMemoria
  }
}

/**
 * US-29 (USR-04) — registra una búsqueda exitosa (`busqueda_exitosa`) para el
 * embudo del reporte de uso.
 * @backend POST /api/v1/eventos/uso/busqueda   (existe · público) → 202 sin `data`
 *          Body `{ visitor_id, idempotency_key }`, los dos UUID. El back deduplica
 *          por `idempotency_key` y por visitante cada 30 minutos.
 * @param clave Lo que identifica la búsqueda (los filtros aplicados). Con la misma
 *   clave en la misma página no se vuelve a mandar: cambiar de página o de orden
 *   no es una búsqueda nueva.
 *
 * NOTA: en modo mock no hace nada: el reporte de uso del mock es un agregado fijo.
 * NOTA: va sin token (`auth: false`): la ruta es pública y la búsqueda también.
 * TODO(backend): la ruta no tiene límite de pedidos (USR-05).
 */
export function registrarBusqueda(clave: string): void {
  if (USE_MOCKS || registradas.has(clave)) return
  registradas.add(clave)
  const body: EventoBusquedaRequest = { visitor_id: idDeVisitante(), idempotency_key: crypto.randomUUID() }
  apiRequest<unknown>('/eventos/uso/busqueda', { method: 'POST', body, auth: false }).catch(() => {
    // Si no se pudo registrar, se puede intentar en la próxima búsqueda igual.
    registradas.delete(clave)
  })
}
