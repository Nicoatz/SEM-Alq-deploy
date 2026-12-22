import { Router } from "express";
import { contratoController } from "../../controllers/contrato.controller";
import { inmuebleController } from "../../controllers/inmueble.controller";
import { authenticateGateway, requireRole } from "../../gateway/middlewares/auth.middleware";

const router = Router();

// NOTA: `GET /inmuebles` (todas las propiedades, sin token) se eliminó en US-01: mostraba también las
// que están en revisión. Las públicas se consultan con `/inmuebles/disponibles`.

/**
 * @openapi
 * /api/v1/inmuebles/garantias:
 *   get:
 *     summary: Obtener catálogo de garantías de alquiler
 *     description: Devuelve los tipos de garantía disponibles para exigir en una propiedad (Garantía propietaria, Seguro de caución, Garante con recibo de sueldo).
 *     tags:
 *       - Inmuebles
 *     responses:
 *       200:
 *         description: Catálogo de garantías obtenido exitosamente.
 */
router.get("/garantias", inmuebleController.getGarantiasCatalogo.bind(inmuebleController));
/**
 * @openapi
 * /api/v1/inmuebles/disponibles:
 *   get:
 *     summary: Obtener propiedades disponibles
 *     description: Obtiene las propiedades disponibles para alquilar, permitiendo filtrar, ordenar y paginar los resultados.
 *     tags:
 *       - Inmuebles
 *     parameters:
 *       - in: query
 *         name: barrio
 *         schema:
 *           type: string
 *         description: Barrio por el cual filtrar.
 *
 *       - in: query
 *         name: precioMin
 *         schema:
 *           type: number
 *           maximum: 999999999
 *         description: Precio mínimo del alquiler mensual. Máximo 999.999.999.
 *
 *       - in: query
 *         name: precioMax
 *         schema:
 *           type: number
 *           maximum: 999999999
 *         description: Precio máximo del alquiler mensual. Máximo 999.999.999.
 *
 *       - in: query
 *         name: tipo
 *         schema:
 *           type: integer
 *           maximum: 999999999
 *         description: ID del tipo de inmueble. Máximo 999.999.999.
 *
 *       - in: query
 *         name: dormitorios
 *         schema:
 *           type: integer
 *           maximum: 999999999
 *         description: Cantidad de dormitorios. Máximo 999.999.999.
 *
 *       - in: query
 *         name: ambientes
 *         schema:
 *           type: integer
 *           maximum: 999999999
 *         description: Cantidad de ambientes. Máximo 999.999.999.
 *
 *       - in: query
 *         name: superficieMin
 *         schema:
 *           type: number
 *           maximum: 999999999
 *         description: Superficie mínima en m². Máximo 999.999.999.
 *
 *       - in: query
 *         name: superficieMax
 *         schema:
 *           type: number
 *           maximum: 999999999
 *         description: Superficie máxima en m². Máximo 999.999.999.
 *
 *       - in: query
 *         name: tags
 *         schema:
 *           type: string
 *           example: "1,3"
 *         description: IDs de los tags separados por coma. Se devuelve el inmueble si coincide con cualquiera de los tags.
 *
 *       - in: query
 *         name: indiceAjuste
 *         schema:
 *           type: integer
 *         description: ID del índice de ajuste.
 *
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *         description: Número de página.
 *
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 9
 *         description: Cantidad de resultados por página. Máximo 999.999.999; el backend devuelve hasta 9.
 *
 *       - in: query
 *         name: orden
 *         schema:
 *           type: string
 *           enum:
 *             - precio
 *             - dormitorios
 *             - m2
 *             - recientes
 *         description: Criterio de ordenamiento.
 *
 *       - in: query
 *         name: direccion
 *         schema:
 *           type: string
 *           enum:
 *             - asc
 *             - desc
 *           default: asc
 *         description: Dirección del ordenamiento.
 *
 *     responses:
 *       200:
 *         description: Propiedades disponibles obtenidas exitosamente.
 *       500:
 *         description: Error interno del servidor.
 */
router.get(
  "/disponibles",
  inmuebleController.getInmueblesDisponibles.bind(inmuebleController)
);
/**
 * @openapi
 * /api/v1/inmuebles/disponibles/{id}:
 *   get:
 *     summary: Consultar el detalle de una propiedad disponible
 *     description: Incluye los datos públicos mínimos del locador (id, nombre y apellido), sin email ni teléfono.
 *     tags:
 *       - Inmuebles
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         description: ID del inmueble
 *     responses:
 *       200:
 *         description: Detalle de la propiedad disponible
 *       400:
 *         description: El ID proporcionado no es válido
 *       404:
 *         description: Inmueble no encontrado o no disponible
 */
