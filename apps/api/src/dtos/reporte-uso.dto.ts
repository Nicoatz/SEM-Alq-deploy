// US-29 · Respuesta agregada del reporte de uso administrativo.

export interface PeriodoReporteUsoDTO {
  desde: string;
  hasta: string;
  dias_transcurridos_mes_actual: number;
  dias_totales_mes_actual: number;
  mes_actual_incompleto: boolean;
  datos_historicos_incompletos: boolean;
  fuentes_no_instrumentadas: string[];
}

export interface TotalesReporteUsoDTO {
  usuarios_registrados: number;
  propiedades_publicadas: number;
  contratos_vigentes: number;
  pagos_procesados_mes: number;
}

export interface MesActividadReporteUsoDTO {
  mes: string;
  altas: number;
  publicaciones: number;
  contratos_firmados: number;
}

export interface VariacionesReporteUsoDTO {
  altas_pct: number | null;
  publicaciones_pct: number | null;
  contratos_firmados_pct: number | null;
}

export interface BeneficiosReporteUsoDTO {
  dias_promedio_aceptacion_a_firma: number | null;
  casos_con_fechas_validas: number;
  contratos_firma_remota: number;
  contratos_firmados: number;
  porcentaje_firma_remota: number;
}

export interface EmbudoReporteUsoDTO {
  visitantes_buscaron: number;
  usuarios_registrados: number;
  usuarios_con_solicitud: number;
  solicitudes_aceptadas: number;
  contratos_firmados: number;
  contratos_con_garante: number;
}

export interface ReporteUsoDTO {
  generado_en: string;
  periodo: PeriodoReporteUsoDTO;
  totales: TotalesReporteUsoDTO;
  actividad: {
    variaciones: VariacionesReporteUsoDTO;
    meses: MesActividadReporteUsoDTO[];
  };
  beneficios: BeneficiosReporteUsoDTO;
  embudo: EmbudoReporteUsoDTO;
}

export interface ReporteUsoRawMesDTO {
  mes: string;
  altas: number;
  publicaciones: number;
  contratos_firmados: number;
}

export interface ReporteUsoRawDTO {
  totales: TotalesReporteUsoDTO;
  meses: ReporteUsoRawMesDTO[];
  beneficios: BeneficiosReporteUsoDTO;
  embudo: EmbudoReporteUsoDTO;
  datos_historicos_incompletos: boolean;
  fuentes_no_instrumentadas: string[];
}