'use client'

/**
 * VerificacionDetalleScreen.tsx — `/panel/admin/verificaciones/[id]`, el detalle de una solicitud.
 *
 * Cubre:
 * - US-46 Consultar solicitudes de verificación: de una de identidad, nombre, apellido, DNI, fecha de
 *   nacimiento y las fotos del frente y del dorso; de una de propiedad, la dirección completa, los
 *   datos y las fotos de la propiedad, los datos del locador y la documentación de titularidad. Si fue
 *   reenviada, la cantidad de envíos y el motivo y la fecha del último rechazo; si está resuelta, quién
 *   la resolvió y cuándo. Los documentos se abren con un enlace temporal (5 minutos).
 * - US-47 Aprobar o rechazar la identidad de un usuario: solo si está pendiente, con confirmación; para
 *   rechazar, un motivo obligatorio de hasta 500 caracteres que ve el usuario. Si otro administrador ya
 *   la resolvió, se informa y se muestra cómo quedó. Una decisión tomada no se cambia.
 * - US-48 Aprobar o rechazar el alta de una propiedad: los mismos botones y la misma confirmación, que
 *   avisa si al aprobarla se publica sola o queda pausada. Si el locador no tiene la identidad
 *   acreditada, se avisa y Aprobar queda deshabilitado (Rechazar sigue). Una rechazada sola porque el
 *   locador la dio de baja dice "Rechazada automáticamente".
 * Después de resolver se avisa al menú para que actualice el contador de pendientes. Si la solicitud ya
 * no existe (404), vuelve a la lista con el aviso.
 * Sin diseño propio en Claude Design: sigue el del panel del administrador.
 * De dónde saca los datos: `verificaciones.service#getVerificacion`, `#aprobarVerificacion` y
 * `#rechazarVerificacion`.
 * Quién lo usa: `app/(app)/panel/admin/verificaciones/[id]/page.tsx`.
 */
