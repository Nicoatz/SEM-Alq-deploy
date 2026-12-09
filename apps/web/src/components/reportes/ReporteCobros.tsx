'use client'

/**
 * ReporteCobros.tsx — `/panel/reportes`, el reporte de cobros del locador.
 *
 * Cubre: US-28 Generar y emitir histogramas de cobros:
 * - Filtro por propiedad ("Todas las propiedades" por defecto) y por rango
 *   ("Últimos 12 meses" por defecto, "Últimos 6", el año en curso o un rango
 *   personalizado "Desde / hasta"). "Desde" posterior a "Hasta" no se acepta.
 * - Cuatro tarjetas: "Cobrado en el período" (con la variación contra el
 *   período anterior), "No cobrado", "Promedio mensual" y "Cobrabilidad".
 * - El histograma "Cobros por mes" (`HistogramaCobros`), con el total cobrado.
 * - La tabla por mes: lo esperado entre todas las propiedades contra lo
 *   cobrado, lo que falta y el estado consolidado.
 * - El desglose "Por propiedad": cobrado, barra proporcional y períodos
 *   cobrados sobre el total, con los vencidos y los que tuvieron recargo.
 * - Sin datos en el rango: un mensaje amigable (no un gráfico en cero).
 * - Los avisos del back (COB-08): si dejó afuera períodos con datos
 *   incoherentes, una advertencia (también con el estado vacío: si se omitieron
 *   todos, el vacío no es real); y la aclaración de los meses que todavía no
 *   llegaron, al pie del histograma.
 * - "Exportar a CSV" y "Exportar a PDF", con los filtros aplicados.
 * Diseño: Claude Design, "Reportes de cobros (US-28)". El diseño dibuja la
 * exportación como placeholder; la US la pide funcionando: gana la US.
 *
 * NOTA: "Exportar a PDF" abre la impresión del navegador con una hoja armada
 * para eso ("Guardar como PDF"), como el comprobante en mock (US-10). El back
 * no genera el PDF y así sale con el histograma tal cual se ve.
 * TODO(backend): si se quiere un PDF descargable sin el diálogo de impresión,
 * `GET /reportes/cobros/pdf`.
 *
 * De dónde saca los datos: `reportes.service` (reporte, CSV y propiedades).
 * Quién lo usa: `app/(app)/panel/reportes/page.tsx`.
 */
import { useCallback, useState, type ComponentProps } from 'react'
import { Alert, Button, DatePicker, Select, Skeleton } from 'antd'
import { DownloadOutlined, FilePdfOutlined } from '@ant-design/icons'
import dayjs, { type Dayjs } from 'dayjs'
import type { FiltrosReporteCobros, MesReporte, RangoReporte, ResumenReporte } from '@rentar/shared-types'
import { DataTable, EmptyState, formatARS, formatDate, formatPeriod, MoneyAmount, PageHeader, StatCard, StatusTag, type DataTableColumn } from '@rentar/ui'
import { PestaniasSolicitudes } from '@/components/solicitudes/PestaniasSolicitudes'
import { useServiceCall } from '@/lib/hooks/useServiceCall'
import { errorDeRangoPersonalizado, esMesFuturo, etiquetaDeRango, FILTROS_REPORTE_INICIALES, nombreDeArchivo, rangoEnFrase, textoDelRango } from '@/lib/reportes/rango'
import type { ReporteCobrosConAvisos as Reporte } from '@/lib/reportes/tipos'
import { guardarArchivo } from '@/lib/utils/archivos'
import { hoy, mesActual } from '@/lib/utils/fechas'
import { exportarReporteCobrosCsv, listarPropiedadesDelReporte, obtenerReporteCobros } from '@/services/reportes.service'
import { ServiceError } from '@/services/shared/errors'
import { HistogramaCobros, LeyendaHistograma } from './HistogramaCobros'
import styles from './ReporteCobros.module.css'

const MIGA = [{ label: 'Mi panel', href: '/panel' }, { label: 'Reportes' }]

const RANGOS: readonly RangoReporte[] = ['ultimos_12', 'ultimos_6', 'anio_actual', 'personalizado']

/** La variación que muestra una StatCard debajo del valor. */
type DeltaTarjeta = NonNullable<ComponentProps<typeof StatCard>['delta']>

/** Un reporte junto con los filtros que lo pidieron, para saber si ya quedó viejo. */
interface ReporteDeFiltros {
  clave: string
  reporte: Reporte
}

