'use client'

/**
 * TitularidadField.tsx — la documentación de titularidad del alta (US-01 Registrar mis propiedades).
 *
 * Qué hace: un solo campo de archivos, sin preguntar qué tipo de documento es (lo evalúa el
 * administrador, US-48). De 1 a 5 archivos, PDF, JPG o PNG, de hasta 5 MB cada uno: cada archivo se
 * valida al elegirlo (tipo, peso y contenido real) y lo que no cumple se rechaza diciendo por qué. La
 * cantidad la valida el paso, al tocar "Siguiente" (`reglasTitularidad`).
 * Aclara que la documentación es privada: solo la ve el administrador, no aparece en la publicación.
 * NOTA: no sube nada. Los archivos viven en el formulario y los sube el service al enviar el alta
 * (indicaciones del back: así no quedan documentos sin usar en Storage).
 * Quién lo usa: `PasosAlta.tsx#PasoFotos`, dentro de un `Form.Item name="titularidad"`.
 */
import { useState } from 'react'
import { DeleteOutlined, FileImageOutlined, FilePdfOutlined, LockOutlined } from '@ant-design/icons'
import { Alert, Button, Upload } from 'antd'
import {
  errorDeDocumentoTitularidad,
  esDocumentoTitularidadReal,
  FORMATOS_SELECTOR_TITULARIDAD,
  formatoTitularidad,
  MENSAJES_TITULARIDAD,
  TITULARIDAD_MAXIMO,
  type DocumentoTitularidadElegido,
} from '@/lib/validation/titularidad.rules'
import styles from './TitularidadField.module.css'

/** Props de {@link TitularidadField} (las maneja el `Form.Item`). */
interface TitularidadFieldProps {
  value?: DocumentoTitularidadElegido[]
  onChange?: (value: DocumentoTitularidadElegido[]) => void
  /** Prefijo de los `data-testid` (por defecto `alta-titularidad`). */
  testIdPrefix?: string
}

/** "812 KB" o "1,2 MB". */
function peso(bytes: number): string {
  return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toLocaleString('es-AR', { maximumFractionDigits: 1 })} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`
}

/** `true` si los dos son el mismo archivo (mismo nombre, peso y fecha). */
function mismoArchivo(a: File, b: File): boolean {
  return a.name === b.name && a.size === b.size && a.lastModified === b.lastModified
}

/** Carga de la documentación de titularidad. */
export function TitularidadField({ value = [], onChange, testIdPrefix = 'alta-titularidad' }: TitularidadFieldProps) {
  const [rechazos, setRechazos] = useState<string[]>([])

  // ─── Handlers ───────────────────────────────────────────────────────

  /**
   * Valida los archivos elegidos de una vez (el selector y el arrastre entregan varios) y suma los que
   * cumplen, hasta 5 en total.
   */
  async function agregar(archivos: File[]): Promise<void> {
    const nuevos: DocumentoTitularidadElegido[] = []
    const motivos: string[] = []
    for (const file of archivos) {
      const error = errorDeDocumentoTitularidad(file) ?? ((await esDocumentoTitularidadReal(file)) ? null : MENSAJES_TITULARIDAD.noEsValido)
      if (error) {
        motivos.push(`${file.name}: ${error}`)
        continue
      }
      if ([...value, ...nuevos].some((doc) => mismoArchivo(doc.file, file))) {
        motivos.push(`${file.name}: ${MENSAJES_TITULARIDAD.repetido}`)
        continue
      }
      if (value.length + nuevos.length >= TITULARIDAD_MAXIMO) {
        motivos.push(`${file.name}: ${MENSAJES_TITULARIDAD.maximo}`)
        continue
      }
      nuevos.push({ uid: `${Date.now()}-${nuevos.length}-${file.name}`, file })
    }
    setRechazos(motivos)
    if (nuevos.length > 0) onChange?.([...value, ...nuevos])
  }

  function quitar(uid: string): void {
    setRechazos([])
    onChange?.(value.filter((doc) => doc.uid !== uid))
  }

  // ─── Render ─────────────────────────────────────────────────────────

  const completo = value.length >= TITULARIDAD_MAXIMO

  return (
    <div className={styles.campo} data-testid={testIdPrefix}>
      <p className={styles.privada}>
        <LockOutlined aria-hidden /> Es privada: solo la ve un administrador de RentAR para revisar que la propiedad es tuya. No aparece en la
        publicación.
      </p>
      <Upload.Dragger
        accept={FORMATOS_SELECTOR_TITULARIDAD}
        multiple
        showUploadList={false}
        disabled={completo}
        // NOTA: antd llama a `beforeUpload` una vez por archivo, con todos los de la misma elección en
        // `fileList`: se procesan juntos con el último, para controlar el tope de 5 de una sola vez.
        beforeUpload={(file, fileList) => {
          if (file === fileList[fileList.length - 1]) void agregar(fileList)
          return false
        }}
        data-testid={`${testIdPrefix}-elegir`}
      >
        <p className={styles.dropTitulo}>{completo ? `Ya adjuntaste ${TITULARIDAD_MAXIMO} documentos` : 'Arrastrá los documentos acá o hacé clic para elegirlos'}</p>
        <p className={styles.dropHint}>Escritura, boleto de compraventa u otro documento. PDF, JPG o PNG, hasta 5 MB cada uno. Hasta {TITULARIDAD_MAXIMO}.</p>
      </Upload.Dragger>

      {rechazos.length > 0 && (
        <Alert
          type="warning"
          showIcon
          title={rechazos.length === 1 ? 'No pudimos agregar un archivo' : `No pudimos agregar ${rechazos.length} archivos`}
          description={
            <ul className={styles.rechazos}>
              {rechazos.map((motivo) => (
                <li key={motivo}>{motivo}</li>
              ))}
            </ul>
          }
          data-testid={`${testIdPrefix}-rechazos`}
        />
      )}

      {value.length > 0 && (
        <ul className={styles.lista} data-testid={`${testIdPrefix}-lista`}>
          {value.map((doc) => (
            <li key={doc.uid} className={styles.documento} data-testid={`${testIdPrefix}-documento`}>
              <span className={styles.icono} aria-hidden>
                {formatoTitularidad(doc.file) === 'pdf' ? <FilePdfOutlined /> : <FileImageOutlined />}
              </span>
              <span className={styles.nombre}>{doc.file.name}</span>
              <span className={styles.peso}>{peso(doc.file.size)}</span>
              <Button
                type="text"
                size="small"
                icon={<DeleteOutlined />}
                onClick={() => quitar(doc.uid)}
                aria-label={`Quitar ${doc.file.name}`}
                data-testid={`${testIdPrefix}-quitar`}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
