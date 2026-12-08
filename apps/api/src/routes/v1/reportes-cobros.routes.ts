import { Router } from 'express';
import { authenticateGateway, requireRole } from '../../gateway/middlewares/auth.middleware';
import { reporteCobroController } from '../../controllers/reporte-cobro.controller';

const router = Router();

/**
 * @openapi
 * /api/v1/reportes/cobros:
 *   get:
 *     summary: Consultar reporte agregado de cobros del locador
 *     tags: [Reportes]
 *     security:
 *       - SupabaseBearerAuth: []
 *     parameters:
 *       - in: query
 *         name: rango
 *         schema: { type: string, enum: [ultimos_12, ultimos_6, anio_actual, personalizado], default: ultimos_12 }
 *       - in: query
 *         name: desde
 *         schema: { type: string, pattern: '^\\d{4}-(0[1-9]|1[0-2])$' }
 *         description: Mes inicial del rango personalizado. No puede ser posterior al mes actual.
 *       - in: query
 *         name: hasta
 *         schema: { type: string, pattern: '^\\d{4}-(0[1-9]|1[0-2])$' }
 *         description: Mes final del rango personalizado. No puede ser posterior al mes actual ni menor que el mes inicial.
 *       - in: query
 *         name: id_inmueble
 *         schema: { type: integer, minimum: 1 }
 *     responses:
 *       200: { description: Reporte agregado de cobros. }
 *       400: { description: Filtros inválidos o propiedad ajena. }
 *       401: { description: Sin autenticación. }
 *       403: { description: Se requiere el rol locador. }
 */
router.get(
  '/',
  authenticateGateway,
  requireRole('locador'),
  reporteCobroController.obtener.bind(reporteCobroController)
);

/**
 * @openapi
 * /api/v1/reportes/cobros/csv:
 *   get:
 *     summary: Exportar a CSV el reporte agregado de cobros
 *     tags: [Reportes]
 *     security:
 *       - SupabaseBearerAuth: []
 *     responses:
 *       200:
 *         description: Archivo CSV.
 *         content:
 *           text/csv: { schema: { type: string, format: binary } }
 *       400: { description: Filtros inválidos o propiedad ajena. }
 *       401: { description: Sin autenticación. }
 *       403: { description: Se requiere el rol locador. }
 */
router.get(
  '/csv',
  authenticateGateway,
  requireRole('locador'),
  reporteCobroController.csv.bind(reporteCobroController)
);

export default router;
