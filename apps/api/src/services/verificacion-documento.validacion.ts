/**
 * Validación de los documentos de verificación: las fotos del DNI (US-45 Acreditar identidad) y la
 * documentación de titularidad de una propiedad (US-01 Registrar mis propiedades).
 * Funciones puras: no tocan Storage ni la base.
 */
import type {
  DocumentoTitularidadInput,
  EnviarIdentidadRequest,
  FormatoFotoDTO,
  FormatoTitularidadDTO,
  FotoDniInput,
} from '../dtos';

export const BUCKET_VERIFICACION = 'documentos-verificacion';
export const MAX_DOCUMENTO_BYTES = 5 * 1024 * 1024;
/** US-01: de 1 a 5 archivos de titularidad por propiedad. */
export const MAX_DOCUMENTOS_TITULARIDAD = 5;

const FIRMA_JPG = Buffer.from([0xff, 0xd8, 0xff]);
const FIRMA_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
/** Todo PDF empieza con `%PDF-`. */
const FIRMA_PDF = Buffer.from('%PDF-');
const UUID = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';
const ARCHIVO_DNI = new RegExp(`^${UUID}\\.(?:jpg|png)$`);
const ARCHIVO_TITULARIDAD = new RegExp(`^${UUID}\\.(?:pdf|jpg|png)$`);

function fallar(message: string, statusCode = 400): never {
  throw Object.assign(new Error(message), { statusCode });
}

/** Formato de la foto que se va a subir. Acepta `jpeg` como `jpg`. */
export function validarFormatoFoto(crudo: unknown): FormatoFotoDTO {
  const formato = typeof crudo === 'string' ? crudo.trim().toLowerCase() : '';
  if (formato === 'jpg' || formato === 'jpeg') return 'jpg';
  if (formato === 'png') return 'png';
  return fallar('Las fotos del DNI deben estar en formato JPG o PNG.');
}

/** Ruta nueva para una foto del DNI, dentro de la carpeta del usuario. */
export function nuevaRutaDni(authUserId: string, uuid: string, formato: FormatoFotoDTO): string {
  return `${authUserId}/dni/${uuid}.${formato}`;
}

function validarFoto(crudo: unknown, lado: 'frente' | 'dorso', authUserId: string): FotoDniInput {
  if (typeof crudo !== 'object' || crudo === null || Array.isArray(crudo)) {
    return fallar(`Falta la foto del ${lado} del DNI.`);
  }

  const { path, nombre } = crudo as Record<string, unknown>;
  const prefijo = `${authUserId}/dni/`;

  // La ruta la genera la API: cualquier otra forma (otra carpeta, `..`) se rechaza.
  if (typeof path !== 'string' || !path.startsWith(prefijo) || !ARCHIVO_DNI.test(path.slice(prefijo.length))) {
    return fallar(`La ruta de la foto del ${lado} no es válida.`);
  }

  const nombreLimpio = limpiarNombre(nombre);
  if (!nombreLimpio || nombreLimpio.length > 255) {
    return fallar(`El nombre de la foto del ${lado} es obligatorio (hasta 255 caracteres).`);
  }

  return { path, nombre: nombreLimpio };
}

/** Valida el cuerpo de `POST /verificaciones/identidad`: el frente y el dorso, en archivos distintos. */
export function validarEnvioIdentidad(crudo: unknown, authUserId: string): EnviarIdentidadRequest {
  const { frente, dorso } = (crudo ?? {}) as Record<string, unknown>;
  const envio = {
    frente: validarFoto(frente, 'frente', authUserId),
    dorso: validarFoto(dorso, 'dorso', authUserId),
  };

  if (envio.frente.path === envio.dorso.path) {
    return fallar('El frente y el dorso del DNI deben ser dos fotos distintas.');
  }
  return envio;
}

/**
 * Valida el contenido de una foto ya subida y devuelve su formato real.
 * Se miran los primeros bytes: la extensión y el tipo que declara el navegador no son confiables.
 */
export function validarArchivoFoto(archivo: Buffer, lado: 'frente' | 'dorso'): FormatoFotoDTO {
  if (archivo.length === 0) return fallar(`La foto del ${lado} está vacía.`);
  if (archivo.length > MAX_DOCUMENTO_BYTES) return fallar(`La foto del ${lado} no puede superar los 5 MB.`, 413);
  if (archivo.subarray(0, FIRMA_JPG.length).equals(FIRMA_JPG)) return 'jpg';
  if (archivo.subarray(0, FIRMA_PNG.length).equals(FIRMA_PNG)) return 'png';
  return fallar(`La foto del ${lado} no es una imagen JPG o PNG válida.`);
}

