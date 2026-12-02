// Adapta el DTO agregado de US-29 a secciones CSV; no vuelve a calcular métricas.

import type { ReporteUsoDTO } from '../../../dtos';
import type { CsvReportDocument } from './csv-report.dto';

export class ReporteUsoCsvMapper {
  toDocument(reporte: ReporteUsoDTO): CsvReportDocument {
    return {
      title: 'Reporte de uso de RentAR',
      filename: `rentar-reporte-uso-${reporte.periodo.hasta}.csv`,
      sections: [
        {
          title: 'Totales históricos',
          headers: ['Indicador', 'Cantidad'],
          rows: [
            ['Usuarios registrados', reporte.totales.usuarios_registrados],
            ['Propiedades publicadas', reporte.totales.propiedades_publicadas],
            ['Contratos vigentes', reporte.totales.contratos_vigentes],
            ['Pagos procesados en el mes', reporte.totales.pagos_procesados_mes]
          ]
        },
        {
          title: 'Actividad mensual',
          headers: ['Mes', 'Altas', 'Publicaciones', 'Contratos firmados'],
          rows: reporte.actividad.meses.map(month => [
            month.mes, month.altas, month.publicaciones, month.contratos_firmados
          ])
        },
        {
          title: 'Variación mensual porcentual',
          headers: ['Métrica', 'Variación porcentual'],
          rows: [
            ['Altas', reporte.actividad.variaciones.altas_pct],
            ['Publicaciones', reporte.actividad.variaciones.publicaciones_pct],
            ['Contratos firmados', reporte.actividad.variaciones.contratos_firmados_pct]
          ]
        },
        {
          title: 'Beneficios esperados',
          headers: ['Indicador', 'Valor'],
          rows: [
            ['Días promedio entre aceptación y firma', reporte.beneficios.dias_promedio_aceptacion_a_firma],
            ['Casos con fechas válidas', reporte.beneficios.casos_con_fechas_validas],
            ['Contratos con firma remota', reporte.beneficios.contratos_firma_remota],
            ['Contratos firmados', reporte.beneficios.contratos_firmados],
            ['Porcentaje de firma remota', reporte.beneficios.porcentaje_firma_remota]
          ]
        },
        {
          title: 'Embudo del período',
          headers: ['Etapa', 'Cantidad'],
          rows: [
            ['Visitantes que buscaron', reporte.embudo.visitantes_buscaron],
            ['Usuarios registrados', reporte.embudo.usuarios_registrados],
            ['Usuarios que enviaron una solicitud', reporte.embudo.usuarios_con_solicitud],
            ['Solicitudes aceptadas', reporte.embudo.solicitudes_aceptadas],
            ['Contratos firmados', reporte.embudo.contratos_firmados],
            ['Contratos con garante', reporte.embudo.contratos_con_garante]
          ]
        },
        {
          title: 'Cobertura de datos',
          headers: ['Campo', 'Valor'],
          rows: [
            ['Desde', reporte.periodo.desde],
            ['Hasta', reporte.periodo.hasta],
            ['Mes actual incompleto', reporte.periodo.mes_actual_incompleto ? 'Sí' : 'No'],
            ['Días transcurridos', reporte.periodo.dias_transcurridos_mes_actual],
            ['Días totales del mes', reporte.periodo.dias_totales_mes_actual],
            ['Datos históricos incompletos', reporte.periodo.datos_historicos_incompletos ? 'Sí' : 'No'],
            ['Fuentes no instrumentadas', reporte.periodo.fuentes_no_instrumentadas.join(', ') || 'Ninguna']
          ]
        }
      ]
    };
  }
}

export const reporteUsoCsvMapper = new ReporteUsoCsvMapper();