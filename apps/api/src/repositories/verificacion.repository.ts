/**
 * Acceso a datos de las verificaciones: tablas `verificacion` y `verificacion_documento`, estado de la
 * identidad del usuario y bucket privado `documentos-verificacion` (US-45). El alta de una propiedad
 * (US-01) también usa este bucket para la titularidad: sus métodos de Storage sirven para los dos.
 */
import { getSupabaseAdmin } from '../config/supabase';
import type { EstadoIdentidadDTO, FormatoFotoDTO, FormatoTitularidadDTO } from '../dtos';
import { BUCKET_VERIFICACION } from '../services/verificacion-documento.validacion';

/** Estado de la identidad y, si alguna vez se envió, los datos de su verificación. */
export interface IdentidadRow {
  estado: EstadoIdentidadDTO;
  motivo_rechazo: string | null;
  fecha_envio: string | null;
  fecha_resolucion: string | null;
}

/** Un documento ya validado, listo para registrarlo en `verificacion_documento`. */
export interface DocumentoVerificacion<
  Tipo extends 'dni_frente' | 'dni_dorso' | 'titularidad' = 'dni_frente' | 'dni_dorso',
> {
  tipo: Tipo;
  storage_path: string;
  nombre_original: string;
  /** Las fotos del DNI solo pueden ser JPG o PNG; la titularidad también PDF (US-01). */
  formato: Tipo extends 'titularidad' ? FormatoTitularidadDTO : FormatoFotoDTO;
  tamano_bytes: number;
  sha256: string;
}

/** Respuesta de la función SQL `enviar_verificacion_identidad`. */
export interface ResultadoEnvioIdentidad {
  success: boolean;
  statusCode: number;
  message: string;
  codigo?: string;
  /** Fotos del envío anterior, que ya no usa nadie. */
  rutas_reemplazadas?: string[];
}

export interface IVerificacionRepository {
  findIdentidad(idUsuario: number): Promise<IdentidadRow | null>;
  enviarIdentidad(idUsuario: number, documentos: DocumentoVerificacion[]): Promise<ResultadoEnvioIdentidad>;
  crearUrlSubida(path: string): Promise<{ path: string; token: string; url_firmada: string }>;
  /** Contenido del archivo, o `null` si no existe. */
  descargar(path: string): Promise<Buffer | null>;
  eliminarArchivos(paths: string[]): Promise<void>;
}

export class VerificacionRepository implements IVerificacionRepository {
  async findIdentidad(idUsuario: number): Promise<IdentidadRow | null> {
    const supabase = getSupabaseAdmin();
    const [usuario, verificacion] = await Promise.all([
      supabase.from('usuario').select('estado_verificacion').eq('id', idUsuario).maybeSingle(),
      supabase
        .from('verificacion')
        .select('motivo_rechazo, fecha_envio, fecha_resolucion')
        .eq('id_usuario', idUsuario)
        .eq('tipo', 'identidad')
        .maybeSingle(),
    ]);

    if (usuario.error) throw usuario.error;
    if (verificacion.error) throw verificacion.error;
    if (!usuario.data) return null;

    return {
      estado: usuario.data.estado_verificacion as EstadoIdentidadDTO,
      motivo_rechazo: verificacion.data?.motivo_rechazo ?? null,
      fecha_envio: verificacion.data?.fecha_envio ?? null,
      fecha_resolucion: verificacion.data?.fecha_resolucion ?? null,
    };
  }

  async enviarIdentidad(
    idUsuario: number,
    documentos: DocumentoVerificacion[]
  ): Promise<ResultadoEnvioIdentidad> {
    const { data, error } = await getSupabaseAdmin().rpc('enviar_verificacion_identidad', {
      p_id_usuario: idUsuario,
      p_documentos: documentos,
    });

    if (error) throw error;
    return data as ResultadoEnvioIdentidad;
  }

  /** URL firmada para que el navegador suba la foto directo al bucket (no pasa por la API). */
  async crearUrlSubida(path: string): Promise<{ path: string; token: string; url_firmada: string }> {
    const { data, error } = await getSupabaseAdmin()
      .storage.from(BUCKET_VERIFICACION)
      .createSignedUploadUrl(path);

    if (error || !data) throw error ?? new Error('No se pudo crear la URL de subida.');
    return { path: data.path, token: data.token, url_firmada: data.signedUrl };
  }

  async descargar(path: string): Promise<Buffer | null> {
    const bucket = getSupabaseAdmin().storage.from(BUCKET_VERIFICACION);
    const { data, error } = await bucket.download(path);
    if (data) return Buffer.from(await data.arrayBuffer());

    // Se distingue "no se subió" (lo resuelve el usuario) de una falla de Storage (500).
    const carpeta = path.slice(0, path.lastIndexOf('/'));
    const archivo = path.slice(carpeta.length + 1);
    const listado = await bucket.list(carpeta, { search: archivo, limit: 1 });
    if (listado.error) throw listado.error;
    if (listado.data.some(item => item.name === archivo)) {
      throw error ?? new Error('No se pudo leer el archivo de Storage.');
    }
    return null;
  }

  /** Nunca falla: un archivo suelto en Storage no debe romper el envío. */
  async eliminarArchivos(paths: string[]): Promise<void> {
    if (paths.length === 0) return;
    try {
      const { error } = await getSupabaseAdmin().storage.from(BUCKET_VERIFICACION).remove(paths);
      if (error) throw error;
    } catch (error) {
      console.error('[verificaciones] No se pudieron borrar documentos de Storage:', error);
    }
  }
}

export const verificacionRepository = new VerificacionRepository();
