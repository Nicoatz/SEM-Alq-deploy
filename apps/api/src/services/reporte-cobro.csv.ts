// Exportación CSV de US-28. Recibe el DTO ya agregado y autorizado por el service.

import type { ReporteCobrosDTO } from '../dtos';

function csvValue(value: string | number): string {
  const text = String(value);
  return /[;"\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function generarReporteCobrosCsv(reporte: ReporteCobrosDTO): { buffer: Buffer; filename: string } {
  const rows: Array<Array<string | number>> = [
    ['Reporte de cobros'],
    ['Rango', reporte.rango.desde, reporte.rango.hasta],
    ['Propiedad', reporte.id_inmueble ?? 'Todas las propiedades'],
    ['Cobrado en el período', reporte.resumen.cobrado_en_periodo],
    ['No cobrado', reporte.resumen.no_cobrado],
    ['Promedio mensual', reporte.resumen.promedio_mensual],
    ['Cobrabilidad', reporte.resumen.cobrabilidad],
    [],
    ['Mes', 'Cobrado', 'Pendiente', 'Vencido', 'Esperado', 'Estado', 'Cantidad períodos']
  ];

  for (const mes of reporte.mensual) {
    rows.push([mes.periodo, mes.cobrado, mes.pendiente, mes.vencido, mes.esperado, mes.estado, mes.cantidad_periodos]);
  }

  rows.push([], ['Propiedad', 'Cobrado', 'Esperado', 'Porcentaje cobrado', 'Pagados', 'Totales', 'Vencidos', 'Pendientes', 'Recargados']);
  for (const item of reporte.por_propiedad) {
    rows.push([
      `${item.propiedad.direccion} ${item.propiedad.numero}${item.propiedad.piso ? `, piso ${item.propiedad.piso}` : ''}, ${item.propiedad.barrio}, ${item.propiedad.ciudad}`,
      item.cobrado,
      item.esperado,
      item.porcentaje_cobrado,
      item.periodos_pagados,
      item.periodos_totales,
      item.periodos_vencidos,
      item.periodos_pendientes,
      item.periodos_recargados
    ]);
  }

  if (reporte.sin_datos) rows.push([], ['No hay datos para mostrar en el período seleccionado']);

  const content = '\ufeff' + rows.map(row => row.map(csvValue).join(';')).join('\r\n');
  return {
    buffer: Buffer.from(content, 'utf8'),
    filename: `rentar-cobros-${reporte.rango.desde}_${reporte.rango.hasta}.csv`
  };
}
