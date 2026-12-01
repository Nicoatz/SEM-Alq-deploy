// US-28 · Controller de reportes agregados y exportación CSV de cobros.

import type { NextFunction, Request, Response } from 'express';
import type { ApiResponse, FiltrosReporteCobrosDTO, ReporteCobrosDTO } from '../dtos';
import type { AuthenticatedUser } from '../gateway/middlewares/auth.middleware';
import { reporteCobroService } from '../services/reporte-cobro.service';
import { generarReporteCobrosCsv } from '../services/reporte-cobro.csv';

const TIPOS_RANGO = ['ultimos_12', 'ultimos_6', 'anio_actual', 'personalizado'] as const;

function usuarioAutenticado(req: Request): AuthenticatedUser | null {
  return (req as Request & { user?: AuthenticatedUser }).user ?? null;
}

function validationError(message: string): Error & { statusCode: number } {
  return Object.assign(new Error(message), { statusCode: 400 });
}

function parseFilters(req: Request): FiltrosReporteCobrosDTO {
  const rangoValue = req.query.rango === undefined ? 'ultimos_12' : req.query.rango;
  if (typeof rangoValue !== 'string' || !TIPOS_RANGO.includes(rangoValue as (typeof TIPOS_RANGO)[number])) {
    throw validationError(`El rango debe ser uno de: ${TIPOS_RANGO.join(', ')}.`);
  }

  const rango = rangoValue as FiltrosReporteCobrosDTO['rango'];
  const desde = req.query.desde === undefined ? undefined : String(req.query.desde);
  const hasta = req.query.hasta === undefined ? undefined : String(req.query.hasta);

  if (rango !== 'personalizado' && (desde !== undefined || hasta !== undefined)) {
    throw validationError('Los filtros desde y hasta solo se usan con rango personalizado.');
  }

  let idInmueble: number | undefined;
  if (req.query.id_inmueble !== undefined) {
    if (typeof req.query.id_inmueble !== 'string' || !/^\d+$/.test(req.query.id_inmueble)) {
      throw validationError('El filtro id_inmueble debe ser un entero positivo.');
    }
    idInmueble = Number(req.query.id_inmueble);
    if (!Number.isSafeInteger(idInmueble) || idInmueble <= 0) {
      throw validationError('El filtro id_inmueble debe ser un entero positivo.');
    }
  }

  return { rango, desde, hasta, id_inmueble: idInmueble };
}

export class ReporteCobroController {
  async obtener(req: Request, res: Response<ApiResponse<ReporteCobrosDTO>>, next: NextFunction): Promise<void> {
    try {
      const user = usuarioAutenticado(req);
      if (!user) {
        res.status(401).json({ success: false, error: 'No autorizado.' });
        return;
      }
      const data = await reporteCobroService.obtenerReporte(user.id, parseFilters(req));
      res.status(200).json({ success: true, message: 'Reporte de cobros obtenido.', data });
    } catch (error) {
      next(error);
    }
  }

  async csv(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const user = usuarioAutenticado(req);
      if (!user) {
        res.status(401).json({ success: false, error: 'No autorizado.' });
        return;
      }
      const reporte = await reporteCobroService.obtenerReporte(user.id, parseFilters(req));
      const archivo = generarReporteCobrosCsv(reporte);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${archivo.filename}"`);
      res.status(200).send(archivo.buffer);
    } catch (error) {
      next(error);
    }
  }
}

export const reporteCobroController = new ReporteCobroController();