router.get("/disponibles/:id", inmuebleController.getById.bind(inmuebleController));

/**
 * @openapi
 * /api/v1/inmuebles:
 *   post:
 *     summary: Registrar una propiedad (US-01)
 *     description: |
 *       Crea en una sola transacción la propiedad, sus fotos, tags, condiciones comerciales, medios de
 *       pago y garantías exigidas, y la solicitud de verificación de la titularidad.
 *
 *       - Lo puede usar cualquier usuario con sesión **y la identidad acreditada** (US-45). Al registrar
 *         la primera propiedad, la cuenta suma el rol locador aunque la propiedad esté en revisión.
 *       - `documentos_titularidad` es obligatorio: de 1 a 5 archivos (PDF, JPG o PNG, hasta 5 MB) ya
 *         subidos con `POST /api/v1/verificaciones/titularidad/url-subida`.
 *       - La propiedad queda **en revisión** (`estado_validacion: pendiente`) y **pausada**, aunque se
 *         elija `publicado`: el estado elegido se guarda en `estado_al_aprobar` y se aplica cuando un
 *         administrador la aprueba (US-48). Mientras tanto no aparece en la búsqueda.
 *     tags:
 *       - Inmuebles
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [tipo, provincia, ciudad, barrio, direccion, numero, m2_totales, m2_cubiertos,
 *               ambientes, dormitorios, banos, precio_publicado, estado_alquiler, fotos,
 *               condiciones_contrato, documentos_titularidad]
 *             properties:
 *               tipo: { type: integer, example: 1 }
 *               descripcion: { type: string, nullable: true }
 *               provincia: { type: string, example: Córdoba }
 *               ciudad: { type: string, example: Córdoba }
 *               barrio: { type: string, example: Alberdi }
 *               direccion: { type: string, example: Av. Colón }
 *               numero: { type: integer, example: 1550 }
 *               piso: { type: string, nullable: true, example: 4B }
 *               m2_totales: { type: integer, example: 70 }
 *               m2_cubiertos: { type: integer, example: 65 }
 *               ambientes: { type: integer, example: 3 }
 *               dormitorios: { type: integer, example: 2 }
 *               banos: { type: integer, example: 1 }
 *               antiguedad: { type: integer, nullable: true }
 *               precio_publicado: { type: number, example: 360000 }
 *               estado_alquiler:
 *                 type: string
 *                 enum: [publicado, pausado]
 *                 description: Estado que toma la propiedad cuando un administrador la aprueba.
 *               fecha_disponible: { type: string, format: date, nullable: true }
 *               servicios: { type: integer, nullable: true }
 *               tags: { type: array, items: { type: integer } }
 *               garantias_exigidas: { type: array, items: { type: integer } }
 *               fotos:
 *                 type: array
 *                 minItems: 3
 *                 maxItems: 50
 *                 items:
 *                   type: object
 *                   properties:
 *                     url: { type: string }
 *                     es_principal: { type: boolean }
 *                     peso_kb: { type: integer, maximum: 350 }
 *                     formato: { type: string, enum: [jpg, jpeg, png] }
 *               condiciones_contrato:
 *                 type: object
 *                 required: [monto_alquiler, expensas, medios_pago]
 *                 properties:
 *                   monto_alquiler: { type: number }
 *                   expensas: { type: number }
 *                   indice_aumento: { type: integer, nullable: true }
 *                   frecuencia_ajuste: { type: string, nullable: true }
 *                   duracion_meses: { type: integer, nullable: true }
 *                   deposito: { type: number, nullable: true }
 *                   interes_por_dia: { type: number, nullable: true }
 *                   dias_gracia: { type: integer, nullable: true }
 *                   medios_pago: { type: array, items: { type: integer } }
 *               documentos_titularidad:
 *                 type: array
 *                 minItems: 1
 *                 maxItems: 5
 *                 description: Rutas que devolvió `url-subida`, sin repetir. No se indica el tipo de documento.
 *                 items:
 *                   type: object
 *                   required: [path, nombre]
 *                   properties:
 *                     path: { type: string, example: "<auth-user-id>/titularidad/<uuid>.pdf" }
 *                     nombre: { type: string, maxLength: 255, example: escritura.pdf }
 *     responses:
 *       201:
 *         description: >
 *           Propiedad registrada y en revisión. `data` es la propiedad, con `estado_validacion:
 *           pendiente`, `estado_alquiler: pausado` y `estado_al_aprobar` con el estado elegido.
 *       400:
 *         description: >
 *           Datos inválidos, o falta la titularidad, hay más de 5 documentos, alguno se repite, no se
 *           encuentra en Storage o no es un PDF, JPG o PNG válido. Algunas validaciones anteriores del alta
 *           todavía salen como 500 (HANDOFF §10, punto 24).
 *       401:
 *         description: Sin sesión válida.
 *       403:
 *         description: >
 *           La identidad no está acreditada (`codigo` IDENTIDAD_NO_VERIFICADA). El mensaje dice si falta
 *           cargar el DNI, está en revisión o fue rechazada.
 *       413:
 *         description: Un documento de titularidad supera los 5 MB.
 */
