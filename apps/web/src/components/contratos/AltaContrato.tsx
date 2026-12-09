'use client'

/**
 * AltaContrato.tsx — el alta de contrato en 4 pasos: `/panel/contratos/nuevo?solicitud=<id>`
 * (desde una solicitud aceptada) y `/panel/contratos/[id]/editar` (retomar un borrador).
 *
 * Cubre: US-05 Registrar contrato de alquiler:
 * - "El alta se realiza en 4 pasos (Partes y garantes, Condiciones,
 *   Carga y Revisión). Se debe mostrar el paso actual y se puede volver
 *   a los pasos anteriores sin perder lo cargado."
 * - Cada paso se valida al tocar "Siguiente"; volver atrás no valida.
 * - El borrador se crea al entrar desde una solicitud (`iniciarContrato`) y la
 *   URL pasa a `/[id]/editar`, para que recargar no intente crear otro.
 * - "Guardar borrador" en el encabezado de cada paso manda solo lo que cambió
 *   (`cambiosDeBorrador`); "Eliminar borrador" con confirmación.
 * - Paso 4: la casilla de revisión es obligatoria y "Enviar a firmar" pide
 *   confirmación nombrando a quienes firman: el locador, el locatario y cada
 *   garante (US-07, decisión del PO del 11/11). Al enviar, el resultado va
 *   dentro del alta. En real, el back crea el sobre en DocuSign; si DocuSign
 *   no responde (502), el contrato sigue en borrador y se puede reintentar.
 * - Avisos al llegar: `?envio=cancelado` (US-06, "Modificar" en el detalle) y
 *   `?envio=rechazado` (US-07, alguien rechazó la firma y volvió a borrador).
 * Usa `WizardLayout` de `@rentar/ui` (como el alta de propiedad).
 *
 * Aviso de salida (US-21, `AvisoCambiosProvider`): marca cambios mientras
 * haya algo que no está en el borrador guardado, incluido un PDF adjuntado y
 * todavía no subido (US-05 y US-06: "Si el usuario intenta salir con cambios
 * sin guardar, se debe mostrar un aviso"). El PDF se sube recién al guardar o
 * al enviar, antes del `PATCH`; si se descarta, no se sube nada.
 *
 * De dónde saca los datos: `contratos.service#iniciarContrato` (nuevo) o
 * `#getBorrador` (borrador); guarda con `#guardarBorrador`, `#eliminarBorrador`
 * y `#enviarAFirmar`.
 * Quién lo usa: `app/(app)/panel/contratos/nuevo/page.tsx` y `[id]/editar/page.tsx`.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Alert, Button, Skeleton } from 'antd'
import { DeleteOutlined, SaveOutlined } from '@ant-design/icons'
import { useRouter } from 'next/navigation'
import type { CondicionesNuevoContrato, ContratoBorrador, ContratoEnviado, GaranteContrato } from '@rentar/shared-types'
import { ConfirmActionModal, EmptyState, PageHeader, WizardLayout } from '@rentar/ui'
import { avisoAlDescartar, cambiosDeBorrador } from '@/lib/contratos/cambios'
import { errorDeGarantes, erroresCondiciones, errorParaEnviar } from '@/lib/contratos/validaciones'
import { useServiceCall } from '@/lib/hooks/useServiceCall'
import { useAvisoCambiosSinGuardar } from '@/lib/navigation/AvisoCambiosProvider'
import { hoy } from '@/lib/utils/fechas'
import { eliminarBorrador, enviarAFirmar, getBorrador, guardarBorrador, iniciarContrato, subirPdfContrato } from '@/services/contratos.service'
import { ServiceError } from '@/services/shared/errors'
import { PasoCarga } from './PasoCarga'
import { PasoCondiciones } from './PasoCondiciones'
import { PasoPartes } from './PasoPartes'
import { PasoRevision } from './PasoRevision'
import { ResultadoEnvio } from './ResultadoEnvio'
import { contratoHref, contratosDePropiedadHref, editarContratoHref, MIS_PROPIEDADES_HREF } from '@/lib/contratos/rutas'
import styles from './AltaContrato.module.css'
import { codigoContratoVisible } from '@/lib/contratos/codigo'

/** Aviso al guardar: los contratos se retoman desde la propiedad (US-43). */
const BORRADOR_GUARDADO = 'Guardamos el borrador. Lo retomás desde la pestaña Contratos de la propiedad.'