/** Identifica unos filtros: si cambia, el reporte en pantalla es de otros filtros. */
function claveDe(filtros: FiltrosReporteCobros): string {
  return JSON.stringify(filtros)
}

/** "12,5%" con coma decimal. */
function porcentaje(valor: number): string {
  return `${valor.toLocaleString('es-AR', { maximumFractionDigits: 1 })}%`
}

/** La variación de "Cobrado en el período" contra el período anterior del mismo largo. */
function deltaCobrado(resumen: ResumenReporte): DeltaTarjeta {
  const variacion = resumen.variacionCobrado
  if (variacion === null) return { label: 'Sin cobros en el período anterior', trend: 'neutral' }
  if (variacion === 0) return { label: 'Igual que el período anterior', trend: 'neutral' }
  const signo = variacion > 0 ? '+' : '−'
  return { label: `${signo}${porcentaje(Math.abs(variacion))} vs. período anterior`, trend: variacion > 0 ? 'up' : 'down' }
}

/** Lo que falta cobrar de un mes: pendiente más vencido. */
function sinCobrar(mes: MesReporte): number {
  return mes.pendiente + mes.vencido
}

/** Columnas de la tabla por mes (US-28: "esperado entre todas las propiedades vs lo ya cobrado"). */
const COLUMNAS_MESES: DataTableColumn<MesReporte>[] = [
  { key: 'mes', title: 'Mes', hideInCard: true, render: (mes) => <span className={styles.mes}>{formatPeriod(`${mes.mes}-01`)}</span> },
  { key: 'esperado', title: 'Esperado', render: (mes) => <MoneyAmount amount={mes.esperado} size="sm" /> },
  { key: 'cobrado', title: 'Cobrado', render: (mes) => <MoneyAmount amount={mes.cobrado} size="sm" /> },
  {
    key: 'sinCobrar',
    title: 'Sin cobrar',
    render: (mes) =>
      sinCobrar(mes) === 0 ? (
        <span className={styles.apagado}>—</span>
      ) : (
        <span className={mes.vencido > 0 ? styles.montoVencido : undefined}>{formatARS(sinCobrar(mes))}</span>
      ),
  },
  {
    key: 'estado',
    title: 'Estado',
    render: (mes) => (mes.estado === 'sin_datos' ? <span className={styles.apagado}>—</span> : <StatusTag domain="cobro" status={mes.estado} data-testid="reportes-mes-estado" />),
  },
]