router.post(
  "/",
  authenticateGateway,
  inmuebleController.create.bind(inmuebleController)
);

/**
 * @openapi
 * /api/v1/inmuebles/{id}:
 *   put:
 *     summary: Modificar una propiedad (US-03)
 *     description: |
 *       Permite al locador propietario modificar los datos editables de un inmueble,
 *       incluyendo sus fotos y tags.
 *
 *       Las fotos y los tags enviados reemplazan las colecciones existentes.
 *       No se permite modificar el estado de alquiler.
 *
 *       También modifica las **condiciones de la oferta** (lo que está publicado) con
 *       `condiciones_contrato`: parcial, solo se cambia lo que viene, y se puede enviar solo, sin
 *       datos de la propiedad. Todo se guarda en una sola transacción. El monto de la oferta y
 *       `precio_publicado` son el mismo dato: si llega uno, el otro se actualiza; si llegan los dos
 *       con valores distintos, responde 400. `medios_pago`, si se envía, reemplaza la lista. El
 *       contrato en curso (borrador, pendiente de firma o vigente) no se modifica.
 *       Tampoco se permite modificar una propiedad que se encuentre alquilada
 *       o publicada/alquilada.
 *
 *       **Revisión del administrador (US-03 y US-48):**
 *       - En revisión no se puede modificar: 409 `PROPIEDAD_EN_REVISION`.
 *       - Rechazada: guardar la **reenvía a revisión**. `documentos_titularidad` es opcional: si llega,
 *         reemplaza la documentación; si no, se mantiene la anterior.
 *       - Aprobada con cambio de dirección (provincia, ciudad, barrio, dirección, número o piso):
 *         `documentos_titularidad` es obligatorio (400 `TITULARIDAD_REQUERIDA`). La propiedad vuelve a
 *         revisión y deja de estar publicada; al aprobarla recupera el estado que tenía.
 *       - En esos dos casos hace falta la identidad acreditada (403 `IDENTIDAD_NO_VERIFICADA`).
 *       - Cualquier otro cambio de una aprobada se guarda sin revisión. Mandar
 *         `documentos_titularidad` en ese caso es un 400.
 *     tags:
 *       - Inmuebles
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         description: Identificador del inmueble que se desea modificar.
 *         schema:
 *           type: integer
 *           minimum: 1
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               tipo:
 *                 type: integer
 *                 description: ID del tipo de inmueble.
 *                 example: 2
 *               descripcion:
 *                 type: string
 *                 nullable: true
 *                 example: Departamento luminoso con balcón.
 *               provincia:
 *                 type: string
 *                 example: Córdoba
 *               ciudad:
 *                 type: string
 *                 example: Córdoba
 *               barrio:
 *                 type: string
 *                 example: Nueva Córdoba
 *               direccion:
 *                 type: string
 *                 example: Av. Vélez Sarsfield
 *               numero:
 *                 type: integer
 *                 example: 1234
 *               piso:
 *                 type: string
 *                 nullable: true
 *                 example: "4"
 *               m2_totales:
 *                 type: number
 *                 example: 75
 *               m2_cubiertos:
 *                 type: number
 *                 example: 65
 *               ambientes:
 *                 type: integer
 *                 example: 3
 *               dormitorios:
 *                 type: integer
 *                 example: 2
 *               banos:
 *                 type: integer
 *                 example: 1
 *               antiguedad:
 *                 type: integer
 *                 nullable: true
 *                 example: 10
 *               precio_publicado:
 *                 type: number
 *                 description: Precio publicado del inmueble.
 *                 example: 350000
 *               fecha_disponible:
 *                 type: string
 *                 format: date
 *                 nullable: true
 *                 example: "2026-11-01"
 *               servicios:
 *                 type: integer
 *                 nullable: true
 *                 description: ID del servicio, si corresponde.
 *                 example: 1
 *               fotos:
 *                 type: array
 *                 description: |
 *                   Lista completa de fotos que tendrá el inmueble.
 *                   Si se envía, reemplaza las fotos existentes.
 *                   Se requieren entre 3 y 50 fotos y como máximo una principal.
 *                 minItems: 3
 *                 maxItems: 50
 *                 items:
 *                   type: object
 *                   required:
 *                     - url
 *                     - peso_kb
 *                     - formato
 *                   properties:
 *                     url:
 *                       type: string
 *                       example: https://ejemplo.com/foto.jpg
 *                     peso_kb:
 *                       type: number
 *                       example: 350
 *                     formato:
 *                       type: string
 *                       example: jpg
 *                     es_principal:
 *                       type: boolean
 *                       default: false
 *                       example: true
 *               condiciones_contrato:
 *                 type: object
 *                 description: Condiciones de la oferta. Todas opcionales.
 *                 properties:
 *                   monto_alquiler: { type: number, minimum: 1, description: 'Debe coincidir con precio_publicado si llegan los dos' }
 *                   expensas: { type: number, minimum: 0 }
 *                   indice_aumento: { type: integer, nullable: true, description: 'null = sin ajuste' }
 *                   frecuencia_ajuste: { type: string, nullable: true, description: 'Frecuencia de actualización entre 1 y 12 meses (por ejemplo, Mensual, Bimestral o 4 meses)' }
 *                   duracion_meses: { type: integer, minimum: 1, nullable: true }
 *                   deposito: { type: number, minimum: 0, nullable: true }
 *                   interes_por_dia: { type: number, nullable: true, description: 'Si es mayor a 0 hacen falta los días de gracia' }
 *                   dias_gracia: { type: integer, nullable: true }
 *                   medios_pago:
 *                     type: array
 *                     minItems: 1
 *                     description: Lista completa de IDs de medios de pago (reemplaza la existente).
 *                     items: { type: integer }
 *               tags:
 *                 type: array
 *                 description: |
 *                   Lista completa de IDs de tags del inmueble.
 *                   Si se envía como un array vacío, se eliminan los tags existentes.
 *                 items:
 *                   type: integer
 *                 example:
 *                   - 1
 *                   - 3
 *               garantias_exigidas:
 *                 type: array
 *                 description: |
 *                   Lista completa de IDs de `tipo_garantia` que exige el locador para la propiedad.
 *                   Si se envía como un array vacío, la propiedad no exige garantías.
 *                 items:
 *                   type: integer
 *                 example:
 *                   - 1
 *                   - 4
 *               documentos_titularidad:
 *                 type: array
 *                 maxItems: 5
 *                 description: |
 *                   Solo al cambiar la dirección de una aprobada (obligatorio) o al reenviar una rechazada
 *                   (opcional). De 1 a 5 archivos (PDF, JPG o PNG, hasta 5 MB) subidos antes con
 *                   `POST /api/v1/verificaciones/titularidad/url-subida`. Una lista vacía cuenta como
 *                   "sin documentos".
 *                 items:
 *                   type: object
 *                   required: [path, nombre]
 *                   properties:
 *                     path: { type: string, example: "<auth-user-id>/titularidad/<uuid>.pdf" }
 *                     nombre: { type: string, example: escritura.pdf }
 *           example:
 *             descripcion: Departamento luminoso con balcón.
 *             barrio: Nueva Córdoba
 *             direccion: Av. Vélez Sarsfield
 *             numero: 1234
 *             piso: "4"
 *             m2_totales: 75
 *             m2_cubiertos: 65
 *             ambientes: 3
 *             dormitorios: 2
 *             banos: 1
 *             precio_publicado: 350000
 *             fotos:
 *               - url: https://ejemplo.com/foto1.jpg
 *                 peso_kb: 350
 *                 formato: jpg
 *                 es_principal: true
 *               - url: https://ejemplo.com/foto2.jpg
 *                 peso_kb: 280
 *                 formato: jpg
 *                 es_principal: false
 *               - url: https://ejemplo.com/foto3.jpg
 *                 peso_kb: 310
 *                 formato: jpg
 *                 es_principal: false
 *             tags:
 *               - 1
 *               - 3
 *     responses:
 *       200:
 *         description: Inmueble actualizado exitosamente.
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
 *                   description: >
 *                     "Inmueble actualizado exitosamente." o, si volvió a revisión, un texto que lo dice
 *                     (reenvío o cambio de dirección).
 *                   example: Inmueble actualizado exitosamente.
 *                 data:
 *                   type: object
 *                   description: >
 *                     Datos del inmueble actualizado, con `estado_validacion` (pendiente si volvió a
 *                     revisión) y `estado_al_aprobar`.
 *       400:
 *         description: >
 *           ID inválido o datos enviados incorrectos. `codigo: TITULARIDAD_REQUERIDA` si cambió la
 *           dirección sin documentos. También si un documento falta, no es PDF/JPG/PNG o se repite.
 *       401:
 *         description: No autorizado. Se requiere un token válido.
 *       403:
 *         description: >
 *           El inmueble no pertenece al locador autenticado o el usuario no tiene el rol requerido.
 *           `codigo: IDENTIDAD_NO_VERIFICADA` si la modificación va a revisión sin la identidad acreditada.
 *       404:
 *         description: Inmueble inexistente o inactivo.
 *       409:
 *         description: >
 *           No se permite modificar el inmueble debido a su estado actual (alquilado). Si está en
 *           revisión, `codigo: PROPIEDAD_EN_REVISION`.
 *       413:
 *         description: Un documento de titularidad supera los 5 MB.
 *       500:
 *         description: Error interno del servidor.
 */