// ─── Titularidad de una propiedad (US-01) ───

/** Formato del documento de titularidad que se va a subir. Acepta `jpeg` como `jpg`. */
export function validarFormatoTitularidad(crudo: unknown): FormatoTitularidadDTO {
  const formato = typeof crudo === 'string' ? crudo.trim().toLowerCase() : '';
  if (formato === 'jpg' || formato === 'jpeg') return 'jpg';
  if (formato === 'png' || formato === 'pdf') return formato;
  return fallar('La documentación de titularidad debe estar en formato PDF, JPG o PNG.');
}

/** Ruta nueva para un documento de titularidad, dentro de la carpeta del usuario. */
export function nuevaRutaTitularidad(authUserId: string, uuid: string, formato: FormatoTitularidadDTO): string {
  return `${authUserId}/titularidad/${uuid}.${formato}`;
}

/**
 * Valida la lista `documentos_titularidad` del alta (`POST /inmuebles`): de 1 a 5 documentos, todos
 * subidos por el mismo usuario y sin repetir. Criterios de US-01: un único campo, sin indicar el tipo.
 */
export function validarDocumentosTitularidad(crudo: unknown, authUserId: string): DocumentoTitularidadInput[] {
  if (crudo === undefined || crudo === null || (Array.isArray(crudo) && crudo.length === 0)) {
    return fallar('Adjuntá la documentación que acredite la titularidad de la propiedad.');
  }
  if (!Array.isArray(crudo)) {
    return fallar('La documentación de titularidad debe enviarse como una lista.');
  }
  if (crudo.length > MAX_DOCUMENTOS_TITULARIDAD) {
    return fallar(`Podés adjuntar hasta ${MAX_DOCUMENTOS_TITULARIDAD} documentos de titularidad.`);
  }

  const prefijo = `${authUserId}/titularidad/`;
  const documentos = crudo.map((item: unknown, indice): DocumentoTitularidadInput => {
    const numero = indice + 1;
    if (typeof item !== 'object' || item === null || Array.isArray(item)) {
      return fallar(`El documento de titularidad ${numero} no es válido.`);
    }

    const { path, nombre } = item as Record<string, unknown>;
    // La ruta la genera la API: cualquier otra forma (otra carpeta, `..`) se rechaza.
    if (
      typeof path !== 'string' ||
      !path.startsWith(prefijo) ||
      !ARCHIVO_TITULARIDAD.test(path.slice(prefijo.length))
    ) {
      return fallar(`La ruta del documento de titularidad ${numero} no es válida.`);
    }

    const nombreLimpio = limpiarNombre(nombre);
    if (!nombreLimpio || nombreLimpio.length > 255) {
      return fallar(`El nombre del documento de titularidad ${numero} es obligatorio (hasta 255 caracteres).`);
    }
    return { path, nombre: nombreLimpio };
  });

  if (new Set(documentos.map(({ path }) => path)).size !== documentos.length) {
    return fallar('Adjuntaste dos veces el mismo documento de titularidad.');
  }
  return documentos;
}

/**
 * Valida el contenido de un documento de titularidad ya subido y devuelve su formato real (por los
 * primeros bytes, como las fotos del DNI). `numero` es su posición en la lista, para el mensaje.
 */
export function validarArchivoTitularidad(archivo: Buffer, numero: number): FormatoTitularidadDTO {
  if (archivo.length === 0) return fallar(`El documento de titularidad ${numero} está vacío.`);
  if (archivo.length > MAX_DOCUMENTO_BYTES) {
    return fallar(`El documento de titularidad ${numero} no puede superar los 5 MB.`, 413);
  }
  if (archivo.subarray(0, FIRMA_PDF.length).equals(FIRMA_PDF)) return 'pdf';
  if (archivo.subarray(0, FIRMA_JPG.length).equals(FIRMA_JPG)) return 'jpg';
  if (archivo.subarray(0, FIRMA_PNG.length).equals(FIRMA_PNG)) return 'png';
  return fallar(`El documento de titularidad ${numero} no es un PDF, JPG o PNG válido.`);
}

/** Deja solo el nombre del archivo (sin carpetas) y sin espacios en los extremos. */
function limpiarNombre(nombre: unknown): string {
  return typeof nombre === 'string' ? (nombre.split(/[\\/]/).pop() ?? '').trim() : '';
}