/** El PDF subió pero el `PATCH` falló: el PDF ya quedó y lo demás sigue sin guardar. */
const SOLO_PDF_GUARDADO = 'Se guardó el PDF, pero no el resto de los cambios. Probá guardar de nuevo.'

const MIGA_BASE = [{ label: 'Mis propiedades', href: MIS_PROPIEDADES_HREF }]

/** Los 4 pasos de la US, en orden. */
export const PASOS_CONTRATO = [
  { key: 'partes', title: 'Partes y garantes' },
  { key: 'condiciones', title: 'Condiciones' },
  { key: 'carga', title: 'Carga' },
  { key: 'revision', title: 'Revisión' },
] as const

/** Índice del último paso (Revisión). */
const ULTIMO_PASO = PASOS_CONTRATO.length - 1

/** Props de {@link AltaContrato}. Uno de los dos ids. */
interface AltaContratoProps {
  /** Solicitud aceptada de la que nace (`/nuevo?solicitud=`). */
  solicitudId?: string
  /** Propiedad de esa solicitud (`&propiedad=`): la salida si la solicitud ya originó un contrato. */
  propiedadId?: string
  /** Borrador a retomar (`/[id]/editar`). */
  contratoId?: string
  /** `true` al llegar del primer "Guardar borrador" (`?guardado=1`): muestra el aviso. */
  recienGuardado?: boolean
  /**
   * Aviso al llegar desde el detalle: `cancelado` ("Modificar", US-06) o
   * `rechazado` (se rechazó la firma y volvió a borrador, US-07). `null` sin aviso.
   */
  avisoEnvio?: AvisoEnvio | null
}

/** Por qué un contrato enviado volvió a borrador (`?envio=` de `/[id]/editar`). */
export type AvisoEnvio = 'cancelado' | 'rechazado'

/** Texto del aviso de cada caso (US-06 y US-07: "conserva su código"). */
const TEXTO_AVISO_ENVIO: Record<AvisoEnvio, string> = {
  cancelado: 'Se canceló el envío: el contrato volvió a borrador y se borraron las firmas. Podés editarlo y volver a enviarlo.',
  rechazado: 'Se rechazó la firma: el contrato volvió a borrador, con el mismo código, y se borraron todas las firmas. Podés corregirlo y volver a enviarlo.',
}

/** Huella de lo cargado, sin el paso (moverse entre pasos no es un cambio). */
export function huella(borrador: ContratoBorrador): string {
  return JSON.stringify({ garantes: borrador.garantes.map(({ fullName, dni, email }) => ({ fullName, dni, email })), condiciones: borrador.condiciones })
}

/**
 * Los inicios en curso, por solicitud. El alta crea el borrador al montarse y
 * en desarrollo React monta dos veces: sin esto saldrían dos `POST`, y el
 * segundo daría 409.
 */
const iniciosEnCurso = new Map<string, Promise<ContratoBorrador>>()

/** Inicia el contrato una sola vez por solicitud, aunque se pida dos veces seguidas. */
function iniciarUnaVez(solicitudId: string): Promise<ContratoBorrador> {
  const enCurso = iniciosEnCurso.get(solicitudId)
  if (enCurso) return enCurso
  const inicio = iniciarContrato(solicitudId).finally(() => iniciosEnCurso.delete(solicitudId))
  iniciosEnCurso.set(solicitudId, inicio)
  return inicio
}

/**
 * Primer error del paso, o `null` (lo que frena "Siguiente"):
 * 0 garantes, 1 condiciones. La carga (2) no frena: el PDF se exige al enviar
 * (US-05: "guardar el contrato como borrador desde cualquier paso").
 */
export function errorDelPaso(borrador: ContratoBorrador, paso: number): string | null {
  if (paso === 0) return errorDeGarantes(borrador.garantes, [borrador.locador, borrador.locatario], borrador.requiereGarantes)
  if (paso === 1) return Object.values(erroresCondiciones(borrador.condiciones, hoy().format('YYYY-MM-DD')))[0] ?? null
  return null
}

