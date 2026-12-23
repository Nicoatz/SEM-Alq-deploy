'use client'

/**
 * FormularioDni.tsx — las dos fotos del DNI (frente y dorso) y el botón para enviarlas a revisión.
 *
 * Qué es: el formulario de US-45 Acreditar identidad, el mismo en los dos lugares donde se ofrece:
 * - Mi perfil (`perfil/IdentidadBloque.tsx`), con el estado de la identidad alrededor.
 * - El final del registro (`auth/RegistroForm.tsx`, US-19), con "Omitir".
 * Reglas (US-45):
 * - Dos fotos, JPG o PNG, de hasta 5 MB cada una; se valida también el contenido (un archivo que no es
 *   una imagen con la extensión cambiada se rechaza). La API las vuelve a controlar.
 * - Se suben recién al tocar "Enviar", no al elegirlas: así no quedan fotos de DNI sin usar en Storage
 *   (indicaciones del back, 13/12/2026).
 * De dónde saca los datos: envía con `verificaciones.service#enviarIdentidad`.
 * Quién lo usa: `IdentidadBloque.tsx` y `RegistroForm.tsx`.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { CameraOutlined } from '@ant-design/icons'
import { Alert, Button, Upload } from 'antd'
import type { IdentidadUsuario } from '@rentar/shared-types'
import { errorDeFotoDni, esImagenJpgOPngReal, FORMATOS_SELECTOR_DNI, MENSAJES_IDENTIDAD } from '@/lib/validation/identidad.rules'
import { enviarIdentidad } from '@/services/verificaciones.service'
import { ServiceError } from '@/services/shared/errors'
import styles from './FormularioDni.module.css'

/** Códigos con los que la identidad cambió desde otra pestaña: hay que volver a pedir el estado. */
const CODIGOS_ESTADO_CAMBIADO = new Set(['IDENTIDAD_EN_REVISION', 'IDENTIDAD_YA_ACREDITADA'])

/** Props de {@link FormularioDni}. */
interface FormularioDniProps {
  /** Prefijo de los `data-testid` (`perfil-identidad`, `registro-identidad`). */
  testIdPrefix: string
  /** Texto del botón principal ("Enviar a revisión", "Volver a enviar"). */
  textoEnviar: string
  /** No se puede elegir ni enviar (por ejemplo, faltan datos personales). */
  bloqueado?: boolean
  /** Se enviaron las fotos: la identidad nueva ("En revisión"). */
  onEnviado: (identidad: IdentidadUsuario) => void
  /**
   * La API respondió 409 `IDENTIDAD_EN_REVISION` o `IDENTIDAD_YA_ACREDITADA`: la identidad cambió desde
   * otra pestaña y quien lo usa tiene que volver a pedir el estado. Recibe el mensaje para mostrarlo
   * afuera: con el estado nuevo el formulario suele dejar de mostrarse.
   */
  onEstadoCambiado?: (mensaje: string) => void
  /** Hay fotos elegidas sin enviar (aviso al salir, como los otros bloques del perfil). */
  onCambiosSinGuardar?: (hayCambios: boolean) => void
  /** Botones que van al lado de "Enviar" (por ejemplo, "Omitir" en el registro). */
  accionesExtra?: ReactNode
}

/** Lado del DNI. */
type Lado = 'frente' | 'dorso'

const ETIQUETA_LADO: Record<Lado, string> = { frente: 'Frente del DNI', dorso: 'Dorso del DNI' }

/** Una foto elegida, con su vista previa (`URL.createObjectURL`). */
interface FotoElegida {
  file: File
  vistaPrevia: string
}

/** Libera la vista previa de una foto (ver la NOTA en {@link FormularioDni}). */
function liberar(foto: FotoElegida | null): void {
  if (foto) URL.revokeObjectURL(foto.vistaPrevia)
}

// ─── Selector de una foto ───────────────────────────────────────────────

/** Props de {@link SelectorFoto}. */
interface SelectorFotoProps {
  testId: string
  lado: Lado
  foto: FotoElegida | null
  error: string | null
  deshabilitado: boolean
  onElegir: (file: File) => void
  onQuitar: () => void
}

/**
 * Una de las dos fotos: el botón para elegirla y, ya elegida, la vista previa con "Cambiar" y "Quitar".
 * NOTA: se usa `Upload` de antd y no `FileDropzone` de `@rentar/ui`, que es para varios archivos.
 * `beforeUpload` devuelve `false`: no sube nada, solo entrega el archivo (sube el service al enviar).
 */
function SelectorFoto({ testId, lado, foto, error, deshabilitado, onElegir, onQuitar }: SelectorFotoProps) {
  return (
    <div className={styles.slot} data-testid={testId}>
      <span className={styles.slotLabel}>{ETIQUETA_LADO[lado]}</span>
      {foto ? (
        // eslint-disable-next-line @next/next/no-img-element -- vista previa local (`blob:`): next/image no la puede optimizar.
        <img src={foto.vistaPrevia} alt={`Vista previa del ${ETIQUETA_LADO[lado].toLowerCase()}`} className={styles.preview} data-testid={`${testId}-preview`} />
      ) : (
        <div className={styles.placeholder} aria-hidden>
          <CameraOutlined />
        </div>
      )}
      <div className={styles.slotActions}>
        <Upload
          accept={FORMATOS_SELECTOR_DNI}
          showUploadList={false}
          maxCount={1}
          disabled={deshabilitado}
          beforeUpload={(file) => {
            onElegir(file)
            return false
          }}
        >
          <Button size="small" disabled={deshabilitado} data-testid={`${testId}-elegir`}>
            {foto ? 'Cambiar' : 'Elegir foto'}
          </Button>
        </Upload>
        {foto && (
          <Button size="small" type="link" onClick={onQuitar} disabled={deshabilitado} data-testid={`${testId}-quitar`}>
            Quitar
          </Button>
        )}
      </div>
      {foto && <span className={styles.fileName}>{foto.file.name}</span>}
      {error && (
        <span className={styles.slotError} role="alert" data-testid={`${testId}-error`}>
          {error}
        </span>
      )}
    </div>
  )
}

