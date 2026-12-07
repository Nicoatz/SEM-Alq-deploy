/**
 * /panel/notificaciones — Notificaciones (US-23 Consultar notificación; los avisos
 * los genera la base, US-22 Recibir notificación).
 *
 * Qué es: los avisos del usuario en sesión, de sus dos roles. La pantalla vive en
 * `components/notificaciones/Notificaciones.tsx`; acá solo se monta.
 * Sin `RequireRole`: es para cualquier usuario con sesión.
 * Entra desde: "Mis notificaciones" del UserMenu.
 */
import type { Metadata } from 'next'
import { Notificaciones } from '@/components/notificaciones/Notificaciones'

/** Título de la pestaña del navegador (el layout raíz le suma "— RentAR"). */
export const metadata: Metadata = { title: 'Notificaciones' }

/** Monta la lista de notificaciones. */
export default function NotificacionesPage() {
  return <Notificaciones />
}