import { useCallback, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { FilePdfOutlined, ReloadOutlined } from '@ant-design/icons'
import { Alert, Button, Image, Input, Skeleton } from 'antd'
import type { DocumentoVerificacion, EstadoIdentidad, VerificacionDetalle } from '@rentar/shared-types'
import { ConfirmActionModal, DetailList, formatARS, formatDate, PageHeader, StatusTag } from '@rentar/ui'
import { AVISO_NO_EXISTE, ETIQUETA_TIPO, fechaHora, nombrePersona } from '@/lib/admin/verificaciones'
import { avisarVerificacionResuelta } from '@/lib/admin/usePendientesVerificacion'
import { useServiceCall } from '@/lib/hooks/useServiceCall'
import { dniParaMostrar } from '@/lib/perfil/formato'
import { aprobarVerificacion, getVerificacion, MAX_MOTIVO_RECHAZO, rechazarVerificacion } from '@/services/verificaciones.service'
import { ServiceError } from '@/services/shared/errors'
import styles from './Verificaciones.module.css'

/** Props de {@link VerificacionDetalleScreen}. */
interface VerificacionDetalleScreenProps {
  id: string
}

/** Qué decisión se está confirmando, o ninguna. */
type Decision = 'aprobar' | 'rechazar' | null

const ETIQUETA_DOCUMENTO: Record<DocumentoVerificacion['tipo'], string> = {
  dni_frente: 'Frente del DNI',
  dni_dorso: 'Dorso del DNI',
  titularidad: 'Documentación de titularidad',
}

/** "812 KB" o "1,2 MB". */
function peso(bytes: number): string {
  return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toLocaleString('es-AR', { maximumFractionDigits: 1 })} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`
}

/** "1 baño", "2 baños". */
function cantidad(numero: number, singular: string, plural: string): string {
  return `${numero} ${numero === 1 ? singular : plural}`
}

/** Un dato que puede faltar: el valor o "Sin cargar". */
function oSinCargar(valor: string | null | undefined): string {
  return valor ? valor : 'Sin cargar'
}

/**
 * Aviso de éxito según el tipo y la decisión. Para las propiedades, los textos del back (US-48).
 * @param antes El detalle antes de resolver: después de aprobar, `estadoAlAprobar` vuelve en `null`.
 */
function textoResuelta(antes: VerificacionDetalle, rechazada: boolean): string {
  if (antes.tipo === 'identidad') {
    return rechazada
      ? 'Rechazaste la solicitud. El usuario ve el motivo en su perfil y puede volver a enviar las fotos.'
      : 'Aprobaste la identidad. El usuario ya puede publicar propiedades y solicitar alquileres.'
  }
  if (rechazada) return 'La solicitud quedó rechazada.'
  return antes.propiedad?.estadoAlAprobar === 'pausado'
    ? 'La propiedad quedó aprobada. Queda pausada, como la cargó el locador.'
    : 'La propiedad quedó aprobada y publicada.'
}

/** Qué pasa con la propiedad al aprobarla (US-48), para la confirmación y el detalle. */
function textoAlAprobar(estadoAlAprobar: 'publicado' | 'pausado' | null): string {
  if (estadoAlAprobar === 'pausado') return 'Queda pausada, como la cargó el locador, hasta que la publique desde Mis propiedades.'
  return 'Se va a publicar y aparecer en la búsqueda.'
}

/** El aviso de la identidad del locador (US-48), según su estado. */
const IDENTIDAD_LOCADOR: Record<Exclude<EstadoIdentidad, 'aprobada'>, string> = {
  sin_acreditar: 'Todavía no cargó las fotos de su DNI.',
  pendiente: 'Su identidad está en revisión: podés resolverla primero.',
  rechazada: 'Su identidad fue rechazada y todavía no volvió a cargar las fotos.',
}

/** Detalle de una solicitud de verificación, con la decisión del administrador. */
export function VerificacionDetalleScreen({ id }: VerificacionDetalleScreenProps) {
  const router = useRouter()
  const pedir = useCallback(() => getVerificacion(id), [id])
  const carga = useServiceCall(pedir)

  // ─── Estado local ───────────────────────────────────────────────────
  /** El detalle que devolvió la última decisión (o `null`: vale el de la carga). */
  const [resuelto, setResuelto] = useState<VerificacionDetalle | null>(null)
  const [decision, setDecision] = useState<Decision>(null)
  const [motivo, setMotivo] = useState('')
  const [errorMotivo, setErrorMotivo] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [errorDecision, setErrorDecision] = useState<string | null>(null)
  /** Aviso fuera del modal: éxito de la decisión o "otro administrador ya la resolvió". */
  const [aviso, setAviso] = useState<{ tipo: 'success' | 'warning'; texto: string } | null>(null)

  // ─── Handlers ───────────────────────────────────────────────────────
  function abrir(cual: Exclude<Decision, null>): void {
    setDecision(cual)
    setErrorDecision(null)
    setErrorMotivo(null)
    setAviso(null)
  }

  function cerrar(): void {
    if (guardando) return
    setDecision(null)
    setMotivo('')
  }

  /** Vuelve a pedir el detalle (enlaces nuevos de los documentos, o el estado actualizado). */
  function recargar(): void {
    setResuelto(null)
    carga.reintentar()
  }

  async function confirmar(): Promise<void> {
    if (decision === 'rechazar') {
      // US-47: el motivo es obligatorio y de hasta 500 caracteres: el usuario lo ve en su perfil.
      if (!motivo.trim()) {
        setErrorMotivo('Escribí el motivo del rechazo: el usuario lo va a ver en su perfil.')
        return
      }
      if (motivo.trim().length > MAX_MOTIVO_RECHAZO) {
        setErrorMotivo(`El motivo puede tener hasta ${MAX_MOTIVO_RECHAZO} caracteres.`)
        return
      }
    }
    setGuardando(true)
    setErrorDecision(null)
    try {
      const antes = resuelto ?? (carga.status === 'listo' ? carga.data : null)
      const actualizado = decision === 'rechazar' ? await rechazarVerificacion(id, motivo) : await aprobarVerificacion(id)
      setResuelto(actualizado)
      setAviso({ tipo: 'success', texto: textoResuelta(antes ?? actualizado, decision === 'rechazar') })
      setDecision(null)
      setMotivo('')
      avisarVerificacionResuelta()
    } catch (error) {
      if (error instanceof ServiceError && error.apiCode === 'VERIFICACION_YA_RESUELTA') {
        // US-47: se informa y se muestra cómo quedó, sin modificarla.
        setDecision(null)
        setAviso({ tipo: 'warning', texto: error.message })
        recargar()
        avisarVerificacionResuelta()
      } else if (error instanceof ServiceError && error.apiCode === 'IDENTIDAD_LOCADOR_NO_ACREDITADA') {
        // US-48: el locador perdió la identidad acreditada mientras tanto → el texto del back y el detalle al día.
        setDecision(null)
        setAviso({ tipo: 'warning', texto: error.message })
        recargar()
      } else if (error instanceof ServiceError && error.code === 'not_found') {
        // Indicaciones del back (US-47): la solicitud ya no existe → volver a la lista.
        setDecision(null)
        avisarVerificacionResuelta()
        router.replace(`/panel/admin/verificaciones?aviso=${AVISO_NO_EXISTE}`)
      } else {
        setErrorDecision(error instanceof ServiceError ? error.message : 'No pudimos guardar la decisión. Probá de nuevo en unos minutos.')
      }
    } finally {
      setGuardando(false)
    }
  }

  // ─── Render: cargando y error ───────────────────────────────────────
  const migas = [
    { label: 'Administración', href: '/panel/admin/reportes' },
    { label: 'Verificaciones', href: '/panel/admin/verificaciones' },
    { label: 'Solicitud' },
  ]

  if (carga.status === 'cargando' && !resuelto) {
    return (
      <div className={styles.page} data-testid="verificacion-cargando">
        <PageHeader title="Solicitud de verificación" breadcrumb={migas} />
        <Skeleton active paragraph={{ rows: 8 }} />
      </div>
    )
  }

  if (carga.status === 'error' && !resuelto) {
    return (
      <div className={styles.page}>
        <PageHeader title="Solicitud de verificación" breadcrumb={migas} />
        {aviso && <Alert type={aviso.tipo} showIcon title={aviso.texto} data-testid="verificacion-aviso" />}
        <div className={styles.errorBlock} role="alert" data-testid="verificacion-error">
          <span className={styles.errorTitle}>No pudimos mostrar la solicitud</span>
          <span className={styles.errorText}>{carga.message}</span>
          <div className={styles.acciones}>
            {carga.code !== 'not_found' && (
              <Button type="primary" onClick={carga.reintentar} data-testid="verificacion-reintentar">
                Reintentar
              </Button>
            )}
            <Button href="/panel/admin/verificaciones" data-testid="verificacion-volver">
              Volver a la lista
            </Button>
          </div>
        </div>
      </div>
    )
  }

  // ─── Render ─────────────────────────────────────────────────────────
  const detalle = resuelto ?? (carga.status === 'listo' ? carga.data : null)
  if (!detalle) return null

  const nombre = detalle.solicitante ? `${detalle.solicitante.nombre} ${detalle.solicitante.apellido}`.trim() : 'Usuario no encontrado'
  const esIdentidad = detalle.tipo === 'identidad'
  const pendiente = detalle.estado === 'pendiente'
  const venceEn = detalle.documentos[0]?.urlVenceEn ?? null

  // US-48: sin la identidad del locador acreditada no se aprueba una propiedad (sí se rechaza).
  const estadoIdentidadLocador = !esIdentidad ? (detalle.solicitante?.estadoIdentidad ?? null) : null
  const locadorSinIdentidad = estadoIdentidadLocador !== null && estadoIdentidadLocador !== 'aprobada'
  // Rechazada sola porque el locador la dio de baja (US-48): el back no informa revisor.
  const rechazadaAutomaticamente = !esIdentidad && detalle.estado === 'rechazada' && detalle.resolucion !== null && detalle.resolucion.revisor === null

  const acciones = pendiente && (
    <div className={styles.acciones}>
      <Button danger onClick={() => abrir('rechazar')} data-testid="verificacion-rechazar">
        Rechazar
      </Button>
      <Button
        type="primary"
        onClick={() => abrir('aprobar')}
        disabled={pendiente && locadorSinIdentidad}
        title={locadorSinIdentidad ? 'El locador todavía no tiene la identidad acreditada' : undefined}
        data-testid="verificacion-aprobar"
      >
        Aprobar
      </Button>
    </div>
  )

  return (
    <div className={styles.page} data-testid="verificacion-detalle" data-estado={detalle.estado}>
      <PageHeader title={`Solicitud de ${ETIQUETA_TIPO[detalle.tipo].toLowerCase()}`} subtitle={nombre} breadcrumb={migas} actions={acciones || undefined} />

      {aviso && (
        <Alert type={aviso.tipo} showIcon closable={{ 'aria-label': 'Cerrar el aviso' }} onClose={() => setAviso(null)} title={aviso.texto} data-testid="verificacion-aviso" />
      )}

      {pendiente && estadoIdentidadLocador !== null && estadoIdentidadLocador !== 'aprobada' && (
        <Alert
          type="warning"
          showIcon
          title="El locador todavía no tiene la identidad acreditada"
          description={
            <span>
              {IDENTIDAD_LOCADOR[estadoIdentidadLocador]} Hasta que la acredite no podés aprobar esta propiedad; sí la podés rechazar.{' '}
              {estadoIdentidadLocador === 'pendiente' && (
                <Link href="/panel/admin/verificaciones?tipo=identidad" data-testid="verificacion-ir-identidad-locador">
                  Ver las solicitudes de identidad pendientes
                </Link>
              )}
            </span>
          }
          data-testid="verificacion-locador-sin-identidad"
        />
      )}

      {/* ─── Estado, envíos y resolución ─── */}
      <section className={styles.bloque} aria-labelledby="verificacion-estado-titulo">
        <div className={styles.bloqueEncabezado}>
          <h2 id="verificacion-estado-titulo" className={styles.bloqueTitulo}>
            Estado
          </h2>
          <StatusTag domain="verificacion" status={detalle.estado} data-testid="verificacion-estado" />
        </div>
        <DetailList
          column={1}
          items={[
            { label: 'Tipo', value: ETIQUETA_TIPO[detalle.tipo] },
            { label: 'Último envío', value: fechaHora(detalle.fechaEnvio) },
            { label: 'Cantidad de envíos', value: <span data-testid="verificacion-envios">{detalle.cantidadEnvios}</span> },
            ...(detalle.resolucion
              ? [
                  rechazadaAutomaticamente
                    ? { label: 'Rechazada', value: <span data-testid="verificacion-revisor">Rechazada automáticamente (el locador dio de baja la propiedad)</span> }
                    : { label: detalle.estado === 'aprobada' ? 'Aprobada por' : 'Rechazada por', value: <span data-testid="verificacion-revisor">{nombrePersona(detalle.resolucion.revisor)}</span> },
                  { label: 'Fecha de la resolución', value: <span data-testid="verificacion-fecha-resolucion">{fechaHora(detalle.resolucion.fecha)}</span> },
                ]
              : []),
            ...(detalle.resolucion?.motivoRechazo
              ? [{ label: 'Motivo del rechazo', value: <span data-testid="verificacion-motivo">{detalle.resolucion.motivoRechazo}</span> }]
              : []),
          ]}
        />
        {detalle.rechazoAnterior && (
          <div className={styles.rechazoAnterior} data-testid="verificacion-rechazo-anterior">
            <span className={styles.fuerte}>
              Reenviada después de un rechazo{detalle.rechazoAnterior.fecha ? ` (${fechaHora(detalle.rechazoAnterior.fecha)})` : ''}
            </span>
            <span>Motivo del último rechazo: {detalle.rechazoAnterior.motivo}</span>
          </div>
        )}
      </section>

      {/* ─── Solicitante ─── */}
      <section className={styles.bloque} aria-labelledby="verificacion-solicitante-titulo">
        <h2 id="verificacion-solicitante-titulo" className={styles.bloqueTitulo}>
          {esIdentidad ? 'Datos del usuario' : 'Datos del locador'}
        </h2>
        {detalle.solicitante ? (
          <DetailList
            column={1}
            items={[
              { label: 'Nombre', value: <span data-testid="verificacion-nombre">{oSinCargar(detalle.solicitante.nombre)}</span> },
              { label: 'Apellido', value: <span data-testid="verificacion-apellido">{oSinCargar(detalle.solicitante.apellido)}</span> },
              // US-46: el DNI solo se muestra en el detalle.
              { label: 'DNI', value: <span data-testid="verificacion-dni">{detalle.solicitante.dni ? dniParaMostrar(detalle.solicitante.dni) : 'Sin cargar'}</span> },
              ...(esIdentidad
                ? [
                    {
                      label: 'Fecha de nacimiento',
                      value: <span data-testid="verificacion-fecha-nacimiento">{detalle.solicitante.fechaNacimiento ? formatDate(detalle.solicitante.fechaNacimiento) : 'Sin cargar'}</span>,
                    },
                  ]
                : []),
              { label: 'Correo electrónico', value: detalle.solicitante.email },
              ...(esIdentidad
                ? []
                : [{ label: 'Identidad', value: <StatusTag domain="identidad" status={detalle.solicitante.estadoIdentidad} data-testid="verificacion-identidad-locador" /> }]),
            ]}
          />
        ) : (
          <p className={styles.apagado}>No encontramos los datos de este usuario.</p>
        )}
      </section>

      {/* ─── Propiedad (solo las de propiedad) ─── */}
      {detalle.propiedad && (
        <section className={styles.bloque} aria-labelledby="verificacion-propiedad-titulo" data-testid="verificacion-propiedad">
          <h2 id="verificacion-propiedad-titulo" className={styles.bloqueTitulo}>
            Propiedad
          </h2>
          <DetailList
            column={1}
            items={[
              { label: 'Dirección', value: detalle.propiedad.direccionCompleta },
              { label: 'Tipo', value: oSinCargar(detalle.propiedad.tipo) },
              { label: 'Superficie', value: `${detalle.propiedad.m2Totales} m² totales · ${detalle.propiedad.m2Cubiertos} m² cubiertos` },
              { label: 'Ambientes', value: [cantidad(detalle.propiedad.ambientes, 'ambiente', 'ambientes'), cantidad(detalle.propiedad.dormitorios, 'dormitorio', 'dormitorios'), cantidad(detalle.propiedad.banos, 'baño', 'baños')].join(' · ') },
              { label: 'Antigüedad', value: detalle.propiedad.antiguedad === null ? 'Sin cargar' : cantidad(detalle.propiedad.antiguedad, 'año', 'años') },
              { label: 'Precio publicado', value: formatARS(detalle.propiedad.precioPublicado) },
              ...(pendiente && detalle.propiedad.estadoAlAprobar
                ? [{ label: 'Al aprobarla', value: <span data-testid="verificacion-al-aprobar">{textoAlAprobar(detalle.propiedad.estadoAlAprobar)}</span> }]
                : []),
              { label: 'Descripción', value: oSinCargar(detalle.propiedad.descripcion) },
            ]}
          />
          {detalle.propiedad.fotos.length > 0 && (
            <Image.PreviewGroup>
              <div className={styles.fotos}>
                {detalle.propiedad.fotos.map((foto, indice) => (
                  <Image key={foto} src={foto} alt={`Foto ${indice + 1} de la propiedad`} className={styles.foto} />
                ))}
              </div>
            </Image.PreviewGroup>
          )}
        </section>
      )}

      {/* ─── Documentos ─── */}
      <section className={styles.bloque} aria-labelledby="verificacion-documentos-titulo">
        <div className={styles.bloqueEncabezado}>
          <h2 id="verificacion-documentos-titulo" className={styles.bloqueTitulo}>
            {esIdentidad ? 'Fotos del DNI' : 'Documentación de titularidad'}
          </h2>
          <Button size="small" icon={<ReloadOutlined />} onClick={recargar} data-testid="verificacion-renovar-enlaces">
            Generar enlaces nuevos
          </Button>
        </div>
        {/* US-46: "los documentos se deben abrir con un enlace temporal". */}
        {venceEn && (
          <p className={styles.apagado} data-testid="verificacion-enlaces-vencen">
            Por seguridad, los enlaces vencen a las {formatDate(venceEn, 'HH:mm')}. Si no abren, generá enlaces nuevos.
          </p>
        )}
        {detalle.documentos.length === 0 ? (
          <p className={styles.apagado} data-testid="verificacion-sin-documentos">
            No encontramos los documentos de esta solicitud.
          </p>
        ) : (
          <Image.PreviewGroup>
            <div className={styles.documentos}>
              {detalle.documentos.map((documento) => (
                <figure key={documento.id} className={styles.documento} data-testid={`verificacion-documento-${documento.tipo}`}>
                  {documento.formato === 'pdf' ? (
                    <a href={documento.url} target="_blank" rel="noopener noreferrer" className={styles.pdf}>
                      <FilePdfOutlined aria-hidden /> Abrir PDF
                    </a>
                  ) : (
                    <Image src={documento.url} alt={ETIQUETA_DOCUMENTO[documento.tipo]} className={styles.documentoImagen} />
                  )}
                  <figcaption className={styles.documentoPie}>
                    <span className={styles.fuerte}>{ETIQUETA_DOCUMENTO[documento.tipo]}</span>
                    <span className={styles.apagado}>
                      {documento.nombreOriginal} · {peso(documento.tamanoBytes)}
                    </span>
                  </figcaption>
                </figure>
              ))}
            </div>
          </Image.PreviewGroup>
        )}
      </section>

      {/* ─── Confirmaciones (US-47: "se debe pedir confirmación antes de aprobar o rechazar") ─── */}
      <ConfirmActionModal
        open={decision === 'aprobar'}
        title={esIdentidad ? `¿Aprobar la identidad de ${nombre}?` : '¿Aprobar la propiedad?'}
        description={
          esIdentidad
            ? 'Su identidad pasa a Acreditada y va a poder publicar propiedades y solicitar alquileres. La decisión no se puede cambiar.'
            : `La documentación queda aprobada. ${textoAlAprobar(detalle.propiedad?.estadoAlAprobar ?? null)} La decisión no se puede cambiar.`
        }
        confirmLabel="Aprobar"
        onConfirm={() => void confirmar()}
        onCancel={cerrar}
        confirmLoading={guardando}
        data-testid="verificacion-aprobar-modal"
      >
        {errorDecision && <Alert type="error" showIcon title={errorDecision} data-testid="verificacion-decision-error" />}
      </ConfirmActionModal>

      <ConfirmActionModal
        open={decision === 'rechazar'}
        title={esIdentidad ? `¿Rechazar la identidad de ${nombre}?` : '¿Rechazar la propiedad?'}
        description={
          esIdentidad
            ? 'Su identidad pasa a Rechazada. Va a ver el motivo en su perfil y puede volver a cargar las fotos. La decisión no se puede cambiar.'
            : 'El locador va a ver el motivo en Mis propiedades y puede corregirla y reenviarla. La decisión no se puede cambiar.'
        }
        confirmLabel="Rechazar"
        danger
        onConfirm={() => void confirmar()}
        onCancel={cerrar}
        confirmLoading={guardando}
        data-testid="verificacion-rechazar-modal"
      >
        <div className={styles.motivo}>
          <label htmlFor="verificacion-motivo-input" className={styles.fuerte}>
            Motivo del rechazo
          </label>
          <Input.TextArea
            id="verificacion-motivo-input"
            value={motivo}
            onChange={(evento) => {
              setMotivo(evento.target.value)
              setErrorMotivo(null)
            }}
            maxLength={MAX_MOTIVO_RECHAZO}
            showCount
            autoSize={{ minRows: 3, maxRows: 6 }}
            placeholder="Ej.: la foto del frente está borrosa y no se lee el número de documento."
            status={errorMotivo ? 'error' : undefined}
            disabled={guardando}
            data-testid="verificacion-motivo-input"
          />
          {errorMotivo && (
            <span className={styles.errorCampo} role="alert" data-testid="verificacion-motivo-error">
              {errorMotivo}
            </span>
          )}
          {errorDecision && <Alert type="error" showIcon title={errorDecision} data-testid="verificacion-decision-error" />}
        </div>
      </ConfirmActionModal>
    </div>
  )
}
