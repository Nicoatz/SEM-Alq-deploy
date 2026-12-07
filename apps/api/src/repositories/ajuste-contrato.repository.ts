import { getSupabaseAdmin } from '../config/supabase';

export interface ContratoAjustable {
  id: number;
  montoActual: number;
  fechaInicio: string | null;
  fechaFin: string | null;
  frecuencia: string | null;
  indiceId: number;
  fechaUltimoAjuste: string | null;
}

export interface AplicarAjusteContrato {
  contratoId: number;
  fechaEfectiva: string;
  montoAnterior: number;
  montoNuevo: number;
  indiceId: number;
  porcentajeAplicado: number;
}

export interface IAjusteContratoRepository {
  listarVigentesConIndice(): Promise<ContratoAjustable[]>;
  aplicar(datos: AplicarAjusteContrato): Promise<boolean>;
}

interface ContratoAjustableRow {
  id: number;
  monto_alquiler: number;
  fecha_inicio_contrato: string | null;
  fecha_fin_contrato: string | null;
  frecuencia_ajuste: string | null;
  indice_aumento: number;
}

interface AjusteRow {
  id_contrato: number;
  fecha_efectiva: string;
  monto_nuevo: number;
}

/** Persistencia de ajustes aplicados a contratos vigentes. */
export class AjusteContratoRepository implements IAjusteContratoRepository {
  async listarVigentesConIndice(): Promise<ContratoAjustable[]> {
    const supabase = getSupabaseAdmin();
    const { data: contratos, error: errorContratos } = await supabase
      .from('contrato')
      .select('id, monto_alquiler, fecha_inicio_contrato, fecha_fin_contrato, frecuencia_ajuste, indice_aumento')
      .eq('estado', 2)
      .eq('activo', true)
      .not('indice_aumento', 'is', null);

    if (errorContratos) throw errorContratos;
    const filas = (contratos ?? []) as ContratoAjustableRow[];
    if (filas.length === 0) return [];

    const { data: ajustes, error: errorAjustes } = await supabase
      .from('ajuste_contrato')
      .select('id_contrato, fecha_efectiva, monto_nuevo')
      .in('id_contrato', filas.map(fila => fila.id))
      .order('fecha_efectiva', { ascending: false })
      .order('id', { ascending: false });

    if (errorAjustes) throw errorAjustes;

    const ultimoPorContrato = new Map<number, AjusteRow>();
    for (const ajuste of (ajustes ?? []) as AjusteRow[]) {
      if (!ultimoPorContrato.has(ajuste.id_contrato)) {
        ultimoPorContrato.set(ajuste.id_contrato, ajuste);
      }
    }

    return filas.map(fila => {
      const ultimoAjuste = ultimoPorContrato.get(fila.id);
      return {
        id: fila.id,
        montoActual: Number(ultimoAjuste?.monto_nuevo ?? fila.monto_alquiler),
        fechaInicio: fila.fecha_inicio_contrato,
        fechaFin: fila.fecha_fin_contrato,
        frecuencia: fila.frecuencia_ajuste,
        indiceId: fila.indice_aumento,
        fechaUltimoAjuste: ultimoAjuste?.fecha_efectiva ?? null
      };
    });
  }

  async aplicar(datos: AplicarAjusteContrato): Promise<boolean> {
    const { data, error } = await getSupabaseAdmin().rpc('aplicar_ajuste_contrato', {
      p_id_contrato: datos.contratoId,
      p_fecha_efectiva: datos.fechaEfectiva,
      p_monto_anterior: datos.montoAnterior,
      p_monto_nuevo: datos.montoNuevo,
      p_indice_aplicado: datos.indiceId,
      p_porcentaje_aplicado: datos.porcentajeAplicado
    });

    if (error) throw error;
    return data === true;
  }
}

export const ajusteContratoRepository = new AjusteContratoRepository();