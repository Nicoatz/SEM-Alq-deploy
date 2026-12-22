# Modificaciones en los tests: verificación de identidad y de propiedades

Última actualización: 13/12/2026. Estado: los tests **no se modificaron**. Este documento indica qué hay
que cambiar y qué conviene agregar por el backend de la verificación (US-45 a US-48 y las US que modifican).

Los criterios están en [`modificacion_US.md`](modificacion_US.md). Ya está el código de US-45, US-20, US-19,
US-46, US-47, US-21, US-35 y US-01; el estado de cada una, en [`orden_desarrollo.md`](orden_desarrollo.md).
Los nombres marcados con (a confirmar) se ajustan al cerrar cada US.

Para correr los tests: `npm test --workspace=@rentar/api`.

## 1. Tests que ya fallan hoy

Al 11/12/2026, sobre `develop` (`89a89c6`), pasan 202 tests y fallan 7. No los causa la verificación: con
el código de US-45 el resultado es el mismo.

| Archivo | Test | Motivo |
| --- | --- | --- |
| `tests/api/solicitudes.test.ts` | acepta mensaje de exactamente 600 caracteres e ingresos nulos | Al repositorio falso le falta `getGarantiasExigidasByInmuebleId`. |
| `tests/api/solicitudes.test.ts` | acepta datos modificados, múltiples garantías y persiste el teléfono sin + | Manda `garantias`, que el back ahora rechaza: se adjuntan en PDF (`garantias_pdf`). |
| `tests/api/solicitudes.test.ts` | acepta una solicitud pendiente del locador | Al repositorio falso le falta `aceptar`. |
| `tests/unit/alquiler-locatario.unit.test.ts` | calcula el vencimiento sumando el plazo desde la disponibilidad mensual asumida | Espera `2026-10-11` y recibe `null`. Falta revisar si está mal el test o el código. |
| `tests/unit/alquiler-locatario.unit.test.ts` | permite firmar solo si ambas conformidades corresponden al mismo documento | Espera `true` y recibe `false`. Falta revisar si está mal el test o el código. |
| `tests/unit/cobro-consulta.service.unit.test.ts` | ordena períodos del locador y calcula indicadores antes de paginar | Espera 3 y recibe 6. Falla desde los cambios del 10/12 en cobros (`9a0fa1c`, `4d28fc0`). |
| `tests/unit/cobro-consulta.service.unit.test.ts` | devuelve los períodos no pagados aparte del banner y del historial | Espera el período 6 y recibe el 2. Misma causa. |

### Fallas que suma US-35 (13/12/2026)

Con el código de US-35 (rama `feature/solicitud_identidad_acreditada`) pasan 187 tests y fallan 22: los 7
de arriba y 15 nuevos. Los 15 nuevos tienen la misma causa: el test arma `SolicitudService` sin el
repositorio de verificación, el service usa el real y `getSupabaseAdmin()` falla porque no hay variables
de Supabase. No es un error del código: se arregla como dicen las secciones siguientes.

| Archivo | Bloque | Tests |
| --- | --- | --- |
| `tests/api/solicitudes.test.ts` | `SolicitudService.create - US-35` | rechaza email inválido; ingreso decimal; ingreso fuera de rango; ingreso negativo; mascotas sin detalle; mensaje demasiado largo; sin aceptación; sin convivientes; teléfono con separadores; solicitud activa duplicada (10) |
| `tests/unit/garantias.service.unit.test.ts` | garantías con PDF | borra el PDF…; exige al menos un PDF…; permite omitir PDF…; `prepare` devuelve las garantías exigidas…; rechaza si el locatario intenta marcar garantías (5) |

### Fallas que suma US-01 (13/12/2026)

Con el código de US-01 (rama `feature/registrar_propiedad_verificacion`) pasan 183 tests y fallan 26: los
22 de antes y 4 nuevos. Los 4 llaman a `InmuebleService.registrarPropiedadCompleta` con dos argumentos
(falta `authUserId`, así que responde 401) y sin el repositorio de verificación falso. Tampoco mandan la
documentación de titularidad. Se arreglan como dice la sección 2.

| Archivo | Bloque | Tests |
| --- | --- | --- |
| `tests/unit/inmueble-publicacion.service.unit.test.ts` | `InmuebleService.registrarPropiedadCompleta` | rechaza el estado inicial alquilado; rechaza el estado inicial publicado/alquilado (2) |
| `tests/unit/garantias.service.unit.test.ts` | garantías exigidas en carga, edición y consulta | valida y persiste garantias_exigidas…; rechaza garantías inexistentes o con formato inválido… (2) |

