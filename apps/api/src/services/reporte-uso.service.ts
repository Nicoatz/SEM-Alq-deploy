// US-29 · Reglas de agregación y anonimización del reporte de uso.

import { createHmac } from 'node:crypto';
import type {
  MesActividadReporteUsoDTO,
  ReporteUsoDTO,
  ReporteUsoRawMesDTO,
  ReporteUsoRawDTO,
  VariacionesReporteUsoDTO
} from '../dtos';
import {
  reporteUsoRepository,
  type IReporteUsoRepository
} from '../repositories/reporte-uso.repository';

const TIME_ZONE = 'America/Argentina/Cordoba';
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function errorConEstado(message: string, statusCode: number): Error & { statusCode: number } {
  return Object.assign(new Error(message), { statusCode });
}

function asRecord(value: unknown, field: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw errorConEstado(`La respuesta agregada del reporte no contiene ${field} válido.`, 500);
  }
  return value as Record<string, unknown>;
}

function numberField(source: Record<string, unknown>, key: string): number {
  const value = source[key];
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw errorConEstado(`La métrica agregada ${key} no es válida.`, 500);
  }
  return value;
}

function integerField(source: Record<string, unknown>, key: string): number {
  const value = numberField(source, key);
  if (!Number.isInteger(value)) throw errorConEstado(`La métrica agregada ${key} debe ser entera.`, 500);
  return value;
}

function stringField(source: Record<string, unknown>, key: string): string {
  const value = source[key];
  if (typeof value !== 'string') throw errorConEstado(`El campo agregado ${key} no es válido.`, 500);
  return value;
}

function monthFromDate(date: Date): string {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit'
  }).formatToParts(date);
  const year = parts.find(part => part.type === 'year')?.value;
  const month = parts.find(part => part.type === 'month')?.value;
  if (!year || !month) throw errorConEstado('No se pudo determinar el período del reporte.', 500);
  return `${year}-${month}`;
}

function dayOfMonth(date: Date): number {
  const day = new Intl.DateTimeFormat('en', { timeZone: TIME_ZONE, day: '2-digit' })
    .formatToParts(date)
    .find(part => part.type === 'day')?.value;
  if (!day) throw errorConEstado('No se pudo determinar el día del reporte.', 500);
  return Number(day);
}

function monthDate(month: string): Date {
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  if (!match) throw errorConEstado('La base devolvió un mes inválido.', 500);
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1));
}

