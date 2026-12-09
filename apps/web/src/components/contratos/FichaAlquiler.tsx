'use client'

/**
 * FichaAlquiler.tsx — los bloques de la ficha del locatario (Mi alquiler).
 *
 * Cubre: US-27 Consultar mis alquileres, "Ficha del alquiler":
 * - la propiedad: foto principal, dirección exacta (con el piso) y barrio;
 *   el estado y el código del contrato ({@link EncabezadoAlquiler});
 * - el locador con su nombre y contacto ({@link LocadorAlquiler}) y, con el
 *   contrato vigente, "Registrar reclamo" (US-14, Sprint 5);
 * - las condiciones: vigencia, monto actual, depósito, índice y
 *   periodicidad, plazo de vencimiento, medios de pago y garantes
 *   ({@link CondicionesAlquiler});
 * - "Lo que viene": próximo pago, próximo ajuste con su índice (monto "a
 *   definir", decisión del PO) y fin del contrato, con los días que faltan
 *   ({@link LoQueVieneAlquiler}). No va en un contrato finalizado.
 * NOTA: solo datos de ESTE contrato: nada de otras propiedades del locador,
 * solicitudes de terceros ni legajos ajenos.
 * En real (`contrato.datosApi`): las fechas de "Lo que viene" son las que
 * calcula el back (los días que faltan, con `hoy()`); el pago vence a los N
 * días de cada período (no un día fijo del mes, ver HANDOFF §7) y los medios
 * de pago, las expensas y la frecuencia son los textos del back.
 *
 * Lo arma `VistaContrato` (`DetalleContrato.tsx`) con `vista="locatario"`;
 * la firma, el documento y el PDF son los mismos que ve el locador.
 */
import Image from 'next/image'
import Link from 'next/link'
import { Button } from 'antd'
import { HomeOutlined } from '@ant-design/icons'
import type { ContratoDetalle } from '@rentar/shared-types'
import { DetailList, IndexBadge, MoneyAmount, StatusTag, formatARS } from '@rentar/ui'
import { ListaGarantiasPdf } from '@/components/garantias/ListaGarantiasPdf'
import { listaGarantias } from '@/lib/catalogs/garantias'
import { MEDIO_PAGO_CORTO } from '@/lib/catalogs/propiedad'
import { fechaCorta, textoPlazo } from '@/lib/contratos/fechas'
import { fechaDesdeHoy, loQueViene, textoFaltan } from '@/lib/contratos/loQueViene'
import type { ContratoDetalleConAjustes } from '@/lib/contratos/tipos'
import { useFotoConRespaldo } from '@/lib/imagenes/fotoConRespaldo'
import { dniParaMostrar, telefonoParaMostrar } from '@/lib/perfil/formato'
import { hoy } from '@/lib/utils/fechas'
import styles from './DetalleContrato.module.css'
import { codigoContratoVisible } from '@/lib/contratos/codigo'

/** Props comunes: el contrato cargado. */
interface FichaProps {
  contrato: ContratoDetalleConAjustes
}

/** "Nombre Apellido" de una parte. */
function nombreDe(parte: ContratoDetalle['locador']): string {
  return `${parte.nombre} ${parte.apellido}`.trim()
}

/** "cada 6 meses" / "cada 12 meses". */
function cadaTexto(meses: number | null): string {
  return meses ? `cada ${meses} meses` : ''
}

/** Foto, dirección exacta y barrio, con el estado y el código del contrato. */
export function EncabezadoAlquiler({ contrato }: FichaProps) {
  const foto = useFotoConRespaldo(contrato.propiedad.photoSrc ?? '')
  return (
    <section className={styles.fichaPropiedad} aria-label="La propiedad" data-testid="mi-alquiler-propiedad">
      <div className={styles.fichaFoto}>
        {contrato.propiedad.photoSrc ? (
          <Image src={foto.src} onError={foto.onError} alt="" fill sizes="(max-width: 640px) 100vw, 220px" unoptimized className={styles.fichaFotoImg} />
        ) : (
          <HomeOutlined aria-hidden className={styles.fichaFotoVacia} />
        )}
      </div>
      <div className={styles.fichaPropiedadDatos}>
        <span className={styles.fichaDireccion} data-testid="mi-alquiler-direccion">
          {contrato.propiedad.address}
        </span>
        <span className={styles.valorSecundario}>{contrato.propiedad.neighborhoodName ? `${contrato.propiedad.neighborhoodName}, Córdoba` : 'Córdoba'}</span>
        <span className={styles.fichaEstado}>
          <StatusTag domain="contrato" status={contrato.status} data-testid="mi-alquiler-estado" />
          <span className={styles.valorSecundario} data-testid="mi-alquiler-codigo">
            {codigoContratoVisible(contrato.code) ?? 'Sin código'}
          </span>
        </span>
      </div>
    </section>
  )
}