## 2. Tests existentes a modificar

### `tests/api/solicitudes.test.ts` (US-35)

- **Por qué:** `SolicitudService.create` y `prepare` exigen la identidad acreditada. El constructor ahora
  recibe un tercer parámetro, `verificacionRepo` (`Pick<IVerificacionRepository, 'findIdentidad'>`).
  Si no se pasa, usa el repositorio real, que necesita Supabase.
- **Qué cambiar:** en `serviceFixture()` (línea 235), pasar el tercer parámetro:

  ```ts
  const verificacionAcreditada = {
    findIdentidad: async () => ({
      estado: 'aprobada' as const,
      motivo_rechazo: null,
      fecha_envio: '2026-09-01T00:00:00Z',
      fecha_resolucion: '2026-09-02T00:00:00Z',
    }),
  };
  // ...
  service: new SolicitudService(solicitudRepository, inmuebleRepository, verificacionAcreditada),
  ```

  Con eso los casos actuales de `SolicitudService.create` siguen probando lo mismo que hoy.
- **Qué agregar:** los casos de la sección 3, "Solicitar un alquiler".

### `tests/unit/garantias.service.unit.test.ts` (US-01, US-35)

- **Solicitudes:** en `crearSolicitudFixture()` (línea 394), pasar el mismo `verificacionAcreditada`
  como tercer parámetro de `new SolicitudService(...)`. Afecta a los 5 casos de "garantías con PDF".
- **Alta de propiedad:** el constructor de `InmuebleService` recibe ahora un cuarto parámetro,
  `verificacionRepo` (`Pick<IVerificacionRepository, 'findIdentidad' | 'descargar' | 'eliminarArchivos'>`).
  En los dos `new InmuebleService(...)` (líneas 276 y 307) pasar `undefined` como tercer parámetro (`now`)
  y como cuarto un repositorio falso con la identidad acreditada que devuelva un PDF al descargar:

  ```ts
  const AUTH = '11111111-2222-3333-4444-555555555555';
  const verificacionInmueble = {
    findIdentidad: async () => ({ estado: 'aprobada' as const, motivo_rechazo: null, fecha_envio: null, fecha_resolucion: null }),
    descargar: async () => Buffer.from('%PDF-1.7 prueba'),
    eliminarArchivos: async () => undefined,
  };
  ```
- **Llamada al service:** `registrarPropiedadCompleta(payload, locadorUser.id)` pasa a
  `registrarPropiedadCompleta(payload, locadorUser.id, AUTH)`. Sin el tercer argumento responde 401.
- **Datos del alta:** a `payloadInmueble()` sumarle la titularidad, que pasa a ser obligatoria:
  `documentos_titularidad: [{ path: `${AUTH}/titularidad/00000001-aaaa-bbbb-cccc-dddddddddddd.pdf`, nombre: 'escritura.pdf' }]`.
  El `path` tiene que empezar con el mismo `AUTH` que se pasa al service.
- **Respuesta del repositorio:** `registrarPropiedadCompleta` del repositorio falso ahora tiene que
  devolver `{ success: true, statusCode: 201, message: '...', inmueble: inmuebleBase }` (antes devolvía la
  propiedad). El service devuelve `{ message, inmueble }`.
- **Llamada al repositorio:** "valida y persiste garantias_exigidas" compara los argumentos exactos. Ahora
  son tres: `(locadorUser.id, expect.objectContaining({ garantias_exigidas: [1, 4] }), expect.any(Array))`.
  El segundo ya no incluye `documentos_titularidad` (el service lo separa).
- **Modificación (US-03), mismo test:** `actualizarPropiedadCompleta` del repositorio falso ahora tiene que
  devolver `{ success: true, statusCode: 200, message: 'Inmueble actualizado exitosamente.', inmueble: inmuebleBase, rutas_reemplazadas: [] }`
  (antes devolvía la propiedad; con eso el service responde un error). El `toHaveBeenCalledWith` suma un
  cuarto argumento, los documentos: `(inmuebleBase.id, locadorUser.id, expect.objectContaining({ garantias_exigidas: [1, 4] }), [])`.
  `inmuebleBase` no tiene `estado_validacion` y solo cambian garantías, así que no va a revisión ni pide
  identidad. El otro test ("rechaza garantías inexistentes…") no cambia en la parte de `update`: el 400
  sale antes de llamar al repositorio.

