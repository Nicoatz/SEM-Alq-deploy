'use client'

/**
 * PasoCondiciones.tsx — paso 2 del alta de contrato: "Condiciones".
 *
 * Cubre: US-05 Registrar contrato de alquiler, "Paso 2 · Condiciones":
 * - fecha de inicio (no anterior a hoy), duración en meses (entero > 0, 24
 *   por defecto) y fecha de fin calculada, no editable;
 * - monto inicial (entero > 0, el precio publicado por defecto), depósito
 *   (entero ≥ 0, un mes por defecto) y plazo de vencimiento (1 a 28 días, 10 por
 *   defecto);
 * - índice (ICL o IPC) y periodicidad. CAC salió el 09/12 (SCRUM-245) y "Sin
 *   ajuste" también: el back exige un índice para enviar a firma (3efde13);
 * - cantidad de ajustes y fecha del primero;
 * - condiciones de cobro (medios de pago, interés por mora y días de gracia):
 *   arrancan con las de la publicación y se pueden cambiar para este contrato
 *   (BUG-17, SCRUM-261, back 9028710; la US-05 dejó de pedirlas en solo lectura, 08107f9).
 * Las reglas y las cuentas están en `lib/contratos/` (validaciones y fechas).
 *
 * Qué muestra (Claude Design, "Flujo de contratos" · 03): "Plazo", "Dinero y
 * ajuste" con la caja de resumen de ajustes, y el cobro.
 * NOTA (diseño vs. US): el diseño usa un select de "36 meses" y "cada 6
 * meses"; manda la US en la duración (un entero). La periodicidad va de 1 a 12
 * meses y arranca con la de la publicación (BUG-16, SCRUM-258: antes solo
 * trimestral, semestral o anual, y el período del alta se descartaba).
 *
 * Quién lo usa: `AltaContrato.tsx`.
 */
import { DatePicker, Form, InputNumber, Radio, Select } from 'antd'
import dayjs from 'dayjs'
import type { CondicionesNuevoContrato, ContratoBorrador, IndiceContrato, PeriodicidadAjuste } from '@rentar/shared-types'
import { FormSection, IndexBadge, MoneyInput } from '@rentar/ui'
import { MediosPagoField } from '@/components/alta/CamposAlta'
import { AJUSTE_MESES_OPTIONS } from '@/lib/catalogs/propiedad'
import { cantidadAjustes, fechaCorta, fechaFin, fechaPrimerAjuste } from '@/lib/contratos/fechas'
import { DIAS_GRACIA_MAX, PLAZO_VENCIMIENTO_MAX, PLAZO_VENCIMIENTO_MIN, erroresCondiciones } from '@/lib/contratos/validaciones'
import { INTERES_DIARIO_MAXIMO } from '@/lib/validation/propiedad.rules'
import { hoy } from '@/lib/utils/fechas'
import styles from './AltaContrato.module.css'

/** Props de {@link PasoCondiciones}. */
interface PasoCondicionesProps {
  borrador: ContratoBorrador
  onCondicionesChange: (condiciones: CondicionesNuevoContrato) => void
  /** `true` después de tocar "Siguiente" o "Enviar": se muestran todos los errores. */
  mostrarErrores: boolean
}

/**
 * Opciones del índice. NOTA: "Sin ajuste" ya no se ofrece (09/12): el back
 * rechaza enviar a firma sin índice (`FALTAN_CONDICIONES`, 3efde13). El tipo
 * `sin_ajuste` queda para los contratos viejos y, en el alta, significa "sin
 * elegir" (una publicación sin índice).
 */
const INDICES: { value: IndiceContrato; label: string }[] = [
  { value: 'ICL', label: 'ICL' },
  { value: 'IPC', label: 'IPC' },
  { value: 'CAC', label: 'CAC' },
]

/**
 * Las opciones que se ofrecen. SCRUM-245 (09/12): CAC ya no se ofrece (US-05
 * todavía lo nombra: el criterio lo corrige el PO). NOTA: un borrador guardado
 * con CAC la sigue mostrando, para que se vea qué tiene y se pueda cambiar.
 */
function indicesOfrecidos(actual: IndiceContrato): typeof INDICES {
  return INDICES.filter((opcion) => opcion.value !== 'CAC' || actual === 'CAC')
}

/** Opciones de la periodicidad: cada 1 a 12 meses, las mismas del alta (BUG-16). */
const PERIODOS: { value: PeriodicidadAjuste; label: string }[] = AJUSTE_MESES_OPTIONS

/**
 * `min` de los montos. NOTA: `MoneyInput` corrige solo un negativo a 0 (su
 * `min` por defecto); así, "depósito negativo" pasaría como 0 sin avisar. Con
 * esto el valor llega tal cual y lo frena la validación de la US con su mensaje.
 */
const SIN_MINIMO = Number.MIN_SAFE_INTEGER

