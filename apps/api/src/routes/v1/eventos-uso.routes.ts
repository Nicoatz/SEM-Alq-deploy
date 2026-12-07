import { Router } from 'express';
import { eventoUsoController } from '../../controllers/evento-uso.controller';

const router = Router();

/**
 * @openapi
 * /api/v1/eventos/uso/busqueda:
 *   post:
 *     summary: Registrar una búsqueda anónima para métricas agregadas
 *     description: Persiste únicamente un hash HMAC del visitante; no recibe query, IP ni user-agent.
 *     tags: [Analítica]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [visitor_id, idempotency_key]
 *             properties:
 *               visitor_id: { type: string, format: uuid }
 *               idempotency_key: { type: string, format: uuid }
 *     responses:
 *       202: { description: Evento aceptado o deduplicado. }
 *       400: { description: Identificadores inválidos. }
 */
router.post('/busqueda', eventoUsoController.registrarBusqueda.bind(eventoUsoController));

export default router;