// US-29 · Endpoints administrativos para reporte agregado y exportación CSV.

import type { NextFunction, Request, Response } from 'express';
import type { ApiResponse, ReporteUsoDTO } from '../dtos';
import type { AuthenticatedUser } from '../gateway/middlewares/auth.middleware';
import { reporteUsoService } from '../services/reporte-uso.service';
import { csvReportExporter } from '../services/reportes/csv/csv-report-exporter';
import { reporteUsoCsvMapper } from '../services/reportes/csv/reporte-uso-csv.mapper';

function usuarioAutenticado(req: Request): AuthenticatedUser | null {
  return (req as Request & { user?: AuthenticatedUser }).user ?? null;
}

export class ReporteUsoController {
  async obtener(
    req: Request,
    res: Response<ApiResponse<ReporteUsoDTO>>,
    next: NextFunction
  ): Promise<void> {
    try {
      if (!usuarioAutenticado(req)) {
        res.status(401).json({ success: false, error: 'No autorizado.' });
        return;
      }

      const data = await reporteUsoService.obtenerReporte();
      res.status(200).json({ success: true, message: 'Reporte de uso obtenido.', data });
    } catch (error) {
      next(error);
    }
  }

  async exportarCsv(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!usuarioAutenticado(req)) {
        res.status(401).json({ success: false, error: 'No autorizado.' });
        return;
      }

      const reporte = await reporteUsoService.obtenerReporte();
      const document = reporteUsoCsvMapper.toDocument(reporte);
      const file = csvReportExporter.exportar(document);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
      res.status(200).send(file.buffer);
    } catch (error) {
      next(error);
    }
  }
}

export const reporteUsoController = new ReporteUsoController();