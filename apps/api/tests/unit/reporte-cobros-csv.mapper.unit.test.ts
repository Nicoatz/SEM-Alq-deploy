import type { ReporteCobrosDTO } from '../../src/dtos';
import { reporteCobrosCsvMapper } from '../../src/services/reportes/csv/reporte-cobros-csv.mapper';
import { csvReportExporter } from '../../src/services/reportes/csv/csv-report-exporter';

describe('ReporteCobrosCsvMapper', () => {
  it('exporta dirección y valores decimales legibles por Excel en español', () => {
    const report: ReporteCobrosDTO = {
      rango: { tipo: 'personalizado', desde: '2026-09', hasta: '2026-09' },
      id_inmueble: 77,
      resumen: {
        cobrado_en_periodo: 100000.5,
        no_cobrado: 10250.25,
        promedio_mensual: 100000.5,
        cobrabilidad: 90.7,
        variacion_cobrado: null,
        periodos_inconsistentes_omitidos: 0
      },
      mensual: [{
        periodo: '2026-09',
        cobrado: 100000.5,
        pendiente: 0,
        vencido: 10250.25,
        esperado: 110250.75,
        estado: 'Vencido',
        cantidad_periodos: 2
      }],
      por_propiedad: [{
        id_inmueble: 77,
        propiedad: {
          direccion: 'Obispo Trejo',
          numero: 1200,
          piso: null,
          barrio: 'Nueva Córdoba',
          ciudad: 'Córdoba'
        },
        cobrado: 100000.5,
        esperado: 110250.75,
        porcentaje_cobrado: 90.7,
        periodos_pagados: 1,
        periodos_totales: 2,
        periodos_vencidos: 1,
        periodos_pendientes: 0,
        periodos_recargados: 0,
        periodos_anulados: 0
      }],
      cantidad_propiedades: 1,
      sin_datos: false,
      aclaracion_meses_futuros: null
    };

    const file = csvReportExporter.exportar(reporteCobrosCsvMapper.toDocument(report));
    const csv = file.buffer.toString('utf8');

    expect(csv).toContain('Obispo Trejo 1200, Nueva Córdoba, Córdoba');
    expect(csv).toContain('100000,5');
    expect(csv).toContain('Cobrabilidad (%)');
    expect(csv).toContain('90,7');
    expect(csv).not.toContain('77');
  });
});