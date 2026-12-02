// Compatibilidad de US-28 sobre el exportador CSV común a los reportes.

import type { ReporteCobrosDTO } from '../dtos';
import { csvReportExporter } from './reportes/csv/csv-report-exporter';
import { reporteCobrosCsvMapper } from './reportes/csv/reporte-cobros-csv.mapper';

export function generarReporteCobrosCsv(reporte: ReporteCobrosDTO): { buffer: Buffer; filename: string } {
  return csvReportExporter.exportar(reporteCobrosCsvMapper.toDocument(reporte));
}
