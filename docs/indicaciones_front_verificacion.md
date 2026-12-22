# Indicaciones para el front: verificación de identidad y de propiedades

Última actualización: 13/12/2026. Se completa a medida que se termina cada US del backend. Los criterios
están en [`modificacion_US.md`](modificacion_US.md) y el contrato completo de cada endpoint, en Swagger
(`http://localhost:3000/api/v1/docs`, sección Verificaciones).

## US-19 Registrar usuario

El registro (`POST /registrar-usuario`) no cambia: no pide las fotos ni el estado de la identidad. La cuenta
queda `sin_acreditar` y no se genera ninguna solicitud.

- Después del 201 y del inicio de sesión, ofrecer cargar las fotos del DNI con el formulario de US-45. Es
  opcional: con "Omitir" se sigue al panel.
- En ese paso, informar que sin la identidad acreditada no se puede publicar una propiedad ni solicitar un
  alquiler, y que se puede completar después desde "Mi perfil".
- Los endpoints de US-45 piden sesión, así que se llaman recién después de iniciarla.

## US-20 Consultar usuario

`GET /usuarios/me` (y la respuesta de `PATCH /usuarios/me`) trae un bloque nuevo, `identidad`, con los mismos
datos que `GET /verificaciones/identidad`:

```json
"identidad": {
  "estado": "rechazada",
  "motivo_rechazo": "La foto del frente está borrosa.",
  "fecha_envio": "2026-12-12T20:55:28.57805+00:00",
  "fecha_resolucion": "2026-12-13T10:02:11.10000+00:00"
}
```

- En "Mi perfil" alcanza con este bloque para mostrar el estado y, si corresponde, el motivo y el acceso
  para cargar las fotos (tabla "Qué mostrar según el estado", más abajo). No hace falta llamar además a
  `GET /verificaciones/identidad`.
- Para el administrador, `identidad` viene en `null`: no mostrar la sección.
- No trae las fotos del DNI: solo las ve el administrador.
- Después de enviar las fotos, usar la respuesta del `POST` o volver a pedir `/usuarios/me` para refrescar
  el estado.

## US-21 Modificar usuario

En el bloque "Datos personales" de Mi perfil (`components/perfil/DatosPersonalesBloque.tsx`), según
`identidad.estado` de `GET /usuarios/me`:

- **`pendiente` (en revisión):** nombre, apellido, DNI y fecha de nacimiento no se pueden editar, igual que
  con un contrato vigente. Mostrar el motivo, por ejemplo: "Tu identidad está en revisión. Mientras tanto no
  podés cambiar tu nombre, apellido, DNI ni fecha de nacimiento." Si igual llega a enviarse, la API responde
  409 con `codigo: IDENTIDAD_EN_REVISION`.
- **`aprobada` (acreditada):** si el usuario cambia nombre, apellido, DNI o fecha de nacimiento, antes de guardar pedir
  confirmación: "Tu identidad va a volver a 'Sin acreditar'. Vas a tener que cargar de nuevo las fotos del DNI
  para publicar propiedades o solicitar alquileres." La respuesta del `PATCH` ya trae `identidad.estado` en
  `sin_acreditar`: con eso se actualiza el resto de Mi perfil.
- **`sin_acreditar` o `rechazada`:** no cambia nada; se editan como hoy.
- Teléfono y correo no afectan la identidad: sin aviso.

Si además hay un contrato vigente, sigue llegando primero `IDENTIDAD_BLOQUEADA_POR_CONTRATO`. El contrato
bloquea solo nombre, apellido y DNI: la fecha de nacimiento se sigue rigiendo por la identidad.

## US-45 Acreditar identidad

Antes de probarlo en real tiene que estar aplicada la migración `20261211000001_us45_enviar_identidad.sql`.

### Dónde va

El mismo formulario (frente y dorso del DNI) se usa en dos lugares:

- **Al terminar el registro:** con la sesión ya iniciada. Se puede omitir.
- **En "Mi perfil":** con el estado de la identidad y, según el caso, el formulario.

El administrador no acredita su identidad: no hay que mostrarle esta sección (la API le responde 403).

### Qué mostrar según el estado

`GET /verificaciones/identidad` devuelve `{ estado, motivo_rechazo, fecha_envio, fecha_resolucion }`.