router.put(
  "/:id",
  authenticateGateway,
  requireRole("locador"),
  inmuebleController.update.bind(inmuebleController)
);

/**
 * @openapi
 * /api/v1/inmuebles/{id}/publicacion:
 *   patch:
 *     summary: Publicar o pausar una propiedad
 *     description: >
 *       Permite alternar entre publicado y pausado. Las propiedades alquiladas no se pueden cambiar, ni
 *       las que no fueron aprobadas por un administrador (US-01).
 *     tags:
 *       - Inmuebles
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *           minimum: 1
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [activa]
 *             properties:
 *               activa:
 *                 type: boolean
 *     responses:
 *       200:
 *         description: Estado de publicación actualizado.
 *       400:
 *         description: ID o valor activa inválido.
 *       401:
 *         description: No autorizado.
 *       403:
 *         description: El usuario no tiene rol locador.
 *       404:
 *         description: La propiedad no existe o no pertenece al locador.
 *       409:
 *         description: >
 *           No se puede cambiar una propiedad alquilada, ni una sin aprobar: `codigo`
 *           PROPIEDAD_EN_REVISION (en revisión) o PROPIEDAD_RECHAZADA (rechazada, hay que corregirla y
 *           reenviarla).
 */
router.patch(
  "/:id/publicacion",
  authenticateGateway,
  requireRole("locador"),
  inmuebleController.cambiarEstadoPublicacion.bind(inmuebleController)
);

