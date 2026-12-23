'use client'

/**
 * AltaPropiedad.tsx — `/panel/propiedades/nueva`, US-01 Registrar mis
 * propiedades.
 *
 * Qué hace (Claude Design, "Alta de propiedad" · 01-10): un `WizardLayout`
 * de 5 pasos (tipo y ubicación, características, fotos, condiciones y
 * revisión). Cada paso se valida al tocar "Siguiente": si falta algo, arriba
 * del paso aparece "Faltan N datos para seguir" con un link a cada campo, el
 * paso se marca en rojo en el Steps y el foco salta al primero (· 06).
 * Después: publicando (· 07), error con "Intentar de nuevo" (· 07) o éxito
 * con el próximo paso (· 08).
 *
 * Quién puede publicar: cualquier usuario con sesión (regla del equipo,
 * 27/09/2026). Al publicar la primera propiedad, el back le suma el rol
 * locador a la cuenta. Por eso, después del 201 se releen los roles
 * (`useAuth().refrescarUsuario('locador')`) sin cerrar sesión:
 * - Si ya es locador: queda locador como rol activo (aparecen "Viendo como"
 *   y Mis propiedades) y el éxito ofrece "Ir a mis propiedades" primero.
 * - Si la cuenta sigue sin el rol: el mismo éxito, sin "Ir a mis
 *   propiedades" (le daría la vuelta a /panel).
 * - Si el back responde 403: se avisa con `PUBLICAR_SIN_ROL_MESSAGE` y lo
 *   cargado queda en el formulario.
 * NOTA: desde el 29/09 (`develop` d88deca) el back ya no exige el rol y lo
 * asigna al crear la propiedad (probado en real). Los dos últimos casos
 * quedan como respaldo, por si el rol no se asigna o vuelve el 403.
 *
 * US-01 desde el 22/12 (verificación de propiedades):
 * - Hace falta la identidad acreditada (US-45). Antes de mostrar el formulario se mira
 *   `identidad.estado` de `GET /usuarios/me`: si no es `aprobada`, en lugar del formulario va el motivo
 *   con "Ir a Mi perfil". Si el estado cambió mientras se completaba, el back responde 403
 *   `IDENTIDAD_NO_VERIFICADA` al subir la titularidad o al registrar: se muestra igual.
 * - El paso "Fotos" suma la documentación de titularidad (1 a 5 archivos, privada).
 * - La propiedad queda en revisión, no publicada: el éxito lo dice y explica qué pasa cuando un
 *   administrador la apruebe (US-48).
 *
 * NOTA: no hay borradores. RentAR no tiene estado "Borrador" y el alta
 * tampoco guarda lo cargado en el navegador: los datos viven mientras la
 * pantalla está abierta (moverse entre pasos no pierde nada).
 *
 * De dónde saca los datos: `propiedades.service#registrarPropiedad` y, para la identidad,
 * `perfil.service#getMiPerfil`.
 * Quién lo usa: `app/(app)/panel/propiedades/nueva/page.tsx`.
 */
import { useEffect, useState } from 'react'
import { Alert, Button, Form, Result, Skeleton } from 'antd'
import { useRouter } from 'next/navigation'
import type { EstadoIdentidad } from '@rentar/shared-types'
import { PageHeader, StatusTag, WizardLayout } from '@rentar/ui'
import { useAuth } from '@/lib/auth/AuthProvider'
import { neighborhoods } from '@/lib/catalogs/neighborhoods'
import { altaValuesToPropiedadNueva, erroresDeFormulario, esErrorDeValidacion, type ErrorDeCampo } from '@/lib/alta/valores'
import { ALTA_VALORES_INICIALES, CAMPOS_POR_PASO, type AltaValues } from '@/lib/validation/propiedad.rules'
import { tituloDePropiedadNueva } from '@/services/adapters/propiedad.adapter'
import { registrarPropiedad, type PropiedadRegistrada } from '@/services/propiedades.service'
import { getMiPerfil } from '@/services/perfil.service'
import { CODIGO_IDENTIDAD_NO_VERIFICADA, mensajeIdentidadRequerida } from '@/services/adapters/verificacion.adapter'
import { ServiceError } from '@/services/shared/errors'
import { PasoCaracteristicas, PasoCondiciones, PasoFotos, PasoRevision, PasoUbicacion } from './PasosAlta'
import styles from './Alta.module.css'