### `tests/unit/inmueble-publicacion.service.unit.test.ts` (US-01, US-03)

- **Alta:** en el `new InmuebleService(...)` de la línea 11, pasar `undefined` y el mismo
  `verificacionInmueble` (tercer y cuarto parámetro), y llamar con `registrarPropiedadCompleta(payload, 3, AUTH)`
  (línea 18). "rechaza el estado inicial" sigue dando 400 por el estado: los datos se validan antes que
  los documentos.
- **Publicar o pausar:** los casos actuales no cambian. Agregar uno donde el repositorio devuelva
  `{ success: false, statusCode: 409, codigo: 'PROPIEDAD_EN_REVISION', message }` y comprobar que el error
  lleva `statusCode: 409` y `codigo: 'PROPIEDAD_EN_REVISION'` (lo mismo con `PROPIEDAD_RECHAZADA`).

### `tests/api/us01-registrar-propiedades.legacy.ts`

No conviene adaptarlo. Todavía manda `x-user-id`, que ya no existe, y **escribe en la base**: no hay que
correrlo. Con US-01 quedan desactualizados también los datos que envía (le falta la titularidad) y usa
`inmuebleRepository.findAll()`, que se eliminó junto con `GET /inmuebles`. Jest no lo corre (no coincide
con `testMatch`) ni lo compila `tsc`, por eso no falla. Recomendamos eliminarlo y cubrir el alta con tests
unitarios.

## 3. Tests nuevos a escribir

### Cargar el DNI (US-45)

Archivo sugerido: `tests/unit/verificacion.service.unit.test.ts`. Se arma con
`new VerificacionService(repositorioFalso)`, donde el repositorio falso implementa `IVerificacionRepository`
(`findIdentidad`, `enviarIdentidad`, `crearUrlSubida`, `descargar` y `eliminarArchivos`). Las rutas válidas
tienen la forma `<authUserId>/dni/<uuid>.jpg` o `.png`.

`enviarIdentidad`:

- Frente y dorso válidos: llama al repositorio con `dni_frente` y `dni_dorso`, y devuelve 201 con la
  identidad `pendiente`.
- Falta el frente o el dorso: 400.
- La ruta es de otro usuario o tiene `..`, o es la misma para las dos fotos: 400 sin descargar nada.
- La foto no se subió (`descargar` devuelve `null`): 400.
- Foto vacía, o que no es JPG ni PNG aunque tenga esa extensión: 400, y `eliminarArchivos` recibe solo esa ruta.
- Foto de 5 MB exactos (5.242.880 bytes): pasa. Con un byte más: 413, y se borra.
- Dos archivos con el mismo contenido: 400.
- Identidad `pendiente`: 409 con `codigo: IDENTIDAD_EN_REVISION`. Identidad `aprobada`: 409 con
  `IDENTIDAD_YA_ACREDITADA`. En los dos casos, sin descargar nada.
- El repositorio responde `success: false` (por ejemplo, 409 `PERFIL_INCOMPLETO`): devuelve ese status y
  código, y no borra las fotos.
- Después de un rechazo: 200, y borra las `rutas_reemplazadas` que devolvió el repositorio.

`urlSubidaDni`: formato `jpg`, `jpeg` o `png`, pasa; `pdf` o vacío, 400; identidad en revisión o acreditada, 409.

`obtenerIdentidad`: `motivo_rechazo` solo viene si el estado es `rechazada`, aunque la base conserve el
motivo anterior.

Los tres métodos: sin sesión, 401; con el rol administrador solo, 403.

Registro (US-19): registrar un usuario no genera ninguna solicitud y la cuenta queda `sin_acreditar`. Como
`UsuarioRepository.create` escribe en Supabase, conviene probarlo contra una base de prueba (sección
"Pruebas contra una base de prueba"). Comprobado el 12/12 en una base local.

### Consultar el perfil (US-20)

`UsuarioService` recibe un tercer repositorio, `IVerificacionRepository` (solo usa `findIdentidad`).
`obtenerMiPerfil(authUserId, roles)` y `actualizarMiPerfil(authUserId, datos, roles)` ahora reciben los roles.
Hoy no hay tests de `UsuarioService`, así que no se rompe ninguno. Casos sugeridos:

