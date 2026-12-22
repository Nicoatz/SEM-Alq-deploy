import { Router } from 'express';

import { notificacionController } from '../../controllers/notificacion.controller';
import { authenticateGateway } from '../../gateway/middlewares/auth.middleware';

const router = Router();

// Cada usuario solo ve y modifica sus propias notificaciones.
router.use(authenticateGateway);

/**
 * @openapi
 * /api/v1/notificaciones:
 *   get:
 *     summary: Consultar mis notificaciones (US-23)
 *     description: Lista paginada de las notificaciones del usuario, de la más nueva a la más antigua.
 *     tags:
 *       - Notificaciones
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: estado
 *         schema: { type: string, enum: [todas, no_leidas], default: todas }
 *       - in: query
 *         name: categoria
 *         description: "Filtra por tipo de aviso. Sin valor, trae todas. Propiedad pausada o eliminada y el resultado de una verificación de identidad o de propiedad (identidad_aprobada, identidad_rechazada, propiedad_aprobada, propiedad_rechazada) van en solicitudes."
 *         schema: { type: string, enum: [cobros, reclamos, contratos, mensajes, solicitudes] }
 *       - in: query
 *         name: page
 *         schema: { type: integer, minimum: 1, default: 1 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, minimum: 1, maximum: 100, default: 20 }
 *     responses:
 *       200:
 *         description: "items, total (según el filtro), no_leidas, page y limit."
 *       400:
 *         description: Parámetro inválido.
 *       401:
 *         description: Sin sesión.
 */
router.get('/', notificacionController.listar.bind(notificacionController));

/**
 * @openapi
 * /api/v1/notificaciones/no-leidas/cantidad:
 *   get:
 *     summary: Cantidad de notificaciones sin leer (US-23)
 *     tags:
 *       - Notificaciones
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: "{ no_leidas }"
 *       401:
 *         description: Sin sesión.
 */
router.get('/no-leidas/cantidad', notificacionController.contarNoLeidas.bind(notificacionController));

/**
 * @openapi
 * /api/v1/notificaciones/leidas:
 *   patch:
 *     summary: Marcar todas mis notificaciones como leídas (US-23)
 *     tags:
 *       - Notificaciones
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: "{ actualizadas }"
 *       401:
 *         description: Sin sesión.
 */
router.patch('/leidas', notificacionController.marcarTodasLeidas.bind(notificacionController));

/**
 * @openapi
 * /api/v1/notificaciones/{id}/leida:
 *   patch:
 *     summary: Marcar una notificación como leída (US-23)
 *     tags:
 *       - Notificaciones
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer, minimum: 1 }
 *     responses:
 *       200:
 *         description: La notificación actualizada.
 *       400:
 *         description: Identificador inválido.
 *       401:
 *         description: Sin sesión.
 *       404:
 *         description: Inexistente o de otro usuario.
 */
router.patch('/:id/leida', notificacionController.marcarLeida.bind(notificacionController));

export default router;