// ─── Formulario ─────────────────────────────────────────────────────────

/** Carga y envío de las dos fotos del DNI. */
export function FormularioDni({ testIdPrefix, textoEnviar, bloqueado = false, onEnviado, onEstadoCambiado, onCambiosSinGuardar, accionesExtra }: FormularioDniProps) {
  // ─── Estado local ───────────────────────────────────────────────────
  const [fotos, setFotos] = useState<Record<Lado, FotoElegida | null>>({ frente: null, dorso: null })
  const [erroresFoto, setErroresFoto] = useState<Record<Lado, string | null>>({ frente: null, dorso: null })
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const hayFotos = fotos.frente !== null || fotos.dorso !== null

  useEffect(() => {
    onCambiosSinGuardar?.(hayFotos)
  }, [hayFotos, onCambiosSinGuardar])
  useEffect(() => () => onCambiosSinGuardar?.(false), [onCambiosSinGuardar])

  // NOTA: cada vista previa es una URL de objeto que ocupa memoria hasta liberarla. Se libera al
  // reemplazar o quitar la foto, al enviar y al salir de la pantalla (con el ref, que tiene las vigentes).
  const fotosActuales = useRef(fotos)
  useEffect(() => {
    fotosActuales.current = fotos
  }, [fotos])
  useEffect(
    () => () => {
      liberar(fotosActuales.current.frente)
      liberar(fotosActuales.current.dorso)
    },
    [],
  )

  // ─── Handlers ───────────────────────────────────────────────────────

  /** Valida la foto apenas se elige (tipo, peso y contenido real) y, si está bien, la guarda. */
  async function elegir(lado: Lado, file: File): Promise<void> {
    setError(null)
    const errorFoto = errorDeFotoDni(file) ?? ((await esImagenJpgOPngReal(file)) ? null : MENSAJES_IDENTIDAD.noEsImagen)
    setErroresFoto((actual) => ({ ...actual, [lado]: errorFoto }))
    if (errorFoto) return
    liberar(fotosActuales.current[lado])
    setFotos((actual) => ({ ...actual, [lado]: { file, vistaPrevia: URL.createObjectURL(file) } }))
  }

  function quitar(lado: Lado): void {
    liberar(fotos[lado])
    setFotos((actual) => ({ ...actual, [lado]: null }))
    setErroresFoto((actual) => ({ ...actual, [lado]: null }))
  }

  /** Vacía el formulario (después de enviar o si la identidad ya no admite fotos). */
  function vaciar(): void {
    liberar(fotos.frente)
    liberar(fotos.dorso)
    setFotos({ frente: null, dorso: null })
  }

  async function enviar(): Promise<void> {
    setEnviando(true)
    setError(null)
    try {
      const nueva = await enviarIdentidad(fotos.frente?.file ?? null, fotos.dorso?.file ?? null)
      vaciar()
      onEnviado(nueva)
    } catch (excepcion) {
      setError(excepcion instanceof ServiceError ? excepcion.message : 'No pudimos enviar las fotos. Probá de nuevo en unos minutos.')
      // US-45 (indicaciones del back): el estado cambió desde otra pestaña → se vuelve a pedir.
      if (excepcion instanceof ServiceError && excepcion.apiCode && CODIGOS_ESTADO_CAMBIADO.has(excepcion.apiCode)) {
        vaciar()
        onEstadoCambiado?.(excepcion.message)
      }
    } finally {
      setEnviando(false)
    }
  }

  // ─── Render ─────────────────────────────────────────────────────────
  return (
    <div className={styles.formulario}>
      <div className={styles.slots}>
        {(['frente', 'dorso'] as const).map((lado) => (
          <SelectorFoto
            key={lado}
            testId={`${testIdPrefix}-${lado}`}
            lado={lado}
            foto={fotos[lado]}
            error={erroresFoto[lado]}
            deshabilitado={enviando || bloqueado}
            onElegir={(file) => void elegir(lado, file)}
            onQuitar={() => quitar(lado)}
          />
        ))}
      </div>
      <p className={styles.hint}>JPG o PNG, de hasta 5 MB cada una. Las fotos solo las ven los administradores de RentAR.</p>

      {error && <Alert type="error" showIcon title={error} data-testid={`${testIdPrefix}-error`} />}

      <div className={styles.actions}>
        {accionesExtra}
        <Button
          type="primary"
          onClick={() => void enviar()}
          loading={enviando}
          disabled={enviando || bloqueado || !fotos.frente || !fotos.dorso}
          data-testid={`${testIdPrefix}-enviar`}
        >
          {textoEnviar}
        </Button>
      </div>
    </div>
  )
}
