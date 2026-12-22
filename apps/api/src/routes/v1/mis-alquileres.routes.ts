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
 *     description: >
 *       Retorna las propiedades del locador, con filtros opcionales por barrio, tipo, estado de
 *       publicación y reclamos no resueltos. US-02: cada propiedad trae `estado_publicacion` (el estado a
 *       mostrar: en revisión y rechazada se distinguen de una pausada), `estado_validacion`,
 *       `estado_al_aprobar` y, si está rechazada, `rechazo` con el motivo del administrador.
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
 *           enum: [en_revision, rechazada, publicado, pausado, alquilado, publicado/alquilado]
 *         description: >
 *           Filtra por estado de publicación (US-02). `pausado` trae solo las que pausó el locador, sin
 *           las que están en revisión ni las rechazadas. Otro valor responde 400.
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
 *                         description: Una propiedad sin aprobar siempre está `pausado`; para mostrar, usar `estado_publicacion`.
 *                       estado_publicacion:
 *                         type: string
 *                         enum: [en_revision, rechazada, publicado, pausado, alquilado, publicado/alquilado]
 *                       estado_validacion:
 *                         type: string
 *                         enum: [pendiente, aprobada, rechazada]
 *                       estado_al_aprobar:
 *                         type: string
 *                         nullable: true
 *                         enum: [publicado, pausado]
 *                         description: Estado que toma al aprobarla. null si está aprobada.
 *                       rechazo:
 *                         type: object
 *                         nullable: true
 *                         description: Solo si está rechazada.
 *                         properties:
 *                           motivo: { type: string }
 *                           fecha: { type: string, format: date-time }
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
 *       400:
 *         description: Estado de publicación inválido.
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
