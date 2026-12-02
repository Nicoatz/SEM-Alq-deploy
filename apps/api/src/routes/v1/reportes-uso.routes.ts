import { Router } from 'express';
import { reporteUsoController } from '../../controllers/reporte-uso.controller';
import { requireRole, authenticateGateway } from '../../gateway/middlewares/auth.middleware';

const router = Router();

/**
 * @openapi
 * /api/v1/admin/reportes/uso:
 *   get:
 *     summary: Consultar reporte agregado de uso de la plataforma
 *     description: Solo devuelve métricas globales; no contiene datos personales ni importes de cobros.
 *     tags: [Administración]
 *     security:
 *       - SupabaseBearerAuth: []
 *     responses:
 *       200: { description: Reporte agregado de los últimos seis meses. }
 *       401: { description: Sin sesión válida. }
 *       403: { description: Se requiere el rol administrador. }
 *       500: { description: Error al generar el reporte. }
 */
router.get(
  '/uso',
  authenticateGateway,
  requireRole('administrador'),
  reporteUsoController.obtener.bind(reporteUsoController)
);

/**
 * @openapi
 * /api/v1/admin/reportes/uso/csv:
 *   get:
 *     summary: Descargar el reporte de uso en CSV
 *     tags: [Administración]
 *     security:
 *       - SupabaseBearerAuth: []
 *     responses:
 *       200:
 *         description: Archivo CSV agregado, sin PII ni importes.
 *         content:
 *           text/csv: { schema: { type: string, format: binary } }
 *       401: { description: Sin sesión válida. }
 *       403: { description: Se requiere el rol administrador. }
 */
router.get(
  '/uso/csv',
  authenticateGateway,
  requireRole('administrador'),
  reporteUsoController.exportarCsv.bind(reporteUsoController)
);

export default router;