/**
 * @openapi
 * /api/v1/inmuebles/{id}/contratos:
 *   get:
 *     summary: Listar los contratos de una propiedad del locador (US-43)
 *     description: >
 *       Devuelve `contratos` (todos los de la propiedad: borradores, pendientes de firma, vigentes y
 *       finalizados) para que el locador vea su historial. **No** incluye la oferta (estado 1), que
 *       son las condiciones de la publicación. Sin DNI ni datos de contacto del locatario o de los
 *       garantes, y sin los datos de la propiedad (ya es la de la ruta). Orden: el más reciente
 *       primero por fecha de inicio, con los borradores sin fecha arriba. Una propiedad inexistente,
 *       ajena o dada de baja responde siempre 404.
 *     tags:
 *       - Contratos
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *           minimum: 1
 *     responses:
 *       200:
 *         description: Lista de contratos (vacía si la propiedad no tiene).
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 data:
 *                   type: object
 *                   properties:
 *                     solicitud_para_contrato:
 *                       type: integer
 *                       nullable: true
 *                       description: >
 *                         Id de la solicitud aceptada de la propiedad que todavía no originó un contrato.
 *                         Con un id, ofrecer "Iniciar contrato" (`POST /contratos` con ese id); con null,
 *                         el acceso a las solicitudes. Es null también si la propiedad ya tiene un contrato
 *                         en curso (borrador, pendiente de firma o vigente).
 *                     contratos:
 *                       type: array
 *                       items:
 *                        type: object
 *                        properties:
 *                          id: { type: integer }
 *                          codigo: { type: string, nullable: true, description: 'null en los borradores' }
 *                          estado: { type: string, enum: [borrador, pendiente_firma, vigente, finalizado] }
 *                          locatario:
 *                            type: object
 *                            nullable: true
 *                            properties:
 *                              nombre: { type: string }
 *                              apellido: { type: string }
 *                          monto_actual: { type: number, nullable: true }
 *                          fecha_inicio_contrato: { type: string, format: date, nullable: true }
 *                          fecha_fin_contrato: { type: string, format: date, nullable: true }
 *                          indice: { type: string, enum: [sin_ajuste, ICL, IPC, CAC] }
 *                          proximo_ajuste: { type: string, format: date, nullable: true }
 *                          id_solicitud: { type: integer, nullable: true }
 *                          firmas:
 *                            type: object
 *                            nullable: true
 *                            description: >
 *                              Igual que en el detalle (US-42). Solo en pendientes de firma y vigentes;
 *                              `null` en borradores y finalizados.
 *                            properties:
 *                              registradas: { type: boolean }
 *                              faltan: { type: integer, nullable: true, description: 'Solo pendiente de firma' }
 *                              firmado_por_todos_el: { type: string, format: date-time, nullable: true, description: 'Solo vigente' }
 *                              firmantes:
 *                                type: array
 *                                items:
 *                                  type: object
 *                                  properties:
 *                                    rol: { type: string, enum: [locador, locatario, garante] }
 *                                    nombre: { type: string }
 *                                    apellido: { type: string }
 *                                    estado: { type: string, enum: [pendiente, firmado, rechazado, sin_registro] }
 *                                    fecha_firma: { type: string, format: date-time, nullable: true }
 *                                    fecha_rechazo: { type: string, format: date-time, nullable: true }
 *                                    motivo_rechazo: { type: string, nullable: true }
 *                          pdf:
 *                            type: object
 *                            nullable: true
 *                            description: >
 *                              Igual que en el detalle, con URL firmada que vence a los 5 minutos. Solo en
 *                              pendientes de firma y vigentes con archivo; `null` si no.
 *                            properties:
 *                              nombre: { type: string }
 *                              tamano_bytes: { type: integer }
 *                              subido_en: { type: string, format: date-time }
 *                              url: { type: string }
 *       400:
 *         description: Identificador inválido.
 *       401:
 *         description: No autorizado.
 *       403:
 *         description: El usuario no tiene rol locador.
 *       404:
 *         description: La propiedad no existe, no es del locador o está dada de baja.
 */
