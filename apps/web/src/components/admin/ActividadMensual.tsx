/**
 * ActividadMensual.tsx — "Actividad mes a mes" de "Uso de la plataforma".
 *
 * Cubre: US-29, "gráfico de barras agrupadas con 6 meses y 3 series (Altas,
 * Publicaciones, Contratos firmados)". Si el último mes está en curso, se dibuja
 * igual y el pie lo aclara ("mes incompleto, 23 de 30 días"): nunca se proyecta
 * un mes sin decirlo.
 * Diseño: Claude Design, "Panel de administración" · 03 (colores de la leyenda:
 * azul, celeste y tinta). Sin librería de gráficos, como `HistogramaCobros`.
 *
 * De dónde saca los datos: props (`ReporteUso.meses` y `periodo`).
 * Quién lo usa: `components/admin/UsoPlataforma.tsx`.
 */
import type { MesDeUso, ReporteUso } from '@/lib/admin/tipos'
import { cantidad, mesCorto, nombreDelMes } from '@/lib/admin/textos'
import styles from './UsoPlataforma.module.css'

/** Props de {@link ActividadMensual}. */
interface ActividadMensualProps {
  meses: MesDeUso[]
  periodo: ReporteUso['periodo']
}

/** Las tres series, en el orden de la leyenda. */
const SERIES = [
  { clave: 'altas', nombre: 'Altas', clase: styles.serieAltas },
  { clave: 'publicaciones', nombre: 'Publicaciones', clase: styles.seriePublicaciones },
  { clave: 'contratosFirmados', nombre: 'Contratos firmados', clase: styles.serieContratos },
] as const

/** El gráfico con su leyenda y la nota del mes en curso. */
export function ActividadMensual({ meses, periodo }: ActividadMensualProps) {
  // La barra más alta ocupa todo el alto; con todo en 0, las barras quedan en el piso.
  const maximo = Math.max(1, ...meses.flatMap((mes) => SERIES.map((serie) => mes[serie.clave])))
  return (
    <section className={styles.bloque} aria-labelledby="admin-uso-actividad-titulo" data-testid="admin-uso-actividad">
      <div className={styles.bloqueEncabezado}>
        <h2 id="admin-uso-actividad-titulo" className={styles.bloqueTitulo}>
          Actividad mes a mes
        </h2>
        <ul className={styles.leyenda} aria-label="Series del gráfico">
          {SERIES.map((serie) => (
            <li key={serie.clave} className={styles.leyendaItem}>
              <span className={`${styles.muestra} ${serie.clase}`} aria-hidden />
              {serie.nombre}
            </li>
          ))}
        </ul>
      </div>
      <div className={styles.grafico} role="list">
        {meses.map((mes) => {
          const enCurso = periodo.mesIncompleto && mes.mes === periodo.hasta
          const resumen = SERIES.map((serie) => `${serie.nombre}: ${cantidad(mes[serie.clave])}`).join(', ')
          return (
            <div key={mes.mes} className={styles.grupo} role="listitem" aria-label={`${nombreDelMes(mes.mes)}${enCurso ? ' (en curso)' : ''}. ${resumen}`} data-testid="admin-uso-actividad-mes" data-mes={mes.mes}>
              <div className={styles.barras}>
                {SERIES.map((serie) => (
                  <span key={serie.clave} className={styles.barraCol} title={`${serie.nombre}: ${cantidad(mes[serie.clave])}`}>
                    <span className={styles.barraValor}>{cantidad(mes[serie.clave])}</span>
                    <span className={`${styles.barra} ${serie.clase}`} style={{ height: `${(mes[serie.clave] / maximo) * 100}%` }} />
                  </span>
                ))}
              </div>
              <span className={styles.mes}>
                {mesCorto(mes.mes)}
                {enCurso && <span className={styles.enCurso}>en curso</span>}
              </span>
            </div>
          )
        })}
      </div>
      {periodo.mesIncompleto && (
        <p className={styles.nota} data-testid="admin-uso-mes-incompleto">
          {`${nombreDelMes(periodo.hasta).charAt(0).toUpperCase()}${nombreDelMes(periodo.hasta).slice(1)} está en curso: mes incompleto, ${periodo.diasTranscurridos} de ${periodo.diasDelMes} días. Sus barras muestran lo que pasó hasta hoy, sin proyectar.`}
        </p>
      )}
    </section>
  )
}
