import { Router } from 'express';
import { misAlquileresController } from '../../controllers/mis-alquileres.controller';
import { authenticateGateway, requireRole } from '../../gateway/middlewares/auth.middleware';

const router = Router();

/**
 * @openapi
 * /api/v1/mis-alquileres/resumen:
 *   get:
 *     summary: Consultar los conteos de propiedades del locador
 *     description: Devuelve únicamente cantidades agregadas, sin fotos ni datos de detalle.
 *     tags: [Mis Alquileres]
 *     security:
 *       - SupabaseBearerAuth: []
 *     responses:
 *       200: { description: Resumen de propiedades del locador autenticado. }
 *       401: { description: No autenticado. }
 *       403: { description: Se requiere el rol locador. }
 */
router.get(
  '/resumen',
  authenticateGateway,
  requireRole('locador'),
  misAlquileresController.getResumenMisAlquileres.bind(misAlquileresController)
);

/**
 * @openapi
 * /api/v1/mis-alquileres:
 *   get:
 *     summary: Consultar las propiedades del locador autenticado
 *     description: Retorna las propiedades del locador, con filtros opcionales por barrio, tipo, estado de alquiler y reclamos no resueltos.
 *     tags:
 *       - Mis Alquileres
 *     parameters:
 *       - in: query
 *         name: barrio
 *         schema:
 *           type: string
 *         description: Filtra por barrio.
 *       - in: query
 *         name: tipo
 *         schema:
 *           type: integer
 *         description: Filtra por ID del tipo de inmueble.
 *       - in: query
 *         name: estado
 *         schema:
 *           type: string
 *           enum: [publicado, pausado, alquilado, publicado/alquilado]
 *         description: Filtra por estado de alquiler.
 *       - in: query
 *         name: reclamos
 *         schema:
 *           type: boolean
 *         description: Filtra por existencia de reclamos no resueltos.
 *     security:
 *       - SupabaseBearerAuth: []
 *     responses:
 *       200:
 *         description: Listado obtenido exitosamente
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                 data:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       id_inmueble:
 *                         type: integer
 *                       titulo_direccion:
 *                         type: string
 *                       estado_alquiler:
 *                         type: string
 *                       posee_reclamos_no_resueltos:
 *                         type: boolean
 *                       contrato:
 *                         type: object
 *                         properties:
 *                           locatario:
 *                             nullable: true
 *                             type: object
 *                           fecha_proximo_ajuste:
 *                             nullable: true
 *                             type: string
 *                             format: date
 *                           pago:
 *                             nullable: true
 *                             type: object
 *                             description: Estado del pago (US-02). null si no está alquilada o no hay períodos empezados.
 *                             properties:
 *                               estado:
 *                                 type: string
 *                                 enum: [al_dia, pago_pendiente, retrasada]
 *                               periodo:
 *                                 type: string
 *                                 description: Mes (AAAA-MM) en que empieza el período que define el estado.
 *                               fecha_vencimiento:
 *                                 type: string
 *                                 format: date
 *                               dias_atraso:
 *                                 nullable: true
 *                                 type: integer
 *       401:
 *         description: No autenticado
 *       403:
 *         description: Acceso denegado (no es locador)
 */
router.get(
  '/',
  authenticateGateway,
  requireRole('locador'),
  misAlquileresController.getMisAlquileres.bind(misAlquileresController)
);

export default router;
