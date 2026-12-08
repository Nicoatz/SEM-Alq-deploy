/**
 * CalendarioAjustes.tsx — el calendario de ajustes del detalle del contrato.
 *
 * Cubre: US-42 Consultar detalle del contrato, "Calendario de ajustes": la
 * fecha de inicio, cada ajuste con su índice y su monto; y US-11 (ajuste por
 * índice): desde 2a08a3d el back aplica los ajustes con Argly (cron diario).
 * Monto de cada fila (COB-01): el que ya aplicó el back; "a definir" solo
 * cuando no viene (el ajuste todavía no se aplicó, o la ruta no lo manda).
 * NOTA (diseño vs. US, gana la US): el diseño vivo sacó el calendario de
 * "Flujo de contratos" · 04. Se dibuja como en el export del 13/10, sin el
 * monto estimado (US-11 no define la estimación, y US-27 se contradice).
 *
 * De dónde saca los datos: props. Con `calendario` (la vista del locador,
 * `GET /contratos/:id/detalle`) usa las fechas y los montos del back; sin él,
 * calcula las fechas (`lib/contratos/ajustes.ts`) y solo conoce el monto
 * inicial y el del último ajuste aplicado (Mi alquiler, `ultimoAjuste`).
 * Quién lo usa: `components/contratos/DetalleContrato.tsx`.
 */
import type { IndiceContrato } from '@rentar/shared-types'
import { IndexBadge, MoneyAmount } from '@rentar/ui'
import { calendarioAjustes } from '@/lib/contratos/ajustes'
import { fechaCorta } from '@/lib/contratos/fechas'
import type { AjusteAplicado, AjusteDelCalendario } from '@/lib/contratos/tipos'
import { hoy } from '@/lib/utils/fechas'
import styles from './CalendarioAjustes.module.css'

/** Props de {@link CalendarioAjustes}. */
interface CalendarioAjustesProps {
  inicio: string | null
  fin: string | null
  /** Cada cuántos meses ajusta; `null` si es "Sin ajuste". */
  cadaMeses: number | null
  indice: IndiceContrato
  montoInicial: number | null
  /** El calendario del back, con los montos aplicados; `null` o sin pasar, se calcula. */
  calendario?: AjusteDelCalendario[] | null
  /** El último ajuste aplicado, cuando la ruta no manda el calendario (Mi alquiler). */
  ultimoAjuste?: AjusteAplicado | null
}

/**
 * Las filas del calendario con su monto (o `null`). El último ajuste se busca
 * por mes y año, no por día: el back encadena cada ajuste desde el anterior y
 * el front cuenta desde el inicio, así que con un inicio el 29, 30 o 31 el día
 * puede no coincidir (COB-02).
 */
function filasDelCalendario({ inicio, fin, cadaMeses, montoInicial, calendario, ultimoAjuste }: CalendarioAjustesProps): AjusteDelCalendario[] {
  if (calendario && calendario.length > 0) return calendario.map((fila) => (fila.tipo === 'inicio' ? { ...fila, monto: fila.monto ?? montoInicial } : fila))
  return calendarioAjustes(inicio, fin, cadaMeses).map(({ fecha, tipo }) => {
    if (tipo === 'inicio') return { fecha, tipo, monto: montoInicial }
    const esElUltimo = ultimoAjuste !== null && ultimoAjuste !== undefined && fecha.slice(0, 7) === ultimoAjuste.fecha.slice(0, 7)
    return { fecha, tipo, monto: esElUltimo ? ultimoAjuste.monto : null }
  })
}

/** El calendario. Sin ajuste (o sin fechas), no muestra nada. */
export function CalendarioAjustes(props: CalendarioAjustesProps) {
  const { indice } = props
  const filas = filasDelCalendario(props)
  if (filas.length === 0) return null
  // US-11: "Se debe destacar el próximo ajuste."
  const hoyIso = hoy().format('YYYY-MM-DD')
  const proximo = filas.find((item) => item.tipo === 'ajuste' && item.fecha >= hoyIso)?.fecha
  return (
    <section className={styles.tarjeta} aria-labelledby="contrato-calendario-titulo" data-testid="contrato-detalle-calendario">
      <h2 id="contrato-calendario-titulo" className={styles.titulo}>
        Calendario de ajustes
      </h2>
      <ol className={styles.lista}>
        {filas.map(({ fecha, tipo, monto }, posicion) => (
          <li key={fecha} data-proximo={fecha === proximo || undefined} className={tipo === 'inicio' ? `${styles.fila} ${styles.filaInicio}` : styles.fila} data-testid="contrato-calendario-fila" data-tipo={tipo}>
            <span className={styles.fecha}>
              <strong>{fechaCorta(fecha)}</strong>
              {tipo === 'inicio' ? (
                <span className={styles.detalle}>Inicio · monto inicial</span>
              ) : (
                <span className={styles.detalle}>
                  {fecha === proximo ? 'Próximo ajuste' : `Ajuste ${posicion}`} <IndexBadge index={indice} />
                </span>
              )}
            </span>
            {monto !== null ? (
              <span data-testid="contrato-calendario-monto">
                <MoneyAmount amount={monto} />
              </span>
            ) : (
              <span className={styles.aDefinir} data-testid="contrato-calendario-a-definir">
                {tipo === 'inicio' ? 'Sin dato' : 'a definir'}
              </span>
            )}
          </li>
        ))}
      </ol>
    </section>
  )
}