| `estado` | Texto | Formulario | Además |
| --- | --- | --- | --- |
| `sin_acreditar` | Sin acreditar | Sí | Explicar que hace falta para publicar o solicitar un alquiler |
| `pendiente` | En revisión | No | `fecha_envio` |
| `aprobada` | Acreditada | No | `fecha_resolucion` |
| `rechazada` | Rechazada | Sí | `motivo_rechazo`. Hay que cargar las dos fotos de nuevo |

La API no devuelve las fotos cargadas: solo las puede ver un administrador.

### Cómo se envían las fotos

1. Por cada foto, `POST /verificaciones/identidad/url-subida` con `{ "formato": "jpg" }` o `"png"`.
   Devuelve `{ path, token, url_firmada, tamano_maximo_bytes }`.
2. Subir cada archivo directo a Storage, igual que los PDF de garantías en `solicitudes.service.ts`:

   ```ts
   getSupabaseBrowserClient()
     .storage.from('documentos-verificacion')
     .uploadToSignedUrl(path, token, archivo, { contentType: archivo.type })
   ```

3. Con las dos subidas terminadas, `POST /verificaciones/identidad`:

   ```json
   {
     "frente": { "path": "<path del frente>", "nombre": "dni-frente.jpg" },
     "dorso": { "path": "<path del dorso>", "nombre": "dni-dorso.jpg" }
   }
   ```

   Responde 201 la primera vez y 200 después de un rechazo, con los mismos datos que el `GET`. Con esa
   respuesta alcanza para actualizar la pantalla.

Conviene pedir las URL y subir las fotos recién al tocar "Enviar", no al elegir cada archivo: así no quedan
fotos de DNI sin usar en Storage.

### Validaciones antes de subir

- Las dos fotos son obligatorias.
- JPG o PNG (`accept="image/jpeg,image/png"`), hasta 5 MB cada una.

La API las vuelve a controlar mirando el contenido del archivo, no la extensión.

### Errores

El texto para mostrar viene en `error`. Los que conviene tratar aparte traen `codigo`:

| Status | `codigo` | Qué hacer |
| --- | --- | --- |
| 400 | – | Mostrar el texto. Para reintentar hay que pedir otra URL y volver a subir la foto indicada |
| 409 | `PERFIL_INCOMPLETO` | Falta nombre, apellido, DNI o fecha de nacimiento: llevar a editar el perfil. Conviene revisarlo antes de mostrar el formulario, con los datos de `GET /usuarios/me` |
| 409 | `IDENTIDAD_EN_REVISION`, `IDENTIDAD_YA_ACREDITADA` | Volver a pedir el estado: cambió desde otra pestaña |
| 413 | – | Una foto supera los 5 MB |

## US-46 Consultar solicitudes de verificación (administrador)

Pantallas nuevas del panel del administrador. Todas las rutas piden el rol `administrador`.

### Lista

`GET /admin/verificaciones?tipo=&estado=&page=` devuelve
`{ items, total, page, limit, pendientes: { total, identidad, propiedad } }`.

- Por defecto, solo las pendientes, de la más antigua a la más reciente. Filtros: tipo (`identidad`,
  `propiedad` o todas) y estado (`pendiente`, `aprobada`, `rechazada`).
- De a 20: con `total` y `limit` se arma la paginación.
- Cada fila trae `tipo`, `estado`, `solicitante` (`nombre`, `apellido`), `direccion` (solo propiedades),
  `fecha_envio`, `fecha_resolucion` y `cantidad_envios`.
- Sin resultados (`items` vacío): informar que no hay solicitudes para ese filtro.

### Contador

`GET /admin/verificaciones/pendientes` devuelve `{ total, identidad, propiedad }`, para mostrar la cantidad de
pendientes en el menú sin pedir la lista. La lista también lo trae en `pendientes`.

### Detalle

`GET /admin/verificaciones/:id`:

- `solicitante`: nombre, apellido, DNI, fecha de nacimiento y correo. El DNI solo va acá, nunca en la lista.
  Desde US-48 trae también `estado_identidad` (ver US-48).
- `documentos`: en las de identidad, `dni_frente` y `dni_dorso`; en las de propiedad, los de `titularidad`.
  Cada uno con `url` (enlace temporal) y `url_vence_en`. El enlace dura **5 minutos**: si vence, volver a
  pedir el detalle. Las imágenes se pueden mostrar en un `<img>`, y los PDF, en un enlace que abra otra
  pestaña.
