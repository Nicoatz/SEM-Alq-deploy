/**
 * Rutas del administrador para revisar las solicitudes de verificación (US-46) y resolverlas: identidad
 * (US-47) y alta de propiedades (US-48).
 * Solo rol administrador.
 */
import { Router } from 'express';

import { verificacionAdminController } from '../../controllers/verificacion-admin.controller';
import { authenticateGateway, requireRole } from '../../gateway/middlewares/auth.middleware';

const router = Router();

router.use(authenticateGateway, requireRole('administrador'));

/**
 * @openapi
 * components:
 *   schemas:
 *     PersonaResumen:
 *       type: object
 *       properties:
 *         id: { type: integer }
 *         nombre: { type: string }
 *         apellido: { type: string }
 *     PendientesVerificacion:
 *       type: object
 *       properties:
 *         total: { type: integer, example: 3 }
 *         identidad: { type: integer, example: 2 }
 *         propiedad: { type: integer, example: 1 }
 *     VerificacionListadoItem:
 *       type: object
 *       properties:
 *         id: { type: integer }
 *         tipo: { type: string, enum: [identidad, propiedad] }
 *         estado: { type: string, enum: [pendiente, aprobada, rechazada] }
 *         solicitante: { $ref: '#/components/schemas/PersonaResumen' }
 *         direccion: { type: string, nullable: true, description: Solo en las de propiedad. }
 *         fecha_envio: { type: string, format: date-time, description: "Último envío." }
 *         fecha_resolucion: { type: string, format: date-time, nullable: true }
 *         cantidad_envios: { type: integer }
 *         revisor:
 *           allOf: [{ $ref: '#/components/schemas/PersonaResumen' }]
 *           nullable: true
 *           description: Administrador que la resolvió. Null si está pendiente o si se rechazó sola.
 *         rechazo_automatico:
 *           type: boolean
 *           description: >
 *             True si se rechazó sola, sin administrador, porque la propiedad se dio de baja en revisión
 *             (US-48). Desde US-04 eso ya no pasa: solo aparece en solicitudes anteriores.
 *         motivo_rechazo: { type: string, nullable: true, description: Solo si está rechazada. }
 *     DocumentoVerificacion:
 *       type: object
 *       properties:
 *         id: { type: integer }
 *         tipo: { type: string, enum: [dni_frente, dni_dorso, titularidad] }
 *         nombre_original: { type: string }
 *         formato: { type: string, enum: [jpg, png, pdf] }
 *         tamano_bytes: { type: integer }
 *         subido_en: { type: string, format: date-time }
 *         url: { type: string, format: uri, description: Enlace temporal (5 minutos). }
 *         url_vence_en: { type: string, format: date-time }
 */

/**
 * @openapi
 * /api/v1/admin/verificaciones:
 *   get:
 *     summary: Listar solicitudes de verificación
 *     description: >
 *       Identidades y propiedades en una sola lista, de a 20. Pendientes de la más antigua a la más
 *       reciente (por último envío); aprobadas y rechazadas, de la más reciente a la más antigua (por
 *       resolución). No incluye el DNI ni los documentos.
 *     tags: [Verificaciones (administrador)]
 *     security:
 *       - SupabaseBearerAuth: []
 *     parameters:
 *       - { in: query, name: tipo, schema: { type: string, enum: [identidad, propiedad] }, description: Sin tipo, todas. }
 *       - { in: query, name: estado, schema: { type: string, enum: [pendiente, aprobada, rechazada], default: pendiente } }
 *       - { in: query, name: page, schema: { type: integer, minimum: 1, default: 1 } }
 *     responses:
 *       200:
 *         description: Página de solicitudes.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 data:
 *                   type: object
 *                   properties:
 *                     items: { type: array, items: { $ref: '#/components/schemas/VerificacionListadoItem' } }
 *                     total: { type: integer, description: Total que cumple los filtros. }
 *                     page: { type: integer }
 *                     limit: { type: integer, example: 20 }
 *                     pendientes: { $ref: '#/components/schemas/PendientesVerificacion' }
 *       400: { description: Filtro o página inválidos. }
 *       401: { description: Sin sesión válida. }
 *       403: { description: El usuario no es administrador. }
 */
router.get('/', verificacionAdminController.listar.bind(verificacionAdminController));

/**
 * @openapi
 * /api/v1/admin/verificaciones/pendientes:
 *   get:
 *     summary: Cantidad de solicitudes de verificación pendientes
 *     description: Para el contador del menú del administrador. No depende de ningún filtro.
 *     tags: [Verificaciones (administrador)]
 *     security:
 *       - SupabaseBearerAuth: []
 *     responses:
 *       200:
 *         description: Cantidad de pendientes, en total y por tipo.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 data: { $ref: '#/components/schemas/PendientesVerificacion' }
 *       401: { description: Sin sesión válida. }
 *       403: { description: El usuario no es administrador. }
 */
router.get('/pendientes', verificacionAdminController.contarPendientes.bind(verificacionAdminController));

