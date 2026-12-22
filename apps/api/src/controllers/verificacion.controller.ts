/**
 * Controlador de verificaciones (US-45 Acreditar identidad y la titularidad de US-01): arma la
 * respuesta de cada endpoint.
 */
import type { NextFunction, Request, Response } from 'express';

import type { ApiResponse, IdentidadDTO, UrlSubidaDocumentoDTO } from '../dtos';
import type { AuthenticatedUser } from '../gateway/middlewares/auth.middleware';
import { VerificacionService, verificacionService } from '../services/verificacion.service';

function usuarioAutenticado(req: Request): AuthenticatedUser {
  // Las rutas pasan por `authenticateGateway`; el service igual verifica la sesión.
  return (req as Request & { user: AuthenticatedUser }).user;
}

export class VerificacionController {
  constructor(private readonly service: VerificacionService = verificacionService) {}

  async obtenerIdentidad(
    req: Request,
    res: Response<ApiResponse<IdentidadDTO>>,
    next: NextFunction
  ): Promise<void> {
    try {
      const data = await this.service.obtenerIdentidad(usuarioAutenticado(req));
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  async urlSubidaDni(
    req: Request,
    res: Response<ApiResponse<UrlSubidaDocumentoDTO>>,
    next: NextFunction
  ): Promise<void> {
    try {
      const data = await this.service.urlSubidaDni(usuarioAutenticado(req), req.body?.formato);
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  /** US-01: URL para subir un documento de titularidad. */
  async urlSubidaTitularidad(
    req: Request,
    res: Response<ApiResponse<UrlSubidaDocumentoDTO>>,
    next: NextFunction
  ): Promise<void> {
    try {
      const data = await this.service.urlSubidaTitularidad(usuarioAutenticado(req), req.body?.formato);
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  async enviarIdentidad(
    req: Request,
    res: Response<ApiResponse<IdentidadDTO>>,
    next: NextFunction
  ): Promise<void> {
    try {
      const { statusCode, message, identidad } = await this.service.enviarIdentidad(
        usuarioAutenticado(req),
        req.body
      );
      res.status(statusCode).json({ success: true, message, data: identidad });
    } catch (error) {
      next(error);
    }
  }
}

export const verificacionController = new VerificacionController();
