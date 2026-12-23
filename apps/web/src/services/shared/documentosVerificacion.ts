/**
 * documentosVerificacion.ts — subida de documentos al bucket privado `documentos-verificacion`.
 *
 * Qué es: el paso que comparten las fotos del DNI (US-45) y la documentación de titularidad (US-01):
 * se pide una URL firmada a la API (`POST /verificaciones/<tipo>/url-subida`) y el navegador sube el
 * archivo directo a Supabase Storage con `uploadToSignedUrl(path, token, archivo)`. El archivo no pasa
 * por `apps/api`; después se manda la ruta en el envío correspondiente.
 * NOTA: el bucket es privado y el usuario no tiene política de borrado: si el envío final falla, el
 * archivo queda en el bucket. TODO(backend): limpiar los documentos subidos que nunca se enviaron.
 * Quién lo usa: `verificaciones.service.ts` (DNI) y `propiedades.service.ts` (titularidad).
 */
import { getSupabaseBrowserClient } from '@/lib/auth/supabase/client'
import { apiRequest } from './apiClient'
import type { UrlSubidaDniResponse } from './backend-dtos'
import { ServiceError } from './errors'

/** Bucket privado de los documentos de verificación (5 MB; PDF, JPG o PNG). */
export const BUCKET_DOCUMENTOS = 'documentos-verificacion'

/** Lo que devuelve una subida: lo que piden los envíos del back. */
export interface DocumentoSubido {
  path: string
  /** Nombre del archivo; el back acepta hasta 255 caracteres (se conserva el final: la extensión). */
  nombre: string
}

/**
 * Pide la URL firmada y sube un archivo al bucket privado.
 * @param rutaUrlSubida `/verificaciones/identidad/url-subida` o `/verificaciones/titularidad/url-subida`.
 * @param formato `pdf`, `jpg` o `png` (lo que pide el cuerpo de `url-subida`).
 * @param mensajeNoSubido texto si Storage rechaza el archivo o no responde.
 * @throws {ServiceError} el error de `url-subida` tal cual (cada service lo traduce) o `server` con
 *   `mensajeNoSubido`.
 */
export async function subirDocumentoVerificacion(rutaUrlSubida: string, formato: 'pdf' | 'jpg' | 'png', archivo: File, mensajeNoSubido: string): Promise<DocumentoSubido> {
  const { path, token } = await apiRequest<UrlSubidaDniResponse>(rutaUrlSubida, { method: 'POST', body: { formato } })
  const { error } = await getSupabaseBrowserClient().storage.from(BUCKET_DOCUMENTOS).uploadToSignedUrl(path, token, archivo, { contentType: archivo.type })
  if (error) throw new ServiceError('server', mensajeNoSubido)
  return { path, nombre: archivo.name.slice(-255) }
}
