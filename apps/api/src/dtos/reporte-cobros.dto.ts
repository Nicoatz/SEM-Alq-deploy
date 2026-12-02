// Contratos de datos para el reporte de cobros de US-28: resumen mensual, propiedad y exportación CSV.

export type TipoRangoReporteCobrosDTO = 'ultimos_12' | 'ultimos_6' | 'anio_actual' | 'personalizado';

export interface FiltrosReporteCobrosDTO {
  rango: TipoRangoReporteCobrosDTO;
  desde?: string;
  hasta?: string;
  id_inmueble?: number;
}

export interface RangoReporteCobrosDTO {
  tipo: TipoRangoReporteCobrosDTO;
  desde: string;
  hasta: string;
}

export interface ResumenReporteCobrosDTO {
  cobrado_en_periodo: number;
  no_cobrado: number;
  promedio_mensual: number;
  cobrabilidad: number;
  variacion_cobrado: number | null;
  periodos_inconsistentes_omitidos: number;
}

export type EstadoMensualReporteCobrosDTO = 'Pagado' | 'Pendiente' | 'Vencido' | 'Sin datos';

export interface MesReporteCobrosDTO {
  periodo: string;
  cobrado: number;
  pendiente: number;
  vencido: number;
  esperado: number;
  estado: EstadoMensualReporteCobrosDTO;
  cantidad_periodos: number;
}

export interface PropiedadReporteCobrosDTO {
  id_inmueble: number;
  propiedad: {
    direccion: string;
    numero: number;
    piso: string | null;
    barrio: string;
    ciudad: string;
  };
  cobrado: number;
  esperado: number;
  porcentaje_cobrado: number;
  periodos_pagados: number;
  periodos_totales: number;
  periodos_vencidos: number;
  periodos_pendientes: number;
  periodos_recargados: number;
  periodos_anulados: number;
}

export interface ReporteCobrosDTO {
  rango: RangoReporteCobrosDTO;
  id_inmueble: number | null;
  resumen: ResumenReporteCobrosDTO;
  mensual: MesReporteCobrosDTO[];
  por_propiedad: PropiedadReporteCobrosDTO[];
  cantidad_propiedades: number;
  sin_datos: boolean;
  aclaracion_meses_futuros: string | null;
}

export interface ReporteCobroRecordDTO {
  id_periodo: number;
  id_contrato: number;
  periodo: string;
  fecha_vencimiento: string;
  monto_base_alquiler: number;
  interes_diario_pct: number;
  dias_gracia: number;
  estado: 'pendiente' | 'vencido' | 'pagado';
  inmueble: {
    id: number;
    direccion: string;
    numero: number;
    piso: string | null;
    barrio: string;
    ciudad: string;
  };
  cobro: {
    id: number;
    monto: number;
    fecha_cobro: string;
  } | null;
}
