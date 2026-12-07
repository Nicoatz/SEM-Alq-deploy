import { ReporteUsoService } from '../../src/services/reporte-uso.service';
import type { IReporteUsoRepository } from '../../src/repositories/reporte-uso.repository';

const rawReport = {
  totales: {
    usuarios_registrados: 100,
    propiedades_publicadas: 20,
    contratos_vigentes: 8,
    pagos_procesados_mes: 4
  },
  meses: [
    { mes: '2026-05', altas: 0, publicaciones: 0, contratos_firmados: 0 },
    { mes: '2026-06', altas: 1, publicaciones: 1, contratos_firmados: 0 },
    { mes: '2026-07', altas: 1, publicaciones: 0, contratos_firmados: 1 },
    { mes: '2026-08', altas: 2, publicaciones: 1, contratos_firmados: 1 },
    { mes: '2026-09', altas: 1, publicaciones: 1, contratos_firmados: 0 },
    { mes: '2026-10', altas: 2, publicaciones: 0, contratos_firmados: 1 },
    { mes: '2026-11', altas: 3, publicaciones: 2, contratos_firmados: 2 },
    { mes: '2026-12', altas: 4, publicaciones: 1, contratos_firmados: 3 }
  ],
  beneficios: {
    dias_promedio_aceptacion_a_firma: 5.257,
    casos_con_fechas_validas: 3,
    contratos_firma_remota: 2,
    contratos_firmados: 3,
    porcentaje_firma_remota: 66.666
  },
  embudo: {
    visitantes_buscaron: 200,
    usuarios_registrados: 14,
    usuarios_con_solicitud: 8,
    solicitudes_aceptadas: 4,
    contratos_firmados: 3,
    contratos_con_garante: 2
  },
  datos_historicos_incompletos: false,
  fuentes_no_instrumentadas: []
};

function makeRepository(data: unknown = rawReport): IReporteUsoRepository {
  return {
    obtenerReporteAgregado: jest.fn(async () => data),
    registrarBusqueda: jest.fn(async () => true)
  };
}

describe('ReporteUsoService', () => {
  it('arma seis meses, variaciones y nota de mes incompleto desde una fecha fija', async () => {
    const repository = makeRepository();
    const service = new ReporteUsoService(repository, () => new Date('2026-12-02T15:00:00.000Z'));

    const result = await service.obtenerReporte();

    expect(result.periodo.desde).toBe('2026-07');
    expect(result.periodo.hasta).toBe('2026-12');
    expect(result.periodo.dias_transcurridos_mes_actual).toBe(2);
    expect(result.periodo.dias_totales_mes_actual).toBe(31);
    expect(result.periodo.mes_actual_incompleto).toBe(true);
    expect(result.actividad.meses).toHaveLength(6);
    expect(result.actividad.variaciones).toEqual({
      altas_pct: 33.33,
      publicaciones_pct: -50,
      contratos_firmados_pct: 50
    });
    expect(repository.obtenerReporteAgregado).toHaveBeenCalledWith('2026-05', '2026-12');
  });

  it('representa variación no calculable con null cuando el mes anterior fue cero', async () => {
    const source = structuredClone(rawReport);
    source.meses[6] = { ...source.meses[6], altas: 0, publicaciones: 0, contratos_firmados: 0 };
    source.meses[7] = { ...source.meses[7], altas: 1, publicaciones: 0, contratos_firmados: 0 };
    const service = new ReporteUsoService(makeRepository(source), () => new Date('2026-12-02T15:00:00.000Z'));

    const result = await service.obtenerReporte();

    expect(result.actividad.variaciones.altas_pct).toBeNull();
    expect(result.actividad.variaciones.publicaciones_pct).toBe(0);
    expect(result.actividad.variaciones.contratos_firmados_pct).toBe(0);
  });

  it('rechaza una agregación que no contiene los siete meses necesarios', async () => {
    const source = { ...rawReport, meses: rawReport.meses.slice(1) };
    const service = new ReporteUsoService(makeRepository(source), () => new Date('2026-12-02T15:00:00.000Z'));

    await expect(service.obtenerReporte()).rejects.toMatchObject({ statusCode: 500 });
  });
});