router.get(
  "/:id/contratos",
  authenticateGateway,
  requireRole("locador"),
  contratoController.listarPorInmueble.bind(contratoController)
);

/**
 * @openapi
 * /api/v1/inmuebles/{id}:
 *   delete:
 *     summary: Eliminar lógicamente un inmueble (US-04)
 *     description: |
 *       Inactiva un inmueble sin eliminarlo físicamente de la base de datos.
 *       Los contratos asociados se marcan como finalizados (estado 3) e inactivos.
 *       Solo puede realizar esta operación el locador propietario del inmueble.
 *       No se permite eliminar inmuebles en estado alquilado o publicado/alquilado, ni una propiedad en
 *       revisión: se puede cuando el administrador la aprueba o la rechaza (US-04 y US-48). Una
 *       propiedad rechazada sí se puede eliminar.
 *     tags:
 *       - Inmuebles
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         description: Identificador del inmueble.
 *     responses:
 *       200:
 *         description: Inmueble eliminado correctamente.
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
 *                   example: Inmueble eliminado correctamente.
 *       400:
 *         description: ID inválido.
 *       401:
 *         description: No autorizado. Se requiere un token válido.
 *       403:
 *         description: El usuario no tiene permiso para eliminar este inmueble o no posee el rol locador.
 *       404:
 *         description: Inmueble inexistente o inactivo.
 *       409:
 *         description: >
 *           No se permite eliminar el inmueble debido a su estado actual (alquilado o con un contrato
 *           pendiente de firma). Si está en revisión, `codigo: PROPIEDAD_EN_REVISION`.
 *       500:
 *         description: Error interno del servidor.
 */

router.delete(
  "/:id",
  authenticateGateway,
  requireRole("locador"),
  inmuebleController.delete.bind(inmuebleController)
);

export default router;

