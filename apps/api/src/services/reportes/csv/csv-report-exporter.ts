// Serializador CSV común a US-28 y US-29.

import type { CsvCell, CsvReportDocument, CsvReportFile, ICsvReportExporter } from './csv-report.dto';

function safeFilename(filename: string): string {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]*\.csv$/.test(filename)) {
    throw new Error('El nombre del archivo CSV no es válido.');
  }
  return filename;
}

export class CsvReportExporter implements ICsvReportExporter {
  exportar(document: CsvReportDocument): CsvReportFile {
    this.validarDocumento(document);

    // Microsoft Excel puede ignorar el punto y coma según la configuración regional.
    // sep=; indica explícitamente el delimitador al abrir el archivo.
    const lines: string[] = ['sep=;', this.serializarFila([document.title])];
    for (const section of document.sections) {
      lines.push('');
      if (section.title) lines.push(this.serializarFila([section.title]));
      lines.push(this.serializarFila(section.headers));
      lines.push(...section.rows.map(row => this.serializarFila(row)));
    }

    return {
      buffer: Buffer.from(`\ufeff${lines.join('\r\n')}`, 'utf8'),
      filename: safeFilename(document.filename)
    };
  }

  validarDocumento(document: CsvReportDocument): void {
    if (!document.title.trim() || !document.sections.length) {
      throw new Error('El documento CSV debe incluir título y al menos una sección.');
    }
    safeFilename(document.filename);

    for (const section of document.sections) {
      if (!section.headers.length || section.rows.some(row => row.length !== section.headers.length)) {
        throw new Error('Las filas CSV deben coincidir con la cantidad de columnas del encabezado.');
      }
    }
  }

  serializarFila(values: readonly CsvCell[]): string {
    return values.map(value => this.serializarCelda(value)).join(';');
  }

  serializarCelda(value: CsvCell): string {
    if (value === null) return '';
    const text = typeof value === 'number'
      ? Number.isInteger(value)
        ? String(value)
        : new Intl.NumberFormat('es-AR', { useGrouping: false, maximumFractionDigits: 20 }).format(value)
      : String(value);
    const protectedText = typeof value === 'string' && /^[\s]*[=+@\-\t\r]/.test(text)
      ? `'${text}`
      : text;
    return /[;"\r\n]/.test(protectedText)
      ? `"${protectedText.replace(/"/g, '""')}"`
      : protectedText;
  }
}

export const csvReportExporter = new CsvReportExporter();