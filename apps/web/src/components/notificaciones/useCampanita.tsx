'use client'

/**
 * useCampanita.tsx — los datos de la campanita de notificaciones, listos para
 * `NotificationBell` (a través del `AppShell` del panel o del `Header` público).
 *
 * Cubre: US-22 Recibir notificación y US-23 Consultar notificación; SCRUM-257
 * ("la campana debe ser visible a lo largo de todo el sistema"): la misma
 * campanita en el panel y en las páginas públicas con sesión.
 * De dónde saca los datos: `useNotificaciones()` (las 5 recientes y el total sin
 * leer) y `useMarcarTodas` (el "Marcar todo como leído" con su confirmación).
 * Quién lo usa: `app/(app)/panel/layout.tsx` y `components/PublicHeader.tsx`.
 * Los dos tienen que estar dentro de un `NotificacionesProvider`.
 */
import { useMemo, type ReactNode } from 'react'
import type { HeaderNotifications } from '@rentar/ui'
import { useNotificaciones } from '@/lib/notificaciones/NotificacionesProvider'
import { textoHaceHorasODias } from '@/lib/utils/fechas'
import { useMarcarTodas } from './useMarcarTodas'

/** Página con todas las notificaciones ("Ver todas" y, en móvil, la campana como link). */
export const NOTIFICACIONES_HREF = '/panel/notificaciones'

/** Lo que necesita la campanita, más el modal de "Marcar todo como leído" para montarlo en la pantalla. */
export interface Campanita {
  datos: HeaderNotifications & { href: string; unreadCount: number }
  /** Va en la pantalla (fuera del header): la confirmación de "Marcar todo como leído". */
  modal: ReactNode
}

/**
 * La campanita: últimos avisos, contador y acciones.
 * NOTA: el "cuándo" va escrito con el reloj de la app (`textoHaceHorasODias`),
 * no con el del sistema: en modo mock "hoy" es el 23/09/2026.
 * @param testIdPrefix Prefijo del `data-testid` del modal de confirmación.
 */
export function useCampanita(testIdPrefix: string): Campanita {
  const { recientes, noLeidas, abrir } = useNotificaciones()
  // Si falla en la campanita no hay dónde mostrarlo: el próximo refresco deja el contador como esté.
  const marcarTodas = useMarcarTodas({ testIdPrefix })

  const items = useMemo(
    () =>
      recientes.map((aviso) => ({
        id: aviso.id,
        title: aviso.titulo,
        description: aviso.mensaje,
        date: aviso.fecha,
        dateLabel: textoHaceHorasODias(aviso.fecha),
        read: aviso.leida,
      })),
    [recientes],
  )

  /** Tocar un aviso: lo mismo que en la página (marca leído, cambia de rol si hace falta y navega). */
  function onSelect(id: string): void {
    const aviso = recientes.find((item) => item.id === id)
    if (aviso) abrir(aviso)
  }

  return {
    datos: { items, unreadCount: noLeidas, href: NOTIFICACIONES_HREF, onSelect, onMarkAllRead: marcarTodas.pedir },
    modal: marcarTodas.modal,
  }
}
