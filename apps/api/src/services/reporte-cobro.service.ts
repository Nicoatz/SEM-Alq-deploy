// US-28 · Generar reportes agregados de cobros.

import type {
  FiltrosReporteCobrosDTO,
  MesReporteCobrosDTO,
  PropiedadReporteCobrosDTO,
  ReporteCobroRecordDTO,
  ReporteCobrosDTO,
  RangoReporteCobrosDTO,
  TipoRangoReporteCobrosDTO,
} from '../dtos';
import {
  IReporteCobroRepository,
  reporteCobroRepository,
} from '../repositories/reporte-cobro.repository';
import { calcularInteresesMora } from './cobro.service';
import { fechaActualCalendario } from '../utils/fecha-calendario';

function monthStart(year: number, month: number): Date {
  return new Date(Date.UTC(year, month - 1, 1));
}

function monthKey(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

function parseMonth(value: string): Date | null {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) return null;
  const [year, month] = value.split('-').map(Number);
  return monthStart(year, month);
}

function addMonths(base: Date, amount: number): Date {
  return new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + amount, 1));
}

function countMonths(desde: string, hasta: string): number {
  const start = parseMonth(desde);
  const end = parseMonth(hasta);
  if (!start || !end) return 0;
  return (end.getUTCFullYear() - start.getUTCFullYear()) * 12
    + end.getUTCMonth() - start.getUTCMonth() + 1;
}

function previousRange(desde: string, hasta: string): { desde: string; hasta: string } {
  const start = parseMonth(desde);
  const end = parseMonth(hasta);
  if (!start || !end) return { desde, hasta };
  const length = countMonths(desde, hasta);
  const previousStart = addMonths(start, -length);
  const previousEnd = addMonths(end, -length);
  return {
    desde: monthKey(previousStart),
    hasta: monthKey(previousEnd)
  };
}

