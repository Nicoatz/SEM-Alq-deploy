import { CsvReportExporter } from '../../src/services/reportes/csv/csv-report-exporter';
import type { CsvReportDocument } from '../../src/services/reportes/csv/csv-report.dto';

describe('CsvReportExporter', () => {
  const exporter = new CsvReportExporter();

  it('serializa secciones con BOM, delimitador estable y escape de celdas', () => {
    const document: CsvReportDocument = {
      title: 'Reporte de uso',
      filename: 'rentar-reporte-uso-2026-12.csv',
      sections: [{
        title: 'Actividad',
        headers: ['Mes', 'Nota'],
        rows: [['2026-12', 'Tiene; separador "y comillas"']]
      }]
    };

    const result = exporter.exportar(document);
    const csv = result.buffer.toString('utf8');

    expect(result.filename).toBe(document.filename);
    expect(csv.startsWith('\ufeff')).toBe(true);
    expect(csv).toContain('\ufeffsep=;');
    expect(csv).toContain('2026-12;"Tiene; separador ""y comillas"""');
  });

  it('neutraliza fórmulas de hoja de cálculo y rechaza filas mal formadas', () => {
    expect(exporter.serializarCelda('=HYPERLINK("x")')).toBe('"\'=HYPERLINK(""x"")"');
    expect(() => exporter.exportar({
      title: 'Inválido',
      filename: 'reporte.csv',
      sections: [{ title: null, headers: ['A', 'B'], rows: [['solo una']] }]
    })).toThrow('Las filas CSV deben coincidir con la cantidad de columnas del encabezado.');
  });
});