- Locatario sin acreditar: `identidad.estado` es `sin_acreditar` y las fechas, `null`.
- Identidad rechazada: trae `motivo_rechazo` y `fecha_resolucion`.
- Identidad reenviada después de un rechazo (`pendiente`, con el motivo anterior en la base): `motivo_rechazo`
  y `fecha_resolucion` en `null`.
- Administrador: `identidad` es `null` y no se consulta el repositorio de verificación.
- `PATCH /usuarios/me` devuelve también `identidad`.
- La respuesta nunca incluye rutas ni enlaces de las fotos del DNI.

### Consultar las solicitudes (US-46)

Archivo sugerido: `tests/unit/verificacion-admin.service.unit.test.ts`, con
`new VerificacionAdminService(repositorioFalso)`, donde el repositorio falso implementa
`IVerificacionAdminRepository`. Para los parámetros, `leerFiltros` (exportada por
`verificacion-admin.controller.ts`) se prueba sola.

- Sin sesión: 401. Con rol locador o locatario: 403 (lo dan los middlewares de la ruta).
- `leerFiltros({})`: estado `pendiente`, sin tipo, página 1. `tipo=otro`, `estado=anulada`, `page=0` o
  `page=abc`: 400.
- `listar` pide al repositorio de a 20 (`SOLICITUDES_POR_PAGINA`) y no llama a `listar` si la página está
  más allá del total.
- `pendientes` es el total de la plataforma por tipo, sin importar los filtros.
- La lista no incluye el DNI ni los documentos; las de propiedad traen la dirección armada.
- Una solicitud reenviada aparece una sola vez. El detalle de una pendiente con más de un envío trae
  `rechazo_anterior` con el motivo y la fecha del rechazo.
- Detalle de una resuelta: `resolucion` con el revisor y la fecha; el motivo solo si fue rechazada.
- Detalle: documentos en orden frente, dorso y titularidad, con `url` y `url_vence_en`, sin `storage_path`.
  `crearUrlsDescarga` se llama con 300 segundos.
- Detalle de un id inexistente: 404.

Contra una base de prueba: el orden de la lista (pendientes por `fecha_envio` ascendente, resueltas por
`fecha_resolucion` descendente, desempate por `id`) y que no se repitan solicitudes entre páginas. Un enlace
de documento deja de abrir después de 5 minutos.

### Aprobar o rechazar (US-47 y US-48)

US-47 está en `VerificacionAdminService.resolver(id, idRevisor, decision, motivo)`, con `decision` `aprobar` o
`rechazar`. El repositorio falso implementa además `resolver`, que en real llama a la función SQL
`resolver_verificacion`.

- Con un rol distinto de administrador: 403 (middleware de la ruta).
- Aprobar una identidad: 200, devuelve el detalle actualizado y llama al repositorio con el id del
  administrador como revisor y `motivo: null` (aunque el cuerpo traiga uno).
- Rechazar sin motivo, solo con espacios o con más de 500 caracteres: 400, sin llamar al repositorio.
- Motivo de exactamente 500 caracteres: pasa; llega recortado (sin espacios alrededor).
- El repositorio responde 409 `VERIFICACION_YA_RESUELTA` o 404: el service devuelve ese status y código.
- US-48 (hecho): el repositorio responde 409 `IDENTIDAD_LOCADOR_NO_ACREDITADA`: el
  service devuelve ese status y código. US-48 no rompe ningún test: hoy no hay tests de
  `VerificacionAdminService`.
- Detalle de una de propiedad: `propiedad` trae `estado_validacion` y `estado_al_aprobar`, y `solicitante`
  trae `estado_identidad` (el repositorio falso tiene que devolverlos en `findInmueble` y
  `findSolicitante`).

Contra una base de prueba (US-48, probado en una base local el 22/12):

- Aprobar una propiedad cargada como publicada: queda aprobada y publicada, con `publicado_en`, un evento
  de publicación (US-29) y `estado_al_aprobar` en null. Aparece en la búsqueda.
- Aprobar una cargada como pausada: queda aprobada y pausada; el locador la puede publicar.
- Aprobar una sin `estado_al_aprobar`: queda pausada.
- Rechazar: la propiedad queda rechazada y pausada, conserva `estado_al_aprobar` y no se puede publicar
  (409 `PROPIEDAD_RECHAZADA`). El motivo se guarda sin espacios alrededor.
