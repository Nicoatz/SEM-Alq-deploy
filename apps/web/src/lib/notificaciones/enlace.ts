/**
 * enlace.ts — a dónde lleva cada aviso al tocarlo (US-23 Consultar notificación).
 *
 * Qué es: una función pura con la tabla de `GUIA-FRONT-NOTIFICACIONES.md` §4 y
 * `Ajustes-notificaciones-front.md` §6 (manda el backend sobre el diseño, que
 * llevaba el pago a `/panel/cobros/[id]` y los contratos del locatario a una
 * ruta solo de locadores).
 *
 * Reglas que no son obvias:
 * - `mensaje_nuevo`: se mira primero `reclamoId`. Los mensajes de un reclamo van
 *   al reclamo: `/panel/mensajes/[id]` responde "No encontramos esta
 *   conversación" con las conversaciones de reclamos.
 * - Un id en `null` (el registro se borró) nunca arma una URL: se va a la
 *   pantalla general de esa fila o, si no hay, no se navega.
 * - Verificación (US-23, 22/12): los de identidad van a Mi perfil (el estado y el motivo están en el
 *   bloque "Identidad"); los de propiedad, al detalle de esa propiedad del locador (si ya no existe,
 *   el detalle muestra "No encontramos esta propiedad" con "Ir a mis propiedades").
 * - `pago_registrado` va a Mis pagos y no al comprobante: esa ruta usa el id del
 *   período y el aviso trae `id_cobro`.
 *   TODO(backend): sumar `id_periodo` al aviso para enlazar el comprobante.
 *
 * Quién lo usa: `NotificacionesProvider#abrir` (la campanita y la página).
 */
import type { CategoriaNotificacion, Notificacion } from './tipos'

/** Ruta a la que lleva el aviso, o `null` si no hay a dónde ir. */
export function enlaceDeNotificacion(aviso: Pick<Notificacion, 'tipo' | 'rolDestino' | 'propiedadId' | 'reclamoId' | 'contratoId' | 'conversacionId'>): string | null {
  const { tipo, rolDestino, propiedadId, reclamoId, contratoId, conversacionId } = aviso
  const conId = (base: string, id: string | null) => (id ? `${base}/${encodeURIComponent(id)}` : base)

  switch (tipo) {
    case 'solicitud_recibida':
    case 'solicitud_cancelada':
      // Las solicitudes de esa propiedad; sin propiedad, todas las recibidas.
      return propiedadId ? `/panel/solicitudes?propiedad=${encodeURIComponent(propiedadId)}` : '/panel/solicitudes'

    case 'solicitud_aceptada':
    case 'solicitud_rechazada':
    case 'propiedad_pausada':
    case 'propiedad_eliminada':
    case 'contrato_descartado':
      // contrato_descartado: el contrato ya no existe; queda la solicitud.
      return '/panel/mis-solicitudes'

    case 'reclamo_registrado':
    case 'reclamo_en_proceso':
    case 'reclamo_resuelto':
    case 'reclamo_cancelado':
      return conId('/panel/reclamos', reclamoId)

    case 'contrato_enviado_firma':
    case 'contrato_firmado_parte':
    case 'contrato_vigente':
    // contrato_finalizado (cfa820b): le llega al locatario; el contrato queda de historial.
    case 'contrato_finalizado':
      if (rolDestino === 'locador') return conId('/panel/contratos', contratoId)
      return contratoId ? `/panel/alquiler?contrato=${encodeURIComponent(contratoId)}` : '/panel/alquiler'

    case 'contrato_rechazado':
    case 'contrato_reabierto':
      // Para el locatario, sin parámetro: el contrato volvió a borrador y Mi alquiler no lo muestra.
      return rolDestino === 'locador' ? conId('/panel/contratos', contratoId) : '/panel/alquiler'

    case 'pago_registrado':
      return '/panel/pagos'

    case 'mensaje_nuevo':
      if (reclamoId) return `/panel/reclamos/${encodeURIComponent(reclamoId)}`
      return conId('/panel/mensajes', conversacionId)

    case 'identidad_aprobada':
    case 'identidad_rechazada':
      return '/panel/perfil#identidad'

    case 'propiedad_aprobada':
    case 'propiedad_rechazada':
      return conId('/panel/propiedades', propiedadId)
  }
}

/** Familia del aviso, para elegir su ícono (Ajustes §4: sale del prefijo del `tipo`). */
export type FamiliaNotificacion = 'pago' | 'reclamo' | 'contrato' | 'solicitud' | 'mensaje' | 'propiedad' | 'identidad'

/** `pago_registrado` → `pago`, `contrato_vigente` → `contrato`, etc. */
export function familiaDeNotificacion(tipo: Notificacion['tipo']): FamiliaNotificacion {
  const prefijo = tipo.slice(0, tipo.indexOf('_'))
  switch (prefijo) {
    case 'pago':
    case 'reclamo':
    case 'contrato':
    case 'solicitud':
    case 'mensaje':
    case 'propiedad':
    case 'identidad':
      return prefijo
    default:
      return 'mensaje'
  }
}

/**
 * Categoría del filtro por tipo (US-23), igual que `TIPOS_POR_CATEGORIA` del back
 * (`apps/api/src/dtos/notificacion.dto.ts`). La usa la rama mock para filtrar.
 * NOTA: `propiedad_pausada` y `propiedad_eliminada` van en "solicitudes": avisan
 * sobre las solicitudes pendientes del postulante. Los de verificación (`identidad_*` y
 * `propiedad_aprobada`/`propiedad_rechazada`, 22/12) también: son respuestas a una solicitud.
 */
export function categoriaDeNotificacion(tipo: Notificacion['tipo']): CategoriaNotificacion {
  switch (familiaDeNotificacion(tipo)) {
    case 'pago':
      return 'cobros'
    case 'reclamo':
      return 'reclamos'
    case 'contrato':
      return 'contratos'
    case 'mensaje':
      return 'mensajes'
    case 'solicitud':
    case 'propiedad':
    case 'identidad':
      return 'solicitudes'
  }
}

/** Texto de cada categoría, en el orden de las pastillas del diseño. */
export const CATEGORIAS_NOTIFICACION: readonly { value: CategoriaNotificacion; label: string }[] = [
  { value: 'cobros', label: 'Cobros' },
  { value: 'reclamos', label: 'Reclamos' },
  { value: 'contratos', label: 'Contratos' },
  { value: 'mensajes', label: 'Mensajes' },
  { value: 'solicitudes', label: 'Solicitudes' },
]