/** "Lo que viene" (US-27): próximo pago, próximo ajuste y fin, con los días que faltan. */
export function LoQueVieneAlquiler({ contrato }: FichaProps) {
  const { condiciones, datosApi } = contrato
  const hoyIso = hoy().format('YYYY-MM-DD')
  const calculado = loQueViene({
    hoyIso,
    inicio: condiciones.startDate,
    fin: contrato.endDate,
    plazoDias: condiciones.paymentTermDays,
    indice: condiciones.adjustmentIndex,
    cadaMeses: contrato.ajusteCadaMeses,
  })
  // Decisión del PO: en real, el pago y el ajuste son las fechas que calcula el back; acá solo se cuentan los días.
  const pago = datosApi ? fechaDesdeHoy(hoyIso, datosApi.proximoVencimientoPago) : calculado.pago
  const ajuste = datosApi ? fechaDesdeHoy(hoyIso, datosApi.proximoAjuste) : calculado.ajuste
  const { fin } = calculado
  const tienePlazoDePago = condiciones.paymentTermDays !== null
  return (
    <section className={styles.tarjeta} aria-labelledby="mi-alquiler-viene-titulo" data-testid="mi-alquiler-lo-que-viene">
      <h2 id="mi-alquiler-viene-titulo" className={styles.tarjetaTitulo}>
        Lo que viene
      </h2>
      <ul className={styles.viene}>
        <li className={styles.vieneItem} data-testid="mi-alquiler-proximo-pago">
          <span className={styles.vieneTitulo}>Próximo vencimiento de pago</span>
          {pago ? (
            <span>
              <strong>{fechaCorta(pago.fecha)}</strong> · {textoFaltan(pago.dias)}
            </span>
          ) : (
            <span className={styles.valorSecundario}>{tienePlazoDePago ? 'No quedan pagos en este contrato.' : 'Sin dato del vencimiento del pago.'}</span>
          )}
        </li>
        {/* US-11: "Si el contrato es Sin ajuste, se debe mostrar que el monto se mantiene hasta la fecha de fin". */}
        {condiciones.adjustmentIndex === 'sin_ajuste' && (
          <li className={styles.vieneItem} data-testid="mi-alquiler-sin-ajuste">
            <span className={styles.vieneTitulo}>Sin ajuste</span>
            <span>El monto se mantiene hasta la fecha de fin del contrato.</span>
          </li>
        )}
        {/* US-27: "contrato sin ajuste → no se muestra la fecha de próximo ajuste". */}
        {condiciones.adjustmentIndex !== 'sin_ajuste' && (
          <li className={styles.vieneItem} data-testid="mi-alquiler-proximo-ajuste">
            <span className={styles.vieneTitulo}>Próximo ajuste</span>
            {ajuste ? (
              <span className={styles.ajuste}>
                <strong>{fechaCorta(ajuste.fecha)}</strong> · {textoFaltan(ajuste.dias)} · <IndexBadge index={condiciones.adjustmentIndex} />
                {contrato.ajusteCadaMeses !== null && <span className={styles.valorSecundario}>cada {contrato.ajusteCadaMeses} meses</span>}
                {/* US-11: el próximo monto no se sabe hasta que el back aplica el índice de esa fecha (Argly,
                    cron diario), así que va "a definir". El actual ya viene ajustado y, si hubo un ajuste,
                    se dice desde cuándo rige (COB-01). */}
                <span className={styles.valorSecundario} data-testid="mi-alquiler-ajuste">
                  Monto actual {contrato.montoActual === null ? 'sin dato' : formatARS(contrato.montoActual)}
                  {contrato.ultimoAjusteAplicado ? `, ajustado el ${fechaCorta(contrato.ultimoAjusteAplicado.fecha)}` : ''}. Después del ajuste: a definir. Se confirma con el valor del índice a la fecha del ajuste.
                </span>
              </span>
            ) : (
              <span className={styles.valorSecundario}>No quedan ajustes antes del fin del contrato.</span>
            )}
          </li>
        )}
        <li className={styles.vieneItem} data-testid="mi-alquiler-fin">
          <span className={styles.vieneTitulo}>Fin del contrato</span>
          {fin ? (
            <span>
              <strong>{fechaCorta(fin.fecha)}</strong> · {textoFaltan(fin.dias)}
            </span>
          ) : (
            <span className={styles.valorSecundario}>Sin dato</span>
          )}
        </li>
      </ul>
    </section>
  )
}

