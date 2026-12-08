'use client'

/**
 * UsoPlataforma.tsx — `/panel/admin/reportes`, el uso de la plataforma que ve
 * el administrador.
 *
 * Cubre: US-29 Generar y emitir reportes de uso de la plataforma:
 * - Totales históricos: usuarios registrados, propiedades publicadas, contratos
 *   vigentes y pagos procesados en el mes en curso.
 * - Los últimos 6 meses: altas, publicaciones y contratos firmados, con su
 *   variación contra el mes anterior, y el gráfico "Actividad mes a mes"
 *   (`ActividadMensual`), con la aclaración del mes en curso.
 * - "Indicadores de los beneficios esperados" (B-01 y B-02) y "Embudo del período".
 * - "Exportar a CSV" (lo arma el back) y "Exportar a PDF" (la impresión del
 *   navegador, como el reporte de cobros: el back no tiene PDF).
 * - Si el back avisa que alguna métrica se registra desde hace poco
 *   (`fuentes_no_instrumentadas`), un aviso: los meses viejos pueden mostrar menos.
 * Diseño: Claude Design, "Panel de administración (US-29/44/45)" · 03. De esa
 * hoja van solo los reportes: "Usuarios" y la suspensión de cuentas (US-44 y
 * US-45) no tienen back. Tampoco va "Suscripciones activas": la US no la pide y
 * el back no la manda.
 *
 * De dónde saca los datos: `services/admin.service.ts`.
 * Quién lo usa: `app/(app)/panel/admin/reportes/page.tsx`.
 */
import { useState } from 'react'
import { Alert, Button, Skeleton } from 'antd'
import { DownloadOutlined, FilePdfOutlined } from '@ant-design/icons'
import { DetailList, formatDate, PageHeader, StatCard } from '@rentar/ui'
import { nombreCsvReporteUso } from '@/lib/admin/csv'
import { cantidad, deltaDeVariacion, nombreDelMes, textoDeFuentes, textoDelPeriodo } from '@/lib/admin/textos'
import type { ReporteUso } from '@/lib/admin/tipos'
import { useServiceCall } from '@/lib/hooks/useServiceCall'
import { guardarArchivo } from '@/lib/utils/archivos'
import { exportarReporteUsoCsv, obtenerReporteUso } from '@/services/admin.service'
import { ServiceError } from '@/services/shared/errors'
import { ActividadMensual } from './ActividadMensual'
import styles from './UsoPlataforma.module.css'

/** Migas del diseño: "Administración › Uso de la plataforma". */
const MIGAS = [{ label: 'Administración', href: '/panel/admin/reportes' }, { label: 'Uso de la plataforma' }]

/** "6,5 días" (o "Sin datos" si no hubo casos con las dos fechas). */
function textoDias(dias: number | null): string {
  if (dias === null) return 'Sin datos'
  return `${dias.toLocaleString('es-AR', { maximumFractionDigits: 1 })} ${dias === 1 ? 'día' : 'días'}`
}

