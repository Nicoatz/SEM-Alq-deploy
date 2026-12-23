/**
 * /panel/admin/verificaciones — Solicitudes de verificación (US-46 Consultar solicitudes de
 * verificación).
 *
 * Qué es: la lista del administrador con las solicitudes de identidad (US-45) y de propiedades, con
 * los filtros por tipo y estado y la cantidad de pendientes.
 * Solo para el rol administrador (`RequireRole`): con otro rol vuelve a `/panel` (US-46: "con un
 * usuario locador o locatario, falla"). Sin sesión, el proxy manda a `/login`.
 * Entra desde: el ítem "Verificaciones" del menú del administrador.
 */
import { Suspense } from 'react'
import type { Metadata } from 'next'
import { RequireRole } from '@/components/auth/RequireRole'
import { VerificacionesScreen } from '@/components/admin/verificaciones/VerificacionesScreen'

/** Título de la pestaña del navegador (el layout raíz le suma "— RentAR"). */
export const metadata: Metadata = { title: 'Verificaciones' }

/** Monta la lista de solicitudes de verificación, solo para administradores. */
export default function VerificacionesPage() {
  return (
    <RequireRole role="admin">
      {/* Suspense: lee los filtros de la URL con useSearchParams. */}
      <Suspense>
        <VerificacionesScreen />
      </Suspense>
    </RequireRole>
  )
}