function shiftMonth(month: string, delta: number): string {
  const shifted = monthDate(month);
  shifted.setUTCMonth(shifted.getUTCMonth() + delta);
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, '0')}`;
}

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function variacion(actual: number, anterior: number): number | null {
  if (anterior === 0) return actual === 0 ? 0 : null;
  return round2(((actual - anterior) / anterior) * 100);
}

function parseMonth(value: unknown): ReporteUsoRawMesDTO {
  const source = asRecord(value, 'mes');
  return {
    mes: stringField(source, 'mes'),
    altas: integerField(source, 'altas'),
    publicaciones: integerField(source, 'publicaciones'),
    contratos_firmados: integerField(source, 'contratos_firmados')
  };
}

function parseRaw(value: unknown): ReporteUsoRawDTO {
  const source = asRecord(value, 'reporte');
  const totals = asRecord(source.totales, 'totales');
  const benefits = asRecord(source.beneficios, 'beneficios');
  const funnel = asRecord(source.embudo, 'embudo');
  const months = source.meses;
  const incompleteSources = source.fuentes_no_instrumentadas;
  if (!Array.isArray(months) || !Array.isArray(incompleteSources)) {
    throw errorConEstado('La respuesta agregada del reporte está incompleta.', 500);
  }

  const datosHistoricosIncompletos = source.datos_historicos_incompletos;
  if (typeof datosHistoricosIncompletos !== 'boolean') {
    throw errorConEstado('La cobertura histórica del reporte no es válida.', 500);
  }

  const promedio = benefits.dias_promedio_aceptacion_a_firma;
  if (promedio !== null && (typeof promedio !== 'number' || !Number.isFinite(promedio) || promedio < 0)) {
    throw errorConEstado('El promedio de días no es válido.', 500);
  }

  return {
    totales: {
      usuarios_registrados: integerField(totals, 'usuarios_registrados'),
      propiedades_publicadas: integerField(totals, 'propiedades_publicadas'),
      contratos_vigentes: integerField(totals, 'contratos_vigentes'),
      pagos_procesados_mes: integerField(totals, 'pagos_procesados_mes')
    },
    meses: months.map(parseMonth),
    beneficios: {
      dias_promedio_aceptacion_a_firma: promedio as number | null,
      casos_con_fechas_validas: integerField(benefits, 'casos_con_fechas_validas'),
      contratos_firma_remota: integerField(benefits, 'contratos_firma_remota'),
      contratos_firmados: integerField(benefits, 'contratos_firmados'),
      porcentaje_firma_remota: numberField(benefits, 'porcentaje_firma_remota') as number
    },
    embudo: {
      visitantes_buscaron: integerField(funnel, 'visitantes_buscaron'),
      usuarios_registrados: integerField(funnel, 'usuarios_registrados'),
      usuarios_con_solicitud: integerField(funnel, 'usuarios_con_solicitud'),
      solicitudes_aceptadas: integerField(funnel, 'solicitudes_aceptadas'),
      contratos_firmados: integerField(funnel, 'contratos_firmados'),
      contratos_con_garante: integerField(funnel, 'contratos_con_garante')
    },
    datos_historicos_incompletos: datosHistoricosIncompletos,
    fuentes_no_instrumentadas: incompleteSources.map(sourceName => {
      if (typeof sourceName !== 'string') throw errorConEstado('La fuente de datos no es válida.', 500);
      return sourceName;
    })
  };
}

export class ReporteUsoService {
  constructor(
    private readonly repository: IReporteUsoRepository = reporteUsoRepository,
    private readonly now: () => Date = () => new Date()
  ) {}

  async obtenerReporte(): Promise<ReporteUsoDTO> {
    const now = this.now();
    const hasta = monthFromDate(now);
    const desde = shiftMonth(hasta, -5);
    const inicioComparacion = shiftMonth(desde, -1);
    const raw = parseRaw(await this.repository.obtenerReporteAgregado(inicioComparacion, hasta));

    if (raw.meses.length !== 7) {
      throw errorConEstado('El agregado del reporte debe incluir el mes de comparación y seis meses visibles.', 500);
    }
    const months = raw.meses.slice(1);
    for (let index = 0; index < months.length; index += 1) {
      if (months[index].mes !== shiftMonth(desde, index)) {
        throw errorConEstado('Los meses del reporte no están completos o no están ordenados.', 500);
      }
    }

    const currentDay = dayOfMonth(now);
    const [yearText, monthText] = hasta.split('-');
    const daysInMonth = new Date(Date.UTC(Number(yearText), Number(monthText), 0)).getUTCDate();
    const previous = raw.meses[raw.meses.length - 2];
    const current = raw.meses[raw.meses.length - 1];
    const variations: VariacionesReporteUsoDTO = {
      altas_pct: variacion(current.altas, previous.altas),
      publicaciones_pct: variacion(current.publicaciones, previous.publicaciones),
      contratos_firmados_pct: variacion(current.contratos_firmados, previous.contratos_firmados)
    };
    const incompleteSources = raw.fuentes_no_instrumentadas;

    return {
      generado_en: now.toISOString(),
      periodo: {
        desde,
        hasta,
        dias_transcurridos_mes_actual: currentDay,
        dias_totales_mes_actual: daysInMonth,
        mes_actual_incompleto: currentDay < daysInMonth,
        datos_historicos_incompletos: raw.datos_historicos_incompletos || incompleteSources.length > 0,
        fuentes_no_instrumentadas: incompleteSources
      },
      totales: raw.totales,
      actividad: {
        variaciones: variations,
        meses: months.map((item): MesActividadReporteUsoDTO => ({ ...item }))
      },
      beneficios: {
        ...raw.beneficios,
        dias_promedio_aceptacion_a_firma: raw.beneficios.dias_promedio_aceptacion_a_firma === null
          ? null
          : round2(raw.beneficios.dias_promedio_aceptacion_a_firma),
        porcentaje_firma_remota: round2(raw.beneficios.porcentaje_firma_remota)
      },
      embudo: raw.embudo
    };
  }

  async registrarBusqueda(visitorId: string, idempotencyKey: string): Promise<boolean> {
    if (!UUID_PATTERN.test(visitorId) || !UUID_PATTERN.test(idempotencyKey)) {
      throw errorConEstado('El identificador de visita no es válido.', 400);
    }

    const secret = process.env.USAGE_ANALYTICS_HMAC_SECRET;
    if (!secret || secret.length < 32) {
      throw errorConEstado('La configuración de analítica no está disponible.', 500);
    }

    const visitorHash = createHmac('sha256', secret).update(visitorId).digest('hex');
    return this.repository.registrarBusqueda(visitorHash, idempotencyKey);
  }
}

export const reporteUsoService = new ReporteUsoService();