import type { GarantiaPdfResponse, TipoGarantiaItemDTO } from '../dtos';
import { getSupabaseAdmin } from '../config/supabase';
import { BUCKET_GARANTIAS_SOLICITUD } from '../services/garantia-pdf.validacion';

const SEGUNDOS_URL_GARANTIA_PDF = 300;

export interface FilaGarantiaPdf {
  id: number;
  storage_path: string;
  nombre_original: string;
  tamano_bytes: number;
  subido_en: string;
}

/** Firma en un solo pedido las URLs de descarga temporal para los PDFs de garantía. */
export async function firmarUrlsGarantiasPdf(
  filas: FilaGarantiaPdf[]
): Promise<GarantiaPdfResponse[]> {
  if (filas.length === 0) return [];

  const rutas = filas.map(fila => fila.storage_path);
  const { data, error } = await getSupabaseAdmin()
    .storage.from(BUCKET_GARANTIAS_SOLICITUD)
    .createSignedUrls(rutas, SEGUNDOS_URL_GARANTIA_PDF);

  if (error || !data) {
    throw error ?? new Error('No se pudieron firmar las URLs de las garantías PDF.');
  }

  const urlPorRuta = new Map<string, string>();
  for (const item of data) {
    if (item.path && item.signedUrl) {
      urlPorRuta.set(item.path, item.signedUrl);
    }
  }

  return filas.map(fila => ({
    id: Number(fila.id),
    nombre: fila.nombre_original,
    tamano_bytes: Number(fila.tamano_bytes),
    subido_en: fila.subido_en,
    url: urlPorRuta.get(fila.storage_path) ?? '',
  }));
}

/** Devuelve las garantías exigidas por una propiedad, ordenadas por id. */
export async function getGarantiasExigidasByInmuebleId(
  idInmueble: number
): Promise<TipoGarantiaItemDTO[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('inmueble_x_garantia')
    .select('tipo_garantia(id, codigo, nombre)')
    .eq('id_inmueble', idInmueble)
    .order('id_tipo_garantia', { ascending: true });

  if (error) throw error;

  return (data ?? [])
    .map((row: unknown) => {
      const tipo = (row as { tipo_garantia?: TipoGarantiaItemDTO | TipoGarantiaItemDTO[] | null }).tipo_garantia;
      return Array.isArray(tipo) ? tipo[0] : tipo;
    })
    .filter((tipo): tipo is TipoGarantiaItemDTO => Boolean(tipo));
}

/** Devuelve los PDFs de garantía asociados a un contrato, con URL firmada. */
export async function getGarantiasPdfByContratoId(
  idContrato: number
): Promise<GarantiaPdfResponse[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('contrato_garantia_pdf')
    .select('id, storage_path, nombre_original, tamano_bytes, subido_en')
    .eq('id_contrato', idContrato)
    .order('id', { ascending: true });

  if (error) throw error;
  return firmarUrlsGarantiasPdf((data ?? []) as FilaGarantiaPdf[]);
}