/** Los 5 pasos del diseño. */
const PASOS = [
  { key: 'ubicacion', title: 'Tipo y ubicación' },
  { key: 'caracteristicas', title: 'Características' },
  { key: 'fotos', title: 'Fotos' },
  { key: 'condiciones', title: 'Condiciones' },
  { key: 'revision', title: 'Revisión' },
] as const

/**
 * Miga del encabezado. "Propiedades" solo para el locador: un locatario
 * todavía no tiene Mis propiedades (la gana al publicar la primera).
 */
const MIGA_LOCADOR = [
  { label: 'Mi panel', href: '/panel' },
  { label: 'Propiedades', href: '/panel/propiedades' },
  { label: 'Nueva' },
]
const MIGA_LOCATARIO = [{ label: 'Mi panel', href: '/panel' }, { label: 'Publicar propiedad' }]

/** En qué etapa está el alta. */
type Fase = 'formulario' | 'publicando' | 'error' | 'exito'

/** Dónde se acredita la identidad (bloque "Identidad" de Mi perfil). */
const HREF_ACREDITAR_IDENTIDAD = '/panel/perfil#identidad'

/**
 * La identidad antes de mostrar el formulario (US-01 + US-45):
 * - `revisando`: se está pidiendo el perfil.
 * - `ok`: acreditada, o no se pudo saber (sin red): se muestra el formulario y, si falta, lo dice el back.
 * - `falta`: no acreditada; `mensaje` dice qué falta, con el mismo texto que el back.
 */
type Identidad = { tipo: 'revisando' } | { tipo: 'ok' } | { tipo: 'falta'; estado: EstadoIdentidad | null; mensaje: string }

// ─── Pantalla ───────────────────────────────────────────────────────────

