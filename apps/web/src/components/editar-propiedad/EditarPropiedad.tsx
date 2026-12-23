'use client'

/**
 * EditarPropiedad.tsx — `/panel/propiedades/[id]/editar`, US-03 Modificar
 * mis propiedades (numeración de Jira).
 *
 * Qué hace (Claude Design, "Detalle de propiedad del locador" · 06): los
 * pasos del alta, todos a la vez, en una sola página ("editar es corregir un
 * dato suelto"), con índice lateral de secciones, una barra de guardado fija
 * abajo con "Cambios sin guardar: N", y las mismas validaciones del alta
 * (`lib/validation/propiedad.rules.ts`), que corren al guardar.
 * - Reutiliza `PasoUbicacion`, `PasoCaracteristicas`, `PasoFotos` y
 *   `PasoCondiciones` del alta (y con ellos `CamposAlta` y `FotosField`).
 * - Solo se editan datos del inmueble (decisión confirmada con backend): el
 *   estado de la publicación y las condiciones del alquiler (todo menos el
 *   precio) se muestran deshabilitados y no se mandan. Al guardar viaja solo
 *   lo que cambió respecto de la precarga (`actualizarPropiedad`).
 * - Con contrato vigente (alquilada) no hay formulario: un aviso de bloqueo,
 *   sin llamar al back, como en eliminar (`PUT /inmuebles/:id` responde 409).
 * - Si se sale con cambios sin guardar, se pregunta antes: con los botones
 *   de la pantalla, con cualquier link interno y al cerrar o recargar la
 *   pestaña (`beforeunload`).
 * - Verificación de la titularidad (US-03 con US-01 y US-48, 22/12, indicaciones del back):
 *   - **En revisión:** sin formulario, un aviso (el back responde 409 `PROPIEDAD_EN_REVISION`).
 *   - **Rechazada:** el motivo arriba, la titularidad opcional (sin documentos se mantienen los
 *     anteriores) y "Guardar y reenviar a revisión": guardar siempre la reenvía, aunque no cambie nada.
 *   - **Aprobada:** si cambia la dirección (con el criterio del back, `cambiaLaDireccion`), aparece la
 *     titularidad obligatoria y se pide confirmar antes de guardar: deja de estar publicada hasta que
 *     la aprueben. Otro cambio se guarda como siempre.
 *   - Si quedó en revisión, la pantalla lo dice y ofrece volver (ya no se puede seguir editando).
 *   - Errores con `codigo`: en revisión (volver a la lista), identidad sin acreditar ("Ir a Mi
 *     perfil") y titularidad requerida (se marca el campo).
 * NOTA: el diseño marca cada campo cambiado con "Modificado · antes …"; no
 * va (decisión del PO: alcanza con el contador).
 * NOTA: US-03 no tiene criterios escritos todavía: se usó el diseño como
 * criterio (decisión del PO, como con US-41).
 *
 * De dónde saca los datos: `getMiPropiedad` y `actualizarPropiedad` (con `cambiaLaDireccion`).
 * Quién lo usa: `app/(app)/panel/propiedades/[id]/editar/page.tsx`.
 */
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Alert, Button, Form, Skeleton } from 'antd'
import type { PropiedadLocadorDetalle, PropiedadNueva } from '@rentar/shared-types'
import { ConfirmActionModal, EmptyState, PageHeader } from '@rentar/ui'
import { contarCambios, erroresDeFormulario, esErrorDeValidacion, altaValuesToPropiedadNueva, propiedadNuevaToAltaValues, type ErrorDeCampo } from '@/lib/alta/valores'
import { useServiceCall } from '@/lib/hooks/useServiceCall'
import { ALTA_VALORES_INICIALES, type AltaValues } from '@/lib/validation/propiedad.rules'
import { PasoCaracteristicas, PasoCondiciones, PasoFotos, PasoUbicacion } from '@/components/alta/PasosAlta'
import { fecha } from '@/components/mi-propiedad/textosPropiedad'
import { actualizarPropiedad, cambiaLaDireccion, getMiPropiedad } from '@/services/propiedades.service'
import { ServiceError } from '@/services/shared/errors'
import styles from './EditarPropiedad.module.css'