- `propiedad`: solo en las de propiedad. Dirección completa, datos del inmueble y sus fotos. Desde US-48,
  también `estado_validacion` y `estado_al_aprobar`.
- `rechazo_anterior`: solo si está pendiente después de un reenvío. Mostrar `cantidad_envios` y el motivo y
  la fecha del rechazo anterior.
- `resolucion`: solo si está aprobada o rechazada. Quién la resolvió (`revisor`), cuándo y, si se rechazó,
  el motivo.
- 404: la solicitud no existe.

Aprobar y rechazar: ver US-47 (identidad) y US-48 (propiedades).

## US-47 Aprobar o rechazar la identidad (administrador)

Antes de probarlo en real tiene que estar aplicada la migración `20261212000000_us47_resolver_verificacion.sql`.

Dos botones en el detalle de una solicitud **pendiente** (en las resueltas no se muestran: una decisión no se
cambia). Los dos piden confirmación antes de enviar.

- **Aprobar:** `POST /admin/verificaciones/:id/aprobar`, sin cuerpo.
- **Rechazar:** `POST /admin/verificaciones/:id/rechazar` con `{ "motivo": "..." }`. El motivo es obligatorio,
  de hasta 500 caracteres (mostrar el contador), y lo ve el usuario en su perfil: conviene que explique qué
  corregir.

Los dos responden 200 con `message` y el detalle actualizado en `data` (mismo formato que
`GET /admin/verificaciones/:id`, ahora con `resolucion`). Después, actualizar el contador de pendientes.

| Status | `codigo` | Qué hacer |
| --- | --- | --- |
| 400 | – | Falta el motivo o es muy largo: mostrar el texto de `error` |
| 404 | – | La solicitud ya no existe: volver a la lista |
| 409 | `VERIFICACION_YA_RESUELTA` | Otro administrador se adelantó: avisarlo y volver a pedir el detalle para mostrar su decisión |

Del lado del usuario no hace falta nada nuevo: al aprobar puede publicar y solicitar sin volver a iniciar
sesión. `GET /usuarios/me` ya trae la identidad acreditada o el motivo del rechazo (US-20), y con un rechazo
puede volver a cargar las fotos (US-45). El aviso al usuario llega con US-22.

## US-48 Aprobar o rechazar el alta de una propiedad (administrador)

Antes de probarlo en real tienen que estar aplicadas las migraciones `20261222000000_us48_resolver_propiedad.sql`
y `20261222000001_us48_baja_rechaza_verificacion.sql`.

Mismos endpoints, botones y confirmación que US-47: `POST /admin/verificaciones/:id/aprobar` y
`POST /admin/verificaciones/:id/rechazar` con `{ "motivo": "..." }`. Lo nuevo es qué pasa con la propiedad y
dos códigos de error.

### Qué mostrar en el detalle