/** US-06: por qué este contrato no se edita. */
function motivoNoEditable({ code, status }: Pick<ContratoBorrador, 'code' | 'status'>): string {
  const contrato = codigoContratoVisible(code) ?? 'El contrato'
  if (status === 'pendiente_firma') return `${contrato} ya se envió a firmar. Para cambiar algo, tocá Modificar en su detalle (mientras el locatario no haya firmado).`
  if (status === 'vigente') return `${contrato} está vigente: todas las partes ya lo firmaron y no se puede modificar.`
  return `${contrato} ya terminó y no se puede modificar.`
}

/** Mensaje de un error de service, o uno genérico. */
function mensajeDe(error: unknown, generico: string): string {
  return error instanceof ServiceError ? error.message : generico
}

/** El contrato dejó de ser borrador mientras se editaba (409 `CONTRATO_NO_EDITABLE`). */
function esNoEditable(error: unknown): error is ServiceError {
  return error instanceof ServiceError && error.apiCode === 'CONTRATO_NO_EDITABLE'
}

/** Props de {@link ContratoNoEditable}. */
interface ContratoNoEditableProps {
  titulo: string
  miga: { label: string; href?: string }[]
  descripcion: string
  contratoId: string
  propiedadId: string
}

/** US-06: el motivo y la salida al detalle, en vez del wizard. */
function ContratoNoEditable({ titulo, miga, descripcion, contratoId, propiedadId }: ContratoNoEditableProps) {
  const router = useRouter()
  return (
    <div className={styles.page}>
      <PageHeader title={titulo} breadcrumb={miga} />
      <div className={styles.bloqueado} data-testid="contrato-no-editable">
        <EmptyState
          title="Este contrato ya no se puede editar"
          description={descripcion}
          action={
            <span className={styles.acciones}>
              <Button type="primary" onClick={() => router.push(contratoHref(contratoId))} data-testid="contrato-ver-detalle">
                Ver contrato
              </Button>
              <Button onClick={() => router.push(contratosDePropiedadHref(propiedadId))} data-testid="contrato-ir-propiedad">
                Ir a los contratos de la propiedad
              </Button>
            </span>
          }
        />
      </div>
    </div>
  )
}

// ─── Editor (con el contrato ya cargado) ────────────────────────────────

/** Props de {@link EditorContrato}. */
interface EditorContratoProps {
  inicial: ContratoBorrador
  recienGuardado: boolean
  avisoEnvio: AvisoEnvio | null
}