/** Un número del campo: `null` si quedó vacío (antd manda `null`). */
function numeroDe(valor: number | string | null | undefined): number | null {
  if (valor === null || valor === undefined || valor === '') return null
  const numero = Number(valor)
  return Number.isNaN(numero) ? null : numero
}

/**
 * El monto inicial: `MoneyInput` vacío manda 0, y el back rechaza 0 pero acepta
 * `null` (US-05: "guardar el contrato como borrador desde cualquier paso").
 */
function montoDe(valor: number | string | null | undefined): number | null {
  return numeroDe(valor) || null
}

/** Paso 2 del alta: plazo, dinero, ajuste y cobro (editable, BUG-17). */
export function PasoCondiciones({ borrador, onCondicionesChange, mostrarErrores }: PasoCondicionesProps) {
  const { condiciones, propiedad } = borrador
  const hoyIso = hoy().format('YYYY-MM-DD')
  const errores = mostrarErrores ? erroresCondiciones(condiciones, hoyIso) : {}
  const fin = fechaFin(condiciones.startDate, condiciones.durationMonths)
  const ajustes = cantidadAjustes(condiciones.durationMonths, condiciones.adjustmentIndex, condiciones.adjustmentPeriod)
  const primero = fechaPrimerAjuste(condiciones.startDate, condiciones.durationMonths, condiciones.adjustmentIndex, condiciones.adjustmentPeriod)
  const conIndice = condiciones.adjustmentIndex !== 'sin_ajuste'

  /** Cambia un campo y avisa el resto como está. */
  function cambiar<K extends keyof CondicionesNuevoContrato>(campo: K, valor: CondicionesNuevoContrato[K]): void {
    onCondicionesChange({ ...condiciones, [campo]: valor })
  }

  /** Cambia el índice y conserva la periodicidad elegida. */
  function cambiarIndice(indice: IndiceContrato): void {
    onCondicionesChange({ ...condiciones, adjustmentIndex: indice })
  }

  /** Estado y ayuda de un `Form.Item`. */
  const item = (campo: keyof CondicionesNuevoContrato, ayuda?: string) => ({
    validateStatus: errores[campo] ? ('error' as const) : undefined,
    help: errores[campo] ?? ayuda,
  })

  const precioPublicado = propiedad.priceMonthly

  // ─── Render ─────────────────────────────────────────────────────────
  return (
    <div className={styles.paso} data-testid="contrato-paso-condiciones">
      <Form layout="vertical" component="div" requiredMark={false}>
        <FormSection title="Plazo" description="Desde cuándo y por cuánto tiempo.">
          <div className={styles.grid3}>
            <Form.Item label="Fecha de inicio" {...item('startDate', 'No puede ser anterior a hoy.')}>
              <DatePicker
                value={condiciones.startDate ? dayjs(condiciones.startDate) : null}
                onChange={(fecha) => cambiar('startDate', fecha ? fecha.format('YYYY-MM-DD') : null)}
                format="DD/MM/YYYY"
                placeholder="dd/mm/aaaa"
                disabledDate={(fecha) => fecha.isBefore(hoy(), 'day')}
                className={styles.fullWidth}
                data-testid="contrato-inicio"
              />
            </Form.Item>
            <Form.Item label="Duración (meses)" {...item('durationMonths', '24 meses por defecto.')}>
              <InputNumber<number>
                value={condiciones.durationMonths}
                onChange={(valor) => cambiar('durationMonths', numeroDe(valor))}
                controls={false}
                className={styles.fullWidth}
                data-testid="contrato-duracion"
              />
            </Form.Item>
            <Form.Item label="Fecha de fin" help="Se calcula sola: inicio + duración − 1 día.">
              <span className={styles.calculado} data-testid="contrato-fin">
                {fin ? fechaCorta(fin) : '—'}
              </span>
            </Form.Item>
          </div>
        </FormSection>

        <FormSection title="Dinero y ajuste" description="El monto inicial, el depósito, cuándo se paga y cómo se ajusta.">
          <div className={styles.grid3}>
            <Form.Item label="Monto inicial" {...item('initialAmount', precioPublicado === null ? undefined : `Publicaste ${new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(precioPublicado)}. Podés cambiarlo acá.`)}>
              <MoneyInput value={condiciones.initialAmount ?? undefined} onChange={(valor) => cambiar('initialAmount', montoDe(valor))} min={SIN_MINIMO} placeholder="Alquiler mensual" data-testid="contrato-monto" />
            </Form.Item>
            <Form.Item label="Depósito en garantía" {...item('deposit', 'Por defecto, un mes de alquiler. Puede ser 0.')}>
              <MoneyInput value={condiciones.deposit ?? undefined} onChange={(valor) => cambiar('deposit', numeroDe(valor))} min={SIN_MINIMO} placeholder="Depósito" data-testid="contrato-deposito" />
            </Form.Item>
            <Form.Item label="Plazo de vencimiento del pago, en días" {...item('paymentTermDays', `De ${PLAZO_VENCIMIENTO_MIN} a ${PLAZO_VENCIMIENTO_MAX}.`)}>
              <InputNumber<number>
                value={condiciones.paymentTermDays}
                onChange={(valor) => cambiar('paymentTermDays', numeroDe(valor))}
                controls={false}
                className={styles.fullWidth}
                data-testid="contrato-plazo-vencimiento"
              />
            </Form.Item>
          </div>

          <div className={styles.grid2}>
            <Form.Item label="Índice de ajuste" {...item('adjustmentIndex')}>
              <Radio.Group
                optionType="button"
                // Sin índice elegido, ninguna opción marcada.
                value={conIndice ? condiciones.adjustmentIndex : undefined}
                onChange={(evento) => cambiarIndice(INDICES.find((opcion) => opcion.value === evento.target.value)?.value ?? condiciones.adjustmentIndex)}
                options={indicesOfrecidos(condiciones.adjustmentIndex).map((opcion) => ({ value: opcion.value, label: <span data-testid={`contrato-indice-${opcion.value}`}>{opcion.label}</span> }))}
              />
            </Form.Item>
            {conIndice && (
              <Form.Item label="Periodicidad del ajuste" {...item('adjustmentPeriod')}>
                <Select<PeriodicidadAjuste>
                  value={condiciones.adjustmentPeriod ?? undefined}
                  onChange={(valor) => cambiar('adjustmentPeriod', valor)}
                  options={PERIODOS}
                  placeholder="Elegí cada cuánto"
                  data-testid="contrato-periodicidad"
                />
              </Form.Item>
            )}
          </div>

          {/* US-05: "Se debe informar la cantidad de ajustes que tendrá el contrato y la fecha del primero." */}
          <div className={styles.resumenAjustes} data-testid="contrato-ajustes">
            {!conIndice ? (
              <span>Elegí el índice de ajuste (ICL o IPC) para ver cuántos ajustes tiene el contrato.</span>
            ) : !condiciones.adjustmentPeriod ? (
              <span>Elegí la periodicidad para ver cuántos ajustes tiene el contrato.</span>
            ) : (
              <span>
                <strong>
                  Con estas condiciones, el contrato tiene {ajustes} {ajustes === 1 ? 'ajuste' : 'ajustes'}
                </strong>
                {primero ? (
                  <>
                    {' '}
                    por <IndexBadge index={condiciones.adjustmentIndex} />. El primero cae el <strong>{fechaCorta(primero)}</strong>; el monto de cada ajuste se define con el índice de ese momento.
                  </>
                ) : !condiciones.startDate && ajustes > 0 ? (
                  // Sin fecha de inicio todavía no se sabe cuándo cae el primero (antes decía, mal, que no había).
                  '. Elegí la fecha de inicio para ver cuándo cae el primero.'
                ) : (
                  '. El contrato termina antes del primer ajuste.'
                )}
              </span>
            )}
          </div>
        </FormSection>

        {/* BUG-17 (SCRUM-261): el cobro arranca con el de la publicación y se cambia solo para este contrato. */}
        <FormSection title="Condiciones de cobro" description="Arrancan con las de la publicación. Lo que cambies acá vale solo para este contrato; la propiedad no cambia.">
          <div data-testid="contrato-cobro">
            <Form.Item label="Medios de pago" {...item('paymentMethods', 'Al menos uno.')}>
              <MediosPagoField
                value={condiciones.paymentMethods.map((method) => ({ method, surchargePct: 0 }))}
                onChange={(medios) => cambiar('paymentMethods', medios.map((medio) => medio.method))}
                testIdPrefix="contrato"
              />
            </Form.Item>
            <div className={styles.grid2}>
              <Form.Item label="Interés por día de atraso (opcional)" {...item('dailyInterestPct', 'Sobre el monto impago. Dejalo vacío si no cobrás recargo.')}>
                <InputNumber<number>
                  value={condiciones.dailyInterestPct}
                  onChange={(valor) => cambiar('dailyInterestPct', numeroDe(valor))}
                  min={0}
                  max={INTERES_DIARIO_MAXIMO}
                  step={0.1}
                  // Como en el alta: en es-AR el decimal se escribe con coma ("0,5").
                  decimalSeparator=","
                  suffix="% diario"
                  className={styles.fullWidth}
                  data-testid="contrato-interes"
                />
              </Form.Item>
              <Form.Item
                label={(condiciones.dailyInterestPct ?? 0) > 0 ? 'Días de gracia' : 'Días de gracia (opcional)'}
                {...item('graceDays', 'Obligatorio si cobrás interés por mora.')}
              >
                <InputNumber<number>
                  value={condiciones.graceDays}
                  onChange={(valor) => cambiar('graceDays', numeroDe(valor))}
                  min={0}
                  max={DIAS_GRACIA_MAX}
                  precision={0}
                  suffix="días"
                  className={styles.fullWidth}
                  data-testid="contrato-dias-gracia"
                />
              </Form.Item>
            </div>
          </div>
        </FormSection>
      </Form>
    </div>
  )
}
