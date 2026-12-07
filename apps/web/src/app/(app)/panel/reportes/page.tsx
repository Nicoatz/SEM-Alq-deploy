/**
 * /panel/reportes — Reportes (US-28 Generar y emitir histogramas de cobros).
 *
 * Qué es: el reporte de cobros del locador, con filtros, histograma, tabla por
 * mes, desglose por propiedad y exportación a CSV y PDF.
 * Solo para el rol locador (`RequireRole`): un locatario vuelve a `/panel`
 * (US-28: "Se debe haber iniciado sesión con un usuario que posea el rol de
 * locador"). Sin sesión, el proxy manda a `/login`.
 * Entra desde: el ítem "Reportes" del menú del locador.
 */
import type { Metadata } from 'next'
import { RequireRole } from '@/components/auth/RequireRole'
import { ReporteCobros } from '@/components/reportes/ReporteCobros'

/** Título de la pestaña del navegador (el layout raíz le suma "— RentAR"). */
export const metadata: Metadata = { title: 'Reportes' }

/** Monta el reporte de cobros, solo para locadores. */
export default function ReportesPage() {
  return (
    <RequireRole role="locador">
      <ReporteCobros />
    </RequireRole>
  )
}
