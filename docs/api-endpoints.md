# Endpoints que usa el frontend — Sprints 1 a 3

Lista de las rutas de `apps/api` (y de Supabase) que llama `apps/web`, sacada de los bloques
`@backend` de `apps/web/src/services/*.service.ts` y verificada contra la API de `develop` el
25-26/09/2026. Sirve para completar el Swagger (`http://localhost:3000/api/v1/docs`).

- **Base:** `NEXT_PUBLIC_API_URL`, por defecto `http://localhost:3000/api/v1`.
- **Sobre de respuesta:** siempre `{ success, message?, data?, error? }` (`ApiResponse<T>`). El front
  lee `data`; si `success` es `false` o el status no es 2xx, muestra `error` (tiene que estar en
  español y decir qué hacer).
- **Auth:** `Authorization: Bearer <access_token de Supabase>`, que arma
  `services/shared/apiClient.ts` con la sesión vigente. **`x-user-id` ya no existe.** Detalle en
  [`HANDOFF-BACKEND.md`](HANDOFF-BACKEND.md#2-autenticación-con-supabase).
- **Estado:** **conectado** = el front lo usa y la pantalla funciona completa; **parcial** = lo usa
  pero faltan datos; **pendiente** = no existe (propuesto) o el front todavía no lo puede usar.

## Estado real de los endpoints (Sprint 4, 05/11/2026)

Revisado contra el código de `develop` (952550d) y contra la base con consultas de solo lectura. Nada
de esto se probó llamando a la API. **Listo:** cumple la US en el back, aunque el front necesite
adaptador. **Parcial:** existe pero le faltan campos o reglas. **No existe:** propuesto. Que el front
ya use cada ruta se ve en las secciones de abajo: la pestaña, el detalle, el alta, cobros y Mis pagos están
conectados; enviar a firmar y la firma siguen propuestos. Las brechas están en
[#27](https://github.com/Thiago-DA/SEM-Alq/issues/27).

| Endpoint | Rol | Estado | Notas |
|---|---|---|---|
| `POST /contratos` | locador | **Conectado** (Tanda 2) | Body `{ id_solicitud }`; se usa solo `id` |
| `GET /contratos/:id` | locador | **Conectado** (Tanda 2) | Nombres distintos (tabla de abajo) |
| `GET /contratos/:id/detalle` | locador | **Conectado** (Tanda 1); parcial | 409 `CONTRATO_BORRADOR`: redirige al alta. `firmas` cuenta garantes: el adaptador los saca |
| `PATCH /contratos/:id` | locador | **Conectado** (Tanda 2) | El front manda **solo lo que cambió** (`cambiosDeBorrador`): una fecha vencida reenviada da 400. Desde BUG-17 (09/12) incluye `medios_pago`, `interes_por_dia` y `dias_gracia` |
| `POST /contratos/:id/pdf/url-subida`, `PUT /contratos/:id/pdf` | locador | **Conectado** (Tanda 2) | Subida directa al bucket con `uploadToSignedUrl`; 5 MB |
| `POST /contratos/:id/reabrir` | locador | **Conectado** (Tanda 2), sin probar en real | Conserva el código y resetea las firmas. Hace falta enviar a firmar para probarlo sin gastar el contrato 2 |
| `DELETE /contratos/:id` | locador | **Conectado** (Tanda 1, desde la pestaña); parcial | Borra el contrato. La solicitud vuelve a pendiente: decisión del PO (HANDOFF §7, S4-11). 200 sin `data` |
| `GET /inmuebles/:id/contratos` | locador | **Conectado** (Tanda 1); parcial | Sin DNI ni contacto. `firmas` cuenta garantes: el adaptador los saca |
| `POST /contratos/:id/enviar`, `/firmar`, `/rechazar`, `POST /contratos/:id/garantes/:idGarante/enlace-firma` | locador (enviar y enlace); locador o locatario (firmar y rechazar) | **Implementado** con DocuSign (US-07, ver "Firma de contratos"); probado de punta a punta en Vercel el 10/11. **Front conectado:** enviar, firmar y rechazar (11/11) y el garante (enlace y `/firma-garante/[token]`, 12/11, solo probado en mock) | `/reenviar` se **eliminó** de US-07 |
| `GET /cobros-locador` | locador | **Conectado** (Tanda 4), sin datos para probar; parcial | Incluye períodos futuros, que el `POST` rechaza: el front los filtra. Sin tasa ni gracia |
| `POST /cobros-locador` | locador | **Conectado** (Tanda 4), sin probar en real; parcial | Multipart. Registra el total (no hay pago parcial, decisión del PO del 05/11). Un tipo de archivo inválido da 500: el adaptador lo traduce |
| `GET /cobros-locador/historial` | locador | **Conectado** (Tanda 4), solo con 0 períodos; parcial | `cantidades` depende del filtro de estado y `resumen` no trae pendiente: el front pide todo sin filtros y lo calcula |
| `GET /cobros-locatario` | sesión (`tipo_firmante = 2`) | **Conectado** (Tanda 5), solo sin datos; parcial | Un solo `proximo_periodo`; `anio` también lo filtra: el front pide sin `anio` y filtra (`lib/cobros/misPagos.ts`). Issue #27, punto 17. Desde el back 7e25426 (rama `cobros_pendientes`) también manda `periodos_no_pagados` (sin paginar): el front los suma como filas del historial con su estado real, y `proximo_periodo` queda para el bloque de arriba. Si no viene, se toma vacío |
| `GET /cobros/:id` (**id de período**) | sesión | **Conectado** (Tanda 4); **responde desde 6ea2756** | Probado en real el 08/12: `GET /cobros/1` da 200 (antes, 500 siempre por el filtro `.or()`, S4-5). `periodo_cobro_evento` existe en la base (S4-6 aplicada). El respaldo con los listados (`cobros.service#getPeriodo`) sigue en el código y ya se puede sacar (COB-18) |
| `GET /cobros/:id/comprobante` y `/comprobante/pdf` (**id de cobro**) | sesión | **Conectado** (Tanda 4); sin volver a probar | El `.or()` se sacó en 6ea2756, así que ya no deberían dar 500; no se probó en real el 08/12 (no había un cobro registrado a mano). El front saca el id del cobro del detalle del período |
| `GET /cobros/:id/comprobante[/pdf]` (**id de cobro**) | sesión | Parcial | Sin el `.or()` desde 6ea2756. Sin segundo control de dueño y con errores en el total en letras (sin volver a probar el 08/12) |
| Anular cobro | — | **No existe** (decisión del PO: no hay cobros anulados) | — |
| `GET /tareas/aplicar-ajustes-indices` (US-11, cron de Vercel) | `Bearer CRON_SECRET` (no es para el front) | **Existe** desde 2a08a3d (07/12) | Aplica los ajustes ICL/IPC con Argly todos los días a las 06:00 (Argentina): escribe `ajuste_contrato` y el monto de los períodos pendientes y vencidos. El front muestra los montos en el calendario de ajustes y en Mi alquiler (COB-01) |
| `GET /tareas/limpiar-documentos-verificacion` (US-45, US-01 y US-03, tarea programada de Vercel) | `Bearer CRON_SECRET` (no es para el front) | **Existe** desde el 24/12 (rama `feature/pendientes_verificaciones`, migración `20261224000000`) | Todos los días a las 04:00 (Argentina) borra del bucket privado `documentos-verificacion` los DNI y documentos de titularidad con más de un día que no figuran en `verificacion_documento` (subidos con la URL firmada y nunca enviados, reemplazados que no se pudieron borrar, o de usuarios borrados). Hasta 1000 por corrida. Responde `{ encontrados, borrados, pendientes, hay_mas }`; 401 sin el token, 502 si falla Supabase |
| `GET /alquileres-locatario[/:idContrato]` | sesión | Parcial | Garantes llegan `[]`, `puede_firmar` siempre `false`. Desde 2a08a3d `monto_actual` es el del último ajuste aplicado y viene `fecha_ultimo_ajuste`; **no trae `calendario_ajustes`** (pedido para backend, COB-01) |
| `GET /mis-alquileres` | locador | **Conectado**; parcial | Puede devolver el id de la oferta. Tarda más de 30 segundos (S4-21) |
| `GET` y `PATCH /usuarios/me` | sesión | Conectado | El GET y el PATCH traen `bloqueo_identidad` y los 409 llevan `codigo` (06/11). El legajo salió de US-20 y US-21 |

## US-29 — Reporte de uso administrativo (backend)

**Front conectado el 08/12 (USR-03 y USR-04)**, sin probar contra el back real. El 500 que daba siempre
`GET /admin/reportes/uso` (exigía 8 meses y el RPC devuelve 7) está arreglado en `develop` desde ec2c06f
(08/12). El front se probó con datos simulados con la forma del DTO; falta probarlo con la cuenta admin real. Pantalla: `/panel/admin/reportes` ("Uso de la plataforma"), solo
para el rol `admin` (`administrador` en el back); `/panel` lleva ahí al administrador.

| Método y ruta | Auth | Front | Respuesta | Notas |
|---|---|---|---|---|
| `GET /admin/reportes/uso` | Bearer + rol `administrador` | `admin.service#obtenerReporteUso` (adaptador `reporte-uso.adapter.ts`) | Totales, actividad de seis meses, beneficios y embudo, todo agregado | Nunca devuelve PII ni importes. La cobertura histórica indica fuentes con instrumentación reciente: el front lo avisa con los nombres de las fuentes. 403 → "Esta sección es solo para administradores"; 5xx → texto propio. 500 arreglado en ec2c06f (08/12); falta probar en real. |
| `GET /admin/reportes/uso/csv` | Bearer + rol `administrador` | `admin.service#exportarReporteUsoCsv` | CSV UTF-8 con BOM, `;`, una primera línea `sep=;` (029a001) y mismas secciones que el DTO | Comparte el serializador genérico con US-28. En mock, el front arma el mismo formato (`lib/reportes/csvDocumento.ts`). |
| `POST /eventos/uso/busqueda` | Público, payload limitado | `eventos.service#registrarBusqueda`, desde `/buscar` | `202` aceptado/deduplicado | Recibe UUID aleatorios; persiste HMAC, sin consulta, IP ni user-agent. Deduplica por visitante durante 30 minutos. El front manda una por cada combinación de filtros que respondió (no por página ni por orden), sin token, con un `visitor_id` guardado en `localStorage` (`rentar:visitante`). En mock no se manda. |

La generación PDF no forma parte del backend de US-29: el front usa la impresión del navegador ("Exportar a
PDF"), como el reporte de cobros. El bootstrap `npm run seed:admin:local --workspace=@rentar/api` crea/vincula `admin@rentar.com` solo contra Supabase local, con `ALLOW_LOCAL_ADMIN_SEED=true`; permite `LOCAL_ADMIN_PASSWORD` y usa `Admin123` como contraseña local inicial si no se define. No ejecutar contra proyectos alojados.

**Nombres (front → back):**

| Propuesta del front | API |
|---|---|
| `fecha_inicio`, `fecha_fin` | `fecha_inicio_contrato`, `fecha_fin_contrato` |
| `monto_inicial` | `monto_alquiler` en `/:id`; `monto_inicial` en `/detalle` |
| `paymentTermDays` (antes `dia_vencimiento`) | `dias_para_vencimiento`: plazo en días, de 1 a 28 |
| `periodicidad` | `frecuencia_ajuste` |
| `ultimo_paso` | `paso` en el `PATCH` |
| `indice` | Id `indice_aumento` en `/:id`; `{ id, descripcion }` en `/detalle`; sigla en el listado |
| `GaranteDto { nombre_apellido, numero_documento, email }` | `{ id, nombre, apellido, dni, email }` |
| `garantias_ofrecidas: GarantiaDto[]` | `string[]` con nombres |
| `fecha_firma_completa`, `firmas_registradas`, `firmantes` | `firmas.firmado_por_todos_el`, `firmas.registradas`, `firmas.firmantes` |
| `monto_actual` en la raíz | `condiciones.monto_actual` |

## US-46 y US-47 — Solicitudes de verificación (administrador)

Implementado en el back (12/12: US-46 en `develop`, US-47 en `feature/aprobar_rechazar_identidad`, con la
migración `20261212000000_us47_resolver_verificacion.sql`); falta el front. Todas
piden Bearer + rol `administrador` (403 para el resto). Paso a paso para el front en
[`indicaciones_front_verificacion.md`](indicaciones_front_verificacion.md).

| Método y ruta | Query | Respuesta (`data`) | Notas |
|---|---|---|---|
| `GET /admin/verificaciones` | `tipo` (`identidad`, `propiedad`; sin tipo, las dos), `estado` (`pendiente` por defecto, `aprobada`, `rechazada`), `page` | `{ items, total, page, limit: 20, pendientes: { total, identidad, propiedad } }` | Pendientes de la más antigua a la más reciente; resueltas, al revés. Sin DNI ni documentos. Cada fila trae `revisor` (o `null`), `rechazo_automatico` (rechazada sin revisor, por la baja de la propiedad) y `motivo_rechazo` (solo en las rechazadas) desde el 24/12. 400 si un filtro no es válido |
| `GET /admin/verificaciones/pendientes` | — | `{ total, identidad, propiedad }` | Para el contador del menú |
| `GET /admin/verificaciones/:id` | — | Solicitante (con DNI, fecha de nacimiento y `estado_identidad`), propiedad (si corresponde, con fotos, `estado_validacion` y `estado_al_aprobar`), documentos con enlace de 5 minutos, `rechazo_anterior` y `resolucion` | 404 si no existe. `estado_identidad`, `estado_validacion` y `estado_al_aprobar` se suman con US-48 (22/12) |
| `POST /admin/verificaciones/:id/aprobar` | — | El detalle actualizado | US-47 y US-48 (22/12, rama `feature/aprobar_propiedad`, migraciones `20261222000000` y `20261222000001`). Una propiedad aprobada toma el estado elegido en el alta (publicada o pausada). 409 `VERIFICACION_YA_RESUELTA` si ya está resuelta (otro administrador se adelantó, o el locador dio de baja la propiedad: la solicitud se rechaza sola, sin revisor y con el motivo "La propiedad fue dada de baja."); 409 `IDENTIDAD_LOCADOR_NO_ACREDITADA` si el locador no tiene la identidad acreditada |
| `POST /admin/verificaciones/:id/rechazar` | Body `{ motivo }` (hasta 500) | El detalle actualizado | US-47 y US-48. 400 sin motivo o con más de 500 caracteres; 409 `VERIFICACION_YA_RESUELTA`. Una propiedad se puede rechazar aunque el locador no tenga la identidad acreditada |

## Autenticación y usuarios

| Método y ruta | Auth | Estado | US | Service | Body | Respuesta (`data`) |
|---|---|---|---|---|---|---|
| Supabase Auth `signInWithPassword` | — (SDK, clave publicable) | conectado | US-39 | `auth.service#login` | `{ email, password }` | Sesión en cookies `sb-*` (la maneja `@supabase/ssr`) |
| Supabase Auth `signOut` | sesión | conectado | US-39 | `auth.service#logout` | — | — |
| `GET /usuarios/me` | Bearer | conectado | US-39 | `usuarios.service#getUsuarioActual` (y `useAuth().refrescarUsuario` después de publicar) | — | `{ id, nombre, apellido, email, numero_documento, telefono, fecha_nacimiento, bloqueo_identidad, identidad, roles: string[] }` (`identidad`: US-20, mismos datos que `GET /verificaciones/identidad`, `null` para el administrador; probado en real, falta en el front) (la sesión, `usuarioMeToSesion`, usa solo `id, nombre, apellido, email, roles`; el perfil usa todo, ver "Perfil"). Propuesto: una cuenta locadora devuelve `["locador", "locatario"]` |
| `POST /registrar-usuario` | **sin token** | conectado | US-19 | `auth.service#registrarUsuario` | `{ nombre, apellido, email, contraseña, confirmar_contraseña, telefono, numero_documento, fecha_nacimiento, acepta_terminos }` (sin `rol`) | `Usuario` (`id, nombre, apellido, email, numero_documento, telefono, fecha_nacimiento`) → `registroResponseToSesion` |
| `GET /verificaciones/identidad` | Bearer (locador o locatario) | **implementado** en el back; falta el front | US-45 | — | — | `{ estado: sin_acreditar \| pendiente \| aprobada \| rechazada, motivo_rechazo, fecha_envio, fecha_resolucion }` |
| `POST /verificaciones/identidad/url-subida` | Bearer (locador o locatario) | **implementado** en el back; falta el front | US-45 | — | `{ formato: jpg \| png }` | `{ path, token, url_firmada, tamano_maximo_bytes }` |
| `POST /verificaciones/titularidad/url-subida` | Bearer (locador o locatario) con la identidad acreditada | **implementado** en el back (13/12, US-01); falta el front | US-01 | — | `{ formato: pdf \| jpg \| png }` | `{ path, token, url_firmada, tamano_maximo_bytes }`. Una por archivo; el `path` va en `documentos_titularidad` de `POST /inmuebles`. 403 `IDENTIDAD_NO_VERIFICADA` sin la identidad acreditada |
| `POST /verificaciones/identidad` | Bearer (locador o locatario) | **implementado** en el back; falta el front | US-45 | — | `{ frente: { path, nombre }, dorso: { path, nombre } }` | Igual que el `GET`. 201 el primer envío, 200 después de un rechazo |
| `GET /usuarios/me/contextos` | Bearer | pendiente (propuesto) | US-39 (cambio de rol) | `panel.service#getResumenRoles` | — | `ResumenContextoRol[]` (hoy se arma en el front) |

Notas:

- **Login:** no hay `POST /auth/login` ni `/auth/logout` en `apps/api` (decisión de backend). Las
  credenciales inválidas de Supabase (400 `invalid_credentials`) se muestran con el mensaje genérico
  de US-39.
- **Registro:** no lleva rol. Toda cuenta nueva es locataria (regla del equipo, 27/09/2026) y pasa
  a ser también locadora al publicar su primera propiedad. El PR #2 (`rol` en el body) se cerró sin
  mergear. Errores: 400 con el mensaje de la validación; **409** si el mail ya existe
  (Supabase Auth) o si el DNI ya existe (índice único `uq_usuario_numero_documento`). El back crea
  la cuenta confirmada: el front inicia sesión solo después del 201.
- **`PATCH /usuarios/me` y la identidad (US-21):** con la identidad en revisión, cambiar nombre, apellido,
  DNI o fecha de nacimiento da 409 `IDENTIDAD_EN_REVISION`. Con la identidad acreditada, cambiarlos la pasa a `sin_acreditar` (la
  respuesta trae `identidad` actualizada). Migración `20261212000001_us21_identidad_al_modificar_datos.sql`.
- **Verificación de identidad (US-45):** las fotos van directo al bucket privado `documentos-verificacion`
  y la API nunca las devuelve al usuario. 409 con `codigo`: `IDENTIDAD_EN_REVISION`,
  `IDENTIDAD_YA_ACREDITADA` o `PERFIL_INCOMPLETO` (falta nombre, apellido, DNI o fecha de nacimiento; la
  fecha, desde la migración `20261213000000`); 413 si una foto supera los 5 MB; 403 para el
  administrador. Paso a paso en [`indicaciones_front_verificacion.md`](indicaciones_front_verificacion.md).
- **`/usuarios/me`:** 401 sin token o con token inválido. Desde `feature/consultar_usuario` el perfil
  sale de la fila de `usuario` (`usuarioService.obtenerMiPerfil`, por `authUserId`) y, si no existe,
  responde **404** "No se encontró el perfil del usuario autenticado." (lo mapea el `apiClient`).
  La contraseña nunca se devuelve. **Locador abarca a locatario:** una cuenta que publicó devuelve
  `["locatario", "locador"]` (el registro guarda locatario y el alta suma locador, desde el 29/09).
  Las cuentas locadoras viejas sin la fila de locatario devuelven solo `["locador"]`.

## Propiedades

| Método y ruta | Auth | Estado | US | Service | Body / query | Respuesta (`data`) |
|---|---|---|---|---|---|---|
| `GET /inmuebles/disponibles` | — | **conectado** (08/12, búsqueda en el servidor) | US-34 | `propiedades.service#buscarPropiedades`, `#contarPropiedades` (`limit=1`, solo `total`), `#listarPropiedadesRecientes` (`orden=recientes&limit=6`), `#listarSimilares` (por barrio) y `#listarUbicaciones` (todas las páginas, de a 10); la query la arma `propiedad.adapter.ts#consultaDeDisponibles` | `barrio` (nombres exactos, separados por coma), `provincia`, `ciudad` ("Córdoba" para la capital), `precioMin`, `precioMax`, `tipo` (ids; **con más de uno da 400 desde 52d9b93**, ver HANDOFF §7), `dormitorios` y `ambientes` (listas; 4 = "4 o más"), `superficieMin`, `superficieMax`, `tags` (ids; las que tengan todos), `indiceAjuste`, `page`, `limit` (**máximo 10**, c80e716; 07e53f9 lo bajó a 9 y el PO pidió volver a 10, pendiente del back), `orden=precio\|dormitorios\|m2\|recientes` y `direccion`. Números hasta 999.999.999 (52d9b93) | `{ items: InmuebleDisponibleResponse[], total, page, limit, totalPages }`, por id descendente sin `orden`; `orden=precio` ordena por `precio_publicado` (ae7de03); una página que no existe es **400** "La página solicitada no existe." (el front muestra la última); cada item con `tipo`, `tags` e `indice_ajuste` como `{ id, descripcion }`, `precio`, `expensas` (0 sin contrato), `foto_principal` y `fecha_disponible` → `inmuebleDisponibleToPropiedadResumen` |
| `GET /inmuebles/disponibles/:id` | — (público; el front manda Bearer si hay sesión, hoy se ignora) | **conectado** (09/10; faltan datos) | US-41 (detalle público, Jira) | `propiedades.service#getPropiedad` (antes `GET /inmuebles/:id`, renombrada el 26/09) | — | `InmuebleDetalleResponse`: como el item de arriba más `servicio` y `fotos` → `inmuebleDetalleToPropiedadDetalle`. 400 id inválido, 404 si no existe o no está disponible (el front muestra los dos como "Esta publicación ya no está disponible"). Le faltan dueño, estado, condiciones del contrato, medios de pago y si el usuario ya la solicitó (ver `HANDOFF-BACKEND.md` §7, US-41) |
| `GET /locadores/:idLocador/barrios` | Bearer + rol `locador` (solo el propio id; otro → 403) | existe, sin usar | US-02 (filtro de barrio) | — | — | `string[]` (barrios de las propiedades del locador) |
| `GET /mis-alquileres/:id` | Bearer + rol `locador` | **pendiente (propuesto)**; hoy el front usa el puente `GET /mis-alquileres` + buscar el id (09/10) | US-03 y US-04 (detalle del locador) | `propiedades.service#getMiPropiedad` | — | `MisAlquileresDetalleResponse` (`apps/web/src/services/shared/backend-dtos.ts`): los mismos campos que el cuerpo de `POST /inmuebles` (dirección **exacta**, `tags`, `fotos` con `orden` y `es_principal`, `condiciones_contrato`), más `fecha_publicacion` y `contrato_vigente: { id, locatario, fecha_fin, proximo_ajuste, monto_actual } \| null`. **404 si el inmueble no existe, está eliminado o no es del que llama** (el front muestra lo mismo en los tres casos). Va en la familia `/mis-alquileres`, que ya filtra por dueño, para no confundirla con el detalle público |
| `GET /mis-alquileres` | Bearer + rol `locador` | parcial | US-02 | `propiedades.service#listarMisPropiedades` | el back documenta `barrio, tipo, estado, reclamos`, pero no los aplica (el front filtra en el cliente) | `MisAlquileresItem[]` (todos los inmuebles del locador; desde el 29/09 también `contrato.locatario`, `contrato.fecha_proximo_ajuste` y `posee_reclamos_no_resueltos`, que el front suma en el próximo PR; desde el 10/12, `contrato.pago: { estado: al_dia\|pago_pendiente\|retrasada, periodo (AAAA-MM), fecha_vencimiento, dias_atraso } \| null`, conectado (columna "Estado del alquiler"); con `fotos`, `foto_principal`, `tags` y `contrato` con `monto_alquiler`, `expensas`, `indice_aumento` como texto y `medios_pago` como nombres) → `misAlquileresItemToPropiedadLocador`. 401 / 403. **US-02 (22/12, rama `feature/consultar_propiedades_verificacion`, migración `20261222000004`):** cada propiedad suma `estado_publicacion` (`en_revision`, `rechazada` o el `estado_alquiler`: es el estado a mostrar), `estado_validacion`, `estado_al_aprobar` y `rechazo: { motivo, fecha } \| null`. El filtro `estado` acepta `en_revision` y `rechazada`, y `pausado` ya no trae las sin aprobar; otro valor da **400** |
| `POST /inmuebles` | Bearer, cualquier rol (desde el 29/09, d88deca: además le suma el rol locador al usuario, en una transacción) | conectado (29/09: alta real de punta a punta con fotos en Storage) | US-01 | `propiedades.service#registrarPropiedad` | `CreateInmuebleCompletoPayload`: inmueble + `tags: number[]` + `fotos: { url, peso_kb, formato, es_principal }[]` (3 a 50, jpg/png, ≤ 350 KB) + `condiciones_contrato` (`monto_alquiler, expensas, indice_aumento (id), frecuencia_ajuste (texto), duracion_meses, deposito (monto), interes_por_dia, dias_gracia, medios_pago: number[]`) → `propiedadNuevaToCreateInmueble` | `Inmueble` creado (201). 400 con el mensaje de cada regla, 401. Si volviera un 403, el front muestra "Todavía no podés publicar desde esta cuenta…". **`descripcion` es `VARCHAR(500)`** y el back no valida el largo: con más de 500 caracteres la base rechaza el alta y sale 500. El front corta en 500 en el formulario y en el service (07/12, PROP-04); vale también para el `PUT`. **`estado_alquiler` solo `publicado` o `pausado`** desde af0e4d6 (08/12, bug 02; 400 con `alquilado` o `publicado/alquilado`): el alta del front ya no ofrece "Alquilada" **US-01 (13/12, rama `feature/registrar_propiedad_verificacion`, migración `20261213000001`):** exige la identidad acreditada (**403 `IDENTIDAD_NO_VERIFICADA`**, con el motivo en el mensaje) y `documentos_titularidad: { path, nombre }[]` (1 a 5, PDF/JPG/PNG ≤ 5 MB, subidos antes con `POST /verificaciones/titularidad/url-subida`; 400 si faltan o no sirven, 413 si superan 5 MB). La propiedad queda **pausada y en revisión** (`estado_validacion: pendiente`) aunque se elija `publicado`: el estado elegido va a `estado_al_aprobar` y se aplica al aprobarla (US-48). El 201 trae esos tres campos y un mensaje nuevo |
| Supabase Storage, bucket `fotos-propiedades` | sesión del usuario | conectado (29/09; desde el 30/09 también borra las fotos de un alta fallida) | US-01 | `propiedades.service#subirFotoPropiedad` | archivo en `<auth.uid>/<uuid>.<jpg\|png>`, `upsert: false` | URL pública, `peso_kb` (redondeado hacia arriba) y `formato` |
| `GET /catalogos/ubicaciones` | — | pendiente (propuesto) | US-34 | `propiedades.service#listarUbicaciones` | — | `UbicacionOpciones` (hoy se arma con los datos) |
| `DELETE /inmuebles/:id` | Bearer + rol `locador` (solo el dueño del inmueble) | **conectado** (09/10, `develop` b7ebf48) | US-04 | `propiedades.service#eliminarPropiedad` (errores: `propiedad.adapter.ts#errorDeEliminarPropiedad`: 403/404 → "No encontramos esta propiedad.", 409 → un texto por caso: alquilada → "No podés eliminar una propiedad con contrato vigente.", contrato pendiente de firma → "No podés eliminar una propiedad con un contrato pendiente de firma…", otro estado → genérico; se distinguen por el texto porque el back no manda `codigo`, PROP-08). Antes de confirmar, el modal pide `propiedades.service#prepararBajaDePropiedad` (`GET /solicitudes/recibidas?inmueble=` + `GET /inmuebles/:id/contratos`): cuenta las solicitudes que se rechazan y bloquea si hay un contrato pendiente de firma | — | Mensaje de éxito, sin `data` (200). **Baja lógica:** el inmueble queda con `activo = false` (no se borra la fila) y sus contratos pasan a `estado = 3` (finalizado) y `activo = false`, todo en la función SQL `eliminar_inmueble_logico` (una transacción). Solo se puede eliminar un inmueble `publicado` o `pausado`. Desde el 07/12 (de99bd8) **rechaza** las solicitudes pendientes y las aceptadas sin contrato vigente ni finalizado (motivo "La propiedad fue dada de baja.", con aviso en las notificaciones; no hay mail). 400 id inválido, 401, 403 (no es el dueño), 404 (no existe o ya estaba inactivo), 409 (`alquilado` o `publicado/alquilado`, contrato pendiente de firma, o un estado que no permite eliminar; sin `codigo`). **US-04 (22/12, rama `feature/aprobar_propiedad`, migración `20261222000002`):** una propiedad en revisión no se elimina: **409 `codigo: PROPIEDAD_EN_REVISION`**. Una rechazada sí (su solicitud de verificación queda rechazada como estaba). Un inmueble inactivo desaparece de `/inmuebles/disponibles`, de `/mis-alquileres`, de los barrios del locador y del detalle público |
| `PUT /inmuebles/:id` | Bearer + rol `locador` (solo el dueño del inmueble) | **conectado** (11/10, `develop` b5acfa7; probado en real con el inmueble 25) | US-03 | `propiedades.service#actualizarPropiedad(id, guardada, editada)` (cuerpo: `propiedad.adapter.ts#cambiosToUpdateInmueble`, solo lo que cambió respecto de la precarga; errores: `#errorDeActualizarPropiedad`: 403/404 → "No encontramos esta propiedad.", 409 → "No podés editar una propiedad alquilada.", 400 con el texto del back) | Campos editables, todos opcionales: `tipo, descripcion, provincia, ciudad, barrio, direccion, numero, piso, m2_totales, m2_cubiertos, ambientes, dormitorios, banos, antiguedad, precio_publicado, fecha_disponible, servicios`, más `fotos` (3 a 50, una principal como máximo) y `tags` (ids). Lo que se omite conserva su valor; `fotos` y `tags`, si se envían, **reemplazan** la lista completa (`tags: []` los borra) | 200 con el inmueble actualizado. Todo ocurre en la función SQL `actualizar_propiedad_completa` (una transacción, con la fila bloqueada). **No se puede cambiar** `estado_alquiler` (400). **Desde 04/11 modifica también la oferta** con `condiciones_contrato` (parcial; se puede enviar solo, sin datos de la propiedad): `monto_alquiler, expensas, indice_aumento, frecuencia_ajuste, duracion_meses, deposito, interes_por_dia, dias_gracia` y `medios_pago` (si se envía, reemplaza la lista). `monto_alquiler` y `precio_publicado` son el mismo dato: si llega uno se actualiza el otro; si llegan los dos distintos, 400. Interés por día sin días de gracia, monto ≤ 0, expensas < 0 o `medios_pago` vacío: 400. Todo en la misma transacción. El contrato en curso no se toca. 400 id inválido o datos incorrectos, 401, 403 (no es el dueño), 404 (no existe o está inactivo), 409 (`alquilado` o `publicado/alquilado`). **US-03 (22/12, rama `feature/aprobar_propiedad`, migración `20261222000003`, función `actualizar_propiedad_con_revision`):** en revisión, **409 `PROPIEDAD_EN_REVISION`**. Rechazada: guardar la **reenvía a revisión** (misma solicitud, un envío más); `documentos_titularidad` opcional (reemplaza; sin él se mantiene la anterior). Aprobada con cambio de dirección (provincia, ciudad, barrio, dirección, número o piso): `documentos_titularidad` obligatorio (**400 `TITULARIDAD_REQUERIDA`**); vuelve a revisión, pausada, y al aprobarla recupera el estado que tenía. En esos dos casos, **403 `IDENTIDAD_NO_VERIFICADA`** sin la identidad acreditada; 413 si un documento supera 5 MB. Otro cambio: sin revisión (mandar documentos ahí es 400). El `message` dice si volvió a revisión y `data` trae `estado_validacion` y `estado_al_aprobar` |
| `PATCH /inmuebles/:id/publicacion` | Bearer + rol `locador` | implementado en API (`a4a973e`) | publicar/pausar (sin US en Sprint 0, mapa US-40) | `propiedades.service#cambiarEstadoPublicacion(id, activa)` (08/12, PROP-01; errores en `propiedad.adapter.ts#errorDeCambiarPublicacion`: 403/404 → "No encontramos esta propiedad.", 409 por texto: alquilada → texto propio, otro estado → genérico) | `{ activa: boolean }` | 200 al alternar `publicado`/`pausado`; 404 si no es del locador; 409 para `alquilado` o `publicado/alquilado`; **409 con `codigo` `PROPIEDAD_EN_REVISION` o `PROPIEDAD_RECHAZADA`** si la propiedad no está aprobada (US-01, 13/12), tanto para publicar como para pausar |

Mapeos del alta (US-01), documentados en `services/adapters/propiedad.adapter.ts`:

- Tipo: `departamento → 1`, `casa → 2`, `ph → 3`, `monoambiente → 4`.
- Tags: `mascotas → 1`, `cochera → 2`, `amoblado → 3`, `balcon → 4`, `gas → 5` ("Gas natural", BUG-10; está en la
  base real pero no en ninguna migración ni en `seed.sql`).
- Medios de pago: `transferencia → 1`, `efectivo → 2`. Las dos opciones de MercadoPago (débito y
  crédito, `3`) se sacaron del front el 09/12 (pedido del PO): al leer, los ids 3 y 4 se descartan.
  Sin recargo por medio de pago (SCRUM-259, 09/12).
- Índice: `ICL → 1`, `IPC → 2` (la base además tiene CAC, 3).
- Estado: `publicada → 'publicado'`, `pausada → 'pausado'`, `alquilada` con fecha de
  disponibilidad → `'publicado/alquilado'` (+ `fecha_disponible`; así aparece en `/buscar`), y sin
  fecha → `'alquilado'`.
- `frecuencia_ajuste`: "Mensual", "Bimestral", "Trimestral", "Cuatrimestral", "Semestral", "Anual" o
  "N meses". `deposito`: meses × precio. Piso y depto van juntos en `piso` ("3° B").

Garantías de alquiler (SCRUM-256, back 872d821 del 09/12; migraciones `20261209000001` a `…04`, aplicadas):

- Catálogo `tipo_garantia` con código: `propietaria` (1), `caucion` (2), `recibo_sueldo` (4, "Garante con
  recibo de sueldo") y `otra` (3, inactiva: solo para solicitudes viejas). `GET /inmuebles/garantias` lo
  devuelve; el front usa los mismos ids fijos (`lib/catalogs/garantias.ts`) y no lo pide.
- **Propiedad (US-01 / US-03):** `POST /inmuebles` y `PUT /inmuebles/:id` aceptan `garantias_exigidas:
  number[]` (lista completa; `[]` = ninguna). `GET /inmuebles/disponibles/:id`, `/disponibles` y
  `/mis-alquileres` devuelven `garantias_exigidas: { id, codigo, nombre }[]`. El front: campo "Qué garantías
  pedís" en el alta y la edición (`GarantiasField`), "Garantías que pide" en el detalle público y en el del
  locador (`propiedad.adapter.ts#garantiasDeCatalogo`). En la edición va solo si cambió.
- **Solicitud (US-35):** el postulante ya no marca garantías: adjunta PDF (hasta 10, de hasta 5 MB). Por cada
  archivo, `POST /solicitudes/garantias/url-subida` → `{ path, token }` y el navegador lo sube con
  `storage.from('garantias-solicitud').uploadToSignedUrl` (bucket privado, carpeta del usuario). Después,
  `POST /solicitudes` con `garantias_pdf: { path, nombre }[]` y sin `garantias` (el back la rechaza con
  algo). Si el alta falla, el front borra los PDF subidos. `GET /solicitudes/preparar` trae
  `garantias_exigidas_detalle` y `requiere_garantia_pdf`. 400 si falta el PDF y la propiedad exige garantías,
  si el archivo no es PDF o si son más de 10; 413 si pesa más de 5 MB (el front lo frena antes). La
  solicitud devuelve `garantias_pdf: { id, nombre, tamano_bytes, subido_en, url }[]` con URL firmada que
  **vence a los 5 minutos**. En mock se guardan solo los datos del archivo y se abren con
  `public/mocks/garantia-ejemplo.pdf`.
- **Solicitudes recibidas y mis solicitudes (US-36):** los PDF salen en `garantias_pdf` de cada solicitud
  (`/recibidas`, `/mias`). El detalle del postulante los lista con "Ver" (`ListaGarantiasPdf`, pide el
  detalle al abrirlo, así la URL es nueva) y la fila del locador dice "N PDF de garantía". Las solicitudes
  viejas, que marcaban garantías, las siguen mostrando ("Garantía que ofreció").
- **Contrato (US-05, US-42, Mi alquiler):** `GET /contratos/:id`, `/contratos/:id/detalle` y
  `/alquileres-locatario/:id` traen `garantias_exigidas`, `garantias_pdf` (los de la solicitud, asociados al
  contrato) y, en los dos primeros, `requiere_garantes` (`true` solo con "Garante con recibo de sueldo"). El
  locador no adjunta nada. El paso 1 muestra lo que pidió la publicación y los PDF; los garantes aparecen
  solo si se piden (al menos uno). Al enviar, el back responde `FALTAN_GARANTES` o `GARANTES_NO_EXIGIDOS`;
  el front lo frena antes con el mismo criterio (`errorDeGarantes`). Detalle del contrato y ficha del
  alquiler: fila "Garantías" con los PDF.

Búsqueda (US-34), `GET /inmuebles/disponibles`:

- Desde c80e716 y ae7de03 (08/12) el back resuelve toda la búsqueda de `/buscar` (filtros con varios
  valores, "4 o más", tags con todas, orden por precio, provincia y ciudad) en ~0,3 s, de a 10 por
  pedido como máximo. El front le manda la búsqueda desde el 08/12 (antes traía todas con
  `limit=1000` y filtraba en el cliente). Las opciones de ubicación todavía se arman pidiendo todas
  las páginas (`GET /catalogos/ubicaciones` sigue propuesta). Detalle y brechas en
  `HANDOFF-BACKEND.md` §7 (US-34).
- `GET /inmuebles/disponibles/:id` manda `null` en `precio` y `expensas` cuando el inmueble no tiene
  contrato. NOTA: antes del 29/09 mandaba `-1`; el adaptador acepta los dos (y cualquier negativo)
  como "no informado" y la pantalla muestra "Consultar" (`TODO(backend)`: confirmar que ya no
  manda `-1`).

## Problemas de las rutas de inmuebles (tanda 3 del Sprint 2)

Encontrados al revisar `PUT` y `DELETE /inmuebles/:id` para US-03 y US-04 (y el de `/disponibles`, con la
US-35 actualizada). En orden de gravedad;
detalle y propuesta en `HANDOFF-BACKEND.md` §10 (y el texto del issue, que abre el PO).

| Gravedad | Problema | Dónde |
|---|---|---|
| ~~🔴 Crítica~~ | ~~`PUT /inmuebles/:id` no chequea que el inmueble sea del que llama~~ **Resuelto (10/10, b5acfa7):** valida el dueño (403) y solo actualiza columnas editables, en la función SQL `actualizar_propiedad_completa`. | — |
| ~~🔴 Alta~~ | ~~`GET /inmuebles` está abierto (sin token) y devuelve todos los inmuebles con la dirección exacta y el `id_locador`~~ **Resuelto (13/12, US-01):** la ruta se eliminó (también mostraba las propiedades en revisión). El front no la usaba. | — |
| 🟠 Media | `DELETE` (lógico desde el 09/10) **bloquea por `estado_alquiler` y no por contrato vigente**, **no cancela solicitudes** y **deja las fotos en el bucket público**. Responde 403 (no 404) para un inmueble ajeno. | `supabase/migrations/20261009000000_us04_eliminacion_logica_inmueble.sql` (`eliminar_inmueble_logico`) |
| 🔴 Alta | `GET /inmuebles/disponibles` y `/disponibles/:id` (públicas) devuelven **calle, altura y piso sin token**. ~~Sin token, mandar solo la cuadra~~ **Descartado (10/12):** el front muestra la dirección con altura y piso a todos (US-41); no hace falta esconderla en el back. | `routes/v1/inmuebles.routes.ts`, `InmuebleDisponibleResponse` / `InmuebleDetalleResponse` |
| ~~🟡 Baja~~ | ~~`PUT` responde 400 en lugar de 404~~ **Resuelto (10/10, b5acfa7):** 404 si no existe o está inactivo. | — |
| 🔴 Alta | `PUT` cambia `precio_publicado`, pero `/disponibles` y `/disponibles/:id` muestran (y filtran por) `contrato.monto_alquiler`: el precio editado no se ve en la búsqueda, que es lo que ven los inquilinos (HANDOFF §10, punto 25). Lo resuelve `20261104000001_us03_modificar_oferta.sql`, sin aplicar (HANDOFF §7, S4-22). | `services/inmueble.service.ts`, función `actualizar_propiedad_completa` |
| 🟠 Media | Las fotos que se sacan en una edición quedan en el bucket público (HANDOFF §10, punto 27). | `services/inmueble.service.ts`, función `actualizar_propiedad_completa` |
| 🔴 Alta | El default de `error.middleware` pasó a 500: las validaciones del alta sin `statusCode` ahora salen como 500 (HANDOFF §10, punto 24). | `gateway/middlewares/error.middleware.ts`, `services/inmueble.service.ts` |

## Solicitudes (Sprint 2)

**Existen en `develop` desde el 12/10** (Thiago) y el front las usa desde la tanda 5 (13/10). Código
del back: `apps/api/src/routes/v1/solicitudes.routes.ts`, `controllers/solicitud.controller.ts`,
`services/solicitud.service.ts`, `repositories/solicitud.repository.ts` y `dtos/solicitud.dto.ts`.
En el front: `services/solicitudes.service.ts`, `services/adapters/solicitud.adapter.ts` (DTOs,
vistas y errores traducidos) y la copia de los DTOs en `services/shared/backend-dtos.ts`. Todas con
**Bearer** (el usuario sale del token) y el sobre `{ success, data, message?, error? }`. Las
diferencias con la propuesta original y lo que falta están en
[`HANDOFF-BACKEND.md`](HANDOFF-BACKEND.md) §7, "US-35 a US-38".

| Método y ruta | Auth | Estado | US (Jira) | Service | Body / query | Respuesta (`data`) | Errores | Mail que dispara |
|---|---|---|---|---|---|---|---|---|
| `GET /solicitudes/preparar` | Bearer | existe | US-35 | `#prepararSolicitud` | `?id_inmueble=` (entero) | `SolicitudPreparacionResponse`: `usuario` (nombre, apellido, DNI, teléfono sin "+", email), catálogos de ocupación y garantías, `garantias_exigidas` (hoy siempre `[]`) y `valores_iniciales` | 400 id inválido; 401; 403 propia; **403 `IDENTIDAD_NO_VERIFICADA`** (US-35, desde el 13/12, rama `feature/solicitud_identidad_acreditada`): la identidad no está acreditada, el mensaje dice por qué; 404 no existe; 409 "ya no recibe solicitudes" (no está `publicado` ni `publicado/alquilado`). **No** detecta una duplicada | — |
| `POST /solicitudes` | Bearer, cualquier rol | existe | US-35 (actualizada) | `#enviarSolicitud` | `CrearSolicitudRequest`: `{ id_inmueble, mensaje?, telefono, email, ocupacion, ingresos, convivientes, mascotas, detalle_mascotas, garantias, acepta_condiciones }`. `telefono` E.164 (el back lo guarda sin "+"); `ingresos` entero > 0 o **`null`** = no informa (un 0 lo pasa a `null`); `detalle_mascotas` ≤ 300; mensaje ≤ 600 | `SolicitudResponse` (201, `pendiente`) | 400 por dato inválido; 401; 403 propia; **403 `IDENTIDAD_NO_VERIFICADA`** (US-35, desde el 13/12, rama `feature/solicitud_identidad_acreditada`): la identidad no está acreditada, el mensaje dice por qué; 404 no existe; **409 "Ya tenés una solicitud activa para esta propiedad"** (pendiente o aceptada) y, desde de99bd8, **409 "Esta propiedad ya no recibe solicitudes."** (alquilada o pausada), los dos sin `codigo`: el front los distingue por el texto (`solicitud.adapter.ts#errorDeEnviarSolicitud`, SOL-01). **No** valida las garantías exigidas | Al **locador** (US-35): **no se manda todavía** |
| `GET /solicitudes/mias` | Bearer | existe | US-36 (y US-35: botón del detalle y "N pendientes en otras propiedades") | `#listarMisSolicitudes`; con `?inmueble=`, `#getMiSolicitudParaPropiedad`; con `?estado=pendiente`, `panel.service#getSolicitudesPendientes` | `estado`, `inmueble` (opcionales) | `SolicitudResponse[]`, de la más nueva a la más vieja. **Sin canceladas** (`?estado=cancelada` da vacío). **Con** DNI, contacto y legajo propios (el adaptador los descarta) | 400 filtro inválido; 401 | — |
| `GET /solicitudes/recibidas` | Bearer + rol `locador` | existe | US-36 | `#listarSolicitudesRecibidas` (lista, sin datos sensibles); con `?inmueble=`, `#getSolicitudRecibida` (puente del detalle); con `?estado=pendiente`, `panel.service#getSolicitudesPendientes` | `estado`, `inmueble` (opcionales) | `SolicitudResponse[]` de los inmuebles del locador, con DNI, contacto y legajo. **Sin canceladas** | 400; 401; 403 sin rol | — |
| `GET /solicitudes/:id` | Bearer (dueño o postulante) | **no existe — propuesto** | US-36 | `#getSolicitudRecibida` (hoy por el puente de arriba) | — | `SolicitudResponse` con DNI, contacto y legajo solo para el dueño del inmueble | 401; 404 si no es parte | — |
| `PATCH /solicitudes/:id/aceptar` | Bearer + rol `locador` (dueño) | existe | US-37 | `#aceptarSolicitud` | — | `SolicitudResponse` (`aceptada`) | 400; 401; 403; 404 si no es suya; 409 si ya no está pendiente, o `PROPIEDAD_CON_SOLICITUD_ACEPTADA` si el inmueble ya tiene otra aceptada en curso, o "La propiedad fue dada de baja." (sin `codigo`). El front muestra un texto distinto para cada uno (`solicitud.adapter.ts#errorDeAccionSolicitud`, SOL-02). **No** cambia el estado del inmueble | Al **locatario** (US-37): **no se manda todavía** |
| `PATCH /solicitudes/:id/rechazar` | Bearer + rol `locador` (dueño) | existe | US-37 | `#rechazarSolicitud` | Body opcional `{ mensaje_rechazo }` (≤ 200). **El front lo manda solo si hay motivo** (sin espacios en los bordes); sin motivo, el `PATCH` va sin cuerpo. US-36 lo muestra en los listados, truncado a 80 | `SolicitudResponse` (`rechazada`) | 400 (también si el motivo pasa de 200: "El mensaje de rechazo no puede superar los 200 caracteres.", que el front traduce); 401; 403; 404; 409 si ya no está pendiente | — |
| `PATCH /solicitudes/:id/cancelar` | Bearer (**solo el postulante**) | existe | **US-38 Cancelar solicitud de alquiler** (el postulante; la US vigente desde ca95a64). Que el locador cancele una aceptada no tiene US: lo pedía la vieja US-38 y **el back no lo deja** | `#cancelarSolicitud` | — | `SolicitudResponse` (`cancelada`) | 400; 401; **404 si no es el postulante (también el locador)**; 409 si no está pendiente | Al **locatario** si cancela el locador: no aplica todavía (sin US) |

`SolicitudResponse` (`apps/api/src/dtos/solicitud.dto.ts`):

```ts
{
  id: number
  estado: string                    // nombre de estado_solicitud: pendiente | aceptada | rechazada | cancelada
  mensaje: string | null
  mensaje_rechazo?: string | null   // motivo del rechazo (US-37), ≤ 200; null si no tiene
  fecha_creacion: string            // ISO, con hora
  fecha_respuesta: string | null    // ISO: cuándo dejó de estar pendiente (también al cancelar)
  inmueble: { id, direccion, numero, piso?, barrio, foto_principal: string | null }
  postulante: { id, nombre, apellido?, dni?, telefono?, email? }   // siempre; teléfono sin "+"
  legajo: { ocupacion, ingresos: number | null, convivientes, mascotas, detalle_mascotas, garantias } | null
}
```

Notas:

- **Quién cancela (decidido por el PO, tanda 2 del Sprint 2):** una sola ruta,
  `PATCH /solicitudes/:id/cancelar`, que decide según quién llama y el estado:
  - **dueño del inmueble + `aceptada`** → `cancelada`, con mail al locatario. Sin US desde ca95a64
    (lo pedía la vieja US-38; lo tiene que definir el PO). **El back no lo hace** (HANDOFF §7,
    brecha 1): en real el front oculta el botón.
  - **postulante + `pendiente`** → `cancelada` (**US-38 Cancelar solicitud de alquiler**). **Hecho.**
- **Transiciones permitidas** (las mismas que `TRANSICIONES_SOLICITUD` en
  `apps/web/src/lib/validation/solicitud.rules.ts`): aceptar y rechazar, del locador desde
  `pendiente`; cancelar, del locador desde `aceptada` (falta en el back) o del postulante desde
  `pendiente`. Cada una guarda `fecha_respuesta`.
- **Una sola aceptada por inmueble (decidido por el PO):** `PATCH /aceptar` responde **409** con
  `codigo: PROPIEDAD_CON_SOLICITUD_ACEPTADA` si el inmueble ya tiene otra `aceptada` **en curso** (sin
  contrato todavía, o con un contrato borrador, pendiente de firma o vigente). Una aceptada cuyo contrato
  ya **finalizó** no cuenta: el inmueble volvió a alquilarse y puede aceptar otra. **Hecho** (04/11).
- **Una sola activa por persona e inmueble:** una `pendiente` o `aceptada` impide otra (409). Una
  `rechazada` o `cancelada` no. **Hecho.**
- **Aceptar no rechaza a las demás** solicitudes del inmueble (Flujo de solicitudes · 02). **Hecho.**
- **Dirección con sesión:** quien inició sesión ve la **exacta** con el piso, en `/recibidas`, en
  `/mias`, en el modal y en el detalle de `/propiedad/[id]`.
- **Privacidad del legajo:** el DNI, el teléfono, el email, los ingresos y el resto del legajo los ve
  solo el dueño del inmueble, en el detalle del postulante; nunca en un listado. El back los manda
  siempre (brecha 4): el adaptador los descarta.
- **Garantías exigidas:** el inmueble puede exigir garantías (`requiredGuarantees` en el front);
  alcanza con que el postulante ofrezca **al menos una**. **El back no tiene el dato** (ni el alta ni
  la edición lo cargan; `garantias_exigidas` llega vacío): queda para el Sprint 3 (HANDOFF §7).

## Perfil (Sprint 3, US-20 y US-21)

`GET` y `PATCH /usuarios/me` **existen** (develop, 917e8ff) y la rama real de `/panel/perfil` ya
los usa. **El legajo (situación ocupacional,
ingreso y garantías) se sacó de US-20 y US-21: no hay endpoint ni columnas, y el front ya no lo
muestra (09/11).** Código del front:
`services/perfil.service.ts`, `services/adapters/perfil.adapter.ts` y los DTO en
`services/shared/backend-dtos.ts` ("Perfil"). Todas las rutas van con **Bearer**: el
usuario sale del token y no hay forma de pedir ni cambiar el perfil de otro (US-20). Las brechas
están en [`HANDOFF-BACKEND.md`](HANDOFF-BACKEND.md) §7, "US-20 y US-21".

| Método y ruta | Auth | Estado | US | Service | Body | Respuesta (`data`) | Errores |
|---|---|---|---|---|---|---|---|
| `GET /usuarios/me` | Bearer | **conectado** | US-20 | `perfil.service#getMiPerfil` | — | `PerfilResponse` (abajo) | 401, 404 |
| `PATCH /usuarios/me` | Bearer | **conectado** | US-21 | `perfil.service#actualizarDatosPersonales` | `ActualizarPerfilRequest`: solo los campos que cambian | `PerfilResponse` actualizado | 400, 401, 404, **409 `DNI_DUPLICADO`**, **409 `EMAIL_DUPLICADO`**, **409 `IDENTIDAD_BLOQUEADA_POR_CONTRATO`** (los tres con `codigo`, 06/11) |
| `PATCH /usuarios/me` con `email` | Bearer | **conectado** (09/11; probado en real por el back el 06/11) | US-21 | `perfil.service#actualizarDatosPersonales` (el correo viaja con los demás campos de "Datos personales") | `{ email }` más lo que haya cambiado | `PerfilResponse` con el correo nuevo | 400 formato, 400 "No se pudo actualizar el correo electrónico.", 401, **409 `EMAIL_DUPLICADO`** |
| `PUT {SUPABASE_URL}/auth/v1/user` (Supabase Auth, **no es una ruta de `apps/api`**; headers `apikey` y `Authorization: Bearer`) | sesión | **probado en real** (06/11) | US-21 | `perfil.service#cambiarContrasena` (`supabase.auth.updateUser`) | `{ password, current_password }` | el usuario de Auth (sin `data` propio) | 400 `current_password_invalid`, 422 `same_password`, 422 `weak_password` |

**`PerfilResponse`** (`GET /usuarios/me`, y también la respuesta de `PATCH /usuarios/me`): el
mismo `data` que usa la sesión (`usuarioController.obtenerMiPerfil`):

```json
{
  "id": 12,
  "nombre": "Sofía",
  "apellido": "Ledesma",
  "email": "sofia.ledesma@rentar.test",
  "numero_documento": "35123456",
  "telefono": "3511112233",
  "fecha_nacimiento": "1991-02-03",
  "bloqueo_identidad": null,
  "roles": ["locatario", "locador"]
}
```

- `telefono`: solo dígitos, **sin "+"**. Los usuarios del seed tienen 10 dígitos **sin código de
  país** ("3511112233"). El front muestra esos números tal cual, sin formato E.123 y sin inventar
  el 54 (`telefonoDelBack` en `lib/perfil/formato.ts`). Con 11 dígitos o más asume que el código de
  país ya está y lo muestra en E.123.
- `roles`: descripciones de la tabla `rol`, las mismas de la sesión.
- `bloqueo_identidad`: `null` o `{ "codigo": "CT-2026-0148", "estado": "vigente" }` (`estado`: `vigente` o
  `pendiente_firma`; `codigo` puede ser `null`): el contrato del que el usuario es parte y que
  bloquea nombre, apellido y DNI. Si hay más de uno, el más reciente. El front lo pasa a
  `identityLock` y muestra el aviso y los campos bloqueados **antes** de editar.
- NOTA: el front había propuesto una ruta aparte (`/usuarios/me/perfil`) para que el DNI no viajara
  en el `/me` que el `AuthProvider` pide en cada cambio de ruta. El back eligió ampliar `/me`, y la
  sesión ignora esos campos.

**`ActualizarPerfilRequest`** (`PATCH /usuarios/me`): `{ nombre?, apellido?, numero_documento?,
telefono?, fecha_nacimiento?, email? }`. El front manda **solo lo que cambió** respecto de lo guardado,
con el correo incluido (en minúsculas) y el teléfono sin "+". Lo que valida el back
(`usuarioService#actualizarMiPerfil`):

| Regla | Error |
|---|---|
| Body vacío, un campo fuera de la lista o un valor vacío (`""` o `null`) | **400**: no se puede borrar un dato |
| `nombre`, `apellido`: 2 a 100 caracteres, solo letras (`\p{L}`), espacios, apóstrofos y guiones | 400 |
| `numero_documento`: 7 u 8 dígitos | 400 |
| `email`: formato `nombre@dominio.extension` (hasta 255 caracteres); se guarda en minúsculas | 400 |
| `email` de otra cuenta | **409** `EMAIL_DUPLICADO`, "Ya existe una cuenta con ese correo." |
| `telefono`: `^[1-9]\d{9,14}$`, o sea **sin "+"** (el ejemplo de Swagger ya está corregido) | 400 |
| `fecha_nacimiento`: `AAAA-MM-DD`, una fecha real y mayor de 18 años | 400 |
| `numero_documento` repetido | **409** `DNI_DUPLICADO`, "El DNI ya está registrado por otro usuario." |
| `nombre`, `apellido` o `numero_documento` con un contrato en estado 2 (vigente) o 4 (pendiente de firma, migración `20261021120000`) | **409** `IDENTIDAD_BLOQUEADA_POR_CONTRATO`, "No se puede modificar el nombre, apellido o DNI porque el usuario participa en un contrato vigente o pendiente de firma." |
| Supabase Auth rechaza el correo por otra causa (el back revierte lo guardado) | 400 "No se pudo actualizar el correo electrónico." |
| Otro error de Supabase al guardar | 400 con el mensaje crudo |
| Usuario sin fila en `usuario` | 404 |

Cómo lo maneja el front (`errorDeActualizarDatos` en `perfil.adapter.ts`). Nunca muestra el texto
crudo:

- **Los 409 se deciden solo por `codigo`** (desde el 09/11; el texto no se mira):
  `{ "success": false, "error": "…", "codigo": "…" }`. `apiClient` lo guarda en `ServiceError.apiCode`.
  - `IDENTIDAD_BLOQUEADA_POR_CONTRATO`: aviso de bloqueo y nombre, apellido y DNI deshabilitados
    hasta salir de la pantalla (respaldo: normalmente el bloqueo ya llegó en `bloqueo_identidad`).
  - `DNI_DUPLICADO`: "Ese DNI ya está registrado en otra cuenta. Revisá el número."
  - `EMAIL_DUPLICADO`: "Ese correo ya está registrado en otra cuenta."
  - Sin `codigo` conocido: "Revisá los datos e intentá de nuevo".
- **400:** si el texto empieza como una validación conocida del back, muestra el mensaje del front
  para ese campo (incluido el del correo); si no, "Revisá los datos e intentá de nuevo".
- **Borrar el teléfono o la fecha:** como el back no lo permite, el front frena antes de llamarlo
  ("Por ahora no se puede borrar el teléfono, solo cambiarlo"). TODO(backend): aceptar `null`.
- **Observación:** el back consulta los contratos aunque el valor enviado sea igual al actual. No
  afecta al front, porque solo manda lo que cambió.

**Correo:** se cambia con `PATCH /usuarios/me` y se aplica de inmediato, sin enlace de confirmación
(US-21 ya no lo pide). El back lo cambia en `usuario` y en Supabase Auth con la clave de servicio
(`email_confirm: true`). El trigger `trg_sincronizar_email_usuario` (migración `20261106000000`) es solo
un respaldo. Después del 200, el front renueva la sesión (`supabase.auth.refreshSession()`, así el
token tiene el correo nuevo) y relee `/usuarios/me` (`refrescarUsuario`); la sesión abierta no se
corta, porque la API identifica al usuario por el `sub` del token. `/auth/confirmar` quedó como
redirección simple a `/panel/perfil`, para enlaces viejos. **Contraseña:** no pasa por la API; la
cambia el front con Supabase Auth (`updateUser`). Errores traducidos: `current_password_invalid`,
`same_password` y `weak_password`.

## Contratos (Sprint 3, US-05)

El **registro del contrato** (iniciarlo desde una solicitud aceptada, completarlo por pasos y cargar su
PDF) está **implementado en el back**: `apps/api/src/routes/v1/contratos.routes.ts`, con Swagger en
`/api/v1/docs` (sección Contratos). Todas las rutas con **Bearer** y **solo para el locador dueño del
inmueble** (el usuario sale del token).

**El back define el contrato de la API.** Estas rutas reemplazan la propuesta que había armado el front
en el Sprint 3 (`GET /contratos/preparar`, `POST` y `PUT` con el contrato completo, paso 3 de
cláusulas): la US-05 pasó el paso 3 a la **carga de un PDF** y el borrador se crea al iniciar el
contrato. La tabla de equivalencias de nombres está en "Estado real de los endpoints".

| Método y ruta | Estado | Body | Respuesta (`data`) | Errores |
|---|---|---|---|---|
| `POST /contratos` | **implementado** | `{ id_solicitud }` | 201: la fila del contrato creado (`estado: 5`, borrador). Usar solo `id` | 400, 401, 403, 404, **409** |
| `GET /contratos/:id` | **implementado** | — | `ContratoBorradorResponse` (el contrato completo, con `pdf`) | 400, 404 (no existe o no es suyo: no se distingue) |
| `PATCH /contratos/:id` | **implementado** | `{ paso?, condiciones?, garantes? }`: solo lo que cambia. `condiciones` admite `medios_pago` (ids, reemplaza la lista), `interes_por_dia` y `dias_gracia` (BUG-17, 9028710) | 200 `ContratoBorradorResponse` | 400, 404, **409** |
| `POST /contratos/:id/pdf/url-subida` | **implementado** | — | `{ path, token, url_firmada, tamano_maximo_bytes }` | 404, **409** |
| `PUT /contratos/:id/pdf` | **implementado** | `{ path, nombre }` | 200 `ContratoBorradorResponse` | 400, 404, **409**, **413** |
| `POST /contratos/:id/reabrir` | **implementado** (US-06) | — | 200 `ContratoBorradorResponse`: el contrato vuelve a borrador (estado 5), sin firmas y con el mismo código. Solo pendiente de firma y sin la firma del locatario. El cliente confirma antes | 400, 404, **409** (`codigo`: `CONTRATO_VIGENTE`, `CONTRATO_FINALIZADO`, `CONTRATO_FIRMADO_POR_LOCATARIO`, `CONTRATO_YA_EN_BORRADOR`) |
| `POST /contratos/:id/finalizar` | **conectado** (10/12; sin US en Sprint 0; sin probar en real) | `contratos.service#finalizarContrato`: botón "Finalizar contrato" en el detalle del locador (solo con `acciones.finalizar`), con confirmación de las tres consecuencias porque no se deshace. Después del 200 vuelve a pedir el detalle y refresca el caché de rutas. 409 por `codigo`: `CONTRATO_NO_VIGENTE` es error; `CONTRATO_FINALIZADO` refresca el detalle con un aviso informativo. En mock, el contrato queda finalizado, la propiedad pasa a pausada (o publicada) y el locatario recibe `contrato_finalizado`. Ver HANDOFF §7, "Finalizar contrato" | 200 `{ id, estado: 'finalizado' }`. Solo el locador dueño y solo un contrato **vigente**. En una transacción (`finalizar_contrato`): el contrato pasa a finalizado (sigue activo, de historial) y la propiedad deja de figurar como alquilada: `alquilado` → `pausado`, `publicado/alquilado` → `publicado`. La solicitud aceptada no cambia. Después no se pueden registrar cobros. Avisa al locatario (`contrato_finalizado`, ver HANDOFF §US-22). El cliente confirma antes: no se deshace | 400, 401, 403, 404, **409** (`codigo`: `CONTRATO_NO_VIGENTE`, `CONTRATO_FINALIZADO`) |
| `DELETE /contratos/:id` | **implementado** (US-06) | — | 200 sin `data`: descarta el borrador y devuelve la solicitud de origen a **pendiente**. El cliente confirma antes | 400, 404, **409** (`CONTRATO_NO_EDITABLE`) |
| `GET /inmuebles/:id/contratos` | **implementado** (US-43) | — | `{ contratos: ContratoResumenResponse[], solicitud_para_contrato: number \| null }` (los de esa propiedad, sin la oferta, estado 1; ver abajo) | 400, 401, 403, 404 |
| `GET /contratos/:id/detalle` | **implementado** (US-42) | — | `ContratoDetalleResponse` (el detalle para `/panel/contratos/[id]`; ver abajo) | 400, 401, 403, 404 (no existe o no es suyo), **409** `CONTRATO_BORRADOR` |
| `POST /contratos/:id/enviar` | pendiente (propuesto) | — | 200 `ContratoEnviadoResponse` | 400, 404, **409** |
| `GET /solicitudes/recibidas` | conectado; **faltan dos campos** | (sin cambios) | Lo de hoy + `id_contrato`, `estado_contrato` y `inmueble_con_contrato` (propuestos) | (sin cambios) |

**Los 409 llevan `codigo`** en el sobre (`{ success: false, message, error, codigo }`), así el cliente no
depende del texto: `SOLICITUD_NO_ACEPTADA`, `SOLICITUD_CON_CONTRATO`, `PROPIEDAD_CON_BORRADOR`,
`PROPIEDAD_CON_CONTRATO`, `PROPIEDAD_SIN_OFERTA`, `CONTRATO_DUPLICADO` (`POST /contratos`) y
`CONTRATO_NO_EDITABLE` (`PATCH`, `url-subida`, `PUT /pdf` y `DELETE /contratos/:id`); `CONTRATO_VIGENTE`, `CONTRATO_FINALIZADO`, `CONTRATO_FIRMADO_POR_LOCATARIO` y `CONTRATO_YA_EN_BORRADOR` (`POST /contratos/:id/reabrir`, US-06); `CONTRATO_NO_VIGENTE` y `CONTRATO_FINALIZADO` (`POST /contratos/:id/finalizar`). Los textos y los casos están en
El manejador de errores (`error.middleware.ts`) incluye `codigo`
en el sobre de cualquier error que lo traiga.

**`ContratoBorradorResponse`** (`GET /contratos/:id` y la respuesta de `PATCH` y `PUT /pdf`):

```json
{
  "id": 31,
  "codigo": null,
  "estado": "borrador",
  "id_solicitud": 8,
  "inmueble": { "id": 17, "direccion": "…", "numero": 67089, "piso": "50° Z2", "barrio": "Güemes", "precio_publicado": 1500000001 },
  "locador":   { "id": 1,  "nombre": "Carlos", "apellido": "Propietario", "numero_documento": "30111222", "email": "…", "telefono": "…" },
  "locatario": { "id": 23, "nombre": "…", "apellido": "…", "numero_documento": "42384425", "email": "…", "telefono": "…" },
  "garantias_ofrecidas": ["garantía propietaria"],
  "garantes": [{ "id": 1, "nombre": "Hugo", "apellido": "Peralta", "dni": "14902338", "email": "hugo@example.test" }],
  "condiciones": {
    "fecha_inicio_contrato": "2026-12-01", "fecha_fin_contrato": "2029-11-30", "duracion_meses": 36,
    "monto_alquiler": 400000, "deposito": 400000, "dias_para_vencimiento": 15,
    "indice_aumento": 1, "frecuencia_ajuste": "semestral",
    "medios_pago": [2], "dias_gracia": 2, "interes_por_dia": 5
  },
  "pdf": { "nombre": "contrato-final.pdf", "tamano_bytes": 482113, "subido_en": "2026-11-03T14:22:10+00:00", "url": "https://…" },
  "ultimo_paso": 3
}
```

- `locador` y `locatario` salen de `usuario`: el front **no** los manda al guardar.
- `garantias_ofrecidas`: las que el locatario ofreció en la solicitud (`solicitud_x_garantia`), por nombre.
- `condiciones.medios_pago`, `dias_gracia` e `interes_por_dia` son los de la publicación (solo lectura).
- `condiciones.fecha_fin_contrato` la calcula la base al guardar: inicio + N meses − 1 día; si el día de
  inicio no existe en el mes de destino, el último día de ese mes (31/01 + 1 mes → 28/02).
- `indice_aumento`: `null` es "Sin ajuste"; si no, el id de `tipo_indice`. `frecuencia_ajuste`: el mismo
  texto que el alta, de 1 a 12 meses ("Mensual", "Bimestral", "Trimestral", "Cuatrimestral", "Semestral",
  "Anual" o "N meses"), o `null`. Desde 153aea5 (09/12, BUG-16) el borrador la hereda de la oferta y acepta
  cualquiera de esos valores; antes solo `trimestral`, `semestral` o `anual`. El front la maneja en meses
  (`PeriodicidadAjuste`, 1 a 12) y la manda como texto (`frecuenciaAjusteTexto`).
- `pdf`: `null` mientras no se cargó. `pdf.url` es una URL firmada que **vence a los 5 minutos**.
- `ultimo_paso`: de 1 a 4.
- `condiciones.duracion_meses`, `monto_alquiler` y `dias_para_vencimiento` pueden ser `null` en un borrador
  incompleto.
- `condiciones.dias_para_vencimiento` es el **plazo de pago en días** (1 a 28): los días que tiene el
  locatario para pagar desde que el monto queda disponible. Es el mismo campo que usa
  `/alquileres-locatario` (US-27); no es el día del mes.

**Guardar (`PATCH`).** Cada clave es opcional y solo se guarda lo que viene; `garantes` reemplaza la
lista completa. Un borrador puede guardarse incompleto. Solo se edita un contrato en **borrador**
(409 si no lo es). Reglas de la US-05: hasta 3 garantes con nombre, apellido, DNI (7 u 8 dígitos) y
correo, sin repetir DNI ni correo y distintos del locador y el locatario; fecha de inicio no anterior
a hoy (hora de Córdoba); duración y monto enteros mayores a 0; depósito entero ≥ 0 o `null`; plazo de
vencimiento de 1 a 28 días; periodicidad solo con índice. Duración, monto, depósito, plazo y fecha de inicio
aceptan `null` (borrador incompleto).

**Cargar el PDF** (US-05, paso 3: PDF de hasta **5 MB**). El archivo **no pasa por la API**: la API
en Vercel acepta cuerpos de hasta 4,5 MB.

1. `POST /contratos/:id/pdf/url-subida` entrega una URL firmada y un token para el bucket privado
   `contratos-pdf` (cada pedido, una ruta nueva).
2. El navegador sube el archivo directo a Storage (`uploadToSignedUrl`). El bucket solo acepta
   `application/pdf` de hasta 5 MB.
3. `PUT /contratos/:id/pdf` avisa de la subida. La API descarga el archivo, verifica que sea un PDF
   real (firma `%PDF-`) de hasta 5 MB, calcula el SHA-256 y lo registra. Si ya había un PDF, lo
   reemplaza y borra el anterior; un archivo inválido se elimina de Storage y se conserva el anterior.

## Contratos: rutas propuestas todavía no implementadas (US-05)

`POST /contratos/:id/enviar` sigue **propuesta**.

**`ContratoResumenResponse`** (`GET /inmuebles/:id/contratos`, **implementado**, US-43): una fila del
listado de contratos de **una propiedad** del locador (su historial). Bearer + rol locador. **Sin la
oferta** (estado 1), sin los de baja lógica (`activo = false`) y sin DNI ni contacto. No hay un listado
general de todos los contratos del locador. No trae la propiedad: es la de la ruta.

```json
{
  "id": 207,
  "codigo": "CT-2026-0207",
  "estado": "pendiente_firma",
  "locatario": { "nombre": "Julieta", "apellido": "Peralta" },
  "monto_actual": 385000,
  "fecha_inicio_contrato": "2026-10-01",
  "fecha_fin_contrato": "2029-09-30",
  "indice": "ICL",
  "proximo_ajuste": "2027-04-01",
  "id_solicitud": 31,
  "firmas": {
    "registradas": true, "faltan": 1, "firmado_por_todos_el": null,
    "firmantes": [
      { "rol": "locador", "nombre": "Carlos", "apellido": "Propietario", "estado": "firmado", "fecha_firma": "2026-10-02T09:15:00+00:00", "fecha_rechazo": null, "motivo_rechazo": null },
      { "rol": "locatario", "nombre": "Julieta", "apellido": "Peralta", "estado": "pendiente", "fecha_firma": null, "fecha_rechazo": null, "motivo_rechazo": null }
    ]
  },
  "pdf": { "nombre": "contrato.pdf", "tamano_bytes": 482113, "subido_en": "2026-10-01T10:00:00+00:00", "url": "https://…" }
}
```

- **Respuesta (`data`):** `{ contratos, solicitud_para_contrato }`. Lo de arriba es cada elemento de
  `contratos`.
- `solicitud_para_contrato`: id de la solicitud **aceptada** de la propiedad que **todavía no originó un
  contrato** (misma regla que `POST /contratos`). Con un id, el front ofrece "Iniciar contrato" y manda ese
  `id_solicitud`; con `null`, el acceso a las solicitudes de la propiedad. Es `null` también si la propiedad
  ya tiene un contrato en curso (borrador, pendiente de firma o vigente). Solo se acepta una solicitud por
  propiedad (ver `PATCH` de aceptar, 409 `PROPIEDAD_CON_SOLICITUD_ACEPTADA`).
- **Errores:** 400 (`:id` inválido), 401, 403 (no es locador) y **404** si la propiedad no existe, no es
  del locador o está dada de baja (**uno solo**, sin distinguir). Una propiedad sin contratos responde
  200 con `[]`.
- `estado`: `borrador`, `pendiente_firma`, `vigente` o `finalizado`.
- `codigo`: `null` en los borradores (se asigna al enviar a firmar). `locatario`: `null` si no hay uno cargado.
- `indice`: `sin_ajuste`, `ICL`, `IPC` o `CAC`. `proximo_ajuste`: `null` si no hay ajuste (sin índice,
  finalizado, sin fecha de inicio) o si ya no quedan antes del fin.
- `monto_actual`: el `monto_nuevo` del último `ajuste_contrato`; si no hubo, el inicial (en un borrador
  sin monto, `null`).
- `firmas` (mismo formato y reglas que en el detalle, `ContratoDetalleResponse.firmas`): con el contrato
  **pendiente de firma**, quién firmó (`fecha_firma` con fecha y hora) y quién falta (`faltan`); con el
  **vigente**, `firmado_por_todos_el`. `null` en **borrador** y **finalizado**. De los garantes solo
  viene nombre y apellido. Si no hay registro de las firmas (contrato anterior a RentAR),
  `registradas: false` y nada inventado.
- `pdf` (igual que en el detalle): URL firmada que **vence a los 5 minutos** del mismo archivo; sirve para
  paginarlo en un visor y para descargarlo. No hay endpoint de descarga aparte; el front pide el detalle
  de nuevo si la URL venció. Las cláusulas viven dentro del PDF (no hay tabla de cláusulas).
- **Orden:** el más reciente primero por `fecha_inicio_contrato`; los borradores sin fecha van arriba.
- **Nombres de campo:** `fecha_inicio_contrato` / `fecha_fin_contrato` (como `ContratoBorradorResponse`),
  distintos de `fecha_inicio` / `fecha_fin` de la propuesta anterior del front.

**`ContratoDetalleResponse`** (`GET /contratos/:id/detalle`, **implementado**, US-42). Bearer + rol
locador. Es una ruta aparte de `GET /contratos/:id` (que sigue sirviendo el alta, US-05).

```json
{
  "id": 207, "codigo": "CT-2026-0207", "estado": "pendiente_firma", "id_solicitud": 31,
  "inmueble": { "id": 8, "direccion": "Rondeau", "numero": 480, "piso": "PB", "barrio": "Güemes", "ciudad": "Córdoba" },
  "locador":   { "id": 1, "nombre": "Carlos", "apellido": "Propietario", "numero_documento": "30111222", "email": "…", "telefono": "…" },
  "locatario": { "id": 23, "nombre": "Julieta", "apellido": "Peralta", "numero_documento": "42384425", "email": "…", "telefono": null },
  "garantes": [{ "id": 1, "nombre": "Hugo", "apellido": "Peralta", "dni": "14902338", "email": "hugo@example.test" }],
  "condiciones": {
    "fecha_inicio_contrato": "2026-10-01", "fecha_fin_contrato": "2029-09-30", "duracion_meses": 36,
    "monto_inicial": 385000, "monto_actual": 385000, "deposito": 385000, "dias_para_vencimiento": 10,
    "indice": { "id": 1, "descripcion": "ICL (Índice de Contratos de Locación)" }, "frecuencia_ajuste": "semestral",
    "medios_pago": [{ "id": 1, "nombre": "Transferencia bancaria" }], "dias_gracia": 3, "interes_por_dia": 0.5
  },
  "calendario_ajustes": [
    { "fecha": "2026-10-01", "tipo": "inicio", "monto": 385000 },
    { "fecha": "2027-04-01", "tipo": "ajuste", "monto": null }
  ],
  "firmas": {
    "registradas": true, "faltan": 2, "firmado_por_todos_el": null,
    "firmantes": [
      { "rol": "locador", "nombre": "Carlos", "apellido": "Propietario", "estado": "firmado", "fecha_firma": "2026-11-03T14:22:10+00:00", "fecha_rechazo": null, "motivo_rechazo": null },
      { "rol": "locatario", "nombre": "Julieta", "apellido": "Peralta", "estado": "pendiente", "fecha_firma": null, "fecha_rechazo": null, "motivo_rechazo": null }
    ]
  },
  "pdf": { "nombre": "contrato.pdf", "tamano_bytes": 482113, "subido_en": "2026-11-03T14:22:10+00:00", "url": "https://…" },
  "acciones": { "modificar": true, "firmar": false, "finalizar": false, "descargar_pdf": true }
}
```

- **Acceso:** un contrato ajeno, inexistente o dado de baja es **404** "No encontramos este contrato.",
  sin distinguir. **Un borrador no tiene detalle:** responde **409** con `codigo: "CONTRATO_BORRADOR"` y el front retoma el alta (US-06) con `GET /contratos/:id`. Nunca devuelve las ofertas (estado 1).
- **"Sin dato":** todo lo que no está registrado (contratos anteriores a RentAR) viaja en `null` (o `[]`
  para `medios_pago`); el front muestra "Sin dato". Nunca se inventa.
- **Firmas:** `firmantes` trae locador, locatario y garantes. `estado`: `pendiente`, `firmado`,
  `rechazado` (con `motivo_rechazo`) o `sin_registro` (la base guarda `desconocido`: contrato anterior a
  RentAR). `firmas.registradas = false` si algún firmante está `sin_registro` → el front indica que no hay
  registro de las firmas. `faltan`: firmantes que aún no firmaron, solo con el contrato `pendiente_firma`
  (si no, `null`). `firmado_por_todos_el`: fecha y hora de la última firma, solo con el contrato `vigente`
  y todas las firmas registradas (el front muestra "Firmado por todas las partes el dd/mm/aaaa").
- **Calendario:** `null` si el contrato es "Sin ajuste" (el front no lo muestra). Si no, el primer ítem
  es el inicio y siguen las fechas de ajuste hasta `fecha_fin_contrato`, según `frecuencia_ajuste`.
  `monto: null` = "a definir" (ajuste futuro); un ajuste ya aplicado (`ajuste_contrato`) trae su monto.
  **El front lo usa desde el 07/12 (COB-01):** `CalendarioAjustes` muestra las fechas y los montos del back
  (`contrato.adapter.ts#detalleDeLocadorDeDto` → `calendarioAjustes`) y "a definir" solo donde `monto` es `null`.
- **Monto:** `monto_actual` = `monto_nuevo` del último ajuste aplicado; si no hubo, `monto_inicial`.
- **Acciones:** `modificar` y `firmar` solo con el contrato `pendiente_firma` (`firmar`, además, si el locador
  no firmó todavía); `finalizar` si el contrato está vigente; `descargar_pdf` si el contrato tiene archivo. Las acciones en sí son de US-06 y US-07.
- **PDF / documento:** `pdf.url` es una URL firmada (vence a los 5 minutos) del mismo archivo; sirve para
  paginarlo en un visor y para descargarlo. No hay endpoint de descarga aparte; el front pide el detalle
  de nuevo si la URL venció. Las cláusulas viven dentro del PDF (no hay tabla de cláusulas).
- **Historial:** fuera de alcance, no se implementó (se quitó de la US-42).

**`POST /contratos/:id/enviar`** (propuesto): valida lo obligatorio y que el **PDF esté cargado**
(responde 400 con el primer error), pasa a `pendiente_firma`, asigna el código `CT-AAAA-NNNN`
(correlativo por año) y lo deja inmutable. **No toca el inmueble** (sigue publicado, decisión del PO).
Responde `{ id, codigo, estado: "pendiente_firma" }`.

## Firma de contratos (Sprint 4, US-07) · IMPLEMENTADO con DocuSign

La firma es **embebida** en DocuSign (sandbox por ahora): el back crea el sobre, y para firmar le
devuelve al cliente una **URL de DocuSign** a la que se redirige. No se manda ningún mail. Plan y
decisiones: [`paso_paso_docusing.md`](../paso_paso_docusing.md). El detalle del locador es
`GET /contratos/:id/detalle` (US-42) y el del locatario, `GET /alquileres-locatario` (US-27).
Todas con **Bearer** (el usuario sale del token), salvo las del garante y el webhook.

> NOTA (cambios respecto de lo que decía este documento hasta el 06/11, a confirmar con el PO):
> - **Los garantes sí firman** (revierte la decisión del 05/11). No son usuarios de la plataforma:
>   firman con un **enlace temporal de RentAR** que genera el locador.
> - **Se registra la IP** de cada firma (la informa DocuSign). Revierte "US-07 no lleva registro de IP".
> - **Solo el locador y el locatario pueden rechazar.** El garante no.
> - **Rechazar devuelve el contrato a borrador** (borra las firmas, anula el sobre y conserva el `codigo`).
>   Antes "no cambiaba el estado".
> - **Se eliminó `/reenviar`** y `fecha_ultima_invitacion`: no hay invitaciones por mail.

| Método y ruta | Quién | Body | Respuesta (`data`) | Errores |
|---|---|---|---|---|
| `GET /alquileres-locatario[?estado=]` | locatario | `estado` opcional | `AlquilerLocatarioItemDTO[]` | 400, 401 |
| `POST /contratos/:id/enviar` | **solo el locador** | `{ "confirma_revision": true }` | 200 `{ id, codigo, estado: "pendiente_firma" }`. Asigna `CT-AAAA-NNNN`, arma la hoja de firmas y crea el sobre | 400, 403, 404, **409** (el contrato no está completo o no es borrador), 502 (DocuSign) |
| `POST /contratos/:id/firmar` | locador o locatario | `{ "acepta_condiciones": true }` | 200 `{ url }`: la URL de firma de DocuSign (dura pocos minutos, un solo uso) | 400 `FALTA_ACEPTAR_CONDICIONES`, 404 (no existe o no es parte; sin 403), **409** `CONTRATO_NO_PENDIENTE`, `YA_FIRMO`, `SOBRE_NO_DISPONIBLE`, 502 |
| `POST /contratos/:id/rechazar` | locador o locatario | `{ "motivo"?: string \| null }` (hasta 300) | 200 `{ id, estado: "borrador" }` | 400 `MOTIVO_MUY_LARGO`, 404, **409** `CONTRATO_NO_PENDIENTE`, `YA_FIRMO` (quien ya firmó no rechaza), `SOBRE_NO_DISPONIBLE`; **502 `FIRMAS_NO_VERIFICADAS`** (desde 5dd1274 sincroniza con DocuSign antes de actuar; si no responde, no cambia nada). El front lo muestra con texto propio (`contrato.adapter.ts#errorDeContrato`, CON-09) |
| `POST /contratos/:id/reabrir` | solo el locador | — | 200 `ContratoBorradorResponse`. Además **anula el sobre** en DocuSign | 409 con `codigo`; **502 `FIRMAS_NO_VERIFICADAS`** si DocuSign no responde al sincronizar (texto propio en el front, CON-09) |
| `POST /contratos/:id/garantes/:idGarante/enlace-firma` | solo el locador | — | 200 `{ url, vence_en }`. El enlace se muestra una sola vez (la base guarda su hash) y vence a las **48 h**; uno nuevo invalida el anterior | 403, 404, **409** |
| `GET /firma-garante/:token` | **público** (sin Bearer) | — | 200 `{ garante, contrato, vence_en }` | **404 uniforme** si el enlace es inválido, venció o ya se usó; 429 |
| `POST /firma-garante/:token/firmar` | **público** | `{ "acepta_condiciones": true }` | 200 `{ url }` | 400 `FALTA_ACEPTAR_CONDICIONES`, 404 uniforme, 409 `SOBRE_NO_DISPONIBLE`, 429, 502 |
| `POST /webhooks/docusign` | **DocuSign** (HMAC, sin Bearer) | notificación de Connect | 200 | 401 firma inválida; 500 para que DocuSign reintente |

Los 409 llevan un `codigo` en el cuerpo (ver Swagger: `http://localhost:3000/api/v1/docs`).

**Cómo funciona**

| Paso | Qué pasa |
|---|---|
| Enviar | El locador confirma. El back asigna el código, agrega una página de firmas al PDF (el original no se toca) y crea el sobre en DocuSign con un firmante por parte. El contrato pasa a `pendiente_firma`. |
| Firmar | Las partes firman **en paralelo**. El back devuelve la URL de DocuSign; el cliente redirige. Al terminar, DocuSign vuelve a `/panel/contratos/{id}` (locador), `/panel/alquiler?contrato={id}` (locatario) o `/firma-garante/{token}` (garante). |
| Fuente de verdad | El **webhook** de DocuSign solo avisa. El back consulta a DocuSign el estado real del sobre y concilia la base (funciones SQL idempotentes). Cada aviso se guarda en `docusign_evento`. |
| IP | Se toma de los eventos de auditoría de DocuSign al registrar cada firma. |
| Última firma | Cuando firman todos, en una transacción: el contrato pasa a `vigente`; el inmueble, a **alquilado**; las solicitudes `pendiente` pasan a `rechazada` ("La propiedad ya fue alquilada."); se anulan los enlaces de garante. Después se descarga y guarda el **PDF firmado** (con certificado), con reintento si falla. |
| Rechazar | Cambia la base (borrador, firmas borradas) y después anula el sobre. Quien ya firmó no puede rechazar. El motivo queda solo en `docusign_evento.payload`. |
| Modificar (`/reabrir`) | Mientras el locatario no haya firmado. Vuelve a borrador, borra firmas, anula el sobre y **conserva el `codigo`**. |

Los criterios que son solo de interfaz (leer hasta la última página, la casilla, la confirmación, el
aviso de firma simulada) los resuelve el front; el back solo exige `acepta_condiciones: true`.

**Variables de entorno nuevas** (`apps/api/.env.example`): `DOCUSIGN_INTEGRATION_KEY`,
`DOCUSIGN_USER_ID`, `DOCUSIGN_ACCOUNT_ID`, `DOCUSIGN_PRIVATE_KEY`, `DOCUSIGN_OAUTH_HOST`,
`DOCUSIGN_BASE_URL`, `DOCUSIGN_CONNECT_HMAC_KEY`, `DOCUSIGN_WEBHOOK_URL`, `WEB_URL`.

**Migraciones** (en este orden): `20261107000000_us07_docusign`, `…01_us07_enlace_garante`,
`…02_us07_webhook`, `…03_us07_reabrir_limpia_sobre`, `…04_us07_pdf_firmado_datos`.

**Verificado en el sandbox (09/11):** enviar un contrato real (5 firmantes), firma embebida del locador y
de un garante (enlace temporal), posición de los cuadros de firma en la hoja, la IP de la firma (la informa
DocuSign en `audit_events`). En Vercel (10/11): aviso real de DocuSign con HMAC, registro de las firmas de locador,
locatario y un garante (con IP y hash), y la URL del webhook leída de `DOCUSIGN_WEBHOOK_URL`.

**Limitación abierta:** la pantalla de firma de DocuSign **sí le permite declinar al garante** (se ve en la
pantalla embebida, a veces dentro de un menú). El garante no tiene ruta de rechazo en RentAR, pero desde
DocuSign puede rechazar igual: un solo "declinado" deja el sobre inutilizable y el webhook pasa el contrato
a borrador (igual que `/rechazar`). **Decisión (10/11): el rechazo se hace solo desde la app** (`/rechazar`).
DocuSign **no tiene un ajuste de cuenta** para quitar "declinar" (Signing Settings solo ofrece "Require a
reason when a recipient declines to sign", que no la oculta). La única vía conocida es una propiedad de
*branding* (`DocuSign_DeclineAllow=false` en el archivo de recursos de firma) que DocuSign tiene que habilitar
en la cuenta y que, según foros, no siempre funciona: sin confirmar. Mientras tanto, el webhook trata un
"declinado" como un rechazo (contrato a borrador).

## Alquileres del locatario (Sprint 3, US-27)

`GET /alquileres-locatario` y `GET /alquileres-locatario/:idContrato` están implementados en el
backend con Bearer y alcance derivado del usuario autenticado. La ruta `/mis-alquileres` no cambia:
sigue listando propiedades del locador. **El front está conectado** (27/10, `feature/vistas`):
`contratos.service.ts` (`listarMisAlquileres`, `contarMisAlquileres` y `getMiAlquiler`),
`contrato.adapter.ts` (`alquilerResumenDeItem`, `miAlquilerDeDetalle` y `errorDeMiAlquiler`) y los
DTO en `backend-dtos.ts` ("Alquileres del locatario"). Las rutas propuestas `GET /contratos?rol=locatario`
y `GET /contratos/:id` ya no se usan para US-27 (siguen propuestas para US-05 y US-07, del lado del locador).

| Método y ruta | Auth / alcance | Respuesta (`data`) | Errores |
|---|---|---|---|
| `GET /alquileres-locatario?estado=` | Bearer | `AlquilerLocatarioItemDTO[]` | 400, 401 |
| `GET /alquileres-locatario/:idContrato` | Bearer | `DetalleAlquilerLocatarioDTO`: contrato, inmueble, locador, condiciones, fechas, medios de pago, garantes, estado de firmas y `puede_firmar`; el PDF se devuelve como URL firmada temporal si está almacenado | 400 ID inválido y 404 → el front muestra el mismo "No encontramos este alquiler"; 401 |

**Cómo usa el front cada campo** (decisiones del PO para la conexión):

- `codigo`: se muestra tal cual. Hoy es `String(id)`; falta el formato `CT-AAAA-NNNN` de US-05.
- `locador.telefono`: mismo criterio que el perfil (con código de país, E.164; sin él, tal cual).
- `inmueble.foto_principal`: directo al bucket, como las tarjetas.
- `fecha_proximo_vencimiento_pago` (con el contrato vigente, sale de `periodo_cobro`: el primero sin pagar que
  no venció) y `fecha_proximo_ajuste`: "Lo que viene" usa esas fechas y cuenta
  los días con el "hoy" del front. El monto del próximo ajuste se muestra "a definir". Sin índice (`indice_ajuste`
  en `null`), no se muestra la fecha del ajuste.
- `fecha_ultimo_ajuste` + `monto_actual` (07/12, COB-01): "Lo que viene" dice "ajustado el dd/mm" y el
  calendario de la ficha muestra el monto en esa fila. **Esta ruta no manda `calendario_ajustes`:** los demás
  ajustes van "a definir" (pedido para backend: sumarlo, como en `/contratos/:id/detalle`).
- `dias_para_vencimiento`: en las condiciones, "Vence a los N días de cada período" (no hay "día de
  pago" fijo; ver HANDOFF §7, US-05).
- `firmas[]`: se muestran el locador y el locatario. Los garantes se descartan de las firmas (se ven
  como datos). Un estado `desconocido` en cualquiera de los dos → "Todavía no hay registro del estado
  de cada firma".
- `puede_firmar`: desde US-07 con DocuSign es real: `true` si el contrato está pendiente de firma, ya
  tiene sobre y el locatario no firmó. El front puede mostrar "Firmar contrato" y "Rechazar".
- `garantes[]` y `firmas[]` (tipo `garante`) ahora vienen de la tabla `garante`, con su estado de firma y
  sin DNI (cierra S4-4).
- `pdf_url`: "Descargar PDF" abre ese archivo; en `null`, el botón queda deshabilitado con "El PDF
  todavía no está disponible".

**Brechas** (detalle en HANDOFF §7, US-27): acciones de firma (US-07); código `CT-AAAA-NNNN`; día de pago fijo vs. plazo en días; `contrato_x_usuario` que el alta
de contratos todavía no crea; usuario de prueba con contratos en Supabase Auth (HANDOFF §9).

- El acceso se limita por `contrato_x_usuario` con `tipo_firmante = 2`; no se acepta un ID de usuario enviado por el cliente.
- La API devuelve fechas ISO, no días restantes; el frontend calcula los días. El vencimiento usa `dias_para_vencimiento` desde la fecha de disponibilidad del monto. La mora queda fuera de esta iteración.
- La firma del locatario se habilita si el contrato está pendiente de firma, tiene sobre en DocuSign y el locatario sigue pendiente (US-07; ya no se exige la "conformidad" de las dos partes). Con el contrato vigente o finalizado, `pdf_url` es el documento **firmado** (mientras no se guarde, el original).
- Requiere aplicar la migración `20261026000000_us27_alquileres_locatario.sql`. El alta actual de propiedades crea contratos de oferta, pero no asigna locatario; las relaciones deben generarse al formalizar el contrato en los flujos de US-05/US-07.

## Consulta de cobros (US-09)

US-09 se implementa en el backend como consulta de períodos, pagos y detalle. No reemplaza ni modifica
el `GET/POST /cobros-locador` de registro de US-08, ni genera el PDF de US-10. `/panel/cobros` está
conectada desde la Tanda 4 del Sprint 4 y `/panel/pagos`, desde la Tanda 5. El panel del locador lee
`GET /cobros-locador/historial` y el del locatario, `GET /cobros-locatario`.

| Método y ruta | Auth / alcance | Respuesta (`data`) | Errores |
|---|---|---|---|
| `GET /cobros-locador/historial` | Bearer + rol locador; períodos de propiedades propias | `HistorialCobrosLocadorResultadoDTO`: períodos ordenados vencidos → pendientes → pagados, indicadores sobre el conjunto filtrado y paginación | 400 filtros inválidos; 401; 403 |
| `GET /cobros-locatario` | Bearer; solo contratos donde el usuario es `tipo_firmante = 2` | `PagosLocatarioResultadoDTO`: período pendiente/vencido más antiguo separado, `periodos_no_pagados` y `total_periodos_no_pagados` (7e25426), pagos históricos, resumen anual | 400 filtros inválidos; 401 |
| `GET /cobros/:id` | Bearer; locador propietario o locatario principal del contrato | `DetalleCobroConsultaDTO`: cargos, totales, saldo, cobros, enlace de US-10 e historial del período | 400 ID inválido; 401; 404 único para período inexistente o ajeno; 500 si falla consulta/Storage |

Filtros de historial del locador: `estado` (`todos`, `pendiente`, `vencido`, `pagado`), `id_inmueble`,
`periodo`, `desde`, `hasta`, `page` y `limit`. Filtros de pagos del locatario: `anio` (filtra el año
del período), `estado`, `medio`, `page` y `limit`. El resumen anual del locatario agrupa dinero por
`fecha_cobro`, que puede corresponder a un año distinto del período; `pagos_a_termino` es la cantidad
de cobros hechos hasta el vencimiento.

Los períodos visualmente vencidos se calculan con la fecha actual sin actualizar la base. La mora
reutiliza `calcularInteresesMora` de US-08; no se suman expensas. La ruta de detalle autoriza el
recurso dentro de la consulta y firma el adjunto original solo después de autorizarlo. Nunca devuelve
`comprobante_storage_path`. El enlace de PDF apunta a US-10 y no genera otro archivo.

La tabla append-only `periodo_cobro_evento` se pobla desde triggers en las inserciones de período,
cobro y transición a pagado; la migración incluye backfill idempotente para los registros existentes.
El bucket privado `comprobantes-cobros` ya existe en Supabase y no requiere cambios en esta migración.
`supabase/migrations/20261104000000_us09_consultar_cobro.sql` **está aplicada** (verificado el 08/12:
`periodo_cobro_evento` existe y `GET /cobros/1` responde 200).

## Reclamos (Sprint 5, US-14 a US-18)

Existen en el back desde el 24/11 (`develop` 6f9711c, `apps/api/src/routes/v1/reclamos.routes.ts`) y se
probaron en real ese día. Service: `apps/web/src/services/reclamos.service.ts`; adaptador:
`services/adapters/reclamo.adapter.ts`. Brechas: HANDOFF §7, "US-14 a US-18".

| Método y ruta | Auth | Estado | US | Service | Body / query | Respuesta (`data`) |
|---|---|---|---|---|---|---|
| `GET /reclamos/tipos` | Bearer | conectado | US-14 | `reclamos.service#getTiposReclamo` | — | `TipoReclamo[]` (`{ id, nombre, descripcion }`, 5 tipos) → `tiposDeReclamoDeDto` |
| `GET /reclamos?rol=locador\|locatario` | Bearer + rol | conectado; parcial | US-15 | `reclamos.service#listarReclamos` | `rol` (sale del rol activo). **No se manda `estado`**: no filtra (R-2) | `ReclamoResponse[]` → `reclamoDeDto`. `[]` sin reclamos. 403 sin el rol |
| `GET /reclamos/:id` | Bearer | conectado (Tanda B) | US-15 a US-18 | `reclamos.service#getReclamo` | — | `ReclamoResponse` (con `id_conversacion`, fotos, inmueble con `foto_principal`, locador y locatario). 400 / 403 / 404 → "No encontramos este reclamo" |
| Storage `fotos-reclamos` | sesión de Supabase | conectado | US-14 | `reclamos.service#registrarReclamo` (`shared/fotosStorage.ts`) | `<auth.uid>/<uuid>.<jpg\|png>`, hasta 350 KB | URL pública |
| `POST /reclamos` | Bearer + rol `locatario` | conectado; parcial | US-14 | `reclamos.service#registrarReclamo` | `{ id_inmueble, id_tipo_reclamo, mensaje, fotos: [{ url, peso_kb, formato, orden }] }`, sin `titulo`. `orden` arranca en 1 (08/12, REC-07) | `ReclamoResponse` (estado `pendiente`, con `id_conversacion`). 400 validación; 403 `SIN_CONTRATO_VIGENTE`; **500 con más de 1000 caracteres** (R-1) |
| `GET /alquileres-locatario` | Bearer | conectado | US-14 | `reclamos.service#getPropiedadesParaReclamo` | — | Se filtran los `vigente` para el selector de propiedad |
| `PATCH /reclamos/:id/resolver`, `/cancelar` | Bearer + rol `locatario` (el autor) | conectado (Tanda B) | US-16, US-17 | `reclamos.service#resolverReclamo`, `#cancelarReclamo` | — | `ReclamoResponse`. 409 `ESTADO_INVALIDO`: el service relee el reclamo y avisa cómo quedó |
| `GET /mensajes/conversaciones/:id/mensajes` | Bearer (participante) | conectado (Tanda B, chat del reclamo) | US-18, US-24 | `mensajes.service#getMensajes` | — | `MensajeResponse[]` (hasta 100) → `mensajeDeDto` |
| `POST /mensajes/conversaciones/:id/mensajes` (responder y enviar) | Bearer (participante) | conectado (Tanda B) | US-18, US-24 | `reclamos.service#responderReclamo`, `mensajes.service#enviarMensaje` | `{ contenido }` | `MensajeResponse`. Con el reclamo abierto y el locador, pasa a `en_proceso` solo. 400 `ESTADO_INVALIDO` (no 409) si el reclamo ya está cerrado |
| `DELETE /mensajes/:id` | Bearer (quien lo mandó) | conectado (Tanda B) | US-24 | `mensajes.service#eliminarMensaje` | — | `{ id }`. 403 si es ajeno |
| `GET /mensajes/conversaciones` | Bearer | conectado (Tanda C); parcial | US-24 | `mensajes.service#listarConversaciones` | — | `ConversacionResumen[]` → `conversacionDeDto`. Trae las de reclamo (R-3): las filtra el adaptador. Sin inmueble (R-6) |
| `GET /mensajes/conversaciones/:id` | Bearer (participante) | conectado (Tanda C) | US-24 | `mensajes.service#getConversacion` | — | `ConversacionDetalle` (con la dirección, sin foto). Una de reclamo se muestra como no encontrada |
| `POST /mensajes/conversaciones` | Bearer | conectado (Tanda C) | US-24 | `mensajes.service#iniciarConversacion` | `{ id_destinatario, asunto: 'Consulta por <dirección>', tipo_tema, id_inmueble?, primer_mensaje }`. `tipo_tema`: `'inmueble'` con propiedad y `'general'` sin ella (08/12, MSJ-06; antes iba siempre `'inmueble'`) | `ConversacionResponse`. 403 `REQUIERE_CONTRATO_VIGENTE` → "No podés iniciar una conversación con …". El back reusa la activa (UNIQUE, R-8 resuelta); el front igual busca antes una existente. |
| `GET /mis-alquileres` (destinatarios del locador) | Bearer + rol `locador` | conectado (Tanda C) | US-24 | `mensajes.service#getDestinatarios('locador')` | — | Las alquiladas con `contrato.locatario`. Tarda 15 s (S4-21): se pide al abrir el modal y se guarda mientras la página esté abierta |
| `GET /alquileres-locatario` (destinatarios del locatario) | Bearer | conectado (Tanda C) | US-24 | `mensajes.service#getDestinatarios('locatario')` | — | Los locadores de los contratos no finalizados |
