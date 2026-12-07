// Acceso a datos optimizado de US-28. Consulta períodos por RPC para evitar paginación y carga N+1.

import { getSupabaseAdmin } from '../config/supabase';
import type { ReporteCobroRecordDTO } from '../dtos';

export interface IReporteCobroRepository {
  findByLocadorId(
    locadorId: number,
    desde: string,
    hasta: string,
    idInmueble?: number
  ): Promise<ReporteCobroRecordDTO[]>;
  isPropertyOwned(locadorId: number, idInmueble: number): Promise<boolean>;
}

export class ReporteCobroRepository implements IReporteCobroRepository {
  async findByLocadorId(
    locadorId: number,
    desde: string,
    hasta: string,
    idInmueble?: number
  ): Promise<ReporteCobroRecordDTO[]> {
    const { data, error } = await getSupabaseAdmin().rpc(
      'obtener_reportes_cobros_locador',
      {
        p_id_locador: locadorId,
        p_desde: desde,
        p_hasta: hasta,
        p_id_inmueble: idInmueble ?? null
      }
    );

    if (error) throw error;
    return (data ?? []) as unknown as ReporteCobroRecordDTO[];
  }

  async isPropertyOwned(locadorId: number, idInmueble: number): Promise<boolean> {
    const { data, error } = await getSupabaseAdmin()
      .from('inmueble')
      .select('id')
      .eq('id', idInmueble)
      .eq('id_locador', locadorId)
      .eq('activo', true)
      .maybeSingle();

    if (error) throw error;
    return Boolean(data);
  }
}

export const reporteCobroRepository = new ReporteCobroRepository();