function money(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function status(record: ReporteCobroRecordDTO, now: Date): 'pendiente' | 'vencido' | 'pagado' {
  if (record.cobro) return 'pagado';
  const due = new Date(`${record.fecha_vencimiento}T00:00:00.000Z`);
  return fechaActualCalendario(now) > due ? 'vencido' : 'pendiente';
}

function parseDateOnly(value: string): Date | null {
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function validationError(message: string): Error & { statusCode: number } {
  return Object.assign(new Error(message), { statusCode: 400 });
}

interface PeriodFinance {
  record: ReporteCobroRecordDTO;
  state: 'pendiente' | 'vencido' | 'pagado';
  exigible: number;
  cobrado: number;
  saldo: number;
  intereses: number;
}

export class ReporteCobroService {
  constructor(
    private readonly repository: IReporteCobroRepository = reporteCobroRepository,
    private readonly now: () => Date = () => new Date()
  ) {}

  normalizarRango(filtros: FiltrosReporteCobrosDTO, now: Date): RangoReporteCobrosDTO {
    const current = fechaActualCalendario(now);
    const currentMonth = monthKey(current);

    if (filtros.rango === 'ultimos_6') {
      const start = addMonths(current, -5);
      return { tipo: 'ultimos_6', desde: monthKey(start), hasta: currentMonth };
    }
    if (filtros.rango === 'anio_actual') {
      return { tipo: 'anio_actual', desde: `${current.getUTCFullYear()}-01`, hasta: currentMonth };
    }
    if (filtros.rango === 'personalizado') {
      if (!filtros.desde || !filtros.hasta) {
        throw validationError('Los filtros personalizado requieren desde y hasta.');
      }
      if (!parseMonth(filtros.desde) || !parseMonth(filtros.hasta)) {
        throw validationError('Los filtros desde y hasta deben tener formato YYYY-MM.');
      }
      if (filtros.desde > filtros.hasta) {
        throw validationError('El filtro desde no puede ser posterior a hasta.');
      }
      if (filtros.desde > currentMonth || filtros.hasta > currentMonth) {
        throw validationError('El rango personalizado no puede incluir fechas posteriores al mes actual.');
      }
      return { tipo: 'personalizado', desde: filtros.desde, hasta: filtros.hasta };
    }

    const start = addMonths(current, -11);
    return { tipo: 'ultimos_12', desde: monthKey(start), hasta: currentMonth };
  }

  async obtenerReporte(locadorId: number, filtros: FiltrosReporteCobrosDTO): Promise<ReporteCobrosDTO> {
    const now = this.now();
    const rango = this.normalizarRango(filtros, now);
    const mesActual = monthKey(fechaActualCalendario(now));
    const aclaracionMesesFuturos = rango.hasta > mesActual
      ? 'Los meses posteriores al actual muestran períodos previstos; no representan cobros proyectados.'
      : null;

    if (filtros.id_inmueble !== undefined && !await this.repository.isPropertyOwned(locadorId, filtros.id_inmueble)) {
      throw validationError('La propiedad no pertenece al locador autenticado.');
    }

    const previous = previousRange(rango.desde, rango.hasta);
    const [records, previousRecords] = await Promise.all([
      this.repository.findByLocadorId(locadorId, rango.desde, rango.hasta, filtros.id_inmueble),
      this.repository.findByLocadorId(locadorId, previous.desde, previous.hasta, filtros.id_inmueble)
    ]);

    const currentPeriodos = this.calcularPeriodosConsistentes(records, now);
    const previousPeriodos = this.calcularPeriodosConsistentes(previousRecords, now);
    const finances = currentPeriodos.items;
    const previousFinances = previousPeriodos.items;

    const monthly = this.agregarMensual(finances, rango.desde, rango.hasta, now);
    const properties = this.agregarPropiedades(finances);

    const cobrado = money(finances.reduce((sum, item) => sum + item.cobrado, 0));
    const noCobrado = money(finances.reduce((sum, item) => sum + item.saldo, 0));
    const expected = cobrado + noCobrado;
    const previousCobrado = money(previousFinances.reduce((sum, item) => sum + item.cobrado, 0));
    const variation = previousCobrado === 0
      ? (cobrado === 0 ? 0 : null)
      : money(((cobrado - previousCobrado) / previousCobrado) * 100);

    return {
      rango,
      id_inmueble: filtros.id_inmueble ?? null,
      resumen: {
        cobrado_en_periodo: cobrado,
        no_cobrado: noCobrado,
        promedio_mensual: money(cobrado / countMonths(rango.desde, rango.hasta)),
        cobrabilidad: expected === 0 ? 0 : money((cobrado / expected) * 100),
        variacion_cobrado: variation,
        periodos_inconsistentes_omitidos:
          currentPeriodos.omitidos + previousPeriodos.omitidos
      },
      mensual: monthly,
      por_propiedad: properties,
      cantidad_propiedades: properties.length,
      sin_datos: finances.length === 0,
      aclaracion_meses_futuros: aclaracionMesesFuturos
    };
  }

  private calcularPeriodosConsistentes(
    records: ReporteCobroRecordDTO[],
    now: Date
  ): { items: PeriodFinance[]; omitidos: number } {
    const items: PeriodFinance[] = [];
    let omitidos = 0;
    for (const record of records) {
      try {
        items.push(this.calcularPeriodo(record, now));
      } catch (error) {
        omitidos += 1;
        console.error('[US-28] Se omitió un período inconsistente del reporte.', {
          idPeriodo: record.id_periodo,
          error: error instanceof Error ? error.message : 'Error desconocido'
        });
      }
    }
    return { items, omitidos };
  }

  private calcularPeriodo(record: ReporteCobroRecordDTO, now: Date): PeriodFinance {
    const state = status(record, now);
    const cobro = record.cobro;
    if ((record.estado === 'pagado') !== Boolean(cobro)) {
      throw Object.assign(new Error(`El estado del período ${record.id_periodo} no coincide con sus cobros.`), { statusCode: 500 });
    }

    if (cobro && state !== 'pagado') {
      throw Object.assign(new Error(`El período ${record.id_periodo} tiene un cobro inconsistente.`), { statusCode: 500 });
    }

    const calcDate = cobro ? parseDateOnly(cobro.fecha_cobro) : fechaActualCalendario(now);
    if (!calcDate) {
      throw Object.assign(new Error(`El período ${record.id_periodo} tiene una fecha de cobro inválida.`), { statusCode: 500 });
    }

    const { intereses } = calcularInteresesMora(
      Number(record.monto_base_alquiler),
      Number(record.interes_diario_pct),
      Number(record.dias_gracia),
      record.fecha_vencimiento,
      calcDate
    );
    const exigible = money(Number(record.monto_base_alquiler) + intereses);
    const cobrado = cobro ? money(Number(cobro.monto)) : 0;

    if (cobro && Math.abs(cobrado - exigible) > 0.01) {
      throw Object.assign(new Error(`El cobro del período ${record.id_periodo} no coincide con el monto exigible.`), { statusCode: 500 });
    }

    return {
      record,
      state,
      exigible,
      cobrado,
      saldo: state === 'pagado' ? 0 : exigible,
      intereses: money(intereses)
    };
  }

  private agregarMensual(
    finances: PeriodFinance[],
    desde: string,
    hasta: string,
    _now: Date
  ): MesReporteCobrosDTO[] {
    const start = parseMonth(desde);
    const end = parseMonth(hasta);
    if (!start || !end) return [];

    const months: MesReporteCobrosDTO[] = [];
    for (let cursor = start; cursor <= end; cursor = addMonths(cursor, 1)) {
      months.push({
        periodo: monthKey(cursor),
        cobrado: 0,
        pendiente: 0,
        vencido: 0,
        esperado: 0,
        estado: 'Sin datos',
        cantidad_periodos: 0
      });
    }

    const byMonth = new Map(months.map(month => [month.periodo, month]));
    for (const item of finances) {
      const month = byMonth.get(item.record.periodo);
      if (!month) continue;
      month.cantidad_periodos += 1;
      if (item.state === 'pagado') month.cobrado += item.cobrado;
      if (item.state === 'pendiente') month.pendiente += item.exigible;
      if (item.state === 'vencido') month.vencido += item.exigible;
      month.esperado = money(month.cobrado + month.pendiente + month.vencido);
      month.cobrado = money(month.cobrado);
      month.pendiente = money(month.pendiente);
      month.vencido = money(month.vencido);
    }

    for (const month of months) {
      if (month.cantidad_periodos === 0) {
        month.estado = 'Sin datos';
      } else {
        const items = finances.filter(item => item.record.periodo === month.periodo);
        if (items.some(item => item.state === 'vencido')) month.estado = 'Vencido';
        else if (items.some(item => item.state === 'pendiente')) month.estado = 'Pendiente';
        else month.estado = 'Pagado';
      }
    }
    return months;
  }

  private agregarPropiedades(finances: PeriodFinance[]): PropiedadReporteCobrosDTO[] {
    const grouped = new Map<number, { property: ReporteCobroRecordDTO['inmueble']; items: PeriodFinance[] }>();
    for (const item of finances) {
      const existing = grouped.get(item.record.inmueble.id);
      if (existing) existing.items.push(item);
      else grouped.set(item.record.inmueble.id, { property: item.record.inmueble, items: [item] });
    }

    return [...grouped.entries()].map(([, value]) => {
      const cobrado = money(value.items.reduce((sum, item) => sum + item.cobrado, 0));
      const esperado = money(value.items.reduce((sum, item) => sum + item.exigible, 0));
      const pagados = value.items.filter(item => item.state === 'pagado').length;
      const vencidos = value.items.filter(item => item.state === 'vencido').length;
      const pendientes = value.items.filter(item => item.state === 'pendiente').length;
      const recargados = value.items.filter(item => item.intereses > 0).length;
      return {
        id_inmueble: value.property.id,
        propiedad: {
          direccion: value.property.direccion,
          numero: value.property.numero,
          piso: value.property.piso,
          barrio: value.property.barrio,
          ciudad: value.property.ciudad
        },
        cobrado,
        esperado,
        porcentaje_cobrado: esperado === 0 ? 0 : money((cobrado / esperado) * 100),
        periodos_pagados: pagados,
        periodos_totales: value.items.length,
        periodos_vencidos: vencidos,
        periodos_pendientes: pendientes,
        periodos_recargados: recargados,
        periodos_anulados: 0
      };
    });
  }
}

export const reporteCobroService = new ReporteCobroService();