/** Las secciones del formulario, con su ancla para el índice lateral (· 06). */
const SECCIONES = [
  { key: 'ubicacion', title: 'Tipo y ubicación' },
  { key: 'caracteristicas', title: 'Características' },
  { key: 'fotos', title: 'Fotos' },
  { key: 'condiciones', title: 'Condiciones' },
] as const

/** Dónde se acredita la identidad (bloque "Identidad" de Mi perfil), como en el alta. */
const HREF_ACREDITAR_IDENTIDAD = '/panel/perfil#identidad'

/** Props de {@link EditarPropiedad}. */
interface EditarPropiedadProps {
  id: string
}

/** Miga: Mi panel / Propiedades / <dirección> / Editar. */
function miga(id: string, direccion: string) {
  return [
    { label: 'Mi panel', href: '/panel' },
    { label: 'Propiedades', href: '/panel/propiedades' },
    { label: direccion, href: `/panel/propiedades/${encodeURIComponent(id)}` },
    { label: 'Editar' },
  ]
}

/** Los valores del formulario como `PropiedadNueva`, completando lo que `useWatch` todavía no trae. */
function comoPropiedad(original: AltaValues, valores: Partial<AltaValues> | undefined): PropiedadNueva {
  return altaValuesToPropiedadNueva({ ...ALTA_VALORES_INICIALES, ...original, ...(valores ?? {}) })
}

/** "1 cambio sin guardar" / "Cambios sin guardar: 3". */
function textoCambios(cantidad: number): string {
  return cantidad === 0 ? 'Sin cambios' : `Cambios sin guardar: ${cantidad}`
}

// ─── Aviso al salir ─────────────────────────────────────────────────────

/**
 * Mientras haya cambios sin guardar, frena la salida y pide confirmar:
 * - al cerrar o recargar la pestaña (`beforeunload`, el diálogo del navegador);
 * - al tocar cualquier link interno (el router de Next no tiene un "antes de
 *   salir"): se intercepta el click y se guarda adónde iba.
 * Devuelve el destino pendiente y cómo seguir o quedarse.
 */
function useAvisoSalida(conCambios: boolean) {
  const [destino, setDestino] = useState<string | null>(null)

  useEffect(() => {
    if (!conCambios) return
    function antesDeSalir(event: BeforeUnloadEvent) {
      event.preventDefault()
    }
    function alHacerClick(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return
      const link = (event.target as Element | null)?.closest('a[href]')
      const href = link?.getAttribute('href')
      // Solo links internos que cambian de pantalla (no anclas de la misma página).
      if (!href || !href.startsWith('/') || link?.getAttribute('target') === '_blank') return
      event.preventDefault()
      event.stopPropagation()
      setDestino(href)
    }
    window.addEventListener('beforeunload', antesDeSalir)
    document.addEventListener('click', alHacerClick, true)
    return () => {
      window.removeEventListener('beforeunload', antesDeSalir)
      document.removeEventListener('click', alHacerClick, true)
    }
  }, [conCambios])

  return { destino, pedirSalida: setDestino, quedarse: () => setDestino(null) }
}

// ─── Formulario ─────────────────────────────────────────────────────────