- Aprobar con la identidad del locador pendiente, rechazada o sin acreditar: 409
  `IDENTIDAD_LOCADOR_NO_ACREDITADA` (un mensaje por estado) sin cambiar nada. Rechazarla sí se puede.
- Dar de baja una propiedad en revisión (`eliminar_inmueble_logico` o un UPDATE de `activo`): la solicitud
  queda rechazada, sin revisor y con el motivo "La propiedad fue dada de baja.". Después, aprobar o
  rechazar da 409 `VERIFICACION_YA_RESUELTA`. Volver a activarla no la reabre.
- Dar de baja una aprobada o una rechazada: la solicitud no cambia (conserva el revisor y el motivo).
- Baja y resolución a la vez, en los dos órdenes: la segunda espera a la primera, sin deadlock. Con la baja
  primero, el administrador recibe 409; con la aprobación primero, la baja da de baja una propiedad
  aprobada.
- Dos administradores a la vez: el segundo espera al primero y recibe 409 `VERIFICACION_YA_RESUELTA`.
- Las de identidad siguen igual que en US-47.

### Registrar y modificar una propiedad (US-01, US-03, US-04)

En `InmuebleService.registrarPropiedadCompleta` (US-01, hecho), con el repositorio falso de verificación:

- Alta sin la identidad acreditada: 403 con `codigo: IDENTIDAD_NO_VERIFICADA`, sin llamar al repositorio.
  Un caso por estado (`sin_acreditar` o sin fila, `pendiente`, `rechazada`), porque el mensaje cambia
  como en US-35, con "publicar una propiedad".
- La identidad se controla antes que los datos: sin acreditar y con datos inválidos da 403.
- Sin `authUserId`: 401.
- `documentos_titularidad` ausente, vacío o que no es lista: 400. Más de 5: 400. Ruta de otro usuario,
  de la carpeta `dni/`, con `..` o con otra extensión: 400. Sin nombre: 400. Ruta repetida: 400.
- Documento no subido: 400 "No encontramos el documento de titularidad N" y no se borra nada.
- Contenido que no es PDF, JPG ni PNG: 400 y se borra solo ese archivo. Más de 5 MB: 413 y se borra.
  Vacío: 400. Dos archivos con el mismo contenido: 400.
- El formato que se guarda es el real (un `.jpg` con contenido PNG queda como `png`).
- Alta correcta: el repositorio recibe los datos sin `documentos_titularidad` y los documentos con
  `tipo: 'titularidad'`, formato, tamaño, sha256 y el nombre sin carpetas.
- Si el repositorio responde `success: false` (por ejemplo, la identidad cambió en el medio), se propaga
  el status y el `codigo`, y no se borran los documentos.

En `VerificacionService.urlSubidaTitularidad` (US-01, hecho): PDF, JPG (`jpeg`) y PNG dan una ruta
`<authUserId>/titularidad/<uuid>.<ext>`; otro formato, 400; sin la identidad acreditada, 403
`IDENTIDAD_NO_VERIFICADA` sin crear la URL; administrador, 403; sin sesión, 401.

En `InmuebleService.cambiarEstadoPublicacion`: el `codigo` que devuelve el repositorio
(`PROPIEDAD_EN_REVISION`, `PROPIEDAD_RECHAZADA`) llega en el error.

En `InmuebleService.delete` (US-04, hecho): si el repositorio responde 409 con
`codigo: PROPIEDAD_EN_REVISION`, el error lleva ese status y código; los 409 sin código siguen igual. No hay
tests de `delete` hoy, así que US-04 no rompe ninguno.

Contra una base de prueba (US-04, probado en una base local el 22/12): eliminar una propiedad en revisión da
409 `PROPIEDAD_EN_REVISION` y no cambia nada; de otro locador sigue dando 403; una rechazada o una aprobada
se eliminan y su solicitud de verificación no cambia; una vieja alquilada sigue dando el 409 de siempre. Si
el administrador la está aprobando, la baja espera y la elimina ya aprobada.

En `InmuebleService.update` (US-03, hecho), con los repositorios falsos (probado con 25 comprobaciones el
22/12):

- `cambiaLaDireccion`: el mismo texto con espacios o mayúsculas no cuenta; otra altura o el piso en `null`
  sí; descripción o precio no.
