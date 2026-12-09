import type { GarantiaPdfInput } from '../dtos';

/**
 * Validación de los PDFs de garantía adjuntos en la solicitud de alquiler (US-35 / US-05).
 * Funciones puras: no tocan Storage ni la base.
 */

export const BUCKET_GARANTIAS_SOLICITUD = 'garantias-solicitud';
export const MAX_GARANTIA_PDF_BYTES = 5 * 1024 * 1024;
export const MAX_GARANTIAS_PDF = 10;

const FIRMA_PDF = Buffer.from('%PDF-');
const NOMBRE_ARCHIVO_SEGURO = /^[A-Za-z0-9._-]+\.pdf$/i;

function fallar(message: string, statusCode = 400, codigo?: string): never {
  const error = new Error(message) as Error & { statusCode: number; codigo?: string };
  error.statusCode = statusCode;
  if (codigo) error.codigo = codigo;
  throw error;
}

/** Ruta nueva para un PDF de garantía subido por el postulante. */
export function nuevaRutaGarantiaPdf(carpetaUsuario: string, uuid: string): string {
  return `${carpetaUsuario}/${uuid}.pdf`;
}

/**
 * Valida la lista `garantias_pdf` enviada en `POST /api/v1/solicitudes`.
 * Verifica que cada archivo pertenezca a la carpeta del usuario autenticado, sin path traversal
 * ni rutas duplicadas.
 */
export function validarGarantiasPdfInput(
  crudo: unknown,
  carpetaUsuario: string
): GarantiaPdfInput[] {
  if (crudo === undefined || crudo === null) return [];
  if (!Array.isArray(crudo)) {
    fallar('Los PDFs de garantía deben enviarse como una lista.');
  }
  if (crudo.length > MAX_GARANTIAS_PDF) {
    fallar(`Se pueden adjuntar hasta ${MAX_GARANTIAS_PDF} archivos PDF de garantía.`);
  }

  const rutasVistas = new Set<string>();

  return crudo.map((item, indice) => {
    const posicion = indice + 1;
    if (typeof item !== 'object' || item === null || Array.isArray(item)) {
      fallar(`El PDF de garantía ${posicion} no es válido.`);
    }

    const { path, nombre } = item as Record<string, unknown>;

    if (typeof path !== 'string' || !path.trim()) {
      fallar(`Falta la ruta del PDF de garantía ${posicion}.`);
    }

    const pathLimpio = path.trim();
    const segmentos = pathLimpio.split('/');
    if (
      segmentos.length !== 2 ||
      segmentos[0] !== carpetaUsuario ||
      pathLimpio.includes('..') ||
      !NOMBRE_ARCHIVO_SEGURO.test(segmentos[1])
    ) {
      fallar(`La ruta del PDF de garantía ${posicion} no corresponde al usuario autenticado.`);
    }

    if (rutasVistas.has(pathLimpio)) {
      fallar('No se puede adjuntar el mismo PDF de garantía más de una vez.');
    }
    rutasVistas.add(pathLimpio);

    if (typeof nombre !== 'string') {
      fallar(`Falta el nombre del PDF de garantía ${posicion}.`);
    }

    const nombreLimpio = nombre.split(/[\\/]/).pop()?.trim() ?? '';
    if (!nombreLimpio || nombreLimpio.length > 255) {
      fallar(`El nombre del PDF de garantía ${posicion} es obligatorio (hasta 255 caracteres).`);
    }
    if (!/\.pdf$/i.test(nombreLimpio)) {
      fallar(`El archivo de garantía ${posicion} debe tener formato PDF.`);
    }

    return { path: pathLimpio, nombre: nombreLimpio };
  });
}

/**
 * Valida el contenido del PDF descargado desde Storage: no vacío, hasta 5 MB y cabecera `%PDF-`.
 */
export function validarArchivoGarantiaPdf(archivo: Buffer): void {
  if (archivo.length === 0) {
    fallar('El archivo de garantía está vacío.');
  }
  if (archivo.length > MAX_GARANTIA_PDF_BYTES) {
    fallar('Cada PDF de garantía no puede superar los 5 MB.', 413);
  }
  if (!archivo.subarray(0, FIRMA_PDF.length).equals(FIRMA_PDF)) {
    fallar('El archivo adjunto no es un PDF válido.');
  }
}
