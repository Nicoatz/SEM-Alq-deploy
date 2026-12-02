'use client'

/**
 * HistogramaCobros.tsx — "Cobros por mes", el histograma de `/panel/reportes`.
 *
 * Cubre: US-28 Generar y emitir histogramas de cobros: "un histograma de barras
 * apiladas ('Cobros por mes') en pesos corrientes imputados al período
 * correspondiente (no a la fecha de pago), diferenciando visualmente los
 * montos en estado 'Cobrado', 'Pendiente' y 'Vencido'".
 * Reglas del diseño (Claude Design, "Reportes de cobros" · 03):
 * - El eje empieza siempre en $0: recortar la base exagera la diferencia.
 * - El azul fuerte es lo cobrado; el hueco (pendiente o vencido) se ve, sin
 *   gradientes.
 * - El mes en curso se marca, porque todavía puede cambiar.
 * - En móvil no se achica el gráfico de escritorio: las barras pasan a ser
 *   horizontales, una por fila.
 * - Toda barra tiene su número en la tabla: el gráfico orienta, la tabla decide.
 *
 * NOTA: el diseño lo pide "a construir en @rentar/ui". Vive acá hasta que el
 * PO apruebe sumarlo al design system (anotado en `.design-sync/NOTES.md`).
 *
 * De dónde saca los datos: `ReporteCobros.meses` (`reportes.service`).
 * Quién lo usa: `components/reportes/ReporteCobros.tsx`.
 */
import { Tooltip } from 'antd'
import type { MesReporte } from '@rentar/shared-types'
import { formatARS, formatPeriod } from '@rentar/ui'
import styles from './HistogramaCobros.module.css'

interface HistogramaCobrosProps {
  meses: MesReporte[]
  /** Mes de hoy, `AAAA-MM`: esa barra se marca como "en curso". */
  mesActual: string
}

/** Abreviaturas sin punto ("sept." de dayjs no entra debajo de una barra angosta). */
const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

/** Cantidad de líneas de la escala, sin contar el $0. */
const DIVISIONES = 4

/** Máximo de etiquetas de mes debajo de las barras: con más, se muestra una cada tanto. */
const MAXIMO_ETIQUETAS = 12

/** "oct 25" a partir de `AAAA-MM`. */
function mesCorto(mes: string): string {
  const [anio, numero] = mes.split('-')
  return `${MESES_CORTOS[Number(numero) - 1]} ${anio.slice(2)}`
}

/** Monto corto para la escala: "$450 mil", "$1,2 M". */
function montoCorto(monto: number): string {
  if (monto >= 1_000_000) return `$${(monto / 1_000_000).toLocaleString('es-AR', { maximumFractionDigits: 1 })} M`
  if (monto >= 1_000) return `$${Math.round(monto / 1_000).toLocaleString('es-AR')} mil`
  return formatARS(monto)
}

/**
 * Tope de la escala: el múltiplo "redondo" (1, 2, 2,5 o 5 por una potencia de
 * 10) que deja al mes más alto debajo de la última línea.
 */
function topeDeEscala(maximo: number): number {
  if (maximo <= 0) return DIVISIONES
  const crudo = maximo / DIVISIONES
  const potencia = 10 ** Math.floor(Math.log10(crudo))
  const paso = [1, 2, 2.5, 5, 10].find((factor) => factor * potencia >= crudo) ?? 10
  return paso * potencia * DIVISIONES
}

/** Lo que dice la barra, para el tooltip y los lectores de pantalla. */
function descripcion(mes: MesReporte, enCurso: boolean): string {
  const nombre = `${formatPeriod(`${mes.mes}-01`)}${enCurso ? ' (en curso)' : ''}`
  if (mes.periodos === 0) return `${nombre}: sin períodos`
  const partes = [`cobrado ${formatARS(mes.cobrado)}`]
  if (mes.pendiente > 0) partes.push(`pendiente ${formatARS(mes.pendiente)}`)
  if (mes.vencido > 0) partes.push(`vencido ${formatARS(mes.vencido)}`)
  return `${nombre}: ${partes.join(', ')}`
}

/** Alto (o ancho) de un tramo como porcentaje del tope. */
function proporcion(monto: number, tope: number): string {
  return `${(monto / tope) * 100}%`
}

