/**
 * titularidad.rules.ts — reglas de la documentación de titularidad de una propiedad (US-01 Registrar
 * mis propiedades; la reusa US-03 al cambiar la dirección).
 *
 * Qué es: lo que se valida en el navegador antes de subir los documentos, con los mismos límites que el
 * back (`apps/api/src/services/verificacion-documento.validacion.ts`) y el bucket privado
 * `documentos-verificacion`: de 1 a 5 archivos, PDF, JPG o PNG, hasta 5 MB cada uno. No se pregunta qué
 * tipo de documento es: lo evalúa el administrador (US-48).
 * Quién lo usa: `components/alta/TitularidadField.tsx` (al elegir cada archivo y al pasar de paso) y
 * `services/propiedades.service.ts#registrarPropiedad` (de nuevo al enviar, en las dos ramas).
 */
import type { FormRule } from 'antd'

/** US-01: "de 1 a 5 archivos". */
export const TITULARIDAD_MINIMO = 1
export const TITULARIDAD_MAXIMO = 5
/** US-01: "hasta 5 MB cada uno". */
export const TITULARIDAD_PESO_MAXIMO_BYTES = 5 * 1024 * 1024
/** `accept` del selector: PDF, JPG o PNG. */
export const FORMATOS_SELECTOR_TITULARIDAD = '.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png'

/** Un documento elegido en el formulario (todavía no subido). `uid` identifica la fila de la lista. */
export interface DocumentoTitularidadElegido {
  uid: string
  file: File
}

/** Mensajes de la documentación de titularidad, en español y listos para mostrar. */
export const MENSAJES_TITULARIDAD = {
  requerida: 'Adjuntá al menos un documento que acredite que la propiedad es tuya (escritura, boleto de compraventa, etc.).',
  maximo: `Podés adjuntar hasta ${TITULARIDAD_MAXIMO} documentos.`,
  formato: 'El documento tiene que ser PDF, JPG o PNG.',
  peso: 'El documento no puede superar los 5 MB.',
  vacio: 'El documento está vacío. Elegí otro.',
  noEsValido: 'El archivo no es un PDF, JPG o PNG válido, aunque tenga esa extensión.',
  repetido: 'Ya adjuntaste ese documento.',
} as const

/** Formato que espera el back según el tipo del archivo (`null` si no es PDF, JPG ni PNG). */
export function formatoTitularidad(file: File): 'pdf' | 'jpg' | 'png' | null {
  if (file.type === 'application/pdf' && /\.pdf$/i.test(file.name)) return 'pdf'
  if (file.type === 'image/jpeg' && /\.jpe?g$/i.test(file.name)) return 'jpg'
  if (file.type === 'image/png' && /\.png$/i.test(file.name)) return 'png'
  return null
}

/** Error del tipo, la extensión o el peso de un documento, o `null` si está bien. */
export function errorDeDocumentoTitularidad(file: File): string | null {
  if (!formatoTitularidad(file)) return MENSAJES_TITULARIDAD.formato
  if (file.size === 0) return MENSAJES_TITULARIDAD.vacio
  if (file.size > TITULARIDAD_PESO_MAXIMO_BYTES) return MENSAJES_TITULARIDAD.peso
  return null
}

/** Primeros bytes de un PDF (`%PDF`), un JPG (`FF D8 FF`) y un PNG (`89 50 4E 47 0D 0A 1A 0A`). */
const FIRMAS: Record<'pdf' | 'jpg' | 'png', number[]> = {
  pdf: [0x25, 0x50, 0x44, 0x46],
  jpg: [0xff, 0xd8, 0xff],
  png: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
}

/**
 * `true` si el contenido coincide con su formato (un `.pdf` que no es un PDF falla). El back mira el
 * contenido y no la extensión; acá se avisa antes de subirlo.
 */
export async function esDocumentoTitularidadReal(file: File): Promise<boolean> {
  const formato = formatoTitularidad(file)
  if (!formato) return false
  const firma = FIRMAS[formato]
  const bytes = new Uint8Array(await file.slice(0, firma.length).arrayBuffer())
  return firma.every((byte, indice) => bytes[indice] === byte)
}

/** Error de la lista entera (cantidad), o `null` si está bien. */
export function errorDeListaTitularidad(documentos: readonly DocumentoTitularidadElegido[] | undefined): string | null {
  const cantidad = documentos?.length ?? 0
  if (cantidad < TITULARIDAD_MINIMO) return MENSAJES_TITULARIDAD.requerida
  if (cantidad > TITULARIDAD_MAXIMO) return MENSAJES_TITULARIDAD.maximo
  return null
}

/**
 * Regla del campo al reenviar una propiedad rechazada (US-03): opcional. Sin documentos se mantienen
 * los anteriores; si adjunta, de 1 a 5 (los reemplazan).
 */
export const reglasTitularidadOpcional: FormRule[] = [
  {
    validator: (_rule, value?: DocumentoTitularidadElegido[]) => {
      if (!value || value.length === 0) return Promise.resolve()
      const error = errorDeListaTitularidad(value)
      return error ? Promise.reject(new Error(error)) : Promise.resolve()
    },
  },
]

/** Regla del campo del formulario (US-01: obligatoria, de 1 a 5). Cada archivo se valida al elegirlo. */
export const reglasTitularidad: FormRule[] = [
  {
    validator: (_rule, value?: DocumentoTitularidadElegido[]) => {
      const error = errorDeListaTitularidad(value)
      return error ? Promise.reject(new Error(error)) : Promise.resolve()
    },
  },
]
