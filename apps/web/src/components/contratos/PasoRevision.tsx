'use client'

/**
 * PasoRevision.tsx — paso 4 del alta de contrato: "Revisión".
 *
 * Cubre: US-05 Registrar contrato de alquiler, "Paso 4 · Revisión y envío":
 * - resumen de todo lo cargado (propiedad, partes, garantes, vigencia,
 *   monto inicial, ajuste, depósito, vencimiento del pago y miniatura del PDF,
 *   también la de un PDF adjuntado que todavía no se guardó), con
 *   "Editar" en cada bloque;
 * - la casilla obligatoria "Revisé la correcta redacción del contrato y
 *   entiendo que después de enviarlo no puedo editarlo";
 * La confirmación (quiénes firman) y el envío los maneja `AltaContrato`.
 *
 * Qué muestra (Claude Design, "Flujo de contratos" · 04, paso 4): "Cómo
 * queda el contrato" y "Al enviar a firmar".
 * NOTA (diseño vs. PO): el diseño dice que el garante firma por un link y
 * "hasta que estén las tres firmas"; acá firman locador y locatario.
 *
 * Quién lo usa: `AltaContrato.tsx`.
 */
import { useCallback, type ReactNode } from 'react'
import { Alert, Button, Checkbox } from 'antd'
import { EditOutlined } from '@ant-design/icons'
import type { ContratoBorrador } from '@rentar/shared-types'
import { DetailList, IndexBadge, MoneyAmount } from '@rentar/ui'
import { ListaGarantiasPdf } from '@/components/garantias/ListaGarantiasPdf'
import { garantiasEnFrase } from '@/lib/catalogs/garantias'
import { MEDIO_PAGO_CORTO } from '@/lib/catalogs/propiedad'
import { cantidadAjustes, fechaCorta, fechaFin, textoCadaMeses, textoPlazo } from '@/lib/contratos/fechas'
import { tamanoLegible } from '@/lib/contratos/pdfCarga'
import { MENSAJES_CONTRATO } from '@/lib/contratos/validaciones'
import { dniParaMostrar } from '@/lib/perfil/formato'
import { useUrlPdfLocal } from '@/lib/contratos/pdfLocal'
import { urlPdfDeContrato } from '@/services/contratos.service'
import { MiniaturaPdf } from './MiniaturaPdf'
import { textoPdfPendiente } from './PasoCarga'
import styles from './AltaContrato.module.css'

/** Props de {@link PasoRevision}. */
interface PasoRevisionProps {
  borrador: ContratoBorrador
  /** El PDF adjuntado en el paso Carga que todavía no se subió; `null` si no hay. */
  pdfPendiente: File | null
  /** Lleva al paso para editar ese bloque (US-05: "cada bloque tiene la opción de volver a editarlo"). */
  onEditar: (paso: number) => void
  acepto: boolean
  onAceptoChange: (acepto: boolean) => void
  /** `true` si se tocó "Enviar a firmar" sin marcar la casilla. */
  mostrarErrorCasilla: boolean
  /** Fecha de fin guardada (la del back); `null` si cambiaron el inicio o la duración sin guardar. */
  finGuardado: string | null
}

/** "Nombre Apellido". */
function nombre(parte: { nombre: string; apellido: string }): string {
  return `${parte.nombre} ${parte.apellido}`.trim()
}

/** Un bloque del resumen con su "Editar". */
function Bloque({ titulo, paso, onEditar, testId, children }: { titulo: string; paso: number; onEditar: (paso: number) => void; testId: string; children: ReactNode }) {
  return (
    <section className={styles.bloqueRevision} data-testid={testId}>
      <div className={styles.bloqueRevisionHead}>
        <h3 className={styles.bloqueRevisionTitulo}>{titulo}</h3>
        <Button size="small" icon={<EditOutlined />} onClick={() => onEditar(paso)} data-testid={`${testId}-editar`}>
          Editar
        </Button>
      </div>
      {children}
    </section>
  )
}

