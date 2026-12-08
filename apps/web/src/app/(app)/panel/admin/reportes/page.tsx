/**
 * /panel/admin/reportes — Uso de la plataforma (US-29 Generar y emitir reportes
 * de uso de la plataforma).
 *
 * Qué es: el panel del administrador: totales, actividad de los últimos 6
 * meses, beneficios esperados y embudo, con exportación a CSV y PDF.
 * Solo para el rol administrador (`RequireRole`): con otro rol vuelve a `/panel`
 * (US-29: "con otro rol, falla"). Sin sesión, el proxy manda a `/login`.
 * Entra desde: el único ítem del menú del administrador, y `/panel` lo manda acá.
 */
import type { Metadata } from 'next'
import { RequireRole } from '@/components/auth/RequireRole'
import { UsoPlataforma } from '@/components/admin/UsoPlataforma'

/** Título de la pestaña del navegador (el layout raíz le suma "— RentAR"). */
export const metadata: Metadata = { title: 'Uso de la plataforma' }

/** Monta el reporte de uso, solo para administradores. */
export default function UsoPlataformaPage() {
  return (
    <RequireRole role="admin">
      <UsoPlataforma />
    </RequireRole>
  )
}
