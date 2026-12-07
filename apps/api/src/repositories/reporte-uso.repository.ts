// US-29 · Acceso al agregado SQL; el API no obtiene eventos individuales.

import { getSupabaseAdmin } from '../config/supabase';

export interface IReporteUsoRepository {
  obtenerReporteAgregado(desde: string, hasta: string): Promise<unknown>;
  registrarBusqueda(visitorHash: string, idempotencyKey: string): Promise<boolean>;
}

export class ReporteUsoRepository implements IReporteUsoRepository {
  async obtenerReporteAgregado(desde: string, hasta: string): Promise<unknown> {
    const { data, error } = await getSupabaseAdmin().rpc('obtener_reporte_uso_plataforma', {
      p_desde: desde,
      p_hasta: hasta
    });

    if (error) throw error;
    return data as unknown;
  }

  async registrarBusqueda(visitorHash: string, idempotencyKey: string): Promise<boolean> {
    const { data, error } = await getSupabaseAdmin().rpc('registrar_busqueda_plataforma', {
      p_visitante_hash: visitorHash,
      p_clave_evento: idempotencyKey
    });

    if (error) throw error;
    return data === true;
  }
}

export const reporteUsoRepository = new ReporteUsoRepository();