/** Paso 4 del alta: el resumen y la casilla de revisión. */
export function PasoRevision({ borrador, pdfPendiente, onEditar, acepto, onAceptoChange, mostrarErrorCasilla, finGuardado }: PasoRevisionProps) {
  const { condiciones, propiedad, locador, locatario, garantes } = borrador
  const contratoId = borrador.id ?? ''
  const obtenerGuardado = useCallback(() => urlPdfDeContrato(contratoId, 'borrador'), [contratoId])
  const obtenerPendiente = useUrlPdfLocal(pdfPendiente)
  // El pendiente tapa al guardado: es el que se sube al guardar o al enviar.
  const pdf = pdfPendiente ? { nombre: pdfPendiente.name, tamanoBytes: pdfPendiente.size } : borrador.pdf
  const obtenerPdf = pdfPendiente ? obtenerPendiente : obtenerGuardado
  const fin = finGuardado ?? fechaFin(condiciones.startDate, condiciones.durationMonths)
  const ajustes = cantidadAjustes(condiciones.durationMonths, condiciones.adjustmentIndex, condiciones.adjustmentPeriod)
  const falta = 'Sin cargar'

  return (
    <div className={styles.paso} data-testid="contrato-paso-revision">
      <Bloque titulo="Propiedad y partes" paso={0} onEditar={onEditar} testId="contrato-revision-partes">
        <DetailList
          items={[
            { label: 'Propiedad', value: `${propiedad.address}${propiedad.neighborhoodName ? ` · ${propiedad.neighborhoodName}` : ''}, Córdoba` },
            { label: 'Locador', value: `${nombre(locador)} · DNI ${locador.dni ? dniParaMostrar(locador.dni) : falta}` },
            { label: 'Locatario', value: `${nombre(locatario)} · DNI ${locatario.dni ? dniParaMostrar(locatario.dni) : falta}` },
          ]}
          column={1}
        />
      </Bloque>

      {/* SCRUM-256: lo que pide la publicación y los PDF de la solicitud. */}
      <Bloque titulo="Garantías" paso={0} onEditar={onEditar} testId="contrato-revision-garantias">
        <p className={styles.referencia}>
          {borrador.garantiasExigidas.length > 0 ? `Pediste ${garantiasEnFrase(borrador.garantiasExigidas, 'y')}.` : 'La publicación no pide garantías.'}
          {borrador.garantiasPdf.length > 0 ? ` El locatario adjuntó ${borrador.garantiasPdf.length} PDF.` : ' No hay PDF de garantía.'}
        </p>
        <ListaGarantiasPdf pdfs={borrador.garantiasPdf} testIdPrefix="contrato-revision-garantias-pdf" sinAviso />
      </Bloque>

      <Bloque titulo="Garantes" paso={0} onEditar={onEditar} testId="contrato-revision-garantes">
        {garantes.length === 0 ? (
          <p className={styles.referencia}>{borrador.requiereGarantes ? 'Falta cargar al menos un garante.' : 'Sin garantes: la publicación no los pide.'}</p>
        ) : (
          <DetailList
            items={garantes.map((garante, indice) => ({
              label: `Garante ${indice + 1}`,
              value: `${garante.fullName} · DNI ${garante.dni ? dniParaMostrar(garante.dni) : falta} · ${garante.email}`,
            }))}
            column={1}
          />
        )}
      </Bloque>

      <Bloque titulo="Condiciones" paso={1} onEditar={onEditar} testId="contrato-revision-condiciones">
        <DetailList
          items={[
            {
              label: 'Vigencia',
              value: condiciones.startDate && fin ? `Del ${fechaCorta(condiciones.startDate)} al ${fechaCorta(fin)} · ${condiciones.durationMonths} meses` : falta,
            },
            { label: 'Monto inicial', value: condiciones.initialAmount === null ? falta : <MoneyAmount amount={condiciones.initialAmount} emphasis /> },
            {
              label: 'Ajuste',
              value:
                // "Sin ajuste" ya no se ofrece: en el alta es "sin elegir".
                condiciones.adjustmentIndex === 'sin_ajuste' ? (
                  falta
                ) : (
                  <span className={styles.ajusteRevision}>
                    <IndexBadge index={condiciones.adjustmentIndex} />
                    {condiciones.adjustmentPeriod ? `${textoCadaMeses(condiciones.adjustmentPeriod)} · ${ajustes} ${ajustes === 1 ? 'ajuste' : 'ajustes'}` : 'periodicidad sin elegir'}
                  </span>
                ),
            },
            { label: 'Depósito', value: condiciones.deposit === null ? 'Sin depósito' : <MoneyAmount amount={condiciones.deposit} /> },
            { label: 'Vencimiento del pago', value: condiciones.paymentTermDays === null ? falta : textoPlazo(condiciones.paymentTermDays) },
            // BUG-17 (SCRUM-261): el cobro es del contrato y se revisa antes de enviar.
            { label: 'Medios de pago', value: condiciones.paymentMethods.length > 0 ? condiciones.paymentMethods.map((medio) => MEDIO_PAGO_CORTO[medio]).join(', ') : falta },
            {
              label: 'Interés por mora',
              value: condiciones.dailyInterestPct ? `${condiciones.dailyInterestPct.toLocaleString('es-AR')} % por día de atraso` : 'No se cobra',
            },
            { label: 'Días de gracia', value: condiciones.graceDays === null ? falta : `${condiciones.graceDays}` },
          ]}
          column={1}
        />
      </Bloque>

      <Bloque titulo="Contrato" paso={2} onEditar={onEditar} testId="contrato-revision-pdf">
        {pdfPendiente && (
          <Alert type="warning" showIcon title="Este PDF todavía no está guardado" description={textoPdfPendiente(borrador.pdf !== null)} data-testid="contrato-revision-pdf-pendiente" />
        )}
        {pdf ? (
          <div className={styles.revisionPdf}>
            {/* La `key` vuelve a abrir la miniatura si cambia de guardado a pendiente. */}
            {obtenerPdf && <MiniaturaPdf key={pdfPendiente ? 'pendiente' : 'guardado'} obtenerUrl={obtenerPdf} data-testid="contrato-revision-miniatura" />}
            <span className={styles.referencia}>
              {pdf.nombre} · {tamanoLegible(pdf.tamanoBytes)}
            </span>
          </div>
        ) : (
          <p className={styles.referencia}>Todavía no cargaste el PDF del contrato.</p>
        )}
      </Bloque>

      <section className={styles.alEnviar} data-testid="contrato-al-enviar">
        <h3 className={styles.bloqueRevisionTitulo}>Al enviar a firmar</h3>
        <ul className={styles.alEnviarLista}>
          <li>
            Lo firman <strong>{nombre(locador)}</strong> (locador) y <strong>{nombre(locatario)}</strong> (locatario), cada uno desde su panel
            {garantes.length > 0 ? (
              <>
                , y {garantes.length === 1 ? 'el garante, con un enlace que le' : `los ${garantes.length} garantes, con un enlace que les`} vas a pasar desde el detalle del contrato.
              </>
            ) : (
              '.'
            )}
          </li>
          <li>
            El contrato queda <strong>pendiente de firma</strong> y ya no se puede editar.
          </li>
          <li>La propiedad sigue publicada mientras el contrato está pendiente de firma.</li>
        </ul>
      </section>

      {/* US-05: "Para enviar a firmar, se debe marcar la casilla …". */}
      <div>
        <Checkbox checked={acepto} onChange={(evento) => onAceptoChange(evento.target.checked)} data-testid="contrato-revision-acepto">
          Revisé la correcta redacción del contrato y entiendo que después de enviarlo no puedo editarlo
        </Checkbox>
        {mostrarErrorCasilla && !acepto && (
          <p className={styles.errorCasilla} role="alert" data-testid="contrato-revision-acepto-error">
            {MENSAJES_CONTRATO.revisionSinMarcar}
          </p>
        )}
      </div>

    </div>
  )
}
