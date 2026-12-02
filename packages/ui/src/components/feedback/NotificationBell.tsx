'use client'

/**
 * NotificationBell.tsx — campanita con la lista de notificaciones.
 *
 * Qué muestra (Claude Design, "US-22-23-Notificaciones" · 01 y 03, con los
 * ajustes del backend del 01/12, OK del PO):
 * - Badge con las no leídas: `unreadCount` si llega (el total real, no solo
 *   las de la lista); si no, se cuentan las de la lista.
 * - Desplegable con los avisos recibidos (la app manda los últimos 5): primera
 *   línea el título, segunda la descripción y cuándo, las dos con elipsis. Las
 *   no leídas llevan título en negrita, fondo y punto.
 * - Pie con "Ver todas las notificaciones" (con `href`) y "Marcar todo como
 *   leído" (con `onMarkAllRead` y alguna no leída).
 * - Debajo de 768px, con `href`, la campana es un link a la página: sin
 *   desplegable (· 03 móvil).
 * Todas las props nuevas son opcionales: sin ellas se comporta como antes.
 *
 * Quién lo usa: `AppShell` y el catálogo.
 */
import { useState } from 'react'
import { BellOutlined } from '@ant-design/icons'
import { Badge, Dropdown, Grid } from 'antd'
import { useNextBridge } from '../../providers/NextBridge'
import { formatRelative } from '../../utils/formatDate'
import styles from './NotificationBell.module.css'

/** Una notificación de la lista; sin `read` (o en `false`) cuenta como no leída. */
export interface NotificationItem {
  id: string
  title: string
  date: string | Date
  read?: boolean
  /** Segunda línea (en RentAR, el `mensaje` del aviso). Una línea, con elipsis. */
  description?: string
  /**
   * Cuándo, ya escrito por la app (ej. "hace 3 h"). Si no llega, se calcula
   * con `formatRelative(date)` y el reloj del sistema.
   */
  dateLabel?: string
}

/** Props de {@link NotificationBell}. */
export interface NotificationBellProps {
  notifications: NotificationItem[]
  onSelect?: (id: string) => void
  /** Total de no leídas para el badge. Si no llega, se cuentan las de `notifications`. */
  unreadCount?: number
  /**
   * Página con todas las notificaciones: suma "Ver todas las notificaciones" al
   * pie y, debajo de 768px, convierte la campana en un link a esa página.
   */
  href?: string
  /** "Marcar todo como leído" del pie. Solo se muestra si hay alguna no leída. */
  onMarkAllRead?: () => void
  /** Texto del desplegable vacío. */
  emptyText?: string
  'data-testid'?: string
}

/**
 * Campanita de notificaciones del `AppShell`: badge con la cantidad de no
 * leídas, panel desplegable con la lista (o un estado vacío). Los datos
 * llegan por props — no arma ni pide nada por su cuenta.
 */
export function NotificationBell({
  notifications,
  onSelect,
  unreadCount,
  href,
  onMarkAllRead,
  emptyText = 'Estás al día. Te avisamos acá cuando pase algo con tus propiedades, contratos o pagos.',
  ...rest
}: NotificationBellProps) {
  const { LinkComponent } = useNextBridge()
  const screens = Grid.useBreakpoint()
  // NOTA: como en `UserMenu`, en el primer render `screens` viene vacío: se
  // asume escritorio hasta saber el ancho real.
  const isMobile = screens.md === false
  const [open, setOpen] = useState(false)
  const unread = unreadCount ?? notifications.filter((n) => !n.read).length
  const ariaLabel = `Notificaciones${unread > 0 ? ` (${unread} sin leer)` : ''}`

  const badge = (
    <Badge count={unread} size="small">
      <BellOutlined />
    </Badge>
  )

  // ─── Móvil: link directo a la página ────────────────────────────────
  if (href && isMobile) {
    return (
      <LinkComponent href={href} className={styles.trigger} aria-label={ariaLabel} {...rest}>
        {badge}
      </LinkComponent>
    )
  }

  // ─── Escritorio: desplegable ────────────────────────────────────────
  const showFooter = Boolean(href) || (Boolean(onMarkAllRead) && unread > 0)

  return (
    <Dropdown
      open={open}
      onOpenChange={setOpen}
      trigger={['click']}
      popupRender={() => (
        <div className={styles.panel}>
          {notifications.length === 0 ? (
            <p className={styles.empty}>{emptyText}</p>
          ) : (
            notifications.map((n) => (
              <button
                key={n.id}
                type="button"
                className={`${styles.item} ${!n.read ? styles.itemUnread : ''}`}
                onClick={() => {
                  onSelect?.(n.id)
                  setOpen(false)
                }}
                data-testid="notification-bell-item"
                data-read={Boolean(n.read)}
              >
                <span className={styles.itemHead}>
                  <span className={styles.itemTitle}>{n.title}</span>
                  {!n.read ? <span className={styles.dot} role="img" aria-label="Sin leer" /> : null}
                </span>
                <span className={styles.itemMeta}>
                  {n.description ? <span className={styles.itemDescription}>{n.description}</span> : null}
                  {/* suppressHydrationWarning: ver el comentario en ActivityTimeline sobre formatRelative. */}
                  <span className={styles.itemDate} suppressHydrationWarning>
                    {n.dateLabel ?? formatRelative(n.date)}
                  </span>
                </span>
              </button>
            ))
          )}
          {showFooter ? (
            <div className={styles.footer}>
              {href ? (
                <LinkComponent href={href} className={styles.footerLink} onClick={() => setOpen(false)} data-testid="notification-bell-ver-todas">
                  Ver todas las notificaciones
                </LinkComponent>
              ) : null}
              {onMarkAllRead && unread > 0 ? (
                <button
                  type="button"
                  className={styles.footerButton}
                  onClick={() => {
                    onMarkAllRead()
                    setOpen(false)
                  }}
                  data-testid="notification-bell-marcar-todas"
                >
                  Marcar todo como leído
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      )}
    >
      <button type="button" className={styles.trigger} aria-label={ariaLabel} {...rest}>
        {badge}
      </button>
    </Dropdown>
  )
}
