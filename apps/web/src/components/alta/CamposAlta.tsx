'use client'

/**
 * CamposAlta.tsx — los campos compuestos del alta (US-01) que no son un
 * input de antd directo: el contador con botones ±, las características
 * como chips, los medios de pago, las garantías que exige y las tarjetas de índice.
 *
 * Todos siguen el contrato de antd `Form.Item` (`value` + `onChange`), así
 * se validan como cualquier otro campo.
 * NOTA: se componen acá (apps/web) y no en `@rentar/ui`: aprobado por
 * producto para esta tanda.
 * Quién lo usa: `PasosAlta.tsx`; `Stepper`, también el modal "Solicitar
 * alquiler" (personas a residir, US-35).
 */
import { Checkbox, Radio } from 'antd'
import { MinusOutlined, PlusOutlined } from '@ant-design/icons'
import type { AdjustmentIndex, CharacteristicKey, GarantiaOfrecida, MedioPagoConRecargo, MedioPagoPreferido } from '@rentar/shared-types'
import { IndexBadge } from '@rentar/ui'
import { characteristicOptionsCarga } from '@/lib/catalogs/characteristics'
import { GARANTIAS_EXIGIBLES } from '@/lib/catalogs/garantias'
import { INDICE_INFO, MEDIOS_PAGO } from '@/lib/catalogs/propiedad'
import styles from './Alta.module.css'

// ─── Contador ± ─────────────────────────────────────────────────────────

interface StepperProps {
  value?: number
  onChange?: (value: number) => void
  min?: number
  max?: number
  disabled?: boolean
  /** Nombre del campo, para los textos accesibles de los botones ("Sumar un ambiente"). */
  label: string
  'data-testid'?: string
  id?: string
}

/** Número con botones − y + (Alta · 02: "nadie tipea 3 en un campo vacío"). */
export function Stepper({ value = 0, onChange, min = 0, max = 20, disabled, label, id, ...rest }: StepperProps) {
  return (
    <div className={`${styles.stepper} ${disabled ? styles.stepperDisabled : ''}`} data-testid={rest['data-testid']}>
      <button
        type="button"
        className={styles.stepperButton}
        onClick={() => onChange?.(Math.max(min, value - 1))}
        disabled={disabled || value <= min}
        aria-label={`Restar ${label}`}
        data-testid={rest['data-testid'] ? `${rest['data-testid']}-menos` : undefined}
      >
        <MinusOutlined />
      </button>
      <output id={id} className={styles.stepperValue} aria-live="polite">
        {value}
      </output>
      <button
        type="button"
        className={styles.stepperButton}
        onClick={() => onChange?.(Math.min(max, value + 1))}
        disabled={disabled || value >= max}
        aria-label={`Sumar ${label}`}
        data-testid={rest['data-testid'] ? `${rest['data-testid']}-mas` : undefined}
      >
        <PlusOutlined />
      </button>
    </div>
  )
}

// ─── Características (chips) ────────────────────────────────────────────

interface CaracteristicasFieldProps {
  value?: CharacteristicKey[]
  onChange?: (value: CharacteristicKey[]) => void
}

/** Las claves que el campo ofrece (sin "Apto profesional", ver `characteristicOptionsCarga`). */
const CLAVES_OFRECIDAS = new Set<CharacteristicKey>(characteristicOptionsCarga.map((option) => option.key))

/**
 * US-01: "Se pueden indicar tags de la propiedad". Las del catálogo que
 * existen en la base (`characteristicOptionsCarga`), como `Checkbox` de antd
 * con forma de chip. También lo usa la edición (US-03).
 * NOTA: si el valor trae una clave que no se ofrece (una propiedad del elenco
 * mock con "Apto profesional"), se conserva al marcar o desmarcar otra:
 * `Checkbox.Group` solo devuelve las opciones que muestra.
 */
export function CaracteristicasField({ value = [], onChange }: CaracteristicasFieldProps) {
  const ocultas = value.filter((key) => !CLAVES_OFRECIDAS.has(key))
  return (
    <Checkbox.Group
      className={styles.chips}
      value={value}
      onChange={(next) => onChange?.([...(next as CharacteristicKey[]), ...ocultas])}
      options={characteristicOptionsCarga.map((option) => ({ value: option.key, label: option.label }))}
      data-testid="alta-caracteristicas"
    />
  )
}

// ─── Medios de pago ─────────────────────────────────────────────────────

interface MediosPagoFieldProps {
  value?: MedioPagoConRecargo[]
  onChange?: (value: MedioPagoConRecargo[]) => void
}

/**
 * US-01: "métodos de pago preferidos" (al menos uno).
 * NOTA: sin recargo por medio de pago desde el 09/12 (SCRUM-259, decisión del
 * PO): la base nunca lo guardó. El tipo `MedioPagoConRecargo` es de
 * `shared-types` y sigue teniendo `surchargePct`: el alta lo deja siempre en 0.
 */
