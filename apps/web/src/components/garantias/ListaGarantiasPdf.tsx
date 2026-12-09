/**
 * ListaGarantiasPdf.tsx — los PDF de garantía de una solicitud o de un contrato,
 * cada uno con su nombre, su peso y "Ver".
 *
 * Cubre: SCRUM-256 ("Alterar flujo de garantías"): el postulante adjunta los PDF
 * al solicitar (US-35), el locador los ve en Solicitudes recibidas (US-36) y el
 * contrato los toma de la solicitud aceptada (US-05, US-42 y Mi alquiler).
 * De dónde saca los datos: `GarantiaPdf` (`Solicitud.guaranteePdfs` o los del
 * contrato), que arma el service.
 * NOTA: en real la URL es firmada y vence a los 5 minutos. Por eso cada pantalla
 * la vuelve a pedir al abrir el detalle, y la lista avisa qué hacer si no abre.
 * Quién lo usa: `DetallePostulante`, `FilaMiSolicitud` y las pantallas del contrato.
 */
import { FilePdfOutlined } from '@ant-design/icons'
import type { GarantiaPdf } from '@rentar/shared-types'
import { tamanoLegible } from '@/lib/contratos/pdfCarga'
import styles from './ListaGarantiasPdf.module.css'

/** Props de {@link ListaGarantiasPdf}. */
interface ListaGarantiasPdfProps {
  pdfs: readonly GarantiaPdf[]
  /** Prefijo de los `data-testid`: `<prefijo>` (la lista) y `<prefijo>-item` / `-ver` (cada PDF). */
  testIdPrefix: string
  /** Sin el aviso de que el enlace vence (para listas cortas dentro de una fila). */
  sinAviso?: boolean
}

/** La lista de PDF de garantía. Sin PDF no muestra nada: el texto de "no adjuntó" es de cada pantalla. */
export function ListaGarantiasPdf({ pdfs, testIdPrefix, sinAviso = false }: ListaGarantiasPdfProps) {
  if (pdfs.length === 0) return null
  return (
    <div className={styles.wrap}>
      <ul className={styles.lista} data-testid={testIdPrefix}>
        {pdfs.map((pdf) => (
          <li key={pdf.id} className={styles.item} data-testid={`${testIdPrefix}-item`}>
            <FilePdfOutlined className={styles.icono} aria-hidden="true" />
            <span className={styles.nombre} title={pdf.nombre}>
              {pdf.nombre}
            </span>
            <span className={styles.peso}>{tamanoLegible(pdf.tamanoBytes)}</span>
            {pdf.url ? (
              <a href={pdf.url} target="_blank" rel="noopener noreferrer" className={styles.ver} aria-label={`Ver ${pdf.nombre}`} data-testid={`${testIdPrefix}-ver`}>
                Ver
              </a>
            ) : (
              <span className={styles.peso}>No disponible</span>
            )}
          </li>
        ))}
      </ul>
      {!sinAviso && <p className={styles.aviso}>Si un PDF no abre, volvé a abrir esta pantalla: el enlace dura unos minutos.</p>}
    </div>
  )
}
