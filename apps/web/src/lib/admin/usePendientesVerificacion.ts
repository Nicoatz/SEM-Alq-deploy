'use client'

/**
 * usePendientesVerificacion.ts — cuántas solicitudes de verificación esperan revisión, para el menú
 * del administrador.
 *
 * Qué es: US-46 Consultar solicitudes de verificación. Las indicaciones del back piden mostrar la
 * cantidad de pendientes en el menú sin pedir la lista (`GET /admin/verificaciones/pendientes`) y
 * actualizarla después de aprobar o rechazar (US-47).
 * Cuándo se pide: al entrar con el rol admin, en cada cambio de ruta y cuando una pantalla avisa que
 * resolvió una solicitud ({@link avisarVerificacionResuelta}). Un error deja el menú sin número.
 *
 * De dónde saca los datos: `verificaciones.service#contarVerificacionesPendientes`.
 * Quién lo usa: `app/(app)/panel/layout.tsx` (y el aviso, `VerificacionDetalleScreen`).
 */
import { useEffect, useState } from 'react'
import { contarVerificacionesPendientes } from '@/services/verificaciones.service'

/** Evento del navegador con el que una pantalla avisa que cambió la cantidad de pendientes. */
const EVENTO_RESUELTA = 'rentar:verificacion-resuelta'

/** Avisa al menú que se aprobó o rechazó una solicitud, para que vuelva a contar. */
export function avisarVerificacionResuelta(): void {
  window.dispatchEvent(new Event(EVENTO_RESUELTA))
}

/**
 * @param activo `true` con el rol admin activo.
 * @param pathname Ruta actual: se vuelve a contar en cada navegación.
 * @returns el total de pendientes, o `null` mientras no se sabe (o si falló).
 */
export function usePendientesVerificacion(activo: boolean, pathname: string): number | null {
  const [total, setTotal] = useState<number | null>(null)
  const [version, setVersion] = useState(0)

  useEffect(() => {
    if (!activo) return
    const alResolver = () => setVersion((v) => v + 1)
    window.addEventListener(EVENTO_RESUELTA, alResolver)
    return () => window.removeEventListener(EVENTO_RESUELTA, alResolver)
  }, [activo])

  useEffect(() => {
    if (!activo) return
    let cancelado = false
    contarVerificacionesPendientes()
      .then((pendientes) => {
        if (!cancelado) setTotal(pendientes.total)
      })
      .catch(() => {
        // Sin el dato, el ítem queda sin número (la pantalla muestra su propio error).
      })
    return () => {
      cancelado = true
    }
  }, [activo, pathname, version])

  return activo ? total : null
}