export function MediosPagoField({ value = [], onChange }: MediosPagoFieldProps) {
  const habilitado = (method: MedioPagoPreferido) => value.find((medio) => medio.method === method)

  function alternar(method: MedioPagoPreferido, activo: boolean): void {
    const resto = value.filter((medio) => medio.method !== method)
    // Se conserva el orden del catálogo, no el del click.
    const siguiente = activo ? [...resto, { method, surchargePct: 0 }] : resto
    onChange?.(MEDIOS_PAGO.map((medio) => siguiente.find((item) => item.method === medio.method)).filter((medio): medio is MedioPagoConRecargo => !!medio))
  }

  return (
    <div className={styles.paymentList}>
      {MEDIOS_PAGO.map((medio) => {
        const actual = habilitado(medio.method)
        return (
          <div key={medio.method} className={`${styles.paymentCard} ${actual ? styles.paymentCardOn : ''}`} data-testid={`alta-medio-${medio.method}`}>
            <Checkbox
              checked={!!actual}
              onChange={(event) => alternar(medio.method, event.target.checked)}
              className={styles.paymentCheck}
              data-testid={`alta-medio-${medio.method}-check`}
            >
              <span className={styles.paymentText}>
                <span className={styles.paymentTitle}>
                  {medio.label}
                  {medio.simulado && <span className={styles.simulatedBadge}>Simulado</span>}
                </span>
                <span className={styles.paymentHelp}>{medio.ayuda}</span>
              </span>
            </Checkbox>
            <span className={actual ? styles.paymentOnLabel : styles.paymentOff}>{actual ? 'Habilitado' : 'No habilitado'}</span>
          </div>
        )
      })}
    </div>
  )
}

// ─── Garantías que exige ───────────────────────────────────────────────

interface GarantiasFieldProps {
  value?: GarantiaOfrecida[]
  onChange?: (value: GarantiaOfrecida[]) => void
}

/**
 * SCRUM-256: "se debe indicar, al cargar o modificar la propiedad, qué
 * garantías exige el locador". Opcional: sin ninguna, el postulante no está
 * obligado a adjuntar un PDF. Mismas tarjetas que los medios de pago.
 */
export function GarantiasField({ value = [], onChange }: GarantiasFieldProps) {
  function alternar(garantia: GarantiaOfrecida, activa: boolean): void {
    const resto = value.filter((item) => item !== garantia)
    const siguiente = activa ? [...resto, garantia] : resto
    // Se conserva el orden del catálogo, no el del click.
    onChange?.(GARANTIAS_EXIGIBLES.map((opcion) => opcion.value).filter((item) => siguiente.includes(item)))
  }

  return (
    <div className={styles.paymentList} data-testid="alta-garantias">
      {GARANTIAS_EXIGIBLES.map((opcion) => {
        const exigida = value.includes(opcion.value)
        return (
          <div key={opcion.value} className={`${styles.paymentCard} ${exigida ? styles.paymentCardOn : ''}`} data-testid={`alta-garantia-${opcion.value}`}>
            <Checkbox
              checked={exigida}
              onChange={(event) => alternar(opcion.value, event.target.checked)}
              className={styles.paymentCheck}
              data-testid={`alta-garantia-${opcion.value}-check`}
            >
              <span className={styles.paymentText}>
                <span className={styles.paymentTitle}>{opcion.label}</span>
                <span className={styles.paymentHelp}>{opcion.ayuda}</span>
              </span>
            </Checkbox>
            <span className={exigida ? styles.paymentOnLabel : styles.paymentOff}>{exigida ? 'La pedís' : 'No la pedís'}</span>
          </div>
        )
      })}
    </div>
  )
}

// ─── Índice de ajuste ───────────────────────────────────────────────────

interface IndiceFieldProps {
  value?: AdjustmentIndex | null
  onChange?: (value: AdjustmentIndex | null) => void
  /** Bloqueado: la edición (US-03) lo bloquea cuando lo fija el contrato vigente. */
  disabled?: boolean
}

/**
 * US-01: "Se puede indicar el índice de actualización" (opcional). Dos
 * tarjetas con la explicación de cada índice (Alta · 04: "Todo término
 * técnico se explica donde aparece") y la opción de dejarlo sin índice.
 */
export function IndiceField({ value = null, onChange, disabled = false }: IndiceFieldProps) {
  return (
    <div className={styles.indexField}>
      <Radio.Group value={value} disabled={disabled} onChange={(event) => onChange?.(event.target.value as AdjustmentIndex)} className={styles.indexGroup}>
        {(['ICL', 'IPC'] as const).map((index) => (
          <Radio key={index} value={index} className={`${styles.indexCard} ${value === index ? styles.indexCardOn : ''}`} data-testid={`alta-indice-${index}`}>
            <span className={styles.indexText}>
              <span className={styles.indexTitle}>
                <IndexBadge index={index} />
                {INDICE_INFO[index].nombre}
              </span>
              <span className={styles.indexHelp}>{INDICE_INFO[index].ayuda}</span>
            </span>
          </Radio>
        ))}
      </Radio.Group>
      {value && !disabled && (
        <button type="button" className={styles.linkButton} onClick={() => onChange?.(null)} data-testid="alta-indice-quitar">
          Sin índice por ahora
        </button>
      )}
    </div>
  )
}