- **Qué pasa al aprobar.** `propiedad.estado_al_aprobar` dice el estado que eligió el locador en el alta:
  con `publicado`, la confirmación tiene que avisar que la propiedad se va a publicar sola ("Se va a
  publicar y aparecer en la búsqueda"); con `pausado`, que queda pausada hasta que el locador la publique.
- **La identidad del locador.** `solicitante.estado_identidad`: si no es `aprobada`, mostrar el aviso
  "El locador todavía no tiene la identidad acreditada" y deshabilitar **Aprobar** (Rechazar sigue
  habilitado). Con `pendiente`, conviene un enlace a la solicitud de identidad del mismo usuario (filtrar la
  lista por tipo identidad).
- `propiedad.estado_validacion` acompaña al `estado` de la solicitud (pendiente, aprobada o rechazada).
- **Propiedad dada de baja.** Si el locador da de baja una propiedad en revisión, la solicitud se rechaza
  sola: queda `rechazada`, con `resolucion.revisor` en `null` y `resolucion.motivo_rechazo` "La propiedad
  fue dada de baja.". En el detalle y en la lista de rechazadas, mostrar "Rechazada automáticamente" en
  lugar del nombre del administrador.

### Respuestas

Los dos responden 200 con el detalle actualizado. El `message` cambia según el caso:

- Aprobada y publicada: "La propiedad quedó aprobada y publicada."
- Aprobada y pausada: "La propiedad quedó aprobada. Queda pausada, como la cargó el locador."
- Rechazada: "La solicitud quedó rechazada."

| Status | `codigo` | Qué hacer |
| --- | --- | --- |
| 400 | – | Falta el motivo o es muy largo: mostrar el texto de `error` |
| 404 | – | La solicitud ya no existe: volver a la lista |
| 409 | `VERIFICACION_YA_RESUELTA` | Igual que en US-47. También si el locador dio de baja la propiedad mientras se revisaba: al volver a pedir el detalle se ve el rechazo automático |
| 409 | `IDENTIDAD_LOCADOR_NO_ACREDITADA` | Solo al aprobar. El locador perdió la identidad acreditada después de cargar la propiedad: mostrar el texto de `error` y volver a pedir el detalle |

### Del lado del locador

"Mis propiedades" muestra el estado y el motivo del rechazo desde US-02 (ver esa sección). Una aprobada como
publicada aparece en la búsqueda sin hacer nada más. El aviso al locador llega con US-22.

### Tipos compartidos

En el detalle del administrador (`@rentar/shared-types`, no se tocó desde el back):

- `solicitante.estado_identidad: 'sin_acreditar' | 'pendiente' | 'aprobada' | 'rechazada'`.
- `propiedad.estado_validacion: 'pendiente' | 'aprobada' | 'rechazada'` y
  `propiedad.estado_al_aprobar: 'publicado' | 'pausado' | null`.

## US-35 Enviar solicitud de alquiler

Para solicitar un alquiler hace falta la identidad acreditada. Sin ella, el back rechaza con **403** y
`codigo: IDENTIDAD_NO_VERIFICADA` tanto `GET /solicitudes/preparar` como `POST /solicitudes`. No hace falta
ninguna migración.

### Antes de abrir el formulario

El criterio pide avisar **antes** de mostrar el formulario. Hay dos formas, y conviene usar las dos:

1. **Con el perfil:** si `identidad.estado` de `GET /usuarios/me` (US-20) no es `aprobada`, en lugar del
   botón "Solicitar alquiler" (o al tocarlo) mostrar el aviso según el estado, con un enlace a Mi perfil.
2. **Con `preparar`:** el formulario ya llama a `GET /solicitudes/preparar` para cargarse. Si responde 403
   con `codigo: IDENTIDAD_NO_VERIFICADA`, no mostrar el formulario: mostrar el texto de `error` y el enlace
   a Mi perfil. Cubre el caso de un perfil desactualizado (por ejemplo, el administrador la rechazó
   mientras tanto).

| `identidad.estado` | Texto que manda el back en `error` |
| --- | --- |
| `sin_acreditar` | "Para solicitar un alquiler tenés que acreditar tu identidad. Cargá las fotos de tu DNI en Mi perfil." |
| `pendiente` | "Tu identidad está en revisión. Vas a poder solicitar un alquiler cuando un administrador la apruebe." |
| `rechazada` | "Tu identidad fue rechazada. Para solicitar un alquiler, revisá el motivo en Mi perfil y volvé a cargar las fotos de tu DNI." |

Se puede mostrar el texto del back tal cual. Si el front arma el suyo con el estado del perfil, que diga lo
mismo. En el caso `pendiente` el enlace a Mi perfil es opcional: no hay nada que hacer hasta que resuelva
el administrador.

### Errores

| Status | `codigo` | Qué hacer |
| --- | --- | --- |
| 403 | `IDENTIDAD_NO_VERIFICADA` | Aviso con el motivo y enlace a Mi perfil (no es "propiedad propia") |
| 403 | – | Sigue siendo "es tu propiedad", como hasta ahora |

Hoy `solicitud.adapter.ts` (`errorDeEnviarSolicitud` y el de `preparar`) convierte todo 403 en "es tu
propiedad" (`SOLICITUD_PROPIA_MESSAGE`): tiene que mirar `codigo` primero.
La propiedad inexistente (404), la propia (403 sin `codigo`) y la que no recibe solicitudes (409) se
controlan antes que la identidad, así que esos mensajes no cambian.

Al aprobar el administrador la identidad (US-47), el usuario puede solicitar enseguida, sin volver a iniciar
sesión: alcanza con volver a pedir `/usuarios/me` o abrir el formulario de nuevo.

## US-01 Registrar mis propiedades

Antes de probarlo en real tiene que estar aplicada la migración `20261213000001_us01_propiedad_en_revision.sql`.

Para registrar una propiedad hacen falta la identidad acreditada y la documentación de titularidad. La
propiedad no se publica enseguida: queda **en revisión** hasta que un administrador la apruebe (US-48).

### Antes de abrir el formulario

Igual que en US-35: si `identidad.estado` de `GET /usuarios/me` no es `aprobada`, en lugar del formulario
mostrar el motivo con un enlace a Mi perfil. El botón "Publicar propiedad" del encabezado puede seguir
visible para todos; lo que se bloquea es el formulario.

| `identidad.estado` | Texto que manda el back en `error` (403 `IDENTIDAD_NO_VERIFICADA`) |
| --- | --- |
| `sin_acreditar` | "Para publicar una propiedad tenés que acreditar tu identidad. Cargá las fotos de tu DNI en Mi perfil." |
| `pendiente` | "Tu identidad está en revisión. Vas a poder publicar una propiedad cuando un administrador la apruebe." |
| `rechazada` | "Tu identidad fue rechazada. Para publicar una propiedad, revisá el motivo en Mi perfil y volvé a cargar las fotos de tu DNI." |

El back también controla la identidad al pedir la URL de subida y al registrar, así que un 403 con ese
`codigo` puede llegar en cualquiera de los dos pasos (por ejemplo, si la identidad cambió mientras se
completaba el formulario).

### Campo nuevo: documentación de titularidad

- Un solo campo de archivos, sin preguntar qué tipo de documento es (lo evalúa el administrador).
- De 1 a 5 archivos, PDF, JPG o PNG, de hasta 5 MB cada uno. Validarlo antes de subir.
- Aclarar que la documentación es privada: solo la ve el administrador, no aparece en la publicación.

### Cómo se envían los archivos

Igual que las fotos del DNI (US-45) y los PDF de garantías: los archivos van directo a Storage, no pasan
por la API.

1. Por cada archivo, `POST /verificaciones/titularidad/url-subida` con `{ "formato": "pdf" }` (o `jpg`,
   `png`). Responde `{ path, token, url_firmada, tamano_maximo_bytes }`.
2. Subirlo con `getSupabaseBrowserClient().storage.from('documentos-verificacion').uploadToSignedUrl(path,
   token, archivo, { contentType })` (`application/pdf`, `image/jpeg` o `image/png`). La URL vence a las 2 horas.
3. `POST /inmuebles` con el cuerpo de siempre más
   `documentos_titularidad: [{ "path": "<path del paso 1>", "nombre": archivo.name }, ...]`.

Conviene subir los archivos al enviar el formulario, no al elegirlos. Si el alta falla por otro dato, se
pueden reenviar las mismas rutas sin volver a subir, salvo la del documento que el back marcó como
inválido (ese archivo se borra).

### Después del alta

`POST /inmuebles` responde **201** con un `message` nuevo ("Registramos tu propiedad. Un administrador va a
revisar la documentación antes de publicarla.") y en `data` la propiedad con:

- `estado_validacion: "pendiente"` (en revisión),
- `estado_alquiler: "pausado"`, aunque se haya elegido "publicado",
- `estado_al_aprobar`: el estado elegido, que se aplica cuando el administrador la aprueba.

La pantalla de éxito tiene que decir que la propiedad quedó en revisión, no que se publicó. El rol locador se
asigna igual (sigue valiendo `refrescarUsuario('locador')` después del 201).

`GET /mis-alquileres` informa el estado de validación desde US-02 (ver esa sección).

### Publicar o pausar

`PATCH /inmuebles/:id/publicacion` responde **409** con `codigo` si la propiedad no está aprobada, tanto para
publicar como para pausar:

| `codigo` | Texto del back |
| --- | --- |
| `PROPIEDAD_EN_REVISION` | "La propiedad está en revisión. Vas a poder publicarla cuando un administrador la apruebe." |
| `PROPIEDAD_RECHAZADA` | "La propiedad fue rechazada. Corregila y reenviala a revisión para poder publicarla." |

Hoy `propiedad.adapter.ts#errorDeCambiarPublicacion` distingue los 409 por el texto ("alquilada"): tiene
que mirar `codigo` primero. Con US-02 la lista va a saber el estado y no va a ofrecer el botón.

### Errores del alta

| Status | `codigo` | Qué hacer |
| --- | --- | --- |
| 403 | `IDENTIDAD_NO_VERIFICADA` | Aviso con el motivo y enlace a Mi perfil. Hoy `propiedades.service.ts` muestra `PUBLICAR_SIN_ROL_MESSAGE` para cualquier 403: hay que mirar `codigo` |
| 400 | – | Falta la titularidad, hay más de 5, uno se repite, no se encuentra o no es PDF/JPG/PNG: mostrar el texto de `error` (nombra el documento por su posición: "el documento de titularidad 2") |
| 413 | – | Un documento supera los 5 MB |

### Tipos compartidos

El back suma campos que `@rentar/shared-types` todavía no tiene (no se tocó desde el back):

- `CreateInmuebleCompletoPayload`: `documentos_titularidad: { path: string; nombre: string }[]`.
- `Inmueble`: `estado_validacion: 'pendiente' | 'aprobada' | 'rechazada'` y
  `estado_al_aprobar: 'publicado' | 'pausado' | null`.

`GET /inmuebles` (todas las propiedades, sin token) se eliminó. El front no la usaba.

## US-03 Modificar mis propiedades

Antes de probarlo en real tiene que estar aplicada la migración `20261222000003_us03_modificar_con_revision.sql`.

`PUT /inmuebles/:id` es el mismo, con un campo opcional nuevo: `documentos_titularidad`, con los mismos
`{ path, nombre }` del alta (se suben igual, con `POST /verificaciones/titularidad/url-subida`).

### Según el estado de la propiedad

- **En revisión:** no se puede modificar. El back responde **409 `PROPIEDAD_EN_REVISION`**. Con US-02 la
  lista va a saber el estado y no va a ofrecer **Modificar**.
- **Rechazada:** mostrar el motivo del rechazo arriba del formulario y el botón **Guardar y reenviar a
  revisión**. Guardar siempre la reenvía. El campo de titularidad es opcional: si el locador no adjunta
  nada, se mantienen los documentos anteriores; si adjunta, los reemplazan.
- **Aprobada:** se edita como hoy. Si el locador cambia algún dato de la dirección (provincia, ciudad,
  barrio, dirección, número o piso):
  - mostrar el campo de titularidad, obligatorio (1 a 5 archivos, PDF, JPG o PNG, hasta 5 MB);
  - antes de guardar, pedir confirmación con un aviso como "Cambiaste la dirección: la propiedad va a dejar
    de estar publicada hasta que un administrador revise la documentación";
  - el back compara sin espacios alrededor ni mayúsculas, así que conviene que el front use el mismo
    criterio para decidir si muestra el campo.
  Cambiar cualquier otro dato no la manda a revisión. Mandar `documentos_titularidad` en ese caso es un 400.

### Respuesta

200 con `message` y la propiedad en `data` (con `estado_validacion` y `estado_al_aprobar`):

- Sin revisión: "Inmueble actualizado exitosamente." (como hoy).
- Reenvío: "Reenviamos la propiedad a revisión. Un administrador va a revisar la documentación antes de
  publicarla."
- Cambio de dirección: "Guardamos los cambios. Como cambiaste la dirección, la propiedad queda en revisión
  y no se publica hasta que un administrador apruebe la documentación."

Si `data.estado_validacion` es `pendiente`, la pantalla de éxito tiene que decir que quedó en revisión.

### Errores

| Status | `codigo` | Qué hacer |
| --- | --- | --- |
| 409 | `PROPIEDAD_EN_REVISION` | Mostrar el texto de `error` y volver a la lista |
| 403 | `IDENTIDAD_NO_VERIFICADA` | El reenvío o el cambio de dirección necesitan la identidad acreditada: aviso con enlace a Mi perfil |
| 400 | `TITULARIDAD_REQUERIDA` | Cambió la dirección sin documentos: marcar el campo de titularidad |
| 400 | – | Documento que falta, no es PDF/JPG/PNG o se repite, o documentos sin cambiar la dirección: mostrar el texto de `error` |
| 413 | – | Un documento supera los 5 MB |

Hoy `propiedad.adapter.ts#errorDeActualizarPropiedad` convierte cualquier 409 en "alquilada" y cualquier 403
en "No encontramos esta propiedad": tiene que mirar `codigo` primero (`PROPIEDAD_EN_REVISION`,
`IDENTIDAD_NO_VERIFICADA`).

### Tipos del front

`UpdateInmueblePayload` (`apps/web/src/services/shared/backend-dtos.ts`) suma
`documentos_titularidad?: { path: string; nombre: string }[]`.

## US-04 Eliminar mis propiedades

Antes de probarlo en real tiene que estar aplicada la migración `20261222000002_us04_no_eliminar_en_revision.sql`.

Una propiedad **en revisión** no se puede eliminar; una **rechazada** o aprobada, sí.

- `DELETE /inmuebles/:id` responde **409** con `codigo: PROPIEDAD_EN_REVISION` y el texto "La propiedad está
  en revisión. Vas a poder eliminarla cuando un administrador la apruebe o la rechace.".
- Hoy `propiedad.adapter.ts#errorDeEliminarPropiedad` distingue los 409 por el texto, y este caso cae en el
  último: mostraría "No podés eliminar una propiedad con contrato vigente". Tiene que mirar `codigo` primero
  y mostrar el texto del back.
- Con US-02, "Mis propiedades" sabe qué propiedades están en revisión (`estado_publicacion: 'en_revision'`):
  ahí no hay que ofrecer **Eliminar** (ni publicar ni modificar).

## US-02 Consultar mis propiedades

Antes de probarlo en real tiene que estar aplicada la migración `20261222000004_us02_mis_propiedades_validacion.sql`.

### Campos nuevos en `GET /mis-alquileres`

Cada propiedad suma:

| Campo | Valores | Para qué |
| --- | --- | --- |
| `estado_publicacion` | `en_revision`, `rechazada`, `publicado`, `pausado`, `alquilado`, `publicado/alquilado` | **El estado a mostrar.** Reemplaza a `estado_alquiler` en la columna de estado, las pestañas y el filtro |
| `estado_validacion` | `pendiente`, `aprobada`, `rechazada` | La revisión del administrador (US-48) |
| `estado_al_aprobar` | `publicado`, `pausado` o `null` | En una en revisión o rechazada: si se va a publicar sola al aprobarla |
| `rechazo` | `{ motivo, fecha }` o `null` | Solo en las rechazadas: el motivo que escribió el administrador y cuándo |

Una propiedad en revisión o rechazada sigue con `estado_alquiler: 'pausado'`. Por eso hoy
`propiedad.adapter.ts#misAlquileresItemToPropiedadLocador` (que arma el estado con `statusDeInmueble(estado_alquiler, …)`)
la muestra como pausada: tiene que usar `estado_publicacion`. El `PropertyStatus` de la vista suma dos
estados, "En revisión" y "Rechazada", con un color distinto del de "Pausada".

### Qué ofrecer según el estado

| `estado_publicacion` | Mostrar | Acciones |
| --- | --- | --- |
| `en_revision` | "En revisión" (si `estado_al_aprobar` es `publicado`: "se publica cuando la aprueben") | Ninguna de publicar, pausar, modificar ni eliminar (el back responde 409 `PROPIEDAD_EN_REVISION`) |
| `rechazada` | "Rechazada" y el motivo de `rechazo.motivo` | **Modificar y reenviar** (US-03: guardar la reenvía) y **Eliminar** (US-04). No publicar |
| `pausado` | "Pausada" | Las de siempre |
| `publicado`, `alquilado`, `publicado/alquilado` | Como hoy | Las de siempre |

### Filtro por estado

Los filtros se aplican en el cliente (`lib/mis-propiedades/`): la pestaña o el filtro "Pausada" tiene que
mirar `estado_publicacion === 'pausado'`, así no incluye las que están en revisión ni las rechazadas. Si se
suman pestañas "En revisión" y "Rechazadas", también salen de `estado_publicacion`.

El back acepta además `?estado=` con esos mismos seis valores (con `pausado` tampoco trae las sin aprobar);
otro valor responde 400.

### Editar una rechazada

La pantalla de edición (`/panel/propiedades/:id/editar`) también lee `GET /mis-alquileres`: con
`rechazo.motivo` puede mostrar el motivo arriba del formulario (ver US-03).

### Tipos compartidos

`MisAlquileresItem` (`@rentar/shared-types`) suma `estado_publicacion`, `estado_validacion`,
`estado_al_aprobar` y `rechazo: { motivo: string | null; fecha: string | null } | null`.
