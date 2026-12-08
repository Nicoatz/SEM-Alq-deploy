'use client'

/**
 * ModalPublicacion.tsx — la confirmación de pausar o reanudar la publicación
 * de una propiedad del locador (PROP-01).
 *
 * Cubre: sin US en Sprint 0 (mapa US-40, "Publicar o pausar propiedad"); el
 * back lo tiene desde `a4a973e` (`PATCH /inmuebles/:id/publicacion`).
 * Qué muestra:
 * - **Pausar**: deja de verse en la búsqueda y no recibe solicitudes nuevas.
 *   Si hay solicitudes pendientes, cuántas y que siguen pendientes, con un
 *   aviso a cada postulante (el `propiedad_pausada` de la base).
 * - **Reanudar**: vuelve a verse en la búsqueda y a recibir solicitudes.
 * Si la acción falla, el error queda dentro del modal y se puede reintentar,
 * como en `ModalEliminar`.
 *
 * De dónde saca los datos: `contarPendientesDePropiedad` (solo al pausar) y
 * `cambiarEstadoPublicacion`.
 * Quién lo usa: `MiPropiedad`.
 */
import { useCallback, useState } from 'react'
import { Alert } from 'antd'
import type { PropiedadLocadorDetalle } from '@rentar/shared-types'
import { ConfirmActionModal } from '@rentar/ui'
import { useServiceCall } from '@/lib/hooks/useServiceCall'
import { cambiarEstadoPublicacion, contarPendientesDePropiedad } from '@/services/propiedades.service'
import { ServiceError } from '@/services/shared/errors'
import styles from './MiPropiedad.module.css'

/** Qué se quiere hacer con la publicación. */
export type AccionPublicacion = 'pausar' | 'reanudar'

/** Props de {@link ModalPublicacion}. Se monta solo mientras está abierto. */
interface ModalPublicacionProps {
  detalle: Pick<PropiedadLocadorDetalle, 'id' | 'address'>
  accion: AccionPublicacion
  onCerrar: () => void
  /** Salió bien: la pantalla vuelve a pedir el detalle y muestra el aviso. */
  onHecho: (accion: AccionPublicacion) => void
}

/** "La solicitud pendiente sigue…" / "Las 3 solicitudes pendientes siguen…". */
function textoPendientes(cantidad: number): string {
  return cantidad === 1
    ? 'La solicitud pendiente sigue pendiente y a quien la envió le llega un aviso en sus notificaciones.'
    : `Las ${cantidad} solicitudes pendientes siguen pendientes y a cada postulante le llega un aviso en sus notificaciones.`
}

/** Pedido estable para cuando no hace falta contar (reanudar). */
const sinConteo = (): Promise<number> => Promise.resolve(0)

/** La confirmación de pausar o reanudar. */
export function ModalPublicacion({ detalle, accion, onCerrar, onHecho }: ModalPublicacionProps) {
  // ─── Estado local ───────────────────────────────────────────────────
  const [enCurso, setEnCurso] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const pausar = accion === 'pausar'
  const contar = useCallback(() => contarPendientesDePropiedad(detalle.id), [detalle.id])
  const pendientes = useServiceCall(pausar ? contar : sinConteo)

  // ─── Handlers ───────────────────────────────────────────────────────
  async function confirmar(): Promise<void> {
    setEnCurso(true)
    setError(null)
    try {
      await cambiarEstadoPublicacion(detalle.id, !pausar)
      onHecho(accion)
    } catch (causa: unknown) {
      setError(causa instanceof ServiceError ? causa.message : 'No pudimos cambiar el estado de la publicación. Probá de nuevo en un momento.')
      setEnCurso(false)
    }
  }

  // ─── Render ─────────────────────────────────────────────────────────
  return (
    <ConfirmActionModal
      open
      title={pausar ? `¿Pausar la publicación de ${detalle.address}?` : `¿Reanudar la publicación de ${detalle.address}?`}
      description={
        pausar
          ? 'Deja de verse en la búsqueda y no recibe solicitudes nuevas. La podés reanudar cuando quieras.'
          : 'Vuelve a verse en la búsqueda y a recibir solicitudes.'
      }
      confirmLabel={pausar ? 'Pausar publicación' : 'Reanudar publicación'}
      confirmLoading={enCurso}
      onConfirm={() => void confirmar()}
      onCancel={() => !enCurso && onCerrar()}
      data-testid={pausar ? 'mi-propiedad-pausar-modal' : 'mi-propiedad-reanudar-modal'}
    >
      {/* Solo si hay pendientes; si el conteo falla, no se dice nada y se deja confirmar. */}
      {pausar && pendientes.status === 'listo' && pendientes.data > 0 && (
        <p className={styles.modalNote} data-testid="mi-propiedad-pausar-pendientes">
          {textoPendientes(pendientes.data)}
        </p>
      )}
      {error && (
        <Alert
          type="error"
          showIcon
          className={styles.modalAlert}
          title={pausar ? 'No pudimos pausar la publicación' : 'No pudimos reanudar la publicación'}
          description={error}
          data-testid="mi-propiedad-publicacion-error"
        />
      )}
    </ConfirmActionModal>
  )
}