/** Las condiciones del contrato (US-27). */
export function CondicionesAlquiler({ contrato }: FichaProps) {
  const { condiciones, propiedad, datosApi } = contrato
  const vigencia = condiciones.startDate && contrato.endDate ? `Desde el ${fechaCorta(condiciones.startDate)} hasta el ${fechaCorta(contrato.endDate)}` : 'Sin dato'
  // En real, los nombres de `medio_pago` del contrato, tal como los manda el back.
  const medios = datosApi
    ? datosApi.mediosPago
    : propiedad.cobro.paymentMethods.map((medio) => MEDIO_PAGO_CORTO[medio.method])
  /**
   * En real el back no guarda un día fijo (US-05: de 1 a 28) sino un plazo en
   * días desde que el monto está disponible: se dice eso, sin convertirlo en
   * un día del mes. Tema a decidir con el equipo (HANDOFF §7, US-05).
   */
  const vencimiento = { label: 'Vencimiento del pago', value: condiciones.paymentTermDays === null ? 'Sin dato' : textoPlazo(condiciones.paymentTermDays) }
  // "cada N meses" si se reconoce la frecuencia; si no, el texto del back tal cual ("cada 6 meses" / "Semestral").
  const frecuencia = contrato.ajusteCadaMeses ? cadaTexto(contrato.ajusteCadaMeses) : (datosApi?.frecuenciaAjuste ?? '')
  const sinRegistro = !contrato.firmasRegistradas && contrato.garantes.length === 0
  const items = [
    { label: 'Vigencia', value: vigencia },
    { label: 'Monto actual', value: contrato.montoActual === null ? 'Sin dato' : <MoneyAmount amount={contrato.montoActual} emphasis /> },
    ...(datosApi ? [{ label: 'Expensas', value: <MoneyAmount amount={datosApi.expensas} /> }] : []),
    { label: 'Depósito', value: condiciones.deposit === null ? 'Sin dato' : <MoneyAmount amount={condiciones.deposit} /> },
    {
      label: 'Ajuste',
      value: (
        <span className={styles.ajuste}>
          <IndexBadge index={condiciones.adjustmentIndex} />
          {condiciones.adjustmentIndex !== 'sin_ajuste' ? frecuencia : null}
        </span>
      ),
    },
    vencimiento,
    { label: 'Medios de pago', value: medios.length === 0 ? 'Sin dato' : medios.join(' · ') },
    {
      label: contrato.garantes.length === 1 ? 'Garante' : 'Garantes',
      value:
        contrato.garantes.length === 0 ? (
          sinRegistro ? 'Sin dato' : 'Sin garantes'
        ) : (
          <span className={styles.valorCompuesto}>
            {contrato.garantes.map((garante) => (
              <span key={garante.key}>
                {garante.fullName}
                {garante.dni ? ` · DNI ${dniParaMostrar(garante.dni)}` : ''}
              </span>
            ))}
          </span>
        ),
    },
    {
      // SCRUM-256: lo que pidió la publicación y los PDF que el locatario adjuntó a la solicitud.
      label: 'Garantías',
      value:
        contrato.garantiasPdf.length > 0 ? (
          <span className={styles.valorCompuesto}>
            {contrato.garantiasExigidas.length > 0 && <span>{listaGarantias(contrato.garantiasExigidas)}</span>}
            <ListaGarantiasPdf pdfs={contrato.garantiasPdf} testIdPrefix="mi-alquiler-garantias" />
          </span>
        ) : contrato.garantiasExigidas.length > 0 ? (
          `${listaGarantias(contrato.garantiasExigidas)} · sin PDF adjunto`
        ) : (
          'No se pidieron'
        ),
    },
  ]
  return (
    <section className={styles.tarjeta} data-testid="mi-alquiler-condiciones">
      <DetailList title="Condiciones" items={items} />
    </section>
  )
}

/** El locador con su contacto (US-27: "nombre y datos de contacto del locador"). */
export function LocadorAlquiler({ contrato }: FichaProps) {
  const { locador } = contrato
  return (
    <section className={styles.tarjeta} aria-labelledby="mi-alquiler-locador-titulo" data-testid="mi-alquiler-locador">
      <h2 id="mi-alquiler-locador-titulo" className={styles.tarjetaTitulo}>
        Locador
      </h2>
      <span className={styles.valorCompuesto}>
        <strong>{nombreDe(locador) || 'Sin dato'}</strong>
        {locador.email && (
          <a href={`mailto:${locador.email}`} className={styles.contacto} data-testid="mi-alquiler-locador-email">
            {locador.email}
          </a>
        )}
        {locador.telefono && (
          <a href={`tel:${locador.telefono}`} className={styles.contacto} data-testid="mi-alquiler-locador-telefono">
            {telefonoParaMostrar(locador.telefono)}
          </a>
        )}
      </span>
      {/* US-14: solo con un contrato vigente se puede registrar un reclamo; llega con la propiedad elegida. */}
      {contrato.status === 'vigente' && (
        <Link href={`/panel/reclamos/nuevo?propiedad=${encodeURIComponent(contrato.propiedad.id)}`} data-testid="mi-alquiler-registrar-reclamo">
          <Button block>Registrar reclamo</Button>
        </Link>
      )}
    </section>
  )
}
