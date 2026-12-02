'use client'

/**
 * useMarcarTodas.tsx — "Marcar todo como leído" con su confirmación (US-23).
 *
 * Qué es: la misma regla para la página y para el desplegable de la campanita:
 * con más de 20 sin leer, pregunta antes (regla del diseño, Ajustes §7; solo
 * front, con `no_leidas`); si no, marca directo. Devuelve la función para el
 * botón y el modal, que quien lo usa pone en su render.
 *
 * De dónde saca los datos: `useNotificaciones()` (total sin leer y `marcarTodas`).
 * Quién lo usa: `Notificaciones.tsx` y `app/(app)/panel/layout.tsx`.
 */
import { useState, type ReactNode } from 'react'
import { ConfirmActionModal } from '@rentar/ui'
import { useNotificaciones } from '@/lib/notificaciones/NotificacionesProvider'
import { ServiceError } from '@/services/shared/errors'

/** Con más no leídas que esto, se pide confirmación. */
export const CONFIRMAR_MARCAR_TODAS_DESDE = 20

/** Opciones de {@link useMarcarTodas}. */
interface OpcionesMarcarTodas {
  /** Total sin leer a mostrar (la página puede saber uno más nuevo que la campanita). */
  noLeidas?: number
  /** Después de marcar (la página recarga su lista). */
  onListo?: () => void
  /** Si falla (la página muestra el error; la campanita no tiene dónde). */
  onError?: (mensaje: string) => void
  /** Prefijo del `data-testid` del modal. */
  testIdPrefix: string
  /**
   * Categoría elegida en la página, en minúscula ("cobros"), para aclarar que se
   * marcan todas igual: la API no marca por categoría.
   */
  categoria?: string | null
}

/** "Marcar todo como leído": la acción, si está en curso y el modal de confirmación. */
export function useMarcarTodas({ noLeidas, onListo, onError, testIdPrefix, categoria }: OpcionesMarcarTodas): {
  pedir: () => void
  marcando: boolean
  modal: ReactNode
} {
  const { noLeidas: noLeidasCampanita, marcarTodas } = useNotificaciones()
  const sinLeer = noLeidas ?? noLeidasCampanita
  const [confirmando, setConfirmando] = useState(false)
  const [marcando, setMarcando] = useState(false)

  async function marcarAhora(): Promise<void> {
    setMarcando(true)
    try {
      await marcarTodas()
      onListo?.()
    } catch (error) {
      onError?.(error instanceof ServiceError ? error.message : 'Ocurrió un error inesperado.')
    } finally {
      setConfirmando(false)
      setMarcando(false)
    }
  }

  function pedir(): void {
    if (sinLeer > CONFIRMAR_MARCAR_TODAS_DESDE) setConfirmando(true)
    else void marcarAhora()
  }

  const modal = (
    <ConfirmActionModal
      open={confirmando}
      title={`¿Marcar las ${sinLeer} como leídas?`}
      description={
        categoria
          ? `Se van a marcar como leídas todas tus notificaciones, no solo las de ${categoria}. Una leída no vuelve a quedar sin leer.`
          : 'Se marcan todas tus notificaciones sin leer, de todas tus propiedades y roles. Una leída no vuelve a quedar sin leer.'
      }
      confirmLabel="Marcar todo como leído"
      cancelLabel="Cancelar"
      confirmLoading={marcando}
      onConfirm={() => void marcarAhora()}
      onCancel={() => setConfirmando(false)}
      data-testid={`${testIdPrefix}-marcar-todas-confirmar`}
    />
  )

  return { pedir, marcando: marcando && !confirmando, modal }
}
