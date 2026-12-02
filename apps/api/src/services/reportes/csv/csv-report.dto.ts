// Modelo genérico de archivo CSV. Los adaptadores de cada reporte definen sus columnas.

export type CsvCell = string | number | boolean | null;

export interface CsvReportSection {
  title: string | null;
  headers: string[];
  rows: CsvCell[][];
}

export interface CsvReportDocument {
  title: string;
  filename: string;
  sections: CsvReportSection[];
}

export interface CsvReportFile {
  buffer: Buffer;
  filename: string;
}

export interface ICsvReportExporter {
  exportar(document: CsvReportDocument): CsvReportFile;
}