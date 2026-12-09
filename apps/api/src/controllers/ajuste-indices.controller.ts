import { Request, Response } from 'express';
import { ajusteIndicesService } from '../services/ajuste-indices.service';

/** Ejecuta la reconciliación diaria de ajustes invocada por el cron de Vercel. */
export class AjusteIndicesController {
  async procesar(req: Request, res: Response): Promise<void> {
    const secret = process.env.CRON_SECRET;
    if (!secret || req.get('authorization') !== `Bearer ${secret}`) {
      res.status(401).json({ success: false, error: 'No autorizado.' });
      return;
    }

    try {
      const resultado = await ajusteIndicesService.aplicarPendientes();
      console.info('[US-11] Reconciliación diaria de ajustes completada.', {
        contratosRevisados: resultado.contratosRevisados,
        ajustesAplicados: resultado.ajustesAplicados,
        sinDatosIndice: resultado.sinDatosIndice,
        pendientesVentana: resultado.pendientesVentana.length,
        errores: resultado.errores.length
      });
      const requiereAviso = resultado.sinDatosIndice > 0 || resultado.pendientesVentana.length > 0;
      const statusCode = resultado.errores.length > 0 ? 500 : requiereAviso ? 409 : 200;
      res.status(statusCode).json({
        success: resultado.errores.length === 0 && !requiereAviso,
        error: requiereAviso
          ? 'Algunos ajustes todavía no pueden calcularse: faltan índices publicados o quedan dentro de la ventana de diez días.'
          : undefined,
        data: resultado
      });
    } catch {
      console.error('[US-11] Falló la reconciliación diaria de ajustes.');
      res.status(502).json({
        success: false,
        error: 'No se pudieron consultar los índices o procesar los ajustes.'
      });
    }
  }
}

export const ajusteIndicesController = new AjusteIndicesController();