- En revisión: 409 `PROPIEDAD_EN_REVISION`, sin llamar al repositorio.
- Aprobada sin cambio de dirección: no consulta la identidad y manda la lista de documentos vacía.
- Documentos sin ir a revisión: 400. Cambio de dirección sin documentos: 400 `TITULARIDAD_REQUERIDA`.
- Cambio de dirección o reenvío sin la identidad acreditada: 403 `IDENTIDAD_NO_VERIFICADA`, sin descargar
  documentos. Sin `authUserId`: 401.
- Cambio de dirección con documentos: el repositorio los recibe validados (`tipo: 'titularidad'`, formato
  real) y los datos sin `documentos_titularidad`; después se borran las `rutas_reemplazadas`. Orden:
  identidad, descargas, repositorio. Un documento que no existe o con una ruta ajena: 400.
- Rechazada: sin documentos o con lista vacía, reenvía con la lista vacía; con documentos, los manda.
- Si el repositorio responde `success: false`, se propaga status y código y no se borra nada.
- Alquilada: el 409 de siempre, sin código.

Contra una base de prueba (US-03, probado en una base local el 22/12):

- En revisión: 409. Aprobada cambiando solo la descripción, o la dirección con el mismo texto en otras
  mayúsculas: se guarda sin revisión.
- Cambio de dirección de una publicada con documentos: queda pendiente, pausada, `estado_al_aprobar`
  'publicado', la solicitud reabierta (un envío más, sin el motivo de un rechazo anterior a la aprobación)
  y los documentos reemplazados (`rutas_reemplazadas` con el anterior). No aparece en la búsqueda ni se
  puede publicar. Al aprobarla, vuelve a publicada. Con una pausada, vuelve a pausada.
- Propiedad anterior a la verificación (sin solicitud): el cambio de dirección crea la solicitud.
- Rechazada sin documentos: reenvía y mantiene los anteriores y el motivo del rechazo. Con documentos: los
  reemplaza, y uno que se vuelve a mandar no figura en `rutas_reemplazadas`.
- Identidad en revisión: el cambio de dirección da 403; cambiar la descripción, no.
- Un error de los datos (fotos) o una ruta repetida deshacen todo.
- Más de 5 documentos o que no son lista: 400. Otro locador 403, alquilada 409, inexistente 404.
  `authenticated` no puede ejecutar la función.

### Consultar mis propiedades (US-02)

US-02 no rompe ningún test: hoy no hay tests de `GET /mis-alquileres`.

En `MisAlquileresController.getMisAlquileres` (probado el 22/12):

- `estado` desconocido: 400 con la lista de valores, sin llamar al service.
- `en_revision`, `rechazada`, `pausado`, `publicado/alquilado` y sin estado: llegan al service tal cual.

En `InmuebleService.getMisInmueblesPublicados`: los campos nuevos (`estado_publicacion`,
`estado_validacion`, `estado_al_aprobar`, `rechazo`) pasan sin cambios del repositorio a la respuesta.

Contra una base de prueba (probado en una base local el 22/12): con una propiedad de cada estado, en revisión
sale `estado_publicacion: en_revision` (con `estado_alquiler: pausado`), la rechazada trae `rechazo` con el
motivo y la fecha, una reenviada que tenía un rechazo anterior no lo muestra, y las aprobadas traen
`rechazo: null`. El filtro `pausado` trae solo la que pausó el locador; `en_revision` y `rechazada` traen las
suyas; una vieja alquilada sin solicitud sale `alquilado`. El join con `verificacion` no duplica filas y el
resumen (`/mis-alquileres/resumen`) no cambia.

### Modificar el usuario (US-21)

En `UsuarioService.actualizarMiPerfil`, con el repositorio falso de verificación (`findIdentidad`):

- Cambiar nombre, apellido, DNI o fecha de nacimiento con la identidad en revisión: 409
  `IDENTIDAD_EN_REVISION`, sin llamar a `updateByAuthUserId`.
- Mandar esos campos con el mismo valor (aunque tengan espacios alrededor) con la identidad en revisión: pasa.
- Cambiar teléfono o correo con la identidad en revisión: pasa.
- Con contrato vigente y la identidad en revisión: sigue respondiendo `IDENTIDAD_BLOQUEADA_POR_CONTRATO`
  (se controla primero). Con contrato vigente, la fecha de nacimiento sí se puede cambiar (el contrato
  bloquea solo nombre, apellido y DNI).

Contra una base de prueba (trigger `trg_identidad_al_modificar_datos`; comprobado el 12/12 en una base local):

