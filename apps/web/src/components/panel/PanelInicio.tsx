'use client'

/**
 * PanelInicio.tsx — el contenido de `/panel` (Mi panel), según el rol activo.
 *
 * Qué es: el locador ve su panel de inicio (`PanelLocador`); el locatario, la
 * versión mínima de su panel (`PanelLocatario`, diseño "Panel de inicio" · 05b).
 * El administrador no tiene inicio: va directo a "Uso de la plataforma" (US-29,
 * diseño "Panel de administración": "entra a lo que vino a hacer").
 * Cubre: sin US en Sprint 0 (inicio del locador, mapa A3); los conteos de
 * propiedades salen de US-02.
 *
 * `'use client'` porque depende del rol activo (`useAuth`), que puede cambiar
 * sin recargar (cambio de rol del UserMenu).
 * Quién lo usa: `app/(app)/panel/page.tsx`.
 */
import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { PanelLocador } from './PanelLocador'
import { PanelLocatario } from './PanelLocatario'
import { useAuth } from '@/lib/auth/AuthProvider'
import { INICIO_ADMIN } from '@/lib/navigation/navConfig'

/** Inicio del panel: el del locador o el mínimo del locatario, según el rol activo. */
export function PanelInicio() {
  const { user, activeRole } = useAuth()
  const router = useRouter()
  const esAdmin = activeRole === 'admin'

  // US-29 (USR-03): antes el admin veía el panel del locatario.
  useEffect(() => {
    if (esAdmin) router.replace(INICIO_ADMIN)
  }, [esAdmin, router])

  // El layout ya esperó al usuario: acá siempre hay sesión.
  if (!user || esAdmin) return null

  if (activeRole === 'locador') {
    // `key`: si cambia la cuenta (otro login en la misma pestaña), el panel se vuelve a pedir.
    return <PanelLocador key={user.id} nombre={user.nombre} />
  }

  return <PanelLocatario nombre={user.nombre} />
}
