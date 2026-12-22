/**
 * DTOs de la verificación de identidad (US-45 Acreditar identidad) y de la documentación de titularidad
 * que se adjunta al registrar una propiedad (US-01).
 */

/** Estado de la identidad del usuario (`usuario.estado_verificacion`). */
export type EstadoIdentidadDTO = 'sin_acreditar' | 'pendiente' | 'aprobada' | 'rechazada';

/** Formatos de foto que se aceptan para el DNI. */
export type FormatoFotoDTO = 'jpg' | 'png';

/** Respuesta de `GET` y `POST /verificaciones/identidad`. */
export interface IdentidadDTO {
  estado: EstadoIdentidadDTO;
  /** Solo si el estado es `rechazada`. */
  motivo_rechazo: string | null;
  /** Último envío; `null` si la identidad está sin acreditar. */
  fecha_envio: string | null;
  /** Cuándo la aprobó o la rechazó el administrador; `null` en los otros estados. */
  fecha_resolucion: string | null;
}

/** Una foto ya subida a Storage: la ruta que devolvió `url-subida` y el nombre del archivo. */
export interface FotoDniInput {
  path: string;
  nombre: string;
}

/** Cuerpo de `POST /verificaciones/identidad`. */
export interface EnviarIdentidadRequest {
  frente: FotoDniInput;
  dorso: FotoDniInput;
}

/** Respuesta de `POST /verificaciones/identidad/url-subida`. */
export interface UrlSubidaDocumentoDTO {
  path: string;
  token: string;
  url_firmada: string;
  tamano_maximo_bytes: number;
}

// ─── Titularidad de una propiedad (US-01) ───

/** Formatos que se aceptan para la documentación de titularidad. */
export type FormatoTitularidadDTO = 'pdf' | 'jpg' | 'png';

/**
 * Un documento de titularidad ya subido a Storage: la ruta que devolvió
 * `POST /verificaciones/titularidad/url-subida` y el nombre del archivo.
 */
export interface DocumentoTitularidadInput {
  path: string;
  nombre: string;
}