/** El wizard, con el contrato cargado. Se monta de nuevo si cambia el contrato (`key`). */
function EditorContrato({ inicial, recienGuardado, avisoEnvio }: EditorContratoProps) {
  const router = useRouter()

  // ─── Estado local ───────────────────────────────────────────────────
  const [borrador, setBorrador] = useState<ContratoBorrador>(inicial)
  // US-05: "un borrador se puede retomar desde el paso en que quedó".
  const [paso, setPaso] = useState(() => Math.min(Math.max(inicial.ultimoPaso, 0), ULTIMO_PASO))
  /** Pasos en los que ya se tocó "Siguiente" (o "Enviar"): ahí se muestran todos los errores. */
  const [conErrores, setConErrores] = useState<ReadonlySet<number>>(() => new Set())
  const [errorPaso, setErrorPaso] = useState<string | null>(null)
  /** Lo último guardado (o lo que vino al abrir): de ahí salen los cambios a mandar. */
  const [guardado, setGuardado] = useState(inicial)
  /**
   * El PDF adjuntado en el paso Carga, todavía sin subir. Vive solo en memoria:
   * pesa hasta 5 MB y tiene datos personales, así que no va a `localStorage`.
   */
  const [pdfPendiente, setPdfPendiente] = useState<File | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [aviso, setAviso] = useState<string | null>(() => {
    // US-06 y US-07: "el contrato vuelve a 'borrador' y conserva su código".
    if (avisoEnvio) return TEXTO_AVISO_ENVIO[avisoEnvio]
    return recienGuardado ? BORRADOR_GUARDADO : null
  })
  const [errorAccion, setErrorAccion] = useState<string | null>(null)
  const [acepto, setAcepto] = useState(false)
  const [confirmarEnvio, setConfirmarEnvio] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [enviado, setEnviado] = useState<ContratoEnviado | null>(null)
  const [confirmarEliminar, setConfirmarEliminar] = useState(false)
  const [eliminando, setEliminando] = useState(false)
  /** Motivo si el contrato dejó de ser borrador mientras se editaba (otra pestaña u otro dispositivo). */
  const [noEditable, setNoEditable] = useState<string | null>(null)

  const contratoId = inicial.id ?? ''
  const hayCambios = !enviado && !noEditable && (huella(borrador) !== huella(guardado) || pdfPendiente !== null)
  useAvisoCambiosSinGuardar(hayCambios)

  // ─── Handlers ───────────────────────────────────────────────────────
  /** Muestra el error de una acción. `CONTRATO_NO_EDITABLE` cambia el wizard por la salida al detalle. */
  function avisarError(error: unknown, generico: string): void {
    if (esNoEditable(error)) setNoEditable(error.message)
    else setErrorAccion(mensajeDe(error, generico))
  }

  const cambiarGarantes = useCallback((garantes: GaranteContrato[]) => {
    setBorrador((actual) => ({ ...actual, garantes }))
  }, [])

  const cambiarCondiciones = useCallback((condiciones: CondicionesNuevoContrato) => {
    setBorrador((actual) => ({ ...actual, condiciones }))
  }, [])

  /** Un PDF válido elegido en el paso Carga: queda pendiente hasta guardar. */
  const elegirPdf = useCallback((archivo: File) => setPdfPendiente(archivo), [])

  /**
   * Guarda todo lo pendiente: primero sube el PDF (url-subida → bucket →
   * `PUT /pdf`) y después manda el `PATCH` con lo demás.
   * - Si la subida falla, no se guarda nada y el PDF anterior sigue igual.
   * - Si el PDF sube y el `PATCH` falla, el PDF ya quedó: se avisa y lo
   *   demás sigue como cambio sin guardar.
   * @returns el borrador guardado, o `null` si algo falló (el error ya se mostró).
   */
  async function guardarTodo(pasoAGuardar: number, generico: string): Promise<ContratoBorrador | null> {
    let base = guardado
    if (pdfPendiente) {
      try {
        const conPdf = await subirPdfContrato(contratoId, pdfPendiente)
        base = { ...guardado, pdf: conPdf.pdf }
        setGuardado(base)
        setBorrador((actual) => ({ ...actual, pdf: conPdf.pdf }))
        setPdfPendiente(null)
      } catch (error) {
        if (esNoEditable(error)) {
          setNoEditable(error.message)
        } else {
          const otros = huella(borrador) !== huella(guardado) ? ' Tampoco se guardó el resto de los cambios.' : ''
          setErrorAccion(`${mensajeDe(error, 'No pudimos subir el PDF. El que estaba cargado sigue igual: probá de nuevo.')}${otros}`)
        }
        return null
      }
    }
    const subioPdf = base !== guardado
    try {
      const nuevo = await guardarBorrador(contratoId, cambiosDeBorrador(base, borrador, pasoAGuardar))
      setGuardado(nuevo)
      setBorrador(nuevo)
      return nuevo
    } catch (error) {
      if (subioPdf && !esNoEditable(error)) setErrorAccion(SOLO_PDF_GUARDADO)
      else avisarError(error, generico)
      return null
    }
  }

  /** Hacia adelante valida el paso actual; hacia atrás, nunca (US-05: "sin perder lo cargado"). */
  function irAlPaso(siguiente: number): void {
    if (siguiente > paso) {
      const error = errorDelPaso(borrador, paso)
      if (error) {
        setConErrores((actual) => new Set(actual).add(paso))
        setErrorPaso(error)
        return
      }
    }
    setErrorPaso(null)
    setPaso(siguiente)
  }

  /** US-05: "Se puede guardar el contrato como borrador desde cualquier paso." */
  async function guardar(): Promise<void> {
    setGuardando(true)
    setErrorAccion(null)
    setAviso(null)
    try {
      if (await guardarTodo(paso, 'No pudimos guardar el borrador. Probá de nuevo.')) setAviso(BORRADOR_GUARDADO)
    } finally {
      setGuardando(false)
    }
  }

  /** US-05: "Se puede eliminar un borrador, previa confirmación." */
  async function eliminar(): Promise<void> {
    setEliminando(true)
    setErrorAccion(null)
    try {
      await eliminarBorrador(contratoId)
      setGuardado(borrador)
      router.push(contratosDePropiedadHref(borrador.propiedad.id))
    } catch (error) {
      avisarError(error, 'No pudimos eliminar el borrador. Probá de nuevo.')
      setConfirmarEliminar(false)
    } finally {
      setEliminando(false)
    }
  }

  /** "Enviar a firmar" (US-05, paso 4): la casilla y los datos, y después la confirmación. */
  function pedirEnvio(): void {
    setConErrores((actual) => new Set(actual).add(ULTIMO_PASO))
    if (!acepto) {
      setErrorPaso(null)
      return
    }
    // Un PDF pendiente cuenta como cargado: se sube antes de enviar (`guardarTodo`).
    const conPdf = pdfPendiente ? { ...borrador, pdf: { nombre: pdfPendiente.name, tamanoBytes: pdfPendiente.size, subidoEl: null, url: '' } } : borrador
    const error = errorParaEnviar(conPdf, hoy().format('YYYY-MM-DD'))
    if (error) {
      setErrorPaso(error)
      return
    }
    setErrorPaso(null)
    setConfirmarEnvio(true)
  }

  async function enviar(): Promise<void> {
    setEnviando(true)
    setErrorAccion(null)
    try {
      // Primero lo pendiente (PDF y después lo demás); si falla, el error ya se mostró.
      if (!(await guardarTodo(ULTIMO_PASO, 'No pudimos enviar el contrato. Probá de nuevo.'))) {
        setConfirmarEnvio(false)
        return
      }
      setEnviado(await enviarAFirmar(contratoId, borrador))
      setConfirmarEnvio(false)
    } catch (error) {
      avisarError(error, 'No pudimos enviar el contrato. Probá de nuevo.')
      setConfirmarEnvio(false)
    } finally {
      setEnviando(false)
    }
  }

  // ─── Render ─────────────────────────────────────────────────────────
  const nombreLocador = `${borrador.locador.nombre} ${borrador.locador.apellido}`.trim()
  const nombreLocatario = `${borrador.locatario.nombre} ${borrador.locatario.apellido}`.trim()
  // US-05: "indicando quiénes deben firmar". US-07: los garantes también firman, con un enlace.
  const garantesQueFirman = borrador.garantes.map((garante) => `${garante.fullName} (garante)`)
  const quienesFirman = [`${nombreLocador} (locador, vos)`, `${nombreLocatario} (locatario)`, ...garantesQueFirman]
  const listaDeFirmantes = `${quienesFirman.slice(0, -1).join(', ')} y ${quienesFirman.at(-1) ?? ''}`
  const titulo = 'Continuar contrato'
  const miga = [...MIGA_BASE, { label: borrador.propiedad.address, href: contratosDePropiedadHref(borrador.propiedad.id) }, { label: titulo }]
  const subtitulo = `${borrador.propiedad.address} · ${nombreLocatario}`

  if (noEditable) return <ContratoNoEditable titulo={titulo} miga={miga} descripcion={noEditable} contratoId={contratoId} propiedadId={borrador.propiedad.id} />

  if (enviado) {
    return (
      <div className={styles.page}>
        <PageHeader title="Contrato enviado" subtitle={subtitulo} breadcrumb={miga} />
        <ResultadoEnvio enviado={enviado} direccion={borrador.propiedad.address} propiedadId={borrador.propiedad.id} />
      </div>
    )
  }

  const pasoConError = errorPaso && paso < ULTIMO_PASO ? paso : null
  const { startDate } = borrador.condiciones
  // US-06: la fecha guardada la juzga el back (`fecha_inicio_vencida`); una recién cambiada, el front.
  const fechaVencida = startDate === guardado.condiciones.startDate ? guardado.fechaInicioVencida : startDate !== null && startDate < hoy().format('YYYY-MM-DD')
  const mismoPlazo = startDate === guardado.condiciones.startDate && borrador.condiciones.durationMonths === guardado.condiciones.durationMonths
  const steps = PASOS_CONTRATO.map((definicion, indice) => ({
    key: definicion.key,
    title: definicion.title,
    status: pasoConError === indice ? ('error' as const) : undefined,
    content:
      indice === 0 ? (
        <PasoPartes borrador={borrador} onGarantesChange={cambiarGarantes} mostrarErrores={conErrores.has(0)} />
      ) : indice === 1 ? (
        <PasoCondiciones borrador={borrador} onCondicionesChange={cambiarCondiciones} mostrarErrores={conErrores.has(1)} />
      ) : indice === 2 ? (
        <PasoCarga contratoId={contratoId} pdf={borrador.pdf} pdfPendiente={pdfPendiente} onPdfElegido={elegirPdf} />
      ) : (
        <PasoRevision borrador={borrador} pdfPendiente={pdfPendiente} onEditar={irAlPaso} acepto={acepto} onAceptoChange={setAcepto} mostrarErrorCasilla={conErrores.has(ULTIMO_PASO)} finGuardado={mismoPlazo ? guardado.endDate : null} />
      ),
  }))

  const acciones = (
    <span className={styles.headerAcciones}>
      <Button danger icon={<DeleteOutlined />} onClick={() => setConfirmarEliminar(true)} disabled={guardando || enviando} data-testid="contrato-eliminar-borrador">
        Eliminar borrador
      </Button>
      <Button icon={<SaveOutlined />} onClick={() => void guardar()} loading={guardando} disabled={enviando} data-testid="contrato-guardar-borrador">
        Guardar borrador
      </Button>
    </span>
  )

  return (
    <div className={styles.page} data-testid="contrato-alta">
      <PageHeader title={titulo} subtitle={subtitulo} breadcrumb={miga} actions={acciones} />
      {aviso && <Alert type="success" showIcon closable={{ 'aria-label': 'Cerrar el aviso' }} onClose={() => setAviso(null)} title={aviso} data-testid="contrato-borrador-guardado" />}
      {errorAccion && <Alert type="error" showIcon closable={{ 'aria-label': 'Cerrar el aviso' }} onClose={() => setErrorAccion(null)} title={errorAccion} data-testid="contrato-error" />}
      {/* US-06: "Si la fecha de inicio guardada quedó en el pasado, se debe pedir una nueva antes de volver a enviar a firmar." */}
      {fechaVencida && (
        <Alert
          type="warning"
          showIcon
          title="La fecha de inicio ya pasó"
          description="Elegí una nueva en el paso Condiciones antes de enviar el contrato a firmar."
          data-testid="contrato-fecha-vencida"
        />
      )}
      {errorPaso && (
        <Alert
          type="error"
          showIcon
          title={paso === ULTIMO_PASO ? 'Falta algo para enviar a firmar' : 'Revisá el paso antes de seguir'}
          description={errorPaso}
          data-testid="contrato-error-paso"
        />
      )}
      <WizardLayout
        steps={steps}
        currentStep={paso}
        onStepChange={irAlPaso}
        onFinish={pedirEnvio}
        finishLabel="Enviar a firmar"
        navigableSteps
        loading={enviando}
        data-testid="contrato-wizard"
      />

      {/* US-05: "Se debe solicitar confirmación antes de enviar a firmar, indicando quiénes deben firmar." */}
      <ConfirmActionModal
        open={confirmarEnvio}
        title="¿Enviar el contrato a firmar?"
        description={`Lo van a firmar ${listaDeFirmantes}. El locador y el locatario firman desde su panel; a cada garante le vas a pasar un enlace. Después de enviarlo ya no se puede editar.`}
        confirmLabel="Enviar a firmar"
        cancelLabel="Seguir revisando"
        confirmLoading={enviando}
        onConfirm={() => void enviar()}
        onCancel={() => setConfirmarEnvio(false)}
        data-testid="contrato-enviar-modal"
      />

      <ConfirmActionModal
        open={confirmarEliminar}
        title="¿Eliminar este borrador?"
        description={`Se borra el contrato en borrador de ${borrador.propiedad.address} con ${nombreLocatario}. ${avisoAlDescartar(codigoContratoVisible(borrador.code))} Esta acción no se puede deshacer.`}
        confirmLabel="Eliminar borrador"
        cancelLabel="Cancelar"
        danger
        confirmLoading={eliminando}
        onConfirm={() => void eliminar()}
        onCancel={() => setConfirmarEliminar(false)}
        data-testid="contrato-eliminar-modal"
      />
    </div>
  )
}

