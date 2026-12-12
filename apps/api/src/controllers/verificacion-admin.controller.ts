/**
 * Controlador de la revisión de verificaciones (US-46 y US-47): valida los parámetros y arma la respuesta.
 */
import type { NextFunction, Request, Response } from 'express';

import type {
  ApiResponse,
  DecisionVerificacionDTO,
  EstadoVerificacionDTO,
  FiltrosVerificacionesDTO,
  PendientesVerificacionDTO,
  TipoVerificacionDTO,
  VerificacionDetalleDTO,
  VerificacionesResultadoDTO,
} from '../dtos';
import type { AuthenticatedUser } from '../gateway/middlewares/auth.middleware';
import { VerificacionAdminService, verificacionAdminService } from '../services/verificacion-admin.service';

const TIPOS: readonly TipoVerificacionDTO[] = ['identidad', 'propiedad'];
const ESTADOS: readonly EstadoVerificacionDTO[] = ['pendiente', 'aprobada', 'rechazada'];

function errorDeValidacion(message: string): Error & { statusCode: number } {
  return Object.assign(new Error(message), { statusCode: 400 });
}

function enteroPositivo(valor: unknown, nombre: string): number {
  const numero = typeof valor === 'string' && /^\d+$/.test(valor) ? Number(valor) : NaN;
  if (!Number.isSafeInteger(numero) || numero < 1) {
    throw errorDeValidacion(`El parámetro ${nombre} no es válido.`);
  }
  return numero;
}

function opcion<T extends string>(valor: unknown, opciones: readonly T[], nombre: string): T | undefined {
  if (valor === undefined) return undefined;
  if (typeof valor === 'string' && (opciones as readonly string[]).includes(valor)) return valor as T;
  throw errorDeValidacion(`El parámetro ${nombre} debe ser uno de: ${opciones.join(', ')}.`);
}

/** Por defecto: todas las pendientes (criterio de US-46), primera página. */
export function leerFiltros(query: Request['query']): FiltrosVerificacionesDTO {
  return {
    tipo: opcion(query.tipo, TIPOS, 'tipo'),
    estado: opcion(query.estado, ESTADOS, 'estado') ?? 'pendiente',
    page: query.page === undefined ? 1 : enteroPositivo(query.page, 'page'),
  };
}

export class VerificacionAdminController {
  constructor(private readonly service: VerificacionAdminService = verificacionAdminService) {}

  async listar(
    req: Request,
    res: Response<ApiResponse<VerificacionesResultadoDTO>>,
    next: NextFunction
  ): Promise<void> {
    try {
      const data = await this.service.listar(leerFiltros(req.query));
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  async contarPendientes(
    _req: Request,
    res: Response<ApiResponse<PendientesVerificacionDTO>>,
    next: NextFunction
  ): Promise<void> {
    try {
      const data = await this.service.contarPendientes();
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  async aprobar(req: Request, res: Response<ApiResponse<VerificacionDetalleDTO>>, next: NextFunction): Promise<void> {
    await this.resolver('aprobar', req, res, next);
  }

  async rechazar(req: Request, res: Response<ApiResponse<VerificacionDetalleDTO>>, next: NextFunction): Promise<void> {
    await this.resolver('rechazar', req, res, next);
  }

  private async resolver(
    decision: DecisionVerificacionDTO,
    req: Request,
    res: Response<ApiResponse<VerificacionDetalleDTO>>,
    next: NextFunction
  ): Promise<void> {
    try {
      // La ruta exige el rol administrador: `req.user` siempre está. Queda registrado como revisor.
      const admin = (req as Request & { user: AuthenticatedUser }).user;
      const { message, detalle } = await this.service.resolver(
        enteroPositivo(req.params.id, 'id'),
        admin.id,
        decision,
        req.body?.motivo
      );
      res.status(200).json({ success: true, message, data: detalle });
    } catch (error) {
      next(error);
    }
  }

  async obtenerDetalle(
    req: Request,
    res: Response<ApiResponse<VerificacionDetalleDTO>>,
    next: NextFunction
  ): Promise<void> {
    try {
      const data = await this.service.obtenerDetalle(enteroPositivo(req.params.id, 'id'));
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }
}

export const verificacionAdminController = new VerificacionAdminController();
