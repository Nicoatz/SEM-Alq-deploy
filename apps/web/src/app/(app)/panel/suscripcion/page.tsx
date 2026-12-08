/**
 * /panel/suscripcion — Suscripción (US-30 a US-33 Suscripción).
 *
 * Placeholder "Próximamente": la pantalla es de otro sprint. NOTA (TRANS-12):
 * desde el 08/12 no está en el menú del locador, para no llevar a una pantalla
 * vacía; la ruta queda por si alguien tiene el link.
 * Solo para el rol locador (`RequireRole`): un locatario vuelve a `/panel`.
 * Entra desde: ningún menú (solo la URL).
 */
import type { Metadata } from 'next'
import { RequireRole } from '@/components/auth/RequireRole'
import { PlaceholderScreen } from '@/components/PlaceholderScreen'

/** Título de la pestaña del navegador (el layout raíz le suma "— RentAR"). */
export const metadata: Metadata = { title: 'Suscripción' }

/** Placeholder de Suscripción (otro sprint). */
export default function SuscripcionPage() {
  return (
    <RequireRole role="locador">
      <PlaceholderScreen
        title="Suscripción"
        userStory="US-30 a US-33 Suscripción"
        emptyTitle="Próximamente"
        emptyDescription="Los planes de suscripción para locadores todavía no están disponibles."
      />
    </RequireRole>
  )
}
