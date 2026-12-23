/**
 * /panel/admin/verificaciones/[id] — Detalle de una solicitud de verificación (US-46) y su decisión
 * (US-47 Aprobar o rechazar la identidad de un usuario).
 *
 * Qué es: los datos del solicitante (con el DNI, que solo se ve acá), los documentos con enlaces
 * temporales y, si está pendiente, "Aprobar" y "Rechazar" con confirmación.
 * Solo para el rol administrador (`RequireRole`). Sin sesión, el proxy manda a `/login`.
 * Entra desde: una fila de `/panel/admin/verificaciones`.
 */
import type { Metadata } from 'next'
import { RequireRole } from '@/components/auth/RequireRole'
import { VerificacionDetalleScreen } from '@/components/admin/verificaciones/VerificacionDetalleScreen'

/** Título de la pestaña del navegador (el layout raíz le suma "— RentAR"). */
export const metadata: Metadata = { title: 'Solicitud de verificación' }

/** Monta el detalle de una solicitud, solo para administradores. */
export default async function VerificacionDetallePage({ params }: PageProps<'/panel/admin/verificaciones/[id]'>) {
  const { id } = await params
  const verificacionId = decodeURIComponent(id)
  return (
    <RequireRole role="admin">
      <VerificacionDetalleScreen key={verificacionId} id={verificacionId} />
    </RequireRole>
  )
}