- Cambiar nombre, apellido, DNI o fecha de nacimiento con la identidad acreditada: pasa a `sin_acreditar`,
  y el motivo de un rechazo anterior se borra de la solicitud.
- Cambiar esos datos con la identidad en revisión: error con `hint` `IDENTIDAD_EN_REVISION`, que la API
  devuelve como 409.
- Cambiarlos con la identidad rechazada o sin acreditar: el estado no cambia.
- Cambiar teléfono o correo: la identidad no cambia.

### Solicitar un alquiler (US-35)

- `prepare` y `create` sin la identidad acreditada: 403 con `codigo: IDENTIDAD_NO_VERIFICADA`. `create`
  no guarda nada ni descarga los PDF de garantías. Un caso por estado, porque el mensaje cambia:
  - `sin_acreditar` (o `findIdentidad` devuelve `null`): "Para solicitar un alquiler tenés que acreditar
    tu identidad. Cargá las fotos de tu DNI en Mi perfil."
  - `pendiente`: "Tu identidad está en revisión. Vas a poder solicitar un alquiler cuando un administrador
    la apruebe."
  - `rechazada`: "Tu identidad fue rechazada. Para solicitar un alquiler, revisá el motivo en Mi perfil y
    volvé a cargar las fotos de tu DNI."
- Con la identidad acreditada (`aprobada`): pasa.
- Orden: la propiedad inexistente (404), la propiedad propia (403 sin `codigo`) y la propiedad que no
  recibe solicitudes (409) se controlan antes que la identidad.

### Pruebas contra una base de prueba

Estas reglas viven en la base y los tests con repositorios falsos no las cubren:

- Pasar una propiedad sin aprobar a "publicado" directamente en la base: lo impide el CHECK
  `inmueble_sin_aprobar_pausada_check`. Llamar a `registrar_propiedad_completa_con_garantias` con
  "publicado" también falla por el mismo CHECK.
- `registrar_propiedad_en_revision` (US-01, migración `20261213000001`, comprobado el 13/12 en una base
  local): sin la identidad acreditada, 403 con el mensaje de cada estado y no crea nada; sin documentos o
  con más de 5, 400; con un estado alquilado, 400; el alta correcta deja la propiedad pausada, pendiente y
  con `estado_al_aprobar`, crea la verificación de tipo propiedad con sus documentos y asigna el rol
  locador, sin registrar un evento de publicación; una ruta de documento ya usada deshace todo el alta.
- `cambiar_estado_publicacion` con una propiedad en revisión o rechazada: 409 `PROPIEDAD_EN_REVISION` o
  `PROPIEDAD_RECHAZADA`, tanto para publicar como para pausar. Las propiedades existentes quedan
  `aprobada` y se publican o pausan como antes.
- Dos administradores resuelven la misma solicitud a la vez: solo se registra la primera decisión; el otro
  recibe 409 `VERIFICACION_YA_RESUELTA`. Al aprobar, `usuario.estado_verificacion` pasa a `aprobada`; al
  rechazar, a `rechazada`, y el usuario puede reenviar (reabre la misma solicitud). Comprobado el 12/12 en una
  base local.
- No pueden existir dos solicitudes de identidad del mismo usuario, ni dos de la misma propiedad.
- Enviar el DNI (`enviar_verificacion_identidad`): dos envíos a la vez, pasa uno solo y el otro da 409. Después
  de un rechazo reabre la misma solicitud y suma un envío. Sin nombre, apellido, DNI o fecha de nacimiento da
  409 `PERFIL_INCOMPLETO` y no crea la solicitud (la fecha, desde la migración `20261213000000`).
- Una cuenta anterior a este cambio figura `sin_acreditar`.
- Una propiedad en revisión no aparece en `GET /inmuebles/disponibles` ni en `GET /inmuebles/disponibles/:id`.
- `GET /inmuebles` (sin nada más en la ruta) se eliminó en US-01: debe responder 404.
- Al aprobar o rechazar, el usuario recibe la notificación (US-22).

## 4. Datos de prueba

En `supabase/seed.sql`, los tres usuarios quedan con la identidad acreditada (hecho con US-45) y las dos
propiedades, aprobadas (`estado_validacion = 'aprobada'`, hecho con US-01). Así los tests que parten de esos
datos no se bloquean.

Además se corrigió un error anterior: el seed cargaba una propiedad como "alquilado" y el trigger del 08/12
la rechazaba, así que no se podía aplicar sobre una base nueva.
