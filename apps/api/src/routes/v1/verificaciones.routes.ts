/**
 * Rutas de verificación del usuario (US-45 Acreditar identidad) y subida de la documentación de
 * titularidad de una propiedad (US-01). Cada usuario ve y envía solo lo suyo.
 */
import { Router } from 'express';

import { verificacionController } from '../../controllers/verificacion.controller';
import { authenticateGateway } from '../../gateway/middlewares/auth.middleware';

const router = Router();

router.use(authenticateGateway);

/**
 * @openapi
 * components:
 *   schemas:
 *     Identidad:
 *       type: object
 *       required: [estado, motivo_rechazo, fecha_envio, fecha_resolucion]
 *       properties:
 *         estado:
 *           type: string
 *           enum: [sin_acreditar, pendiente, aprobada, rechazada]
 *           description: "`pendiente` es \"En revisión\"; `aprobada`, \"Acreditada\"."
 *         motivo_rechazo: { type: string, nullable: true, description: "Solo si el estado es `rechazada`." }
 *         fecha_envio: { type: string, format: date-time, nullable: true }
 *         fecha_resolucion: { type: string, format: date-time, nullable: true }
 *     FotoDni:
 *       type: object
 *       required: [path, nombre]
 *       properties:
 *         path: { type: string, description: "La ruta que devolvió `url-subida`." }
 *         nombre: { type: string, maxLength: 255, example: dni-frente.jpg }
 */

/**
 * @openapi
 * /api/v1/verificaciones/identidad:
 *   get:
 *     summary: Consultar el estado de mi identidad
 *     tags: [Verificaciones]
 *     security:
 *       - SupabaseBearerAuth: []
 *     responses:
 *       200:
 *         description: Estado actual. No incluye las fotos, que solo puede ver un administrador.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 data: { $ref: '#/components/schemas/Identidad' }
 *       401: { description: Sin sesión válida. }
 *       403: { description: La cuenta es de administrador. }
 */
router.get('/identidad', verificacionController.obtenerIdentidad.bind(verificacionController));

/**
 * @openapi
 * /api/v1/verificaciones/identidad/url-subida:
 *   post:
 *     summary: Obtener la URL para subir una foto del DNI
 *     description: >
 *       Se llama una vez por foto. El navegador sube el archivo directo al bucket privado
 *       `documentos-verificacion` con `uploadToSignedUrl(path, token, archivo)` y después envía las dos
 *       rutas a `POST /api/v1/verificaciones/identidad`.
 *     tags: [Verificaciones]
 *     security:
 *       - SupabaseBearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [formato]
 *             properties:
 *               formato: { type: string, enum: [jpg, jpeg, png] }
 *     responses:
 *       200:
 *         description: Datos de subida.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 data:
 *                   type: object
 *                   properties:
 *                     path: { type: string }
 *                     token: { type: string }
 *                     url_firmada: { type: string, format: uri }
 *                     tamano_maximo_bytes: { type: integer, example: 5242880 }
 *       400: { description: El formato no es JPG ni PNG. }
 *       401: { description: Sin sesión válida. }
 *       403: { description: La cuenta es de administrador. }
 *       409: { description: "`codigo`: IDENTIDAD_EN_REVISION o IDENTIDAD_YA_ACREDITADA." }
 */
router.post('/identidad/url-subida', verificacionController.urlSubidaDni.bind(verificacionController));

/**
 * @openapi
 * /api/v1/verificaciones/identidad:
 *   post:
 *     summary: Enviar las fotos del DNI a revisión
 *     description: >
 *       Genera la solicitud para el administrador y deja la identidad en `pendiente`. Después de un
 *       rechazo se usa la misma ruta: reabre la solicitud y reemplaza las fotos anteriores.
 *     tags: [Verificaciones]
 *     security:
 *       - SupabaseBearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [frente, dorso]
 *             properties:
 *               frente: { $ref: '#/components/schemas/FotoDni' }
 *               dorso: { $ref: '#/components/schemas/FotoDni' }
 *     responses:
 *       200:
 *         description: Reenvío. Se reabrió la solicitud existente.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 message: { type: string }
 *                 data: { $ref: '#/components/schemas/Identidad' }
 *       201:
 *         description: Primer envío. Misma respuesta que el 200.
 *       400: { description: "Falta una foto, la ruta no es propia, no se subió el archivo o no es JPG ni PNG." }
 *       401: { description: Sin sesión válida. }
 *       403: { description: La cuenta es de administrador. }
 *       409: { description: "`codigo`: IDENTIDAD_EN_REVISION, IDENTIDAD_YA_ACREDITADA o PERFIL_INCOMPLETO (falta nombre, apellido, DNI o fecha de nacimiento)." }
 *       413: { description: Una foto supera los 5 MB. }
 */
router.post('/identidad', verificacionController.enviarIdentidad.bind(verificacionController));

/**
 * @openapi
 * /api/v1/verificaciones/titularidad/url-subida:
 *   post:
 *     summary: Obtener la URL para subir un documento de titularidad (US-01)
 *     description: >
 *       Se llama una vez por archivo (de 1 a 5, PDF, JPG o PNG, hasta 5 MB cada uno). El navegador sube
 *       el archivo directo al bucket privado `documentos-verificacion` con
 *       `uploadToSignedUrl(path, token, archivo)` y después manda las rutas en `documentos_titularidad`
 *       de `POST /api/v1/inmuebles`. Hace falta la identidad acreditada.
 *     tags: [Verificaciones]
 *     security:
 *       - SupabaseBearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [formato]
 *             properties:
 *               formato: { type: string, enum: [pdf, jpg, jpeg, png] }
 *     responses:
 *       200:
 *         description: Datos de subida.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 data:
 *                   type: object
 *                   properties:
 *                     path: { type: string, example: "<auth-user-id>/titularidad/<uuid>.pdf" }
 *                     token: { type: string }
 *                     url_firmada: { type: string, format: uri }
 *                     tamano_maximo_bytes: { type: integer, example: 5242880 }
 *       400: { description: El formato no es PDF, JPG ni PNG. }
 *       401: { description: Sin sesión válida. }
 *       403:
 *         description: >
 *           La cuenta es de administrador, o la identidad no está acreditada (`codigo`
 *           IDENTIDAD_NO_VERIFICADA; el mensaje dice si falta cargar el DNI, está en revisión o fue
 *           rechazada).
 */
router.post(
  '/titularidad/url-subida',
  verificacionController.urlSubidaTitularidad.bind(verificacionController)
);

export default router;