/** El formulario, montado con los datos ya cargados (así `initialValues` arranca con lo guardado). */
function FormularioEdicion({ detalle }: { detalle: PropiedadLocadorDetalle }) {
  const router = useRouter()
  const [form] = Form.useForm<AltaValues>()
  const valores = Form.useWatch([], form) as AltaValues | undefined
  const hrefDetalle = `/panel/propiedades/${encodeURIComponent(detalle.id)}`
  /** US-03: una rechazada se reenvía a revisión al guardar. */
  const rechazada = detalle.status === 'rechazada'

  // ─── Estado local ───────────────────────────────────────────────────
  /** Lo guardado: contra esto se cuentan los cambios. Se actualiza al guardar. */
  const [original, setOriginal] = useState<AltaValues>(() => propiedadNuevaToAltaValues(detalle.values))
  const [errores, setErrores] = useState<ErrorDeCampo[]>([])
  const [guardando, setGuardando] = useState(false)
  const [errorGuardar, setErrorGuardar] = useState<ServiceError | null>(null)
  const [guardado, setGuardado] = useState(false)
  /** Se tocó "Guardar" pero no había nada que mandar: no se guardó nada. */
  const [sinCambios, setSinCambios] = useState(false)
  /** US-03: confirmar el cambio de dirección de una propiedad aprobada antes de guardar. */
  const [confirmarDireccion, setConfirmarDireccion] = useState(false)
  /** US-03: la propiedad quedó en revisión al guardar (reenvío o cambio de dirección): ya no se edita. */
  const [enviadaARevision, setEnviadaARevision] = useState<{ motivo: 'reenvio' | 'direccion'; actualizada: PropiedadLocadorDetalle } | null>(null)

  const documentos = valores?.titularidad ?? []
  // La titularidad no es un campo guardado: adjuntarla cuenta como un cambio (ver `contarCambios`).
  const cambios = (valores ? contarCambios(original, valores) : 0) + (documentos.length > 0 ? 1 : 0)
  const salida = useAvisoSalida(cambios > 0 && !guardando && enviadaARevision === null)
  // US-03: en una aprobada, cambiar la dirección la manda a revisión y pide la titularidad otra vez.
  const direccionCambiada = !rechazada && valores !== undefined && cambiaLaDireccion(comoPropiedad(original, undefined), comoPropiedad(original, valores))
  const titularidad: 'obligatoria' | 'opcional' | undefined = rechazada ? 'opcional' : direccionCambiada ? 'obligatoria' : undefined

  // ─── Handlers ───────────────────────────────────────────────────────
  /** "Guardar": valida y, si cambia la dirección de una aprobada, pide confirmar antes de mandar. */
  async function guardar(): Promise<void> {
    const validos = await validar()
    if (!validos) return
    if (direccionCambiada) {
      setConfirmarDireccion(true)
      return
    }
    await enviar(validos)
  }

  /** Corre las validaciones del alta; con errores, arma el resumen y lleva al primero. */
  async function validar(): Promise<AltaValues | null> {
    let validos: AltaValues
    try {
      await form.validateFields()
      validos = form.getFieldsValue(true) as AltaValues
    } catch (error) {
      if (!esErrorDeValidacion(error)) return null
      const lista = erroresDeFormulario(error.errorFields)
      setErrores(lista)
      const primero = lista[0]
      if (primero) form.scrollToField(primero.name, { focus: true, block: 'center' })
      return null
    }
    return validos
  }

  /** Manda los cambios (y la titularidad, si se adjuntó). */
  async function enviar(validos: AltaValues): Promise<void> {
    setConfirmarDireccion(false)
    setGuardando(true)
    setErrorGuardar(null)
    setGuardado(false)
    setSinCambios(false)
    try {
      // Se compara contra lo guardado (la precarga): solo viaja lo que cambió.
      const actualizada = await actualizarPropiedad(detalle.id, altaValuesToPropiedadNueva(original), altaValuesToPropiedadNueva(validos), {
        titularidad: (validos.titularidad ?? []).map((documento) => documento.file),
        reenviar: rechazada,
      })
      if (!actualizada) {
        // No había nada para el back (por ejemplo, solo una característica que la base no tiene): no se guardó nada.
        setSinCambios(true)
        return
      }
      // US-03: si volvió a revisión ya no se puede editar; la pantalla lo dice.
      if (actualizada.status === 'en_revision') {
        setEnviadaARevision({ motivo: rechazada ? 'reenvio' : 'direccion', actualizada })
        window.scrollTo({ top: 0, behavior: 'smooth' })
        return
      }
      const nuevos = propiedadNuevaToAltaValues(actualizada.values)
      form.setFieldsValue({ ...nuevos, titularidad: [] })
      setOriginal(nuevos)
      setErrores([])
      setGuardado(true)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (error) {
      const fallo = error instanceof ServiceError ? error : new ServiceError('server', 'Ocurrió un error inesperado.')
      // US-03: cambió la dirección sin documentos (el back lo frena con `TITULARIDAD_REQUERIDA`): se marca el campo.
      if (fallo.apiCode === 'TITULARIDAD_REQUERIDA') {
        form.setFields([{ name: 'titularidad', errors: [fallo.message] }])
        form.scrollToField('titularidad', { block: 'center' })
      }
      setErrorGuardar(fallo)
    } finally {
      setGuardando(false)
    }
  }

  /** "Descartar cambios": con cambios, pregunta antes; vuelve al detalle. */
  function descartar(): void {
    if (cambios > 0) salida.pedirSalida(hrefDetalle)
    else router.push(hrefDetalle)
  }

  function salirSinGuardar(): void {
    const destino = salida.destino
    // Se vuelve a lo guardado antes de salir, así el aviso no se dispara de nuevo.
    form.setFieldsValue(original)
    salida.quedarse()
    if (destino) router.push(destino)
  }

  // ─── Render ─────────────────────────────────────────────────────────
  if (enviadaARevision) return <EnviadaARevision detalle={enviadaARevision.actualizada} motivo={enviadaARevision.motivo} />

  const publicada = detalle.status === 'publicada' || detalle.status === 'alquilada_publicada'
  const rechazo = detalle.revision?.rechazo ?? null
  const textoGuardar = rechazada ? 'Guardar y reenviar a revisión' : 'Guardar cambios'
  return (
    <div className={styles.page} data-testid="editar-propiedad">
      <PageHeader title={rechazada ? 'Modificar y reenviar' : 'Editar publicación'} subtitle={detalle.address} breadcrumb={miga(detalle.id, detalle.address)} />

      {rechazada ? (
        // US-03: "mostrar el motivo del rechazo arriba del formulario".
        <Alert
          type="error"
          showIcon
          title={rechazo?.fecha ? `Rechazamos tu propiedad el ${fecha(rechazo.fecha)}` : 'Rechazamos tu propiedad'}
          description={
            <>
              {rechazo?.motivo && (
                <span className={styles.motivoRechazo} data-testid="editar-propiedad-motivo-rechazo">
                  Motivo: {rechazo.motivo}
                </span>
              )}
              <span>
                Corregí lo que haga falta y guardá: la reenviás a revisión. Si el problema era la documentación, adjuntá otra en
                &quot;Fotos&quot;; si no adjuntás nada, se mantiene la anterior.
              </span>
            </>
          }
          data-testid="editar-propiedad-rechazada"
        />
      ) : (
        <Alert
          type="info"
          showIcon
          title={
            publicada
              ? 'Estás editando una propiedad publicada: los cambios se ven en la búsqueda al guardar.'
              : 'Esta propiedad no está publicada: los cambios no se ven en la búsqueda.'
          }
          data-testid="editar-propiedad-aviso"
        />
      )}

      {/* US-03: cambiar la dirección de una aprobada la manda a revisión. */}
      {direccionCambiada && (
        <Alert
          type="warning"
          showIcon
          title="Cambiaste la dirección"
          description={`Para guardar, adjuntá la documentación de titularidad de la nueva dirección (en "Fotos"). La propiedad ${publicada ? 'va a dejar de estar publicada' : 'va a quedar en revisión'} hasta que un administrador la revise.`}
          data-testid="editar-propiedad-direccion-cambiada"
        />
      )}

      {guardado && (
        <Alert
          type="success"
          showIcon
          closable={{ 'aria-label': 'Cerrar el aviso' }}
          onClose={() => setGuardado(false)}
          title="Guardamos los cambios."
          action={
            <Link href={hrefDetalle} className={styles.link}>
              Volver al detalle
            </Link>
          }
          data-testid="editar-propiedad-exito"
        />
      )}

      {sinCambios && (
        <Alert
          type="info"
          showIcon
          closable={{ 'aria-label': 'Cerrar el aviso' }}
          onClose={() => setSinCambios(false)}
          title="No hay cambios para guardar."
          data-testid="editar-propiedad-sin-cambios"
        />
      )}

      {errorGuardar && (
        <Alert
          type="error"
          showIcon
          title="No pudimos guardar los cambios"
          description={
            errorGuardar.apiCode === 'PROPIEDAD_EN_REVISION' ? errorGuardar.message : `${errorGuardar.message} Tus cambios siguen acá: no perdiste nada.`
          }
          action={
            // US-03: en revisión no se modifica: "mostrar el texto y volver a la lista". Sin la identidad
            // acreditada, el reenvío o el cambio de dirección piden ir a Mi perfil.
            errorGuardar.apiCode === 'PROPIEDAD_EN_REVISION' ? (
              <Button size="small" onClick={() => router.push('/panel/propiedades')} data-testid="editar-propiedad-error-volver">
                Ir a mis propiedades
              </Button>
            ) : errorGuardar.apiCode === 'IDENTIDAD_NO_VERIFICADA' ? (
              <Link href={HREF_ACREDITAR_IDENTIDAD} className={styles.link} data-testid="editar-propiedad-ir-identidad">
                Ir a Mi perfil
              </Link>
            ) : undefined
          }
          data-testid="editar-propiedad-error"
        />
      )}

      <div className={styles.layout}>
        {/* Índice lateral (· 06). */}
        <nav className={styles.indice} aria-label="Secciones">
          <span className={styles.indiceTitulo}>Secciones</span>
          {SECCIONES.map((seccion) => (
            <a key={seccion.key} href={`#${seccion.key}`} className={styles.indiceLink} data-testid={`editar-propiedad-indice-${seccion.key}`}>
              {seccion.title}
            </a>
          ))}
        </nav>

        <Form<AltaValues>
          form={form}
          layout="vertical"
          requiredMark={false}
          initialValues={original}
          onValuesChange={(cambiados: Partial<AltaValues>) => {
            // Monoambiente: 1 ambiente y sin dormitorios aparte (US-01, igual que en el alta).
            if (cambiados.type === 'monoambiente') form.setFieldsValue({ rooms: 1, bedrooms: 0 })
            else if (cambiados.type && form.getFieldValue('rooms') === 1) form.setFieldsValue({ rooms: 2, bedrooms: 1 })
            setErrores((actual) => actual.filter((error) => !(error.name in cambiados)))
            setSinCambios(false)
          }}
          disabled={guardando}
          className={styles.form}
        >
          {errores.length > 0 && (
            <div className={styles.errorSummary} role="alert" data-testid="editar-propiedad-errores">
              <span className={styles.errorSummaryTitle}>{errores.length === 1 ? 'Falta 1 dato para guardar' : `Faltan ${errores.length} datos para guardar`}</span>
              <ul className={styles.errorSummaryList}>
                {errores.map((error) => (
                  <li key={error.name}>
                    <button type="button" className={styles.linkButton} onClick={() => form.scrollToField(error.name, { focus: true, block: 'center' })}>
                      {error.label}
                    </button>{' '}
                    — {error.message}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <section id="ubicacion" className={styles.seccion}>
            <PasoUbicacion />
          </section>
          <section id="caracteristicas" className={styles.seccion}>
            <PasoCaracteristicas estadoSoloLectura disponibleGuardada={original.availableFrom} />
          </section>
          <section id="fotos" className={styles.seccion}>
            {/* El mínimo de 3 fotos se pide solo si se cambian las fotos (ver `reglasFotosEdicion`). */}
            <PasoFotos
              fotosOriginales={original.photos}
              titularidad={titularidad}
              textoTitularidad={
                rechazada
                  ? 'Si el problema era la documentación, adjuntá la nueva (de 1 a 5 archivos PDF, JPG o PNG, de hasta 5 MB). Reemplaza a la anterior. Si no adjuntás nada, se mantiene la que enviaste.'
                  : 'Como cambiaste la dirección, adjuntá de 1 a 5 documentos (PDF, JPG o PNG, de hasta 5 MB) que acrediten que la propiedad es tuya. Un administrador los revisa antes de volver a publicarla.'
              }
            />
          </section>
          <section id="condiciones" className={styles.seccion}>
            <PasoCondiciones soloLectura />
          </section>
        </Form>
      </div>

      {/* Barra de guardado fija (· 06). */}
      <div className={styles.barra}>
        <span className={styles.barraTexto} data-testid="editar-propiedad-cambios">
          {textoCambios(cambios)}
        </span>
        <div className={styles.barraAcciones}>
          <Button size="large" onClick={descartar} disabled={guardando} data-testid="editar-propiedad-descartar">
            Descartar cambios
          </Button>
          {/* US-03: en una rechazada, guardar siempre la reenvía (aunque no cambie nada). */}
          <Button type="primary" size="large" onClick={() => void guardar()} loading={guardando} disabled={cambios === 0 && !rechazada} data-testid="editar-propiedad-guardar">
            {textoGuardar}
          </Button>
        </div>
      </div>

      <ConfirmActionModal
        open={salida.destino !== null}
        title="¿Descartar los cambios sin guardar?"
        description={`Tenés ${cambios === 1 ? '1 cambio' : `${cambios} cambios`} sin guardar. Si salís, se pierden.`}
        confirmLabel="Descartar y salir"
        cancelLabel="Seguir editando"
        onConfirm={salirSinGuardar}
        onCancel={salida.quedarse}
        data-testid="editar-propiedad-salir-modal"
      />

      {/* US-03: "antes de guardar, pedir confirmación" del cambio de dirección de una aprobada. */}
      <ConfirmActionModal
        open={confirmarDireccion}
        title="¿Guardar la nueva dirección?"
        description={`Cambiaste la dirección: la propiedad ${publicada ? 'va a dejar de estar publicada' : 'va a quedar en revisión'} hasta que un administrador revise la documentación.${publicada ? ' Cuando la aprueben, vuelve a publicarse sola.' : ''}`}
        confirmLabel="Guardar y enviar a revisión"
        cancelLabel="Volver"
        onConfirm={() => void enviar(form.getFieldsValue(true) as AltaValues)}
        onCancel={() => setConfirmarDireccion(false)}
        data-testid="editar-propiedad-confirmar-direccion"
      />
    </div>
  )
}

// ─── Quedó en revisión ──────────────────────────────────────────────────

/**
 * US-03: la propiedad quedó en revisión al guardar (reenvío de una rechazada o cambio de dirección de
 * una aprobada). Mismos textos que el `message` del back. Ya no se puede seguir editando.
 */
function EnviadaARevision({ detalle, motivo }: { detalle: PropiedadLocadorDetalle; motivo: 'reenvio' | 'direccion' }) {
  const router = useRouter()
  return (
    <div className={styles.page}>
      <PageHeader title="Editar publicación" subtitle={detalle.address} breadcrumb={miga(detalle.id, detalle.address)} />
      <div className={styles.emptyBlock} data-testid="editar-propiedad-en-revision-exito">
        <EmptyState
          title={motivo === 'reenvio' ? 'Reenviamos la propiedad a revisión' : 'Guardamos los cambios: tu propiedad quedó en revisión'}
          description={
            motivo === 'reenvio'
              ? 'Un administrador va a revisar la documentación antes de publicarla. Te avisamos cuando la resuelva.'
              : 'Como cambiaste la dirección, no se publica hasta que un administrador apruebe la documentación. Te avisamos cuando la resuelva.'
          }
          action={
            <Button type="primary" onClick={() => router.push(`/panel/propiedades/${encodeURIComponent(detalle.id)}`)} data-testid="editar-propiedad-en-revision-volver">
              Volver al detalle
            </Button>
          }
        />
      </div>
    </div>
  )
}

// ─── Pantalla ───────────────────────────────────────────────────────────

/** Edición de una propiedad del locador en sesión. */
export function EditarPropiedad({ id }: EditarPropiedadProps) {
  const router = useRouter()
  const pedir = useCallback(() => getMiPropiedad(id), [id])
  const carga = useServiceCall(pedir)

  if (carga.status === 'cargando') {
    return (
      <div className={styles.page} data-testid="editar-propiedad-cargando">
        <Skeleton active paragraph={{ rows: 2 }} />
        <Skeleton active paragraph={{ rows: 8 }} />
      </div>
    )
  }
  if (carga.status === 'error') {
    if (carga.code === 'not_found') {
      return (
        <div className={styles.emptyBlock} data-testid="editar-propiedad-no-encontrada">
          <EmptyState
            title="No encontramos esta propiedad"
            description="Puede que la hayas eliminado o que el link sea de otra cuenta."
            action={
              <Button type="primary" onClick={() => router.push('/panel/propiedades')}>
                Ir a mis propiedades
              </Button>
            }
          />
        </div>
      )
    }
    return (
      <div className={styles.errorBlock} role="alert" data-testid="editar-propiedad-error-carga">
        <span className={styles.errorTitle}>No pudimos traer esta propiedad</span>
        <span className={styles.errorText}>{carga.code === 'network' ? 'Revisá tu conexión y probá de nuevo.' : carga.message}</span>
        <Button type="primary" onClick={carga.reintentar}>
          Reintentar
        </Button>
      </div>
    )
  }
  if (carga.data.activeContract) return <EdicionBloqueada detalle={carga.data} />
  if (carga.data.status === 'en_revision') return <EdicionEnRevision detalle={carga.data} />
  return <FormularioEdicion detalle={carga.data} />
}

// ─── Bloqueo ────────────────────────────────────────────────────────────

/**
 * Aviso de bloqueo de una propiedad alquilada (US-03): sin formulario y sin
 * llamar al back. `PUT /inmuebles/:id` rechaza con 409 cualquier cambio de un
 * inmueble `alquilado` o `publicado/alquilado`.
 * NOTA: el contrato vigente se deduce igual que en eliminar
 * (`activeContract`, que el puente arma con `estado_alquiler`): es la misma
 * regla que usa el back para el 409.
 */
function EdicionBloqueada({ detalle }: { detalle: PropiedadLocadorDetalle }) {
  const router = useRouter()
  const contrato = detalle.activeContract
  // El locatario y la fecha de fin van solo si el back los informa (como en el aviso de eliminar).
  const aQuien = contrato?.tenantName ? ` a ${contrato.tenantName}` : ''
  const hasta = contrato?.endDate ? ` hasta el ${fecha(contrato.endDate)}` : ''
  return (
    <div className={styles.page}>
      <PageHeader title="Editar publicación" subtitle={detalle.address} breadcrumb={miga(detalle.id, detalle.address)} />
      <div className={styles.emptyBlock} data-testid="editar-propiedad-bloqueada">
        <EmptyState
          title="No podés editar una propiedad alquilada"
          description={`${detalle.address} está alquilada${aQuien}${hasta}. Para editarla, primero tiene que terminar el contrato.`}
          action={
            <Button type="primary" onClick={() => router.push(`/panel/propiedades/${encodeURIComponent(detalle.id)}`)} data-testid="editar-propiedad-bloqueada-volver">
              Volver al detalle
            </Button>
          }
        />
      </div>
    </div>
  )
}

/**
 * US-03: una propiedad en revisión no se modifica (el back responde 409 `PROPIEDAD_EN_REVISION`). Sin
 * formulario y sin llamar al back, como con una alquilada.
 */
function EdicionEnRevision({ detalle }: { detalle: PropiedadLocadorDetalle }) {
  const router = useRouter()
  return (
    <div className={styles.page}>
      <PageHeader title="Editar publicación" subtitle={detalle.address} breadcrumb={miga(detalle.id, detalle.address)} />
      <div className={styles.emptyBlock} data-testid="editar-propiedad-en-revision">
        <EmptyState
          title="Tu propiedad está en revisión"
          description="Vas a poder modificarla cuando un administrador la apruebe o la rechace."
          action={
            <Button type="primary" onClick={() => router.push(`/panel/propiedades/${encodeURIComponent(detalle.id)}`)} data-testid="editar-propiedad-en-revision-volver-detalle">
              Volver al detalle
            </Button>
          }
        />
      </div>
    </div>
  )
}