/**
 * @openapi
 * /api/v1/admin/verificaciones/{id}:
 *   get:
 *     summary: Ver el detalle de una solicitud de verificación
 *     description: >
 *       Datos del solicitante (con DNI y fecha de nacimiento), de la propiedad si corresponde, y los
 *       documentos con enlaces temporales de 5 minutos. Si se reenvió después de un rechazo, trae el
 *       motivo y la fecha de ese rechazo; si está resuelta, quién la resolvió y cuándo.
 *     tags: [Verificaciones (administrador)]
 *     security:
 *       - SupabaseBearerAuth: []
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: integer, minimum: 1 } }
 *     responses:
 *       200:
 *         description: Detalle de la solicitud.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 data:
 *                   type: object
 *                   properties:
 *                     id: { type: integer }
 *                     tipo: { type: string, enum: [identidad, propiedad] }
 *                     estado: { type: string, enum: [pendiente, aprobada, rechazada] }
 *                     cantidad_envios: { type: integer }
 *                     fecha_creacion: { type: string, format: date-time }
 *                     fecha_envio: { type: string, format: date-time }
 *                     solicitante:
 *                       type: object
 *                       properties:
 *                         id: { type: integer }
 *                         nombre: { type: string }
 *                         apellido: { type: string }
 *                         numero_documento: { type: string, nullable: true }
 *                         fecha_nacimiento: { type: string, format: date, nullable: true }
 *                         email: { type: string }
 *                         estado_identidad:
 *                           type: string
 *                           enum: [sin_acreditar, pendiente, aprobada, rechazada]
 *                           description: Estado actual. Para aprobar una propiedad tiene que ser aprobada (US-48).
 *                     propiedad:
 *                       type: object
 *                       nullable: true
 *                       description: >
 *                         Solo en las de propiedad. Datos del inmueble y sus fotos, más `estado_validacion`
 *                         (pendiente, aprobada o rechazada) y `estado_al_aprobar` (publicado o pausado: el
 *                         estado que toma al aprobarla; null una vez aprobada).
 *                       properties:
 *                         estado_validacion: { type: string, enum: [pendiente, aprobada, rechazada] }
 *                         estado_al_aprobar: { type: string, enum: [publicado, pausado], nullable: true }
 *                     documentos: { type: array, items: { $ref: '#/components/schemas/DocumentoVerificacion' } }
 *                     rechazo_anterior:
 *                       type: object
 *                       nullable: true
 *                       description: Solo si está pendiente después de un reenvío.
 *                       properties:
 *                         motivo: { type: string }
 *                         fecha: { type: string, format: date-time, nullable: true }
 *                     resolucion:
 *                       type: object
 *                       nullable: true
 *                       description: Solo si está aprobada o rechazada.
 *                       properties:
 *                         revisor: { $ref: '#/components/schemas/PersonaResumen' }
 *                         fecha: { type: string, format: date-time }
 *                         motivo_rechazo: { type: string, nullable: true }
 *       400: { description: El id no es válido. }
 *       401: { description: Sin sesión válida. }
 *       403: { description: El usuario no es administrador. }
 *       404: { description: No existe la solicitud. }
 */
router.get('/:id', verificacionAdminController.obtenerDetalle.bind(verificacionAdminController));

/**
 * @openapi
 * /api/v1/admin/verificaciones/{id}/aprobar:
 *   post:
 *     summary: Aprobar una solicitud de verificación
 *     description: >
 *       Identidad (US-47): pasa a acreditada y el usuario puede publicar y solicitar alquileres sin
 *       volver a iniciar sesión. Propiedad (US-48): pasa a aprobada y toma el estado que el locador
 *       eligió en el alta (publicada, y aparece en la búsqueda, o pausada); el locador tiene que tener la
 *       identidad acreditada en ese momento. Se registran el administrador y la fecha. Solo para
 *       solicitudes pendientes; una decisión tomada no se cambia. La base le avisa al usuario o al
 *       locador en sus notificaciones (US-22: identidad_aprobada o propiedad_aprobada).
 *     tags: [Verificaciones (administrador)]
 *     security:
 *       - SupabaseBearerAuth: []
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: integer, minimum: 1 } }
 *     responses:
 *       200: { description: "Aprobada. `data` es el detalle actualizado (mismo formato que GET /admin/verificaciones/{id})." }
 *       400: { description: El id no es válido. }
 *       401: { description: Sin sesión válida. }
 *       403: { description: El usuario no es administrador. }
 *       404: { description: No existe la solicitud. }
 *       409:
 *         description: >
 *           `codigo`: VERIFICACION_YA_RESUELTA (otro administrador ya la resolvió, o el locador dio de
 *           baja la propiedad y quedó rechazada sola) o IDENTIDAD_LOCADOR_NO_ACREDITADA (propiedad de un
 *           locador sin la identidad acreditada).
 */
router.post('/:id/aprobar', verificacionAdminController.aprobar.bind(verificacionAdminController));

/**
 * @openapi
 * /api/v1/admin/verificaciones/{id}/rechazar:
 *   post:
 *     summary: Rechazar una solicitud de verificación
 *     description: >
 *       Identidad (US-47): pasa a rechazada; el usuario ve el motivo en su perfil y puede volver a cargar
 *       las fotos, que reabren la misma solicitud. Propiedad (US-48): pasa a rechazada y sigue sin
 *       publicarse; el locador ve el motivo y la puede modificar y reenviar (US-03) o eliminar (US-04).
 *       Se puede rechazar aunque el locador no tenga la identidad acreditada. Solo para solicitudes
 *       pendientes. La base le avisa al usuario o al locador en sus notificaciones, con el motivo
 *       (US-22: identidad_rechazada o propiedad_rechazada).
 *     tags: [Verificaciones (administrador)]
 *     security:
 *       - SupabaseBearerAuth: []
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: integer, minimum: 1 } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [motivo]
 *             properties:
 *               motivo: { type: string, maxLength: 500, example: La foto del frente está borrosa. }
 *     responses:
 *       200: { description: "Rechazada. `data` es el detalle actualizado." }
 *       400: { description: Falta el motivo o supera los 500 caracteres, o el id no es válido. }
 *       401: { description: Sin sesión válida. }
 *       403: { description: El usuario no es administrador. }
 *       404: { description: No existe la solicitud. }
 *       409: { description: "`codigo`: VERIFICACION_YA_RESUELTA." }
 */
router.post('/:id/rechazar', verificacionAdminController.rechazar.bind(verificacionAdminController));

export default router;