/** La pantalla. */
export function UsoPlataforma() {
  // ─── Estado local ───────────────────────────────────────────────────
  const carga = useServiceCall(obtenerReporteUso)
  const [exportando, setExportando] = useState(false)
  const [errorExportar, setErrorExportar] = useState<string | null>(null)
  const reporte = carga.status === 'listo' ? carga.data : null

  // ─── Handlers ───────────────────────────────────────────────────────
  /** "Exportar a CSV": el archivo del back, con el nombre que propone el back. */
  async function exportarCsv(actual: ReporteUso): Promise<void> {
    setExportando(true)
    setErrorExportar(null)
    try {
      guardarArchivo(await exportarReporteUsoCsv(actual), nombreCsvReporteUso(actual))
    } catch (error) {
      setErrorExportar(error instanceof ServiceError ? error.message : 'No pudimos generar el CSV. Probá de nuevo.')
    } finally {
      setExportando(false)
    }
  }

  /**
   * "Exportar a PDF": la impresión del navegador con la hoja del reporte
   * (`data-reporte-hoja`, ver `globals.css`). El título de la página es el
   * nombre que el navegador propone para el archivo.
   */
  function exportarPdf(actual: ReporteUso): void {
    const titulo = document.title
    window.addEventListener('afterprint', () => (document.title = titulo), { once: true })
    document.title = `rentar-reporte-uso-${actual.periodo.hasta}`
    window.print()
  }

  // ─── Render ─────────────────────────────────────────────────────────
  const acciones = (
    <div className={styles.acciones}>
      <Button icon={<DownloadOutlined />} disabled={!reporte} loading={exportando} onClick={() => reporte && void exportarCsv(reporte)} aria-label="Exportar a CSV" data-testid="admin-uso-exportar-csv">
        <span className={styles.textoLargo}>Exportar a </span>CSV
      </Button>
      <Button icon={<FilePdfOutlined />} disabled={!reporte} onClick={() => reporte && exportarPdf(reporte)} aria-label="Exportar a PDF" data-testid="admin-uso-exportar-pdf">
        <span className={styles.textoLargo}>Exportar a </span>PDF
      </Button>
    </div>
  )

  const mesAnterior = reporte?.meses.at(-2)?.mes

  return (
    <div className={styles.page} data-testid="admin-uso">
      <PageHeader
        title="Uso de la plataforma"
        subtitle={reporte ? `${textoDelPeriodo(reporte.periodo)} · calculado el ${formatDate(reporte.generadoEl, 'DD/MM/YYYY HH:mm')}` : 'Gráficas de uso e indicadores de los beneficios esperados.'}
        breadcrumb={MIGAS}
        actions={acciones}
      />
      {errorExportar && <Alert type="error" showIcon closable={{ 'aria-label': 'Cerrar el aviso' }} onClose={() => setErrorExportar(null)} title={errorExportar} data-testid="admin-uso-exportar-error" />}

      {carga.status === 'cargando' && (
        <div data-testid="admin-uso-cargando">
          <Skeleton active paragraph={{ rows: 8 }} />
        </div>
      )}

      {carga.status === 'error' && (
        <div className={styles.errorBlock} role="alert" data-testid="admin-uso-error">
          <span className={styles.errorTitle}>No pudimos mostrar el reporte</span>
          <span className={styles.errorText}>{carga.message}</span>
          <Button type="primary" onClick={carga.reintentar} data-testid="admin-uso-reintentar">
            Reintentar
          </Button>
        </div>
      )}

      {reporte && (
        <div className={styles.hoja} data-reporte-hoja data-testid="admin-uso-contenido">
          <div className={styles.soloImpresion}>
            <span className={styles.impresionTitulo}>Uso de la plataforma</span>
            <span>{textoDelPeriodo(reporte.periodo)}</span>
            <span className={styles.apagado}>Calculado el {formatDate(reporte.generadoEl, 'DD/MM/YYYY HH:mm')} · RentAR</span>
          </div>

          {/* El back avisa qué métricas empezó a registrar después del inicio del período. */}
          {reporte.periodo.datosIncompletos && reporte.periodo.fuentesSinDatos.length > 0 && (
            <Alert
              type="info"
              showIcon
              title="Algunas métricas se registran desde hace poco"
              description={`Todavía no hay datos de todo el período para ${textoDeFuentes(reporte.periodo.fuentesSinDatos)}. Los meses anteriores a que se empezaran a registrar pueden mostrar menos actividad que la real.`}
              data-testid="admin-uso-cobertura"
            />
          )}

          <section className={styles.seccion} aria-labelledby="admin-uso-totales-titulo">
            <h2 id="admin-uso-totales-titulo" className={styles.rotuloSeccion}>
              Totales de la plataforma
            </h2>
            <div className={styles.tarjetas}>
              <StatCard title="Usuarios registrados" value={cantidad(reporte.totales.usuarios)} data-testid="admin-uso-total-usuarios" />
              <StatCard title="Propiedades publicadas" value={cantidad(reporte.totales.propiedadesPublicadas)} data-testid="admin-uso-total-propiedades" />
              <StatCard title="Contratos vigentes" value={cantidad(reporte.totales.contratosVigentes)} data-testid="admin-uso-total-contratos" />
              {/* NOTA: el mes sale del período del reporte (`hasta`), no de la fecha de hoy: los pagos son los de ese mes. */}
              <StatCard title={`Pagos procesados en ${nombreDelMes(reporte.periodo.hasta)}`} value={cantidad(reporte.totales.pagosDelMes)} data-testid="admin-uso-total-pagos" />
            </div>
          </section>

          <section className={styles.seccion} aria-labelledby="admin-uso-periodo-titulo">
            <h2 id="admin-uso-periodo-titulo" className={styles.rotuloSeccion}>
              {textoDelPeriodo(reporte.periodo)}
            </h2>
            {/* US-29: cada métrica del período con su variación contra el mes anterior. */}
            <div className={styles.tarjetasTres}>
              <StatCard title="Altas de usuarios" value={cantidad(reporte.meses.reduce((suma, mes) => suma + mes.altas, 0))} delta={deltaDeVariacion(reporte.variaciones.altas, mesAnterior)} data-testid="admin-uso-stat-altas" />
              <StatCard title="Publicadas en el período" value={cantidad(reporte.meses.reduce((suma, mes) => suma + mes.publicaciones, 0))} delta={deltaDeVariacion(reporte.variaciones.publicaciones, mesAnterior)} data-testid="admin-uso-stat-publicaciones" />
              <StatCard title="Contratos firmados" value={cantidad(reporte.meses.reduce((suma, mes) => suma + mes.contratosFirmados, 0))} delta={deltaDeVariacion(reporte.variaciones.contratosFirmados, mesAnterior)} data-testid="admin-uso-stat-contratos" />
            </div>
          </section>

          <ActividadMensual meses={reporte.meses} periodo={reporte.periodo} />

          <section className={styles.bloque} aria-labelledby="admin-uso-beneficios-titulo">
            <h2 id="admin-uso-beneficios-titulo" className={styles.bloqueTitulo}>
              Indicadores de los beneficios esperados
            </h2>
            <div className={styles.beneficios}>
              <div className={styles.beneficio} data-testid="admin-uso-beneficio-b01">
                <span className={styles.beneficioCodigo}>B-01</span>
                <span className={styles.beneficioValor}>{textoDias(reporte.beneficios.diasAceptacionAFirma)}</span>
                <span className={styles.apagado}>
                  Tiempo promedio entre la solicitud aceptada y la firma completa
                  {reporte.beneficios.casosConFechas > 0 ? ` (${cantidad(reporte.beneficios.casosConFechas)} ${reporte.beneficios.casosConFechas === 1 ? 'caso' : 'casos'}).` : '.'}
                </span>
              </div>
              <div className={styles.beneficio} data-testid="admin-uso-beneficio-b02">
                <span className={styles.beneficioCodigo}>B-02</span>
                <span className={styles.beneficioValor}>{`${reporte.beneficios.porcentajeFirmaRemota.toLocaleString('es-AR', { maximumFractionDigits: 2 })} %`}</span>
                <span className={styles.apagado}>
                  Contratos con al menos una firma remota ({cantidad(reporte.beneficios.contratosFirmaRemota)} de {cantidad(reporte.beneficios.contratosFirmados)}).
                </span>
              </div>
            </div>
          </section>

          <div className={styles.dosColumnas}>
            <section className={styles.bloque} aria-labelledby="admin-uso-embudo-titulo">
              <h2 id="admin-uso-embudo-titulo" className={styles.bloqueTitulo}>
                Embudo del período
              </h2>
              <DetailList
                column={1}
                items={[
                  { label: 'Visitantes que buscaron', value: cantidad(reporte.embudo.visitantesQueBuscaron) },
                  { label: 'Se registraron', value: cantidad(reporte.embudo.registrados) },
                  { label: 'Enviaron una solicitud', value: cantidad(reporte.embudo.conSolicitud) },
                  { label: 'Solicitudes aceptadas', value: cantidad(reporte.embudo.solicitudesAceptadas) },
                  { label: 'Contratos firmados', value: cantidad(reporte.embudo.contratosFirmados) },
                  { label: 'Contratos con garante', value: cantidad(reporte.embudo.contratosConGarante) },
                ]}
                data-testid="admin-uso-embudo"
              />
            </section>
            <section className={styles.bloque} aria-labelledby="admin-uso-privacidad-titulo">
              <h2 id="admin-uso-privacidad-titulo" className={styles.bloqueTitulo}>
                Qué no muestra este reporte
              </h2>
              <ul className={styles.lista}>
                <li>Montos de alquiler ni de cobros de los locadores.</li>
                <li>Datos personales de locatarios ni de garantes.</li>
                <li>Contenido de mensajes ni de reclamos.</li>
              </ul>
            </section>
          </div>
        </div>
      )}
    </div>
  )
}
