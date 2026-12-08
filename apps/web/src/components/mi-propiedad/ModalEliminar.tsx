'use client'

/**
 * ModalEliminar.tsx — US-04 Eliminar mis propiedades: la confirmación o el
 * aviso de que no se puede.
 *
 * Qué muestra (Claude Design, "Detalle de propiedad del locador" · 05):
 * - **Se puede eliminar** (`danger`): "¿Eliminar <dirección>?", qué pasa (deja
 *   de verse en Mis propiedades y en la búsqueda; borrado lógico, decisión
 *   del PO) y cuántas solicitudes se van a rechazar ("Las N solicitudes de
 *   esta propiedad se van a rechazar"), con el aviso a cada postulante en sus
 *   notificaciones (SOL-03: el back las rechaza; no hay mail).
 * - **Bloqueado por contrato vigente** (sin `danger` y con un solo botón):
 *   explica por qué no se puede. NOTA: el diseño suma "podés pausar" y "Ver
 *   el contrato"; no van (pausar no existe en el back, PROP-01).
 * - **Bloqueado por contrato pendiente de firma** (PROP-08): el back tampoco
 *   deja dar de baja. No se ve en `activeContract` (sale de `estado_alquiler`),
 *   así que se sabe recién al abrir el modal: mientras carga se muestra la
 *   confirmación con el botón en espera.
 * Si la acción falla, el error queda dentro del modal y se puede reintentar.
 *
 * De dónde saca los datos: las solicitudes que se rechazan y si hay un
 * contrato pendiente de firma, de `prepararBajaDePropiedad`; eliminar, de
 * `eliminarPropiedad`.
 * Quién lo usa: `MiPropiedad`.
 */
import { useCallback, useState } from 'react'
import { Alert } from 'antd'
import type { PropiedadLocadorDetalle } from '@rentar/shared-types'
import { ConfirmActionModal } from '@rentar/ui'
import { useServiceCall } from '@/lib/hooks/useServiceCall'
import { eliminarPropiedad, prepararBajaDePropiedad } from '@/services/propiedades.service'
import { ServiceError } from '@/services/shared/errors'
import { fecha } from './textosPropiedad'
import styles from './MiPropiedad.module.css'

/** Props de {@link ModalEliminar}. Se monta solo mientras está abierto. */
interface ModalEliminarProps {
  detalle: PropiedadLocadorDetalle
  onCerrar: () => void
  /** Se eliminó: la pantalla vuelve a Mis propiedades con el aviso. */
  onEliminada: () => void
}

/** "La solicitud … se va a rechazar" / "Las 2 solicitudes … se van a rechazar". */
function textoSolicitudes(cantidad: number): string {
  return cantidad === 1
    ? 'La solicitud de esta propiedad se va a rechazar. Le avisamos en sus notificaciones a quien la envió.'
    : `Las ${cantidad} solicitudes de esta propiedad se van a rechazar. Le avisamos en sus notificaciones a cada postulante.`
}

/** Por qué no se puede eliminar: contrato vigente (· 05) o pendiente de firma (PROP-08). */
type MotivoBloqueo = 'vigente' | 'pendiente_firma'

/** Aviso de bloqueo, con un solo botón. */
function AvisoBloqueado({ detalle, motivo, onCerrar }: Pick<ModalEliminarProps, 'detalle' | 'onCerrar'> & { motivo: MotivoBloqueo }) {
  const contrato = detalle.activeContract
  // El locatario y la fecha de fin van solo si el back los informa (con el back real, la fecha no llega todavía).
  const aQuien = contrato?.tenantName ? ` a ${contrato.tenantName}` : ''
  const hasta = contrato?.endDate ? ` hasta el ${fecha(contrato.endDate)}` : ''
  const descripcionVigente = contrato
    ? `${detalle.address} está alquilada${aQuien}${hasta}. Para eliminarla, primero tiene que terminar el contrato.`
    : 'Para eliminarla, primero tiene que terminar el contrato.'
  const pendiente = motivo === 'pendiente_firma'
  return (
    <ConfirmActionModal
      open
      title={pendiente ? 'No podés eliminar una propiedad con un contrato pendiente de firma' : 'No podés eliminar una propiedad con contrato vigente'}
      description={
        pendiente
          ? `${detalle.address} tiene un contrato enviado a firmar. Mientras esté pendiente de firma, la propiedad no se puede eliminar. Lo ves en la pestaña Contratos.`
          : descripcionVigente
      }
      confirmLabel="Entendido"
      hideCancel
      onConfirm={onCerrar}
      onCancel={onCerrar}
      data-testid={pendiente ? 'mi-propiedad-eliminar-pendiente-firma-modal' : 'mi-propiedad-eliminar-bloqueado-modal'}
    />
  )
}

/** Confirmación de eliminar, con las solicitudes que se van a rechazar. */
function ConfirmarEliminar({ detalle, onCerrar, onEliminada }: ModalEliminarProps) {
  // ─── Estado local ───────────────────────────────────────────────────
  const [enCurso, setEnCurso] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const preparar = useCallback(() => prepararBajaDePropiedad(detalle.id), [detalle.id])
  const prevision = useServiceCall(preparar)

  // ─── Handlers ───────────────────────────────────────────────────────
  async function confirmar(): Promise<void> {
    setEnCurso(true)
    setError(null)
    try {
      await eliminarPropiedad(detalle.id)
      onEliminada()
    } catch (causa: unknown) {
      setError(causa instanceof ServiceError ? causa.message : 'No pudimos eliminar la propiedad. Probá de nuevo en un momento.')
      setEnCurso(false)
    }
  }

  // ─── Render ─────────────────────────────────────────────────────────
  if (prevision.status === 'listo' && prevision.data.contratoPendienteDeFirma) {
    return <AvisoBloqueado detalle={detalle} motivo="pendiente_firma" onCerrar={onCerrar} />
  }
  return (
    <ConfirmActionModal
      open
      danger
      title={`¿Eliminar ${detalle.address}?`}
      description="Deja de verse en Mis propiedades y en la búsqueda. Los contratos y reclamos anteriores se conservan. Esto no se puede deshacer."
      confirmLabel="Eliminar propiedad"
      // Mientras se averigua si hay un contrato pendiente de firma, no se deja confirmar.
      confirmLoading={enCurso || prevision.status === 'cargando'}
      onConfirm={() => void confirmar()}
      onCancel={() => !enCurso && onCerrar()}
      data-testid="mi-propiedad-eliminar-modal"
    >
      {/* Decisión del PO: el modal avisa cuántas solicitudes se rechazan, solo si hay alguna.
          Si el conteo falla, no se dice nada y se deja confirmar: el back igual decide. */}
      {prevision.status === 'listo' && prevision.data.solicitudesQueSeRechazan > 0 && (
        <p className={styles.modalNote} data-testid="mi-propiedad-eliminar-solicitudes">
          {textoSolicitudes(prevision.data.solicitudesQueSeRechazan)}
        </p>
      )}
      {error && <Alert type="error" showIcon className={styles.modalAlert} title="No pudimos eliminar la propiedad" description={error} data-testid="mi-propiedad-eliminar-error" />}
    </ConfirmActionModal>
  )
}

/** Eliminar o el aviso de bloqueo, según tenga contrato vigente (el pendiente de firma lo resuelve `ConfirmarEliminar`). */
export function ModalEliminar(props: ModalEliminarProps) {
  return props.detalle.activeContract ? (
    <AvisoBloqueado detalle={props.detalle} motivo="vigente" onCerrar={props.onCerrar} />
  ) : (
    <ConfirmarEliminar {...props} />
  )
}
