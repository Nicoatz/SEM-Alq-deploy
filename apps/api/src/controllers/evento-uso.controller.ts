// US-29 · Recepción mínima de búsquedas anónimas para el embudo.

import type { NextFunction, Request, Response } from 'express';
import type { ApiResponse } from '../dtos';
import { reporteUsoService } from '../services/reporte-uso.service';

function validationError(message: string): Error & { statusCode: number } {
  return Object.assign(new Error(message), { statusCode: 400 });
}

function bodyString(body: unknown, key: string): string {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw validationError('El cuerpo del evento no es válido.');
  }
  const value = (body as Record<string, unknown>)[key];
  if (typeof value !== 'string') throw validationError('El cuerpo del evento no es válido.');
  return value;
}

export class EventoUsoController {
  async registrarBusqueda(
    req: Request,
    res: Response<ApiResponse<null>>,
    next: NextFunction
  ): Promise<void> {
    try {
      await reporteUsoService.registrarBusqueda(
        bodyString(req.body, 'visitor_id'),
        bodyString(req.body, 'idempotency_key')
      );
      res.status(202).json({ success: true, message: 'Evento aceptado.', data: null });
    } catch (error) {
      next(error);
    }
  }
}

export const eventoUsoController = new EventoUsoController();