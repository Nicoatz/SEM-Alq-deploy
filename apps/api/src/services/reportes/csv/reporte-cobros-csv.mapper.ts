// Adapta el DTO de US-28 al documento CSV compartido; no calcula métricas.

import type { ReporteCobrosDTO } from '../../../dtos';
import type { CsvReportDocument } from './csv-report.dto';

export class ReporteCobrosCsvMapper {
  toDocument(reporte: ReporteCobrosDTO): CsvReportDocument {
    const properties = reporte.por_propiedad.map(item => [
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

    return {
      title: 'Reporte de cobros',
      filename: `rentar-cobros-${reporte.rango.desde}_${reporte.rango.hasta}.csv`,
      sections: [
        {
          title: 'Resumen',
          headers: ['Indicador', 'Valor'],
          rows: [
            ['Rango', `${reporte.rango.desde} a ${reporte.rango.hasta}`],
            ['Propiedad', reporte.id_inmueble ?? 'Todas las propiedades'],
            ['Cobrado en el período', reporte.resumen.cobrado_en_periodo],
            ['No cobrado', reporte.resumen.no_cobrado],
            ['Promedio mensual', reporte.resumen.promedio_mensual],
            ['Cobrabilidad', reporte.resumen.cobrabilidad]
          ]
        },
        {
          title: 'Actividad mensual',
          headers: ['Mes', 'Cobrado', 'Pendiente', 'Vencido', 'Esperado', 'Estado', 'Cantidad períodos'],
          rows: reporte.mensual.map(item => [
            item.periodo, item.cobrado, item.pendiente, item.vencido,
            item.esperado, item.estado, item.cantidad_periodos
          ])
        },
        {
          title: 'Por propiedad',
          headers: ['Propiedad', 'Cobrado', 'Esperado', 'Porcentaje cobrado', 'Pagados', 'Totales', 'Vencidos', 'Pendientes', 'Recargados'],
          rows: properties
        },
        ...(reporte.sin_datos ? [{
          title: 'Estado',
          headers: ['Información'],
          rows: [['No hay datos para mostrar en el período seleccionado']]
        }] : [])
      ]
    };
  }
}

export const reporteCobrosCsvMapper = new ReporteCobrosCsvMapper();