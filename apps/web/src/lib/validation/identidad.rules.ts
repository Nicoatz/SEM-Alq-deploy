/**
 * identidad.rules.ts — reglas de las fotos del DNI (US-45 Acreditar identidad).
 *
 * Qué es: lo que se valida en el navegador antes de subir las fotos, con los mismos límites que el
 * back (`apps/api/src/services/verificacion-documento.validacion.ts`) y el bucket privado
 * `documentos-verificacion` (5 MB, JPG o PNG).
 * Quién lo usa: `components/perfil/IdentidadBloque.tsx` (al elegir cada foto) y
 * `services/verificaciones.service.ts` (de nuevo al enviar, en las dos ramas).
 */

/** US-45: "no superar los 5 MB cada una". */
export const PESO_MAXIMO_DNI_BYTES = 5 * 1024 * 1024

/** `accept` del selector de archivos: solo JPG y PNG (US-45). */
export const FORMATOS_SELECTOR_DNI = '.jpg,.jpeg,.png,image/jpeg,image/png'

/** Mensajes de las fotos del DNI, en español y listos para mostrar. */
export const MENSAJES_IDENTIDAD = {
  formato: 'La foto tiene que ser una imagen JPG o PNG.',
  peso: 'La foto no puede superar los 5 MB.',
  vacia: 'La foto está vacía. Elegí otra.',
  noEsImagen: 'El archivo no es una imagen JPG o PNG válida, aunque tenga esa extensión.',
} as const

/**
 * Error del tipo, la extensión o el peso de una foto, o `null` si está bien. Se miran el tipo MIME y la
 * extensión: los dos tienen que ser JPG o PNG.
 */
export function errorDeFotoDni(file: File): string | null {
  const tipoValido = file.type === 'image/jpeg' || file.type === 'image/png'
  if (!tipoValido || !/\.(jpe?g|png)$/i.test(file.name)) return MENSAJES_IDENTIDAD.formato
  if (file.size === 0) return MENSAJES_IDENTIDAD.vacia
  if (file.size > PESO_MAXIMO_DNI_BYTES) return MENSAJES_IDENTIDAD.peso
  return null
}

/** Primeros bytes de un JPG (`FF D8 FF`) y de un PNG (`89 50 4E 47 0D 0A 1A 0A`). */
const FIRMA_JPG = [0xff, 0xd8, 0xff]
const FIRMA_PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

/**
 * `true` si el contenido del archivo es de verdad un JPG o un PNG (US-45: "un archivo que no es una
 * imagen con la extensión cambiada a .jpg" falla). El back hace lo mismo; acá se avisa antes de subirlo.
 */
export async function esImagenJpgOPngReal(file: File): Promise<boolean> {
  const bytes = new Uint8Array(await file.slice(0, FIRMA_PNG.length).arrayBuffer())
  const empiezaCon = (firma: number[]) => firma.every((byte, indice) => bytes[indice] === byte)
  return empiezaCon(FIRMA_JPG) || empiezaCon(FIRMA_PNG)
}