/** Histograma de barras apiladas, con la versión móvil de barras horizontales. */
export function HistogramaCobros({ meses, mesActual }: HistogramaCobrosProps) {
  const tope = topeDeEscala(Math.max(0, ...meses.map((mes) => mes.esperado)))
  const escala = Array.from({ length: DIVISIONES + 1 }, (_, indice) => (tope / DIVISIONES) * (DIVISIONES - indice))
  const cadaCuantas = Math.ceil(meses.length / MAXIMO_ETIQUETAS)

  return (
    <div className={styles.histograma} data-testid="reportes-histograma">
      {/* ─── Escritorio: barras verticales ─── */}
      <div className={styles.escritorio}>
        <div className={styles.escala} aria-hidden="true">
          {escala.map((valor) => (
            <span key={valor}>{montoCorto(valor)}</span>
          ))}
        </div>
        <div className={styles.area}>
          <div className={styles.lineas} aria-hidden="true">
            {escala.map((valor) => (
              <span key={valor} className={styles.linea} />
            ))}
          </div>
          <ul className={styles.columnas} style={{ gridTemplateColumns: `repeat(${meses.length}, minmax(0, 1fr))` }} aria-label="Cobros por mes">
            {meses.map((mes, indice) => {
              const enCurso = mes.mes === mesActual
              const conEtiqueta = indice % cadaCuantas === 0 || indice === meses.length - 1
              const texto = descripcion(mes, enCurso)
              return (
                <li key={mes.mes} className={styles.columna} data-testid="reportes-histograma-mes" data-mes={mes.mes}>
                  <Tooltip title={texto}>
                    <div className={styles.pila} tabIndex={0} aria-label={texto}>
                      {mes.cobrado > 0 && <span className={styles.cobrado} style={{ height: proporcion(mes.cobrado, tope) }} />}
                      {mes.pendiente > 0 && <span className={styles.pendiente} style={{ height: proporcion(mes.pendiente, tope) }} />}
                      {mes.vencido > 0 && <span className={styles.vencido} style={{ height: proporcion(mes.vencido, tope) }} />}
                    </div>
                  </Tooltip>
                  <span className={`${styles.etiqueta} ${enCurso ? styles.etiquetaActual : ''}`} aria-hidden="true">
                    {conEtiqueta ? mesCorto(mes.mes) : ''}
                  </span>
                </li>
              )
            })}
          </ul>
        </div>
      </div>

      {/* ─── Móvil: una fila por mes con períodos, con la barra horizontal ─── */}
      {/* Diseño (Reportes · 02): pocas filas en móvil; un mes sin períodos no aporta. */}
      <ul className={styles.movil} aria-label="Cobros por mes">
        {meses.filter((mes) => mes.periodos > 0).map((mes) => {
          const enCurso = mes.mes === mesActual
          return (
            <li key={mes.mes} className={styles.fila} aria-label={descripcion(mes, enCurso)}>
              <div className={styles.filaTexto} aria-hidden="true">
                <span className={styles.filaMes}>{mesCorto(mes.mes)}</span>
                <span className={styles.filaMontos}>
                  {formatARS(mes.cobrado)}
                  {mes.vencido > 0 && <span className={styles.filaVencido}> · {formatARS(mes.vencido)} vencido</span>}
                  {enCurso && <span className={styles.filaApagada}> · en curso</span>}
                </span>
              </div>
              <div className={styles.pista} aria-hidden="true">
                {mes.cobrado > 0 && <span className={styles.cobrado} style={{ width: proporcion(mes.cobrado, tope) }} />}
                {mes.pendiente > 0 && <span className={styles.pendiente} style={{ width: proporcion(mes.pendiente, tope) }} />}
                {mes.vencido > 0 && <span className={styles.vencido} style={{ width: proporcion(mes.vencido, tope) }} />}
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/** Referencias de colores del histograma. */
export function LeyendaHistograma() {
  return (
    <ul className={styles.leyenda} aria-label="Referencias">
      <li><span className={`${styles.muestra} ${styles.cobrado}`} />Cobrado</li>
      <li><span className={`${styles.muestra} ${styles.pendiente}`} />Pendiente</li>
      <li><span className={`${styles.muestra} ${styles.vencido}`} />Vencido</li>
    </ul>
  )
}
