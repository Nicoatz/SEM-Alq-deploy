/**
 * Tarea programada que borra los documentos de verificación sin registro (US-45, US-01 y US-03).
 *
 * Quién la llama: Vercel, una vez por día (`schedules` en `vercel.json`), con `Authorization: Bearer
 * CRON_SECRET`, igual que `ajuste-indices.controller.ts`. No es para el front.
 */
import { Request, Response } from 'express';
import {
  LimpiezaDocumentosService,
  limpiezaDocumentosService,
} from '../services/limpieza-documentos.service';

export class LimpiezaDocumentosController {
  constructor(private readonly service: LimpiezaDocumentosService = limpiezaDocumentosService) {}

  async limpiar(req: Request, res: Response): Promise<void> {
    const secret = process.env.CRON_SECRET;
    if (!secret || req.get('authorization') !== `Bearer ${secret}`) {
      res.status(401).json({ success: false, error: 'No autorizado.' });
      return;
    }

    try {
      const resultado = await this.service.limpiarHuerfanos();
      // Solo cantidades: las rutas llevan el id de Auth del usuario.
      console.info('[verificaciones] Limpieza de documentos sin registro completada.', resultado);
      res.status(200).json({ success: true, data: resultado });
    } catch (error) {
      console.error('[verificaciones] Falló la limpieza de documentos sin registro:', error);
      res.status(502).json({
        success: false,
        error: 'No se pudieron listar o borrar los documentos sin registro.',
      });
    }
  }
}

export const limpiezaDocumentosController = new LimpiezaDocumentosController();
