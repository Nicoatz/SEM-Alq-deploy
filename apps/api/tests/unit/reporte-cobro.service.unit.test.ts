import { ReporteCobroService } from '../../src/services/reporte-cobro.service';
import type { ReporteCobroRecordDTO } from '../../src/dtos';
import type { IReporteCobroRepository } from '../../src/repositories/reporte-cobro.repository';

function makeRecord(overrides: Partial<ReporteCobroRecordDTO> = {}): ReporteCobroRecordDTO {
  return {
    id_periodo: 1,
    id_contrato: 2,
    periodo: '2026-09',
    fecha_vencimiento: '2099-09-10',
    monto_base_alquiler: 100000,
    interes_diario_pct: 0,
    dias_gracia: 0,
    estado: 'pendiente',
    inmueble: {
      id: 3,
      direccion: 'Obispo Trejo',
      numero: 1200,
      piso: null,
      barrio: 'Nueva Córdoba',
      ciudad: 'Córdoba'
    },
    cobro: null,
    ...overrides
  };
}

function makeRepository(records: ReporteCobroRecordDTO[]): IReporteCobroRepository & {
  findByLocadorId: jest.Mock;
} {
  return {
    findByLocadorId: jest.fn(async (_id: number, desde: string, hasta: string) =>
      records.filter(record => record.periodo >= desde && record.periodo <= hasta)),
    isPropertyOwned: jest.fn(async () => true)
  };
}

describe('ReporteCobroService', () => {
  it('corta Año en curso en el mes actual', () => {
    const service = new ReporteCobroService(makeRepository([]), () => new Date('2026-09-10T15:00:00.000Z'));

    expect(service.normalizarRango({ rango: 'anio_actual' }, new Date('2026-09-10T15:00:00.000Z')))
      .toEqual({ tipo: 'anio_actual', desde: '2026-01', hasta: '2026-09' });
  });

  it('rechaza fechas posteriores al mes actual en rangos personalizados', () => {
    const service = new ReporteCobroService(makeRepository([]), () => new Date('2026-09-10T15:00:00.000Z'));

    expect(() => service.normalizarRango(
      { rango: 'personalizado', desde: '2026-09', hasta: '2026-10' },
      new Date('2026-09-10T15:00:00.000Z')
    )).toThrow('El rango personalizado no puede incluir fechas posteriores al mes actual.');
  });

  it('permite seleccionar el mes actual como fin del rango personalizado', () => {
    const service = new ReporteCobroService(makeRepository([]), () => new Date('2026-09-10T15:00:00.000Z'));

    expect(service.normalizarRango(
      { rango: 'personalizado', desde: '2026-08', hasta: '2026-09' },
      new Date('2026-09-10T15:00:00.000Z')
    )).toEqual({ tipo: 'personalizado', desde: '2026-08', hasta: '2026-09' });
  });

  it('omite y registra períodos inconsistentes sin cancelar el reporte', async () => {
    const repository = makeRepository([
      makeRecord({ id_periodo: 10, periodo: '2026-09' }),
      makeRecord({ id_periodo: 11, periodo: '2026-09', estado: 'pagado' })
    ]);
    const logger = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const service = new ReporteCobroService(repository, () => new Date('2026-09-10T15:00:00.000Z'));

    try {
      const report = await service.obtenerReporte(7, { rango: 'anio_actual' });
      expect(report.resumen.no_cobrado).toBe(100000);
      expect(report.resumen.periodos_inconsistentes_omitidos).toBe(1);
      expect(report.mensual.find(month => month.periodo === '2026-09')?.cantidad_periodos).toBe(1);
      expect(logger).toHaveBeenCalledWith('[US-28] Se omitió un período inconsistente del reporte.', expect.objectContaining({ idPeriodo: 11 }));
    } finally {
      logger.mockRestore();
    }
  });

  it('no marca vencido un período hasta que cambie el día en Córdoba', async () => {
    const record = makeRecord({ periodo: '2026-12', fecha_vencimiento: '2026-12-01' });
    const service = new ReporteCobroService(
      makeRepository([record]),
      () => new Date('2026-12-02T00:30:00.000Z')
    );

    const report = await service.obtenerReporte(7, { rango: 'ultimos_6' });
    const december = report.mensual.find(month => month.periodo === '2026-12');

    expect(december).toMatchObject({ pendiente: 100000, vencido: 0 });
  });
});