/** Filtros, tarjetas, histograma, tabla y desglose del reporte de cobros. */
export function ReporteCobros() {
  const mesDeHoy = mesActual()

  // ─── Estado local ───
  const [filtros, setFiltros] = useState<FiltrosReporteCobros>(FILTROS_REPORTE_INICIALES)
  // Un rango personalizado inválido no se pide: queda en el selector con su error.
  const [rangoInvalido, setRangoInvalido] = useState<{ desde: string | null; hasta: string | null; error: string } | null>(null)
  // El último reporte sigue en pantalla mientras cargan los filtros nuevos.
  const [ultimo, setUltimo] = useState<ReporteDeFiltros | null>(null)
  const [exportando, setExportando] = useState(false)
  const [errorExportar, setErrorExportar] = useState<string | null>(null)

  const pedir = useCallback(async (): Promise<ReporteDeFiltros> => {
    const respuesta = { clave: claveDe(filtros), reporte: await obtenerReporteCobros(filtros) }
    setUltimo(respuesta)
    return respuesta
  }, [filtros])
  const carga = useServiceCall(pedir)
  const propiedades = useServiceCall(listarPropiedadesDelReporte)
  const opciones = propiedades.status === 'listo' ? propiedades.data : []

  const vigente = carga.status === 'listo' ? carga.data : ultimo
  const reporte = vigente?.reporte ?? null
  // NOTA: `useServiceCall` deja el resultado anterior mientras pide con filtros nuevos.
  const actualizando = vigente !== null && vigente.clave !== claveDe(filtros)

  // ─── Handlers ───
  /** Cambia los filtros (siempre válidos) y descarta un rango inválido que hubiera quedado. */
  function cambiarFiltros(cambios: Partial<FiltrosReporteCobros>): void {
    setRangoInvalido(null)
    setErrorExportar(null)
    setFiltros((actuales) => ({ ...actuales, ...cambios }))
  }

  /** Un rango predefinido; "Personalizado" arranca con los meses que se están viendo. */
  function elegirRango(rango: RangoReporte): void {
    if (rango !== 'personalizado') {
      cambiarFiltros({ rango, desde: null, hasta: null })
      return
    }
    cambiarFiltros({ rango, desde: reporte?.desde ?? mesDeHoy, hasta: reporte?.hasta ?? mesDeHoy })
  }

  /** "Desde / hasta": se pide solo si el rango es válido (US-28). */
  function elegirMeses(valores: [Dayjs | null, Dayjs | null] | null): void {
    const desde = valores?.[0]?.format('YYYY-MM') ?? null
    const hasta = valores?.[1]?.format('YYYY-MM') ?? null
    const error = errorDeRangoPersonalizado(desde, hasta, mesDeHoy)
    if (error) {
      setRangoInvalido({ desde, hasta, error })
      return
    }
    cambiarFiltros({ rango: 'personalizado', desde, hasta })
  }

  /** "Exportar a CSV": el archivo con los filtros aplicados y el rango en el nombre. */
  async function exportarCsv(actual: Reporte): Promise<void> {
    setExportando(true)
    setErrorExportar(null)
    try {
      guardarArchivo(await exportarReporteCobrosCsv(filtros, actual, opciones), `${nombreDeArchivo(actual.desde, actual.hasta)}.csv`)
    } catch (error) {
      setErrorExportar(error instanceof ServiceError ? error.message : 'No pudimos generar el CSV. Probá de nuevo.')
    } finally {
      setExportando(false)
    }
  }

  /**
   * "Exportar a PDF": la impresión del navegador con la hoja del reporte. El
   * título de la página es el nombre que el navegador propone para el archivo.
   */
  function exportarPdf(actual: Reporte): void {
    const titulo = document.title
    const restaurar = () => {
      document.title = titulo
    }
    document.title = nombreDeArchivo(actual.desde, actual.hasta)
    window.addEventListener('afterprint', restaurar, { once: true })
    window.print()
  }

  // ─── Render ───
  const nombrePropiedad = filtros.propiedadId === null ? 'Todas las propiedades' : opciones.find((opcion) => opcion.id === filtros.propiedadId)?.nombre ?? 'Una propiedad'
  const puedeExportar = reporte !== null && !reporte.sinDatos && !actualizando && carga.status !== 'error'
  const valorMeses: [Dayjs | null, Dayjs | null] | null = rangoInvalido
    ? [rangoInvalido.desde ? dayjs(`${rangoInvalido.desde}-01`) : null, rangoInvalido.hasta ? dayjs(`${rangoInvalido.hasta}-01`) : null]
    : reporte
      ? [dayjs(`${reporte.desde}-01`), dayjs(`${reporte.hasta}-01`)]
      : null
  const subtitulo = !reporte
    ? undefined
    : reporte.sinDatos
      ? textoDelRango(reporte.desde, reporte.hasta)
      : `${textoDelRango(reporte.desde, reporte.hasta)} · ${reporte.propiedades.length === 1 ? '1 propiedad' : `${reporte.propiedades.length} propiedades`}`

  const acciones = (
    <div className={styles.acciones}>
      <Button icon={<DownloadOutlined />} disabled={!puedeExportar} loading={exportando} onClick={() => reporte && void exportarCsv(reporte)} aria-label="Exportar a CSV" data-testid="reportes-exportar-csv">
        <span className={styles.textoLargo}>Exportar a </span>CSV
      </Button>
      <Button icon={<FilePdfOutlined />} disabled={!puedeExportar} onClick={() => reporte && exportarPdf(reporte)} aria-label="Exportar a PDF" data-testid="reportes-exportar-pdf">
        <span className={styles.textoLargo}>Exportar a </span>PDF
      </Button>
    </div>
  )

  return (
    <div className={styles.page} data-testid="reportes">
      <PageHeader title="Reportes" subtitle={subtitulo} breadcrumb={MIGA} actions={acciones} />

      {/* ─── Filtros ─── */}
      <div className={styles.filtros} data-testid="reportes-filtros">
        <label className={styles.campoPropiedad}>
          <span className={styles.rotulo}>Propiedad</span>
          <Select
            value={filtros.propiedadId ?? ''}
            onChange={(propiedadId) => cambiarFiltros({ propiedadId: propiedadId || null })}
            options={[{ value: '', label: 'Todas las propiedades' }, ...opciones.map(({ id, nombre }) => ({ value: id, label: nombre }))]}
            loading={propiedades.status === 'cargando'}
            className={styles.control}
            popupMatchSelectWidth={false}
            aria-label="Propiedad"
            data-testid="reportes-filtro-propiedad"
          />
        </label>
        <div className={styles.campo}>
          <span className={styles.rotulo}>Rango</span>
          <PestaniasSolicitudes
            opciones={RANGOS.map((rango) => ({ value: rango, label: etiquetaDeRango(rango, mesDeHoy) }))}
            value={filtros.rango}
            onChange={elegirRango}
            contadores={null}
            sinContador
            testIdPrefix="reportes-rango"
            ariaLabel="Rango del reporte"
          />
        </div>
        <label className={styles.campo}>
          <span className={styles.rotulo}>Desde / hasta</span>
          <DatePicker.RangePicker
            className={styles.control}
            picker="month"
            format="MM/YYYY"
            placeholder={['Desde', 'Hasta']}
            // BUG-05: los meses posteriores al actual no se pueden elegir (el back los rechaza).
            disabledDate={(fecha) => esMesFuturo(fecha, mesDeHoy)}
            value={valorMeses}
            onChange={elegirMeses}
            allowClear={false}
            status={rangoInvalido ? 'error' : undefined}
            data-testid="reportes-filtro-meses"
          />
        </label>
      </div>
      {rangoInvalido && <Alert type="error" showIcon title={rangoInvalido.error} data-testid="reportes-rango-error" />}
      {errorExportar && <Alert type="error" showIcon closable={{ 'aria-label': 'Cerrar el aviso' }} onClose={() => setErrorExportar(null)} title={errorExportar} data-testid="reportes-exportar-error" />}

      {/* ─── Estados ─── */}
      {carga.status === 'error' && (
        <div className={styles.errorBlock} role="alert" data-testid="reportes-error">
          <span className={styles.errorTitle}>No pudimos calcular el reporte</span>
          <span className={styles.errorText}>{carga.message}</span>
          <Button type="primary" onClick={carga.reintentar} data-testid="reportes-reintentar">
            Reintentar
          </Button>
        </div>
      )}

      {carga.status !== 'error' && !reporte && (
        <div data-testid="reportes-cargando">
          <Skeleton active paragraph={{ rows: 8 }} />
        </div>
      )}

      {/* COB-08: el back omitió períodos incoherentes. Va antes del estado vacío: si se omitieron todos,
          "Sin datos" no sería cierto. Sin el número: incluye los del rango anterior (el de la variación). */}
      {carga.status !== 'error' && reporte && reporte.periodosOmitidos > 0 && (
        <Alert
          type="warning"
          showIcon
          title="Hay períodos que no se pudieron incluir"
          description="Algunos períodos tienen datos que no cierran (por ejemplo, un cobro distinto de lo que correspondía) y quedaron afuera de este reporte y de la comparación con el período anterior. Los totales pueden estar por debajo de lo real: avisanos para revisarlos."
          data-testid="reportes-periodos-omitidos"
        />
      )}

      {carga.status !== 'error' && reporte?.sinDatos && (
        <EmptyState
          title="Sin datos en este rango"
          description={`No hay cobros ${rangoEnFrase(reporte.desde, reporte.hasta)}${filtros.propiedadId ? ' para esta propiedad' : ''}. Probá con otro rango${filtros.propiedadId ? ' o con todas las propiedades' : ''}.`}
          action={
            claveDe(filtros) === claveDe(FILTROS_REPORTE_INICIALES) ? undefined : (
              <Button type="primary" onClick={() => cambiarFiltros(FILTROS_REPORTE_INICIALES)} data-testid="reportes-vacio-reiniciar">
                Ver los últimos 12 meses
              </Button>
            )
          }
          data-testid="reportes-vacio"
        />
      )}

      {/* ─── Reporte (también es la hoja de "Exportar a PDF") ─── */}
      {carga.status !== 'error' && reporte && !reporte.sinDatos && (
        <div className={`${styles.hoja} ${actualizando ? styles.actualizando : ''}`} aria-busy={actualizando} data-reporte-hoja data-testid="reportes-contenido">
          <div className={styles.soloImpresion}>
            <span className={styles.impresionTitulo}>Reporte de cobros</span>
            <span>
              {textoDelRango(reporte.desde, reporte.hasta)} · {nombrePropiedad}
            </span>
            <span className={styles.apagado}>Emitido el {formatDate(hoy().toDate())} · RentAR</span>
          </div>

          <div className={styles.tarjetas}>
            <StatCard title="Cobrado en el período" value={formatARS(reporte.resumen.cobrado)} delta={deltaCobrado(reporte.resumen)} data-testid="reportes-stat-cobrado" />
            <StatCard title="No cobrado" value={formatARS(reporte.resumen.noCobrado)} delta={{ label: 'Pendiente y vencido, con mora a hoy', trend: 'neutral' }} data-testid="reportes-stat-no-cobrado" />
            <StatCard title="Promedio mensual" value={formatARS(reporte.resumen.promedioMensual)} delta={{ label: `En ${reporte.meses.length === 1 ? '1 mes' : `${reporte.meses.length} meses`}`, trend: 'neutral' }} data-testid="reportes-stat-promedio" />
            <StatCard title="Cobrabilidad" value={porcentaje(reporte.resumen.cobrabilidad)} delta={{ label: 'De lo esperado en el período', trend: 'neutral' }} data-testid="reportes-stat-cobrabilidad" />
          </div>

          <section className={styles.bloque} aria-labelledby="reportes-titulo-histograma">
            <div className={styles.bloqueEncabezado}>
              <div className={styles.bloqueTitulos}>
                <h2 id="reportes-titulo-histograma" className={styles.bloqueTitulo}>Cobros por mes</h2>
                <span className={styles.apagado}>En pesos corrientes, imputado al período (no a la fecha de pago).</span>
              </div>
              <LeyendaHistograma />
            </div>
            <HistogramaCobros meses={reporte.meses} mesActual={mesDeHoy} />
            <div className={styles.bloquePie}>
              {/* COB-08: con meses futuros, el texto del back; si no, si el rango incluye el mes en curso, que puede cambiar. */}
              <span className={styles.nota} data-testid={reporte.aclaracionMesesFuturos ? 'reportes-aclaracion-meses-futuros' : undefined}>
                {reporte.aclaracionMesesFuturos ?? (reporte.hasta >= mesDeHoy ? 'El mes en curso todavía puede cambiar.' : '')}
              </span>
              <span className={styles.total}>
                <span className={styles.apagado}>Total cobrado del período</span>
                <MoneyAmount amount={reporte.resumen.cobrado} size="lg" emphasis data-testid="reportes-total" />
              </span>
            </div>
          </section>

          <div className={styles.detalle}>
            <section className={styles.tabla} aria-labelledby="reportes-titulo-meses">
              <h2 id="reportes-titulo-meses" className={styles.bloqueTitulo}>Detalle por mes</h2>
              <DataTable
                columns={COLUMNAS_MESES}
                // Los meses sin períodos no suman filas; el más reciente va primero.
                data={reporte.meses.filter((mes) => mes.periodos > 0).reverse()}
                rowKey={(mes) => mes.mes}
                cardHeader={(mes) => <span className={styles.mes}>{formatPeriod(`${mes.mes}-01`)}</span>}
                emptyDescription="No hay cobros en el rango elegido."
                data-testid="reportes-tabla"
              />
            </section>

            <section className={styles.bloque} aria-labelledby="reportes-titulo-propiedades" data-testid="reportes-por-propiedad">
              <h2 id="reportes-titulo-propiedades" className={styles.bloqueTitulo}>Por propiedad</h2>
              <ul className={styles.propiedades}>
                {reporte.propiedades.map((item) => (
                  <li key={item.id} className={styles.propiedad} data-testid="reportes-propiedad">
                    <div className={styles.propiedadFila}>
                      <span className={styles.propiedadNombre}>{item.nombre}</span>
                      <span className={styles.propiedadMonto}>{formatARS(item.cobrado)}</span>
                    </div>
                    <div
                      className={styles.barra}
                      role="progressbar"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={Math.round(item.porcentajeCobrado)}
                      aria-label={`${item.nombre}: ${porcentaje(item.porcentajeCobrado)} cobrado`}
                    >
                      <span className={styles.barraRelleno} style={{ width: `${Math.min(item.porcentajeCobrado, 100)}%` }} />
                    </div>
                    <span className={item.periodosVencidos > 0 ? styles.propiedadVencida : styles.apagado}>
                      {item.periodosPagados} de {item.periodosTotales} {item.periodosTotales === 1 ? 'período cobrado' : 'períodos cobrados'}
                      {item.periodosVencidos > 0 && ` · ${item.periodosVencidos} ${item.periodosVencidos === 1 ? 'vencido' : 'vencidos'}`}
                      {item.periodosConRecargo > 0 && ` · ${item.periodosConRecargo} con recargo por mora`}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      )}
    </div>
  )
}
