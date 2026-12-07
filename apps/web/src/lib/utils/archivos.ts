/**
 * archivos.ts — bajar un archivo generado en el navegador.
 *
 * Qué es: guarda un `Blob` (un PDF o un CSV que trajo un service) con su
 * nombre, como si fuera la descarga de un link.
 * Quién lo usa: el comprobante (US-10, `components/cobros/HojaComprobante.tsx`)
 * y "Exportar a CSV" de los reportes (US-28, `components/reportes/ReporteCobros.tsx`).
 */

/** Baja un archivo con su nombre. Solo en el navegador. */
export function guardarArchivo(archivo: Blob, nombre: string): void {
  const url = URL.createObjectURL(archivo)
  const enlace = document.createElement('a')
  enlace.href = url
  enlace.download = nombre
  enlace.click()
  URL.revokeObjectURL(url)
}