// ─── Carga ──────────────────────────────────────────────────────────────

/** Alta de contrato: carga el contrato (nuevo o borrador) y monta el wizard. */
export function AltaContrato({ solicitudId, propiedadId, contratoId, recienGuardado = false, avisoEnvio = null }: AltaContratoProps) {
  const router = useRouter()
  const cargar = useCallback(() => (contratoId ? getBorrador(contratoId) : iniciarUnaVez(solicitudId ?? '')), [contratoId, solicitudId])
  const carga = useServiceCall(cargar)
  // Recién creado: la URL pasa a la del borrador, así recargar no intenta crear otro.
  const creadoId = !contratoId && carga.status === 'listo' ? carga.data.id : null
  useEffect(() => {
    if (creadoId) router.replace(editarContratoHref(creadoId))
  }, [creadoId, router])
  const titulo = contratoId ? 'Continuar contrato' : 'Nuevo contrato'
  const miga = useMemo(() => [...MIGA_BASE, { label: titulo }], [titulo])

  if (carga.status === 'cargando' || creadoId) {
    return (
      <div className={styles.page} data-testid="contrato-cargando">
        <PageHeader title={titulo} breadcrumb={miga} />
        <Skeleton active paragraph={{ rows: 6 }} />
      </div>
    )
  }

  if (carga.status === 'error') {
    // 409 (la solicitud ya originó un contrato, no está aceptada o la
    // propiedad ya tiene uno) y 404: el motivo y la salida a las listas.
    // TODO(backend): con `id_contrato` en el 409 `SOLICITUD_CON_CONTRATO`, ir directo al contrato (#27).
    const contratosHref = carga.apiCode === 'SOLICITUD_CON_CONTRATO' && propiedadId ? contratosDePropiedadHref(propiedadId) : null
    return (
      <div className={styles.page}>
        <PageHeader title={titulo} breadcrumb={miga} />
        <div className={styles.bloqueado} data-testid="contrato-no-disponible">
          <EmptyState
            title={carga.code === 'conflict' ? 'No se puede iniciar este contrato' : 'No pudimos abrir el contrato'}
            description={carga.message}
            action={
              <span className={styles.acciones}>
                {contratosHref ? (
                  <Button type="primary" onClick={() => router.push(contratosHref)} data-testid="contrato-ir-propiedad">
                    Ir a los contratos de la propiedad
                  </Button>
                ) : (
                  <Button type="primary" onClick={() => router.push(MIS_PROPIEDADES_HREF)} data-testid="contrato-ir-propiedades">
                    Ir a mis propiedades
                  </Button>
                )}
                {carga.code !== 'conflict' && carga.code !== 'not_found' && (
                  <Button onClick={carga.reintentar} data-testid="contrato-reintentar">
                    Reintentar
                  </Button>
                )}
              </span>
            }
          />
        </div>
      </div>
    )
  }

  const contrato = carga.data
  // US-06: "Los contratos vigentes, finalizados o con la firma del locatario no se pueden modificar. Si se intenta, se debe explicar el motivo."
  if (contrato.status !== 'borrador') {
    return <ContratoNoEditable titulo={titulo} miga={miga} descripcion={motivoNoEditable(contrato)} contratoId={contrato.id ?? ''} propiedadId={contrato.propiedad.id} />
  }

  return <EditorContrato key={contrato.id ?? `nuevo-${contrato.solicitudId}`} inicial={contrato} recienGuardado={recienGuardado} avisoEnvio={avisoEnvio} />
}
