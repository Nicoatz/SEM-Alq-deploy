/**
 * Acceso a datos de la limpieza de documentos de verificación sin registro (US-45, US-01 y US-03).
 *
 * Lista con la función SQL `listar_documentos_verificacion_huerfanos` (migración
 * `20261224000000_documentos_verificacion_huerfanos.sql`) los archivos del bucket privado
 * `documentos-verificacion` que no figuran en `verificacion_documento`, y los borra con la Storage API.
 *
 * Quién lo usa: `limpieza-documentos.service.ts`.
 */
import { getSupabaseAdmin } from '../config/supabase';
import { BUCKET_VERIFICACION } from '../services/verificacion-documento.validacion';

export interface DocumentoHuerfano {
  storage_path: string;
  fecha_subida: string;
}

export interface IDocumentosHuerfanosRepository {
  /** Los más viejos primero, hasta `limite` (la función SQL acepta de 1 a 1000). */
  listar(antiguedadHoras: number, limite: number): Promise<DocumentoHuerfano[]>;
  /** Devuelve las rutas que Storage confirmó como borradas. Si Storage falla, lanza el error. */
  eliminar(paths: string[]): Promise<string[]>;
}

export class DocumentosHuerfanosRepository implements IDocumentosHuerfanosRepository {
  async listar(antiguedadHoras: number, limite: number): Promise<DocumentoHuerfano[]> {
    const { data, error } = await getSupabaseAdmin().rpc('listar_documentos_verificacion_huerfanos', {
      p_antiguedad: `${antiguedadHoras} hours`,
      p_limite: limite,
    });

    if (error) throw error;
    return (data ?? []) as DocumentoHuerfano[];
  }

  async eliminar(paths: string[]): Promise<string[]> {
    if (paths.length === 0) return [];
    const { data, error } = await getSupabaseAdmin().storage.from(BUCKET_VERIFICACION).remove(paths);
    if (error) throw error;
    return (data ?? []).map(objeto => objeto.name);
  }
}

export const documentosHuerfanosRepository = new DocumentosHuerfanosRepository();
