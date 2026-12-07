/**
 * Controlador de notificaciones (US-22 y US-23): valida los parámetros y arma la respuesta.
 */
import type { NextFunction, Request, Response } from 'express';

import { TIPOS_POR_CATEGORIA } from '../dtos';
import type {
  ApiResponse,
  CantidadNoLeidasDTO,
  CategoriaNotificacionDTO,
  EstadoFiltroNotificacionDTO,
  MarcarTodasLeidasDTO,
  NotificacionDTO,
  NotificacionesResultadoDTO,
} from '../dtos';
import type { AuthenticatedUser } from '../gateway/middlewares/auth.middleware';
import { NotificacionService, notificacionService } from '../services/notificacion.service';

const ESTADOS: readonly EstadoFiltroNotificacionDTO[] = ['todas', 'no_leidas'];

function usuarioAutenticado(req: Request): AuthenticatedUser {
  // Las rutas pasan por `authenticateGateway`; el service igual verifica la sesión.
  return (req as Request & { user: AuthenticatedUser }).user;
}

function errorDeValidacion(message: string): Error & { statusCode: number } {
  return Object.assign(new Error(message), { statusCode: 400 });
}

function enteroPositivo(valor: unknown, nombre: string, maximo = Number.MAX_SAFE_INTEGER): number | undefined {
  if (valor === undefined) return undefined;
  const numero = typeof valor === 'string' && /^\d+$/.test(valor) ? Number(valor) : NaN;
  if (!Number.isSafeInteger(numero) || numero < 1 || numero > maximo) {
    throw errorDeValidacion(`El parámetro ${nombre} no es válido.`);
  }
  return numero;
}

function estadoOpcional(valor: unknown): EstadoFiltroNotificacionDTO | undefined {
  if (valor === undefined) return undefined;
  if (typeof valor !== 'string' || !ESTADOS.includes(valor as EstadoFiltroNotificacionDTO)) {
    throw errorDeValidacion(`El estado debe ser uno de: ${ESTADOS.join(', ')}.`);
  }
  return valor as EstadoFiltroNotificacionDTO;
}

function categoriaOpcional(valor: unknown): CategoriaNotificacionDTO | undefined {
  if (valor === undefined) return undefined;
  const categorias = Object.keys(TIPOS_POR_CATEGORIA);
  if (typeof valor !== 'string' || !categorias.includes(valor)) {
    throw errorDeValidacion(`La categoría debe ser una de: ${categorias.join(', ')}.`);
  }
  return valor as CategoriaNotificacionDTO;
}

export class NotificacionController {
  constructor(private readonly service: NotificacionService = notificacionService) {}

  async listar(
    req: Request,
    res: Response<ApiResponse<NotificacionesResultadoDTO>>,
    next: NextFunction
  ): Promise<void> {
    try {
      const data = await this.service.listar(usuarioAutenticado(req), {
        estado: estadoOpcional(req.query.estado),
        categoria: categoriaOpcional(req.query.categoria),
        page: enteroPositivo(req.query.page, 'page', 100_000),
        limit: enteroPositivo(req.query.limit, 'limit', 100),
      });
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  async contarNoLeidas(
    req: Request,
    res: Response<ApiResponse<CantidadNoLeidasDTO>>,
    next: NextFunction
  ): Promise<void> {
    try {
      const noLeidas = await this.service.contarNoLeidas(usuarioAutenticado(req));
      res.status(200).json({ success: true, data: { no_leidas: noLeidas } });
    } catch (error) {
      next(error);
    }
  }

  async marcarLeida(
    req: Request<{ id: string }>,
    res: Response<ApiResponse<NotificacionDTO>>,
    next: NextFunction
  ): Promise<void> {
    try {
      const id = enteroPositivo(req.params.id, 'id') as number;
      const data = await this.service.marcarLeida(usuarioAutenticado(req as unknown as Request), id);
      res.status(200).json({ success: true, message: 'Notificación marcada como leída.', data });
    } catch (error) {
      next(error);
    }
  }

  async marcarTodasLeidas(
    req: Request,
    res: Response<ApiResponse<MarcarTodasLeidasDTO>>,
    next: NextFunction
  ): Promise<void> {
    try {
      const actualizadas = await this.service.marcarTodasLeidas(usuarioAutenticado(req));
      res.status(200).json({
        success: true,
        message: 'Notificaciones marcadas como leídas.',
        data: { actualizadas },
      });
    } catch (error) {
      next(error);
    }
  }
}

export const notificacionController = new NotificacionController();