/** Alta de una propiedad del locador en sesión. */
export function AltaPropiedad() {
  const router = useRouter()
  const { activeRole, refrescarUsuario, logout } = useAuth()
  const [form] = Form.useForm<AltaValues>()
  // NOTA: mientras se revisa la identidad el formulario no está montado y `useWatch` devuelve `{}`:
  // se completa con los valores iniciales para que la revisión nunca reciba campos sin definir.
  const valores: AltaValues = { ...ALTA_VALORES_INICIALES, ...((Form.useWatch([], form) as Partial<AltaValues> | undefined) ?? {}) }

  // ─── Estado local ───────────────────────────────────────────────────
  const [paso, setPaso] = useState(0)
  const [pasosConError, setPasosConError] = useState<Set<number>>(new Set())
  const [errores, setErrores] = useState<ErrorDeCampo[]>([])
  const [fase, setFase] = useState<Fase>('formulario')
  const [errorPublicacion, setErrorPublicacion] = useState<ServiceError | null>(null)
  const [registrada, setRegistrada] = useState<(PropiedadRegistrada & { resumen: string }) | null>(null)
  // Si la cuenta ya tiene el rol locador después de publicar (ver el encabezado).
  const [esLocador, setEsLocador] = useState(false)
  const [identidad, setIdentidad] = useState<Identidad>({ tipo: 'revisando' })

  // ─── Identidad (US-01: "se debe tener la identidad acreditada") ─────
  useEffect(() => {
    let cancelado = false
    getMiPerfil()
      .then((perfil) => {
        if (cancelado) return
        const estado = perfil.identidad?.estado ?? null
        // `null` es la cuenta del administrador, que no llega a esta pantalla (el layout lo saca).
        if (estado === null || estado === 'aprobada') setIdentidad({ tipo: 'ok' })
        else setIdentidad({ tipo: 'falta', estado, mensaje: mensajeIdentidadRequerida(estado, 'publicar una propiedad') })
      })
      .catch(() => {
        // Sin el perfil no se frena: si falta la identidad, el back responde 403 al enviar.
        if (!cancelado) setIdentidad({ tipo: 'ok' })
      })
    return () => {
      cancelado = true
    }
  }, [])

  // ─── Navegación entre pasos ─────────────────────────────────────────

  /** Muestra el resumen de errores de un paso y lleva el foco al primer campo. */
  function mostrarErrores(pasoConError: number, lista: ErrorDeCampo[]): void {
    setPaso(pasoConError)
    setErrores(lista)
    setPasosConError((actual) => new Set(actual).add(pasoConError))
    const primero = lista[0]
    // Después del render (el paso puede haber cambiado de visible).
    if (primero) setTimeout(() => form.scrollToField(primero.name, { focus: true, block: 'center' }), 0)
  }

  /** Limpia el error de un paso que ya se completó bien. */
  function marcarPasoOk(pasoOk: number): void {
    setErrores([])
    setPasosConError((actual) => {
      const siguiente = new Set(actual)
      siguiente.delete(pasoOk)
      return siguiente
    })
  }

  async function irAPaso(destino: number): Promise<void> {
    if (destino < 0 || destino >= PASOS.length || fase === 'publicando') return
    // Hacia atrás no se valida: nunca se pierde lo cargado.
    if (destino < paso) {
      setErrores([])
      setPaso(destino)
      return
    }
    try {
      await form.validateFields(CAMPOS_POR_PASO[paso])
      marcarPasoOk(paso)
      setPaso(destino)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (error) {
      if (esErrorDeValidacion(error)) mostrarErrores(paso, erroresDeFormulario(error.errorFields))
    }
  }

  // ─── Publicar ───────────────────────────────────────────────────────

  async function publicar(): Promise<void> {
    // Revalida todo: si algo quedó mal en un paso anterior, se vuelve ahí.
    let validos: AltaValues
    try {
      await form.validateFields()
      validos = form.getFieldsValue(true) as AltaValues
    } catch (error) {
      if (!esErrorDeValidacion(error)) return
      const lista = erroresDeFormulario(error.errorFields)
      const pasoConError = CAMPOS_POR_PASO.findIndex((campos) => campos.some((campo) => lista.some((item) => item.name === campo)))
      mostrarErrores(pasoConError >= 0 ? pasoConError : 0, lista.filter((item) => CAMPOS_POR_PASO[pasoConError]?.includes(item.name)))
      return
    }

    const nueva = altaValuesToPropiedadNueva(validos)
    const titularidad = (validos.titularidad ?? []).map((doc) => doc.file)
    setFase('publicando')
    setErrorPublicacion(null)
    try {
      const resultado = await registrarPropiedad(nueva, titularidad)
      const barrio = neighborhoods.find((item) => item.slug === nueva.neighborhoodSlug)?.name ?? ''
      setEsLocador(await rolLocadorDespuesDePublicar())
      setRegistrada({ ...resultado, resumen: `${tituloDePropiedadNueva(nueva)} en ${barrio}` })
      setFase('exito')
      window.scrollTo({ top: 0 })
    } catch (error) {
      if (error instanceof ServiceError && error.apiCode === CODIGO_IDENTIDAD_NO_VERIFICADA) {
        // La identidad cambió mientras se completaba el alta: el aviso reemplaza al formulario.
        setIdentidad({ tipo: 'falta', estado: null, mensaje: error.message })
        setFase('formulario')
        return
      }
      setErrorPublicacion(error instanceof ServiceError ? error : new ServiceError('server', 'Ocurrió un error inesperado.'))
      setFase('error')
    }
  }

  /**
   * Relee los roles después del 201 y devuelve si la cuenta ya es locadora.
   * NOTA: la propiedad ya se creó; si releer falla (sin red, back caído), no
   * es un error del alta: se muestra el éxito con lo que se sabía antes.
   */
  async function rolLocadorDespuesDePublicar(): Promise<boolean> {
    try {
      const usuario = await refrescarUsuario('locador')
      return usuario?.roles.includes('locador') ?? false
    } catch {
      return activeRole === 'locador'
    }
  }

  /**
   * 401 al publicar (US-01: "se debe haber iniciado sesión"): vuelve a pedir el
   * login y retoma en el alta (`/login?next=/panel/propiedades/nueva`).
   * NOTA: primero se cierra la sesión que quedó en memoria (`logout({ quedarse:
   * true })`): si no, `/login` todavía ve al usuario y lo devuelve al alta sin
   * pedirle nada (mismo arreglo que el modal "Solicitar alquiler", US-35).
   */
  function ingresarDeNuevo(): void {
    logout({ quedarse: true })
    router.push(`/login?next=${encodeURIComponent('/panel/propiedades/nueva')}`)
  }

  function publicarOtra(): void {
    form.resetFields()
    setPaso(0)
    setPasosConError(new Set())
    setErrores([])
    setRegistrada(null)
    setFase('formulario')
  }

  // ─── Éxito (· 08) ───────────────────────────────────────────────────
  // US-01 (desde el 22/12): la propiedad queda en revisión hasta que un administrador apruebe la
  // documentación (US-48). No se ofrece "Ver la publicación": todavía no aparece en la búsqueda.
  if (fase === 'exito' && registrada) {
    const sePublicaSola = registrada.alAprobar === 'publicada'
    return (
      <div className={styles.page}>
        <Result
          className={styles.result}
          icon={
            <span className={styles.resultIcon} aria-hidden="true">
              ✓
            </span>
          }
          title="Tu propiedad quedó en revisión"
          subTitle={`Registramos ${registrada.resumen}. Un administrador va a revisar la documentación antes de publicarla.`}
          extra={
            <div className={styles.resultBody}>
              <StatusTag domain="verificacion" status="pendiente" data-testid="alta-exito-estado" />
              <div className={styles.resultActions}>
                {/* Con el rol locador, "Ir a mis propiedades" va primero. Sin el rol
                    (respaldo: el back lo asigna al registrar), no se ofrece: Mis
                    propiedades es solo para locadores. */}
                {esLocador ? (
                  <Button type="primary" size="large" onClick={() => router.push('/panel/propiedades')} data-testid="alta-exito-mis-propiedades">
                    Ir a mis propiedades
                  </Button>
                ) : (
                  <Button type="primary" size="large" onClick={() => router.push('/panel')} data-testid="alta-exito-panel">
                    Ir a mi panel
                  </Button>
                )}
                <Button size="large" onClick={publicarOtra} data-testid="alta-exito-otra">
                  Publicar otra
                </Button>
              </div>
              <div className={styles.nextBox}>
                <span className={styles.nextTitle}>Lo que sigue</span>
                <span className={styles.nextText} data-testid="alta-exito-sigue">
                  {sePublicaSola
                    ? 'Cuando la aprueben, se publica sola y aparece en la búsqueda. Si la rechazan, vas a ver el motivo en Mis propiedades y la vas a poder corregir.'
                    : 'Cuando la aprueben, queda pausada, como la cargaste: la publicás desde Mis propiedades. Si la rechazan, vas a ver el motivo ahí y la vas a poder corregir.'}
                </span>
              </div>
            </div>
          }
          data-testid="alta-exito"
        />
      </div>
    )
  }

  // ─── Identidad no acreditada ────────────────────────────────────────
  const encabezado = (
    <div className={styles.pageHeader}>
      <PageHeader title="Publicar una propiedad" subtitle={`Paso ${paso + 1} de ${PASOS.length} · ${PASOS[paso].title}.`} breadcrumb={activeRole === 'locador' ? MIGA_LOCADOR : MIGA_LOCATARIO} />
    </div>
  )

  if (identidad.tipo === 'revisando') {
    return (
      <div className={styles.page} data-testid="alta-revisando-identidad">
        {encabezado}
        <Skeleton active paragraph={{ rows: 6 }} />
      </div>
    )
  }

  if (identidad.tipo === 'falta') {
    // US-01: "Antes de abrir el formulario": el motivo con un enlace a Mi perfil (como en US-35). Con la
    // identidad en revisión el enlace es opcional: no hay nada que hacer hasta que resuelva el admin.
    return (
      <div className={styles.page}>
        <div className={styles.pageHeader}>
          <PageHeader title="Publicar una propiedad" breadcrumb={activeRole === 'locador' ? MIGA_LOCADOR : MIGA_LOCATARIO} />
        </div>
        <Alert
          type="warning"
          showIcon
          title={identidad.estado === 'pendiente' ? 'Tu identidad está en revisión' : 'Primero acreditá tu identidad'}
          description={identidad.mensaje}
          action={
            identidad.estado === 'pendiente' ? undefined : (
              <Button type="primary" href={HREF_ACREDITAR_IDENTIDAD} data-testid="alta-ir-identidad">
                Ir a Mi perfil
              </Button>
            )
          }
          data-testid="alta-identidad-requerida"
        />
      </div>
    )
  }

  // ─── Contenido de los pasos ─────────────────────────────────────────
  const publicando = fase === 'publicando'

  const formulario = (
    <Form<AltaValues>
      form={form}
      layout="vertical"
      requiredMark={false}
      initialValues={ALTA_VALORES_INICIALES}
      onValuesChange={(cambios: Partial<AltaValues>) => {
        // Monoambiente: 1 ambiente y sin dormitorios aparte (US-01).
        if (cambios.type === 'monoambiente') form.setFieldsValue({ rooms: 1, bedrooms: 0 })
        else if (cambios.type && form.getFieldValue('rooms') === 1) form.setFieldsValue({ rooms: 2, bedrooms: 1 })
        // Un dato corregido sale del resumen de errores (el resto se revalida con "Siguiente").
        setErrores((actual) => actual.filter((error) => !(error.name in cambios)))
      }}
      disabled={publicando}
      className={styles.form}
      data-testid="alta-form"
    >
      {errores.length > 0 && (
        <div className={styles.errorSummary} role="alert" data-testid="alta-errores">
          <span className={styles.errorSummaryIcon} aria-hidden="true">
            !
          </span>
          <div className={styles.errorSummaryBody}>
            <span className={styles.errorSummaryTitle}>
              {errores.length === 1 ? 'Falta 1 dato para seguir' : `Faltan ${errores.length} datos para seguir`}
            </span>
            <ul className={styles.errorSummaryList}>
              {errores.map((error) => (
                <li key={error.name}>
                  <button type="button" className={styles.errorSummaryLink} onClick={() => form.scrollToField(error.name, { focus: true, block: 'center' })}>
                    {error.label}
                  </button>{' '}
                  — {error.message}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
      {/* Los 5 pasos quedan montados; se ve solo el actual. */}
      <div hidden={paso !== 0}>
        <PasoUbicacion />
      </div>
      <div hidden={paso !== 1}>
        <PasoCaracteristicas />
      </div>
      <div hidden={paso !== 2}>
        <PasoFotos titularidad="obligatoria" />
      </div>
      <div hidden={paso !== 3}>
        <PasoCondiciones />
      </div>
      <div hidden={paso !== 4}>
        {publicando && (
          <div className={styles.publishing} role="status" data-testid="alta-publicando">
            <span className={styles.spinner} aria-hidden="true" />
            Enviando tu propiedad a revisión… no cierres esta pantalla.
          </div>
        )}
        {fase === 'error' && errorPublicacion && (
          <div className={styles.publishError} role="alert" data-testid="alta-error-publicar">
            <span className={styles.publishErrorTitle}>No pudimos enviarla</span>
            <span className={styles.publishErrorText}>
              {errorPublicacion.message}{' '}
              {errorPublicacion.code !== 'unauthorized'
                ? 'Tus datos siguen acá: no perdiste nada.'
                : // Los datos del alta viven solo en memoria: al ir al login se pierden, y se avisa antes.
                  form.isFieldsTouched()
                  ? 'Al ingresar de nuevo, los datos que cargaste se pierden y el alta vuelve a empezar.'
                  : ''}
            </span>
            <div className={styles.publishErrorActions}>
              {errorPublicacion.code === 'unauthorized' ? (
                <Button type="primary" onClick={ingresarDeNuevo} data-testid="alta-error-login">
                  Iniciar sesión
                </Button>
              ) : (
                <Button type="primary" onClick={() => void publicar()} data-testid="alta-reintentar">
                  Intentar de nuevo
                </Button>
              )}
            </div>
          </div>
        )}
        <PasoRevision valores={valores} onEditar={(destino) => void irAPaso(destino)} />
      </div>
    </Form>
  )

  // ─── Render ─────────────────────────────────────────────────────────
  return (
    <div className={styles.page}>
      {encabezado}

      <div className={styles.wizardCard}>
        <WizardLayout
          steps={PASOS.map((item, index) => ({
            key: item.key,
            title: item.title,
            // El mismo formulario en todos los pasos: así no se desmonta al cambiar.
            content: index === paso ? formulario : null,
            status: pasosConError.has(index) ? 'error' : undefined,
          }))}
          currentStep={paso}
          onStepChange={(destino) => void irAPaso(destino)}
          onFinish={() => void publicar()}
          finishLabel="Enviar a revisión"
          navigableSteps
          loading={publicando}
          data-testid="alta-wizard"
        />
      </div>
    </div>
  )
}
