# Handoff a backend — RentAR, Sprint 1

Documento de entrega del frontend (`apps/web`) para el equipo de backend (`apps/api`, Express +
Swagger) y de base de datos (`supabase/`). Explica cómo se autentica el front, qué pantalla está
conectada a qué endpoint y qué le falta todavía a la API o a la base para cubrir las User Stories
del Sprint 1.

Estado a la fecha de la rama `feature/conexion-back` (26/09/2026). Lista de endpoints con body y
respuesta: [`api-endpoints.md`](api-endpoints.md).

## 1. Qué hay, y los dos modos del front

| US (Sprint 0) | Pantalla | Ruta | Con el back real |
|---|---|---|---|
| US-19 Registrar usuario | Registro en un paso (sin rol: toda cuenta nueva es locataria) | `/registro` | Conectado |
| US-39 Iniciar y cerrar sesión | Login, "Cerrar sesión" del UserMenu y Header público con sesión | `/login`, Header | Conectado (Supabase Auth + `/usuarios/me`) |
| US-34 Consultar propiedades a alquilar | Búsqueda con filtros, orden y paginación, y la landing | `/buscar`, `/` | Parcial (faltan datos en `/disponibles`) |
| US-02 Consultar mis propiedades | Listado del locador | `/panel/propiedades` | Parcial (faltan locatario, pagos, reclamos) |
| US-01 Registrar mis propiedades | Alta en 5 pasos, para cualquier usuario con sesión | `/panel/propiedades/nueva` | Parcial (espera el bucket de fotos y el cambio de roles de Thiago) |
| US-04 Eliminar mis propiedades | Baja lógica de una propiedad desde su detalle | `/panel/propiedades/[id]` | Parcial (conectada el 09/10; el back no mira el contrato vigente ni cancela solicitudes, §7) |
| — (inicio del locador) | Panel de inicio | `/panel` | Parcial (conteos reales; el resto, vacío) |
| — (inicio del locatario) | Versión mínima: buscar o publicar | `/panel` | No usa datos del back (solo el nombre) |

El front tiene dos modos, según `NEXT_PUBLIC_USE_MOCKS` (`apps/web/.env.local`):

- **Modo mock** (`true`, por defecto): los datos salen del elenco (`apps/web/src/lib/mocks/`) y lo
  que se crea se guarda en el `localStorage` del navegador (`rentar:mock:*`). La sesión es una
  cookie `rentar_session` con `{ userId, activeRole }`. "Hoy" es el 23/09/2026. Contraseña del
  elenco: `Rentar2026`. No se llama a la API ni a Supabase.
- **Modo real** (`false`): los services llaman a `apps/api` y la sesión es la de **Supabase Auth**
  (sección 2).

## 2. Autenticación con Supabase

**`x-user-id` ya no existe.** Ni el front lo manda ni el back lo lee. Así funciona ahora:

1. **Login** (US-39): el front llama a Supabase Auth directo, con
   `supabase.auth.signInWithPassword({ email, password })`. `apps/api` no tiene ruta de login ni de
   logout (lo definió backend).
2. **Perfil:** con la sesión abierta, el front pide `GET /api/v1/usuarios/me`, que devuelve
   `{ id, nombre, apellido, email, numero_documento, telefono, fecha_nacimiento, roles }`
   (el front hoy usa solo `id, nombre, apellido, email, roles`). Los roles salen **solo** de ahí: si `/me` falla, el
   front cierra la sesión de Supabase y muestra el error, sin deducir roles de otro lado.
3. **Cada request a la API** lleva `Authorization: Bearer <access_token>`. El `apiClient`
   (`apps/web/src/services/shared/apiClient.ts`) le pide a Supabase la sesión vigente **antes de cada
   request** (`getSession()`), así nunca viaja un token vencido: el token dura 1 hora y Supabase lo
   renueva solo con el refresh token. El front no guarda el token aparte.
4. **Excepción:** `POST /registrar-usuario` va **sin** token (`auth: false` en el `apiClient`): es
   público y la cuenta todavía no existe.
5. **Back:** `authenticateGateway` valida el token contra el JWKS del proyecto
   (`config/supabase-jwt.ts`) y resuelve el usuario por `usuario.auth_user_id`.
6. **Logout:** `supabase.auth.signOut()` (alcance global: revoca el refresh token). Si falla la red,
   se cierra igual la sesión local. Después, recarga completa en la landing.
7. **Protección de `/panel/*`:** `apps/web/src/proxy.ts` (Next.js 16 renombró `middleware.ts` a
   `proxy.ts`) lee la sesión de las cookies con `@supabase/ssr`, la verifica con `getClaims()` y, si
   no hay sesión o no se puede renovar, manda a `/login?next=<ruta>`.

Detalles que importan para backend:

- **La sesión vive en cookies** (`sb-<proyecto>-auth-token`, las maneja `@supabase/ssr`), no en
  `localStorage`, para que el proxy la lea del lado del servidor.
- **Un 401 de la API** se muestra como "Tu sesión venció. Volvé a iniciar sesión para seguir.": el
  texto técnico del back ("el token de Supabase no es válido") no le sirve al usuario.
- **El front nunca consulta tablas con `supabase-js`.** RLS está activo en todas las tablas y sin
  políticas: todo dato pasa por la API. Supabase se usa solo para Auth (y, cuando exista el bucket,
  para subir fotos a Storage).
- **Claves:** el front usa solo la **publicable** (`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`). La
  `SUPABASE_SECRET_KEY` es exclusiva de `apps/api`.
- **Registro:** el back crea la cuenta ya confirmada (`email_confirm: true`), así que después del
  201 el front inicia sesión solo con las mismas credenciales (sin guardarlas).

### Roles: todos empiezan como locatarios (regla del equipo, 27/09/2026)

1. **Registro:** no se elige rol. `POST /registrar-usuario` va sin `rol` y el back registra a todos
   como locatario (ya lo hace: `ROL_LOCATARIO_ID`). El PR #2, que aceptaba `rol`, se cerró sin
   mergear.
2. **Publicar:** cualquier usuario con sesión puede usar el alta (`/panel/propiedades/nueva`). Mis
   propiedades (`/panel/propiedades`) sigue siendo solo para locadores.
3. **Al publicar la primera propiedad**, el back le suma el rol locador a la cuenta.
4. **Locador abarca a locatario:** para una cuenta locadora, `/usuarios/me` devuelve
   `["locador", "locatario"]`.
5. **Después del 201**, el front vuelve a pedir `/usuarios/me` sin cerrar sesión
   (`useAuth().refrescarUsuario('locador')`). Si ya tiene el rol, queda locador como rol activo y
   aparecen "Viendo como" y Mis propiedades.

**En el back desde el 29/09 (`develop` d88deca):** `POST /inmuebles` ya no exige el rol locador y
la función `registrar_propiedad_completa` (migración `20260928000000_us01_registro_atomico.sql`) crea
inmueble, fotos, tags, contrato y medios de pago en una transacción y le suma el rol locador al
usuario (`usuario_x_rol`, `ON CONFLICT DO NOTHING`). **Probado en real el 29/09:** una cuenta nueva
pasa de `["locatario"]` a `["locatario", "locador"]` y la propiedad aparece en `/mis-alquileres`.
El front conserva como respaldo el mensaje del 403 y el éxito sin "Ir a mis propiedades".

## 3. Mapa del frontend

| Carpeta | Qué contiene |
|---|---|
| `apps/web/src/services/` | **La única frontera con el backend.** Un archivo por módulo (`auth`, `usuarios`, `propiedades`, `solicitudes`, `panel`). Cada función tiene rama mock y rama real. Ver su `README.md`. |
| `apps/web/src/services/shared/` | `apiClient.ts` (cliente HTTP único, con el Bearer), `config.ts` (flag de mocks, URL de la API y las dos variables de Supabase), `errors.ts` (`ServiceError`), `mockStore.ts`, `backend-dtos.ts` (copias de DTOs del back), `session.ts`. |
| `apps/web/src/services/adapters/` | Traducen DTO del back ↔ tipo de vista, campo por campo, con lo que falta marcado como `TODO(backend)` / `TODO(db)`. |
| `apps/web/src/lib/auth/` | `AuthProvider` (usuario y rol activo), `session-cookie.ts` (`rentar_session`), `redirect.ts` (`?next=`) y `supabase/` (clientes de navegador, de servidor y de proxy). |
| `apps/web/src/lib/imagenes/` | `useFotoConRespaldo`: si una foto no carga, se muestra el placeholder. |
| `apps/web/src/proxy.ts` | Protege `/panel/*` (modo mock: cookie `rentar_session`; modo real: sesión de Supabase). |
| `apps/web/src/lib/mocks/` | El elenco del modo mock. Solo lo importan los services. |
| `packages/shared-types/` | Modelos del back (arriba de `src/index.ts`) + tipos de vista del front. Ver su `README.md`. |
| `packages/ui/` | Design system `@rentar/ui`. Catálogo vivo en `/design-system`. |

## 4. Cómo probar y cómo conectar un endpoint

### 4.1 Probar el modo real

1. Levantar la API: `npm run dev:api` (puerto **3000**, Swagger en `http://localhost:3000/api/v1/docs`).
  Necesita `apps/api/.env` con `SUPABASE_URL`, `SUPABASE_SECRET_KEY` y `SUPABASE_JWKS_URL`. Para US-29,
  agregar `USAGE_ANALYTICS_HMAC_SECRET` con al menos 32 caracteres aleatorios; solo la API lo usa para
  pseudonimizar el identificador de visitante y nunca debe exponerse al frontend.
2. Crear `apps/web/.env.local` (no se commitea; ver `apps/web/.env.example`):
   ```
   NEXT_PUBLIC_USE_MOCKS=false
   NEXT_PUBLIC_API_URL=http://localhost:3000/api/v1
   NEXT_PUBLIC_SUPABASE_URL=https://<id-del-proyecto>.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   ```
3. Levantar la web: `npm run dev:web` (puerto **3001**). Reiniciarla después de cambiar
   `.env.local`: Next lee las `NEXT_PUBLIC_*` al arrancar.
4. Entrar con una cuenta que esté en Supabase Auth **y** tenga fila en `usuario` (por ejemplo
   `locador@rentar.com`, id 1, locador con 3 inmuebles). Los usuarios 2 y 3 no están en Auth.
5. Para crear el administrador local de US-29, tras aplicar las migraciones, ejecutar
  `ALLOW_LOCAL_ADMIN_SEED=true npm run seed:admin:local --workspace=@rentar/api`. El script solo
  acepta Supabase en `localhost`/`127.0.0.1`; usa `admin@rentar.com` y `Admin123` como contraseña
  inicial (se puede reemplazar con `LOCAL_ADMIN_PASSWORD`). No ejecutarlo contra un proyecto remoto.
  TODO(backend): al 08/12, el script `seed:admin:local` (y `provision:admin:production`) apunta a
  `src/scripts/seed-admin.local.ts`, que **no existe en ninguna rama**: este paso todavía no anda.
  En la base remota hay una cuenta con el rol `administrador` y solo ese rol, pero no está
  documentado cuál es ni cómo se creó (USR-01).
6. La ruta pública de medición de búsquedas requiere `USAGE_ANALYTICS_HMAC_SECRET` en `apps/api/.env`,
  con al menos 32 caracteres aleatorios. Es un secreto exclusivo del backend; no copiarlo a la web.

### 4.2 Un ejemplo: US-02 "Mis propiedades"

`apps/web/src/services/propiedades.service.ts`:

```ts
/**
 * US-02 Consultar mis propiedades — TODAS las propiedades del locador en sesión (…).
 * @backend GET /api/v1/mis-alquileres   (existe · token + rol locador; el locador sale del token)
 * @returns PropiedadLocador[]
 * TODO(backend): le faltan locatario, estado de pago, reclamos, próximo ajuste y fecha de alta.
 */
export async function listarMisPropiedades(): Promise<PropiedadLocador[]> {
  if (USE_MOCKS) {
    await delay()
    return misPropiedadesMock(requireSessionUserId())      // rama mock: el elenco
  }
  const items = await apiRequest<MisAlquileresItem[]>('/mis-alquileres')   // rama real (con Bearer)
  return items.map(misAlquileresItemToPropiedadLocador)                     // adaptador
}
```

### 4.3 Cuando el back agrega un campo

Ejemplo: `GET /mis-alquileres` empieza a devolver `locatario: { nombre, apellido }`.

1. **Tipo del back:** agregar el campo a `MisAlquileresItem` en `packages/shared-types/src/index.ts`
   (y regenerar su `dist/`, que la API usa para tipar). Si el DTO no está en `shared-types`,
   actualizar la copia en `apps/web/src/services/shared/backend-dtos.ts`.
2. **Adaptador:** en `misAlquileresItemToPropiedadLocador`, reemplazar `tenantName: null` por el dato.
3. Sacar ese campo de la lista de "lo que el back todavía no devuelve" del JSDoc del adaptador y el
   `TODO(backend)` del service.
4. **No se toca ninguna pantalla:** `/panel/propiedades` ya muestra el locatario cuando viene.

## 5. Estado de cada endpoint

**Conectado** = el front lo usa y la pantalla funciona completa; **parcial** = el front lo usa pero
faltan datos o una parte (ver sección 7); **pendiente** = no existe o el front todavía no lo puede usar.

| Endpoint | Pantalla | Estado |
|---|---|---|
| Supabase Auth `signInWithPassword` / `signOut` | `/login`, UserMenu | **Conectado** |
| `GET /usuarios/me` | Sesión (login y recarga) | **Conectado** |
| `POST /registrar-usuario` | `/registro` | **Conectado** (sin `rol`: el back registra locatario) |
| `GET /inmuebles/disponibles` | `/buscar`, landing | **Conectado**: desde el 08/12 `/buscar` le manda la búsqueda completa (c80e716 y ae7de03: filtros, orden y página, de a 10 como máximo). Responde en ~0,3 s. La landing pide `orden=recientes&limit=6` (sección 7) |
| `GET /inmuebles/disponibles/:id` | `/propiedad/[id]` (US-41) | **Conectado** (09/10, revisado contra la base real): la usa `getPropiedad`, con `Authorization` si hay sesión (la ruta lo ignora). Todavía le faltan dueño, estado, condiciones, medios de pago y si el usuario ya la solicitó: esas secciones no se muestran (sección 7, US-41) |
| `GET /mis-alquileres` | `/panel/propiedades`, filtro "Propiedad" de `/panel/reportes`; **puente** del detalle y la edición del locador (US-03, US-04) | **Parcial**: desde el 29/09 trae locatario, próximo ajuste y si tiene reclamos sin resolver (el front los suma en el próximo PR); siguen faltando pagos y fecha de alta |
| `POST /inmuebles` | Alta | **Conectado** (29/09): alta real de punta a punta desde la pantalla, con fotos en Storage; cualquier rol, y suma el rol locador |
| Supabase Storage, bucket `fotos-propiedades` | Alta | **Conectado** (29/09): el alta sube las fotos y, si falla, las borra (desde el 30/09, con la política de SELECT; sección 8) |
| `GET /locadores/:idLocador/barrios` | — | Existe desde el 29/09 (Bearer + rol locador; solo el propio id). El front no la usa: arma los barrios del filtro de US-02 con sus propias propiedades |
| `GET /usuarios/me/contextos` | "Viendo como" del UserMenu | **Pendiente** (propuesto; hoy se arma en el front con `/mis-alquileres/resumen`) |
| `GET /mis-alquileres/resumen` | StatCards de `/panel` (locador) y "Viendo como" | **Conectado** (01/12, `develop` 1571a41, lo conectó backend): `total`, `alquiladas`, `publicadas`. `nuevas_este_mes` llega siempre `null` (§7, "`/panel` (inicio del locador)") |
| `GET /catalogos/ubicaciones` | Filtros de ubicación | **Pendiente** (propuesto; hoy se arman con los datos) |
| `GET /cobros-locador/historial`, `GET /cobros-locatario`, `GET /cobros/:id` | `/panel/cobros`, `/panel/pagos` (US-09) | **Conectado**. `20261104000000_us09_consultar_cobro.sql` aplicada y `GET /cobros/1` probado en real con 200 (08/12, COB-18) |
| `GET /panel/cobros`, `/panel/contratos` | `/panel` | **Pendiente** (módulos de sprints futuros; en modo real se muestran vacíos) |
| `GET /reclamos?rol=locador` ("Reclamos recientes") | `/panel` (locador) | **Conectado** (cierre del Sprint 5, 25/11), en lugar del `GET /panel/reclamos` propuesto |
| `GET /reclamos/tipos`, `GET /reclamos?rol=`, `GET /reclamos/:id`, `POST /reclamos` | `/panel/reclamos`, `/panel/reclamos/nuevo` (US-14, US-15) | **Conectados** (Sprint 5, Tanda A, 24/11); probados en real. Parciales: ver §7, "US-14 a US-18" |
| `PATCH /reclamos/:id/resolver`, `/cancelar`; `GET`, `POST /mensajes/conversaciones/:id/mensajes`; `DELETE /mensajes/:id` | `/panel/reclamos/[id]` (US-15 a US-18) | **Conectados** (Sprint 5, Tanda B, 25/11); probados en real |
| `GET`, `POST /mensajes/conversaciones`, `GET /mensajes/conversaciones/:id` | `/panel/mensajes` (US-24) | **Conectados** (Sprint 5, Tanda C, 25/11); probados en real. Ver §7, "US-24" |
| `GET /notificaciones`, `PATCH /notificaciones/:id/leida`, `PATCH /notificaciones/leidas` | `/panel/notificaciones`, campanita y contador del UserMenu (US-22 y US-23) | **Conectados** (01/12, `feature/vistas`); probados en real el 01/12 (mensajes, reclamo y solicitud; sin pago ni contratos). `GET /notificaciones/no-leidas/cantidad` no se usa: la lista ya trae `no_leidas`. Ver §7, "US-22 y US-23" |
| `GET /reportes/cobros`, `GET /reportes/cobros/csv` | `/panel/reportes` (US-28) | **Conectados** (02/12, `feature/vistas`; API del 01/12, `develop` 6c09987). Probados en mock; **sin probar en real**. El PDF lo arma el front con la impresión del navegador. Ver §7, "US-28" |
| `GET /solicitudes/recibidas?estado=pendiente` | `/panel` (inicio del locador) | **Conectado** (13/10, tanda 5): `panel.service#getSolicitudesPendientes` |
| `POST /solicitudes`, `GET /solicitudes/preparar`, `GET /solicitudes/mias`, `GET /solicitudes/recibidas`, `PATCH /solicitudes/:id/{aceptar,rechazar,cancelar}` | `/propiedad/[id]` (US-35), `/panel/mis-solicitudes` y `/panel/solicitudes` (US-36 a US-38) | **Conectado** (13/10, tanda 5; `develop` 0060e0a). Errores traducidos en `solicitud.adapter.ts`. Brechas en §7, "US-35 a US-38" |
| `GET /solicitudes/:id` | Detalle del postulante (US-36) | **Pendiente** (propuesto). Puente: `getSolicitudRecibida` filtra `GET /recibidas?inmueble=` en el cliente (§7, brecha 5) |
| `GET /mis-alquileres/:id` | Detalle y edición del locador (US-03, US-04) | **Pendiente** (propuesto, tanda 3 del Sprint 2). Desde el 09/10 el detalle y la precarga de la edición **cargan en modo real con un puente**: `getMiPropiedad` pide `GET /mis-alquileres` y busca el id (sección 7, US-03 y US-04) |
| `DELETE /inmuebles/:id` (baja lógica, 09/10) | Detalle del locador (US-04) | **Conectado** (09/10, `develop` b7ebf48): baja lógica (`activo = false`) del inmueble y de sus contratos; valida el dueño; 409 si está alquilado. Errores traducidos en `propiedad.adapter.ts#errorDeEliminarPropiedad` (§7, US-04) |
| `PUT /inmuebles/:id` | `/panel/propiedades/[id]/editar` (US-03) | **Conectado** (11/10, `develop` b5acfa7; probado en real y en mock, §7 US-03): cuerpo PARCIAL, solo con lo que cambió y solo datos del inmueble (más `fotos` y `tags`, que reemplazan la lista). Las condiciones del alquiler y el estado son de solo lectura en `/editar`. Errores traducidos en `propiedad.adapter.ts#errorDeActualizarPropiedad` |
| `PATCH /inmuebles/:id/publicacion` | Detalle de la propiedad (publicar/pausar) | **Conectado en el front el 08/12** (PROP-01): "Pausar publicación" / "Reanudar publicación" en el detalle del locador. Bearer + rol locador; alterna `publicado`/`pausado` en una función SQL atómica (`20261207235605`, aplicada); 404 para inmueble ajeno o inexistente y 409 si está alquilado (sin `codigo`). Probado con respuestas simuladas, sin escribir en la base |
| `GET /usuarios/me`, `PATCH /usuarios/me` (perfil) | `/panel/perfil` (US-20, US-21, Sprint 3) | **Conectado** (`feature/conexion-perfil`): datos personales. Desde el 06/11 el back trae `bloqueo_identidad` en el GET, manda `codigo` en los 409 y acepta `email` en el PATCH. **El front lo usa desde el 09/11** (§7, "US-20 y US-21"). El legajo se sacó de US-20 y US-21, y del front |
| `POST /contratos`, `GET /contratos/:id`, `PATCH /contratos/:id`, `POST /contratos/:id/pdf/url-subida`, `PUT /contratos/:id/pdf` | Alta (US-05) | **Conectado** (Sprint 4, Tanda 2; probado en real con el contrato 31): `PATCH` solo con lo que cambió; el PDF sube directo a Storage. Desde BUG-17 (09/12, back 9028710) el `PATCH` también manda `medios_pago`, `interes_por_dia` y `dias_gracia` (sin probar en real) |
| `GET /inmuebles/:id/contratos` | Pestaña Contratos de `/panel/propiedades/[id]` (US-43) | **Conectado** (Sprint 4, Tanda 1; probado en real): Bearer + rol locador; sin la oferta ni bajas lógicas; sin DNI ni contacto. Los garantes figuran como firmantes desde el 11/11 (§7, S4-3) |
| `POST /contratos/:id/reabrir`, `DELETE /contratos/:id` | Detalle, pestaña Contratos y alta (US-06) | **Conectado** (Tanda 2). `DELETE` probado en real; `reabrir` sin probar en real: no se reabrió el contrato 2 |
| `POST /contratos/:id/finalizar` | `/panel/contratos/[id]` (sin US en Sprint 0; back 68b847a y aviso cfa820b) | **Conectado** (10/12, `feature/vistas`; probado en mock, **sin probar en real**). Botón solo con `acciones.finalizar`; 409 por `codigo`. Ver §7, "Finalizar contrato" |
| `POST /contratos/:id/enviar` | Alta del contrato (US-05) | **Conectado** (11/11, Sprint 5): body `{ confirma_revision: true }`; 400 con el texto del back, 409 `CONTRATO_NO_BORRADOR`, 502 de DocuSign (§7, "US-07") |
| `GET /contratos/:id/detalle` | `/panel/contratos/[id]` (US-42) | **Conectado** (Sprint 4, Tanda 1; probado en real): Bearer + rol locador; 404 uniforme; 409 `CONTRATO_BORRADOR` redirige al alta. Desde el 07/12 (COB-01) el calendario usa `calendario_ajustes` del back: fechas y montos aplicados por Argly, "a definir" solo donde `monto` es `null` |
| `POST /contratos/:id/enviar`, `/firmar`, `/rechazar`, `POST /contratos/:id/garantes/:idGarante/enlace-firma`, `GET`/`POST /firma-garante/:token`, `POST /webhooks/docusign` | `/panel/contratos/[id]`, `/panel/alquiler` (US-07) | **Implementado en el back** con DocuSign (07/11; probado en Vercel el 10/11). **Front conectado:** enviar, firmar y rechazar (11/11, Tanda A, PR #32) y el enlace del garante y `/firma-garante/[token]` (12/11, Tanda B, solo probado en mock: la cuenta de DocuSign está bloqueada, §7). `/reenviar` se eliminó |
| `GET /alquileres-locatario[?estado=]` y `GET /alquileres-locatario/:idContrato` | `/panel/alquiler` y `/panel/alquileres` (US-27, Sprint 3) | **Conectado** (27/10, `feature/vistas`; API del 26/10, 066c032: Bearer, pertenencia por `contrato_x_usuario`, filtro por estado y detalle con 404 indistinguible): listado, cuenta del menú y ficha. Con la firma en DocuSign desde el 11/11 (US-07, `puede_firmar`); sin cláusulas ni historial; la prueba con login quedó pendiente de un usuario con contratos (§7 "US-27" y §9). Las columnas de la migración `20261026000000_us27_alquileres_locatario.sql` ya se ven en la base (27/10); falta que backend confirme que la aplicó entera |
| `GET /admin/reportes/uso`, `GET /admin/reportes/uso/csv` | `/panel/admin/reportes` (US-29) | **Conectado en el front el 08/12** (USR-03); el 500 que daba siempre (exigía 8 meses y el RPC devuelve 7) **está arreglado en `develop` desde ec2c06f** (08/12), con su test unitario. Front probado con datos simulados; falta probarlo con la cuenta admin real |
| `POST /eventos/uso/busqueda` | `/buscar` (US-29, embudo) | **Conectado el 08/12** (USR-04): una por combinación de filtros, sin token. Responde 500 si falta `USAGE_ANALYTICS_HMAC_SECRET` en la API |
| `GET /tareas/aplicar-ajustes-indices` | — (cron de Vercel, US-11) | **Existe** (2a08a3d): aplica los ajustes con Argly. El front muestra los montos (COB-01) |
| Supabase Auth `updateUser` (contraseña) | `/panel/perfil` (US-21) | **Probado en real** (06/11): la protección "Require current password" está activa (§7, "US-20 y US-21") |

### GET que escriben en la base

Relevado el 08/12 (análisis integral y arreglos del front). Probar en real "solo con GET" no
garantiza no escribir:

| Ruta | Qué puede escribir | Dónde |
|---|---|---|
| `GET /contratos/:id/detalle` | Con el contrato pendiente de firma y con sobre, consulta DocuSign (`sincronizadorFirmas`, como mucho una vez por intervalo) y, según el sobre, registra firmas, pasa el contrato a vigente o lo vuelve a borrador si alguien rechazó, guarda el PDF firmado y genera avisos. Con un vigente sin documento firmado, lo descarga y lo guarda | `contrato.service.ts` (`obtenerDetalle`) → `docusign-webhook.service.ts#sincronizar` |
| `GET /alquileres-locatario/:idContrato` | Lo mismo, cuando el locatario abre un contrato pendiente de firma | `alquiler-locatario.service.ts` |
| `GET /mensajes/conversaciones/:id/mensajes` | Marca como leídos los avisos `mensaje_nuevo` de esa conversación (US-22) | `mensaje.service.ts` |

## 6. Status HTTP y errores

`apiClient` convierte el status en un `ServiceError` con `code`, y cada pantalla muestra su estado
de error:

| Status | `code` | Qué muestra el front |
|---|---|---|
| 400 / 422 | `validation` | El texto de `error` tal cual, arriba del formulario. **Tiene que estar en español y decir qué hacer.** |
| 401 | `unauthorized` | "Tu sesión venció…". En el login, las credenciales inválidas de Supabase (400) dan el mensaje genérico de US-39, que no revela si el mail existe. |
| 403 | `forbidden` | Sin permiso para esa acción (el guard de rol del front evita llegar a pedirlo). |
| 404 | `not_found` | Error del servidor con "Reintentar". **Nunca** se interpreta como credenciales incorrectas. |
| 409 | `conflict` | Registro: mail o DNI ya registrado (el front distingue cuál por el texto del error; ver sección 7). Perfil (`PATCH /usuarios/me`): DNI duplicado o identidad bloqueada por un contrato, distinguidos por el `codigo` del sobre (§7, "US-20 y US-21"). |
| 5xx / sin respuesta | `server` / `network` | "No pudimos conectarnos con RentAR" + "Reintentar". Si el dispositivo está sin red: "Parece que te quedaste sin internet". |

## 7. Brechas por US

Lo que cada pantalla necesita y todavía no hay. **Dueño:** `backend` (`apps/api`), `db` (esquema o
datos en Supabase) o `front`. No se modificó `apps/api` ni `supabase/` desde esta rama.

**Brechas nuevas del Sprint 4 (relevadas el 05/11/2026 sobre `develop` 952550d).** Estado de cada
endpoint y nombres front → back: [`api-endpoints.md`](api-endpoints.md), "Estado real de los endpoints".

| # | Brecha | Efecto | Dueño |
|---|---|---|---|
| ~~S4-1~~ | **Cerrada (07/11):** `POST /contratos/:id/enviar` escribe el `codigo` y pasa a estado 4; el webhook de DocuSign lo pasa a 2 y el trigger genera los períodos. Falta probarlo de punta a punta | Hasta la prueba completa no hay contratos vigentes reales | backend |
| S4-2 | **Resuelta en código (10/12), falta aplicar `20261210000000_us08_periodos_desde_inicio_contrato.sql`:** `dias_para_vencimiento` es un plazo en días en todos lados. Cada período empieza el día de inicio del contrato y vence N días después; "Mi alquiler" lee el vencimiento de los períodos de cobro. Los contratos ya vigentes (31 y 34) conservan sus fechas | Detalle en US-05, "Día de vencimiento" | db (aplicar) / front (ver US-05) |
| ~~S4-3~~ | **Cerrada (11/11, decisión del PO):** los garantes **sí firman**, con un enlace temporal. El front sacó el filtro: cuentan en los firmantes, en `faltan` y en `firmado_por_todos_el` | — | front |
| ~~S4-4~~ | **Cerrada (07/11):** `/alquileres-locatario/:idContrato` lee los garantes de la tabla `garante`, con su estado de firma y sin DNI | — | backend |
| ~~S4-5~~ | **Resuelta en 6ea2756:** se sacó el filtro `.or()`; `GET /cobros/1` responde 200 (probado en real el 08/12). El comprobante (`/comprobante[/pdf]`) no se volvió a probar | US-09, US-10 | — |
| ~~S4-6~~ | **Aplicada:** `periodo_cobro_evento` existe en la base (verificado el 08/12) | — | — |
| S4-7 | **Versiones de migración repetidas** (`20261103000000`, `20261104000000`, `20261104000001`) | Riesgo con `supabase db push` | db |
| S4-8 | **US-12 sigue hablando de pago parcial** (decisión del PO: no hay). La corrige el PO | Criterios de US-12 | PO |
| S4-9 | **Implementado en código (07/12):** el cron consulta los históricos IPC/ICL de Argly, persiste el cálculo en `ajuste_contrato` y actualiza los períodos pendientes desde la fecha efectiva. Falta aplicar `20261207204318_us11_aplicar_ajuste_indices.sql` y configurar `CRON_SECRET` en Vercel | US-11 y US-12; no verificado aún en base real | backend/db |
| S4-10 | **Baja de propiedad con borrador:** 500 sin monto; con monto, el borrador aparece como finalizado al locatario | US-04 | backend |
| S4-11 | **Resuelta: comportamiento decidido (PO, 05/11).** Descartar un borrador devuelve la solicitud a pendiente (`descartar_borrador_contrato`), en real y en mock, y la confirmación lo avisa. Motivo: una aceptada sin contrato bloqueaba aceptar a otro locatario (US-37). El PO corrige el texto de US-06 | Hay que volver a aceptar la solicitud para iniciar otro contrato | — |
| S4-12 | **Resuelta en el cierre:** `package-lock.json` se regeneró desde el de `develop`, con `pdfjs-dist` y sin `jspdf` ni `html2canvas`. `npm ci` y el build andan desde una instalación limpia | — | — |
| S4-13 | **Resuelta en el front (Tanda 3):** la URL del PDF vence a los 5 minutos, así que cada botón la pide al usarla (`BotonPdf`, `urlPdfDeContrato`) y reintenta una vez. Probado en real con el contrato 31: tras 310 s la URL vieja da 400 y el botón abre el PDF | — | — |
| S4-14 | **Resuelta en `@rentar/ui`:** `MoneyInput` ya no cambia el monto solo. La coma muestra "Ingresá un monto entero, sin centavos", el punto tipeado se toma como separador de miles y vaciar el campo ya no deja un "$ 0" que multiplicaba por 10 lo tipeado | — | — |
| S4-15 | **Criterio del rechazo sin cerrar:** el mock sigue la versión de `_sprint-4`; la del repo se contradice y el PO lo resuelve con el equipo | US-07 | PO |
| ~~S4-16~~ | **Resuelta:** `GET /cobros/:id` responde (S4-5 y S4-6 cerradas). El front todavía tiene el respaldo con `/cobros-locador/historial` y `/cobros-locatario` (`cobros.service#getPeriodo`); ya se puede sacar | US-09, US-10 | front |
| S4-17 | **Los DTO de períodos no traen tasa, gracia ni el monto a una fecha:** el modal lee tasa y gracia de `GET /contratos/:id/detalle` y calcula el monto a mostrar. El que vale es el del back | US-08 | backend |
| S4-18 | **Sin cobros en la base, y sin períodos que ya hayan empezado:** el 12/11 hay 60 períodos (los de los contratos 31 y 34, generados por el trigger al cerrar con DocuSign), pero todos desde el 01/12/2026, así que `/panel/cobros` no muestra ninguno hasta esa fecha (§9). El listado con filas, el modal, el detalle y el comprobante reales no se probaron con datos, ni el chequeo de seguridad de S4-5 | US-08, US-09, US-10 | backend |
| S4-24 | **Expensas de $ 50.000.000 en el contrato 31** (alquiler $ 400.000), visto en la base el 12/11. Parece un error de carga. Como el contrato ya es vigente, el trigger de US-08 no deja corregirlo, y los 36 períodos copiaron ese valor en `expensas_snapshot` | US-08, US-09 y US-27 muestran esas expensas | db |
| S4-19 | **`proximo_periodo` es uno solo y no trae tasa ni gracia:** en real, con dos contratos la tarjeta muestra el que venga; no dice desde cuándo corre el recargo, y el contrato sin ese período no muestra el monto en Mi alquiler (issue #27, puntos 13b y 17) | US-12 | backend |
| S4-20 | **Implementado en código (07/12):** se escriben montos, porcentaje e índice aplicado; el locatario lee el último monto registrado. La estimación próxima aún se muestra "a definir" en la respuesta actual. La insignia de Mis pagos solo existe en mock | US-11; requiere aplicar la migración y verificar en real | backend/front |
| S4-22 | **Falta aplicar `20261104000001_us03_modificar_oferta.sql`:** `actualizar_propiedad_completa` no actualiza la oferta y rechaza `condiciones_contrato`. Probado en real con el inmueble 17 (§9), que además tiene `precio_publicado` 600.500 y oferta 1.000.000.000 | El precio editado no llega a la búsqueda (§10, punto 25). Editar las condiciones de la oferta no se puede | db |
| S4-23 | **Resuelta en el front (PO, 05/11):** "Disponible desde" se valida solo si el usuario la cambia (`reglasDisponibleDesdeEdicion`). Una fecha vencida sin tocar ya no frena otros cambios. El back no la valida y el `PUT` solo manda lo que cambió | — | — |
| S4-21 | **`GET /mis-alquileres` tarda más de 30 segundos** (31 s medidos el 05/11, en local contra Supabase, con el usuario 1). La pestaña Contratos y Mis propiedades quedan cargando todo ese tiempo. Es nuevo: no está en #27 | US-02, US-43 | backend |

**Lado del locatario (Tanda 5, 05/11):** `/panel/pagos`, la tarjeta "Tu próximo alquiler", los últimos pagos y el monto y el calendario de Mi alquiler están conectados. En real no hay locatario con períodos: solo se probaron vacíos y errores. El panel del locador ya no es un mock aparte: `/panel` y `/panel/cobros` leen los mismos períodos, y "Vencido" incluye la mora en los dos. No se implementan el botón Pagar, "Incluye expensas fijas", gastos informados, reclamos ni mensajes en el panel.

**Cobros del locador (Tanda 4, 05/11):** `/panel/cobros`, el detalle, el modal y el comprobante están conectados. Con 0 períodos en la base, en real solo se probaron los estados vacíos, los no encontrados y los errores. El listado pide todos los períodos y filtra en el front (`lib/cobros/listado.ts`): las cantidades del back dependen del filtro. Sin pago parcial: un cobro por período y sin línea de saldo, aunque US-09 todavía lo nombre. Adjunto: 4,5 MB, en una sola constante (`ADJUNTO_MAX_BYTES`). No se implementan gastos informados, pago informado, botón Pagar, envío por mail ni anular.

**Contratos del locador en real (Tanda 2, 05/11):** la pestaña Contratos, el detalle y el alta están conectados y probados en real, salvo `reabrir`. El flujo termina en borrador: "Enviar a firmar" queda deshabilitado en la Revisión hasta que exista `POST /contratos/:id/enviar` (S4-1).

### US-14 a US-18 Reclamos (Sprint 5; Tanda A: `/panel/reclamos` y `/panel/reclamos/nuevo`; Tanda B: `/panel/reclamos/[id]`)

Back de Thiago en `develop` (`aff6389` a `6f9711c`, 24/11). Las tres migraciones (`us24_mensajeria`,
`us14_reclamos` y `us18_conversaciones_reclamos_existentes`) están aplicadas en la base. Prueba de humo en
real el 24/11, con la API local y las cuentas de la demo (usuarios 2 y 3, inmueble 12): todo lo que creó se
borró por id y la base volvió a 0 (§9). Borrador del issue para Thiago, con prioridades:
`_sprint-5/reclamos-mensajes/issue-back.md` (fuera del repo, sin publicar).

**Ya resuelto en el back:** tipo de reclamo (catálogo `tipo_reclamo`, 5 tipos), fotos (`foto_reclamo` y
bucket `fotos-reclamos`), estado `cancelado` (4), locatario del reclamo (`id_locatario`, `id_contrato`),
conversación y mensajes (`conversacion`, `mensaje`; una conversación por reclamo, creada al registrarlo),
pasaje automático a en proceso cuando escribe el locador (US-18) y la regla de los 100 mensajes (trigger
`trg_limite_100_mensajes` más la poda del servicio).

**Lo que hace el front con lo que hay (adaptador `reclamo.adapter.ts`):** `pendiente` se muestra como
"Abierto"; el código `RCL-<año>-<id con 4 dígitos>` lo arma el front; sin `titulo` (lo genera el back y no
se muestra); 403 y 404 de un reclamo ajeno → "No encontramos este reclamo"; el filtro por estado y por tipo
va en el front; las fotos se suben a `fotos-reclamos/<auth.uid>/` antes del `POST`.

| # | Brecha | Efecto | Prioridad | Dueño |
|---|---|---|---|---|
| R-1 | **`reclamo.descripcion` es `VARCHAR(1000)`** y la US pide hasta 5000 (`us02_reclamos.sql:10`). Probado en real: con 1022 caracteres el `POST` da 500 y no crea nada | US-14: un mensaje de 1001 a 5000 no se puede registrar. El front no recorta (decisión del PO) y muestra "No pudimos registrar el reclamo" | P0 | db |
| R-2 | **`GET /reclamos?estado=` no filtra y etiqueta mal** (embed sin `!inner`, `reclamo.repository.ts:50` y `296`; el mapper pone `pendiente` si falta el estado). Probado en real: `estado=resuelto` trae el pendiente | El front no manda `estado` y filtra en el cliente; toma el estado por `id_estado_reclamo` | P0 | backend |
| R-3 | **`GET /mensajes/conversaciones` incluye los chats de reclamo** (`conversacion.repository.ts:98-108`). Probado en real | Decisión del PO: el chat del reclamo no aparece en Mensajes. El front filtra `tipo_tema !== 'reclamo'` (Tanda C) | P0 | backend |
| R-4 | **El pasaje a en proceso no es atómico** (`mensaje.service.ts:289-329`: inserta el mensaje y después hace un update sin condición; puede pasar un cancelado a en proceso) | US-18 | P1 | backend |
| R-5 | **El locatario puede escribir en el chat de un reclamo abierto, resuelto o cancelado.** Probado en real (201 en abierto y en resuelto); el locador recibe 400 (no 409) en resuelto o cancelado | Decisión del PO: con el reclamo abierto el locatario espera; resuelto o cancelado, solo lectura. **Resuelto en el front (Tanda B):** no hay caja ni "Eliminar" en esos casos; el 400 `ESTADO_INVALIDO` se muestra como "Este reclamo ya está cancelado: no se puede responder." y refresca | P1 | backend |
| R-6 | ~~**El listado de conversaciones no trae dirección ni foto de la propiedad**.~~ **Resuelto en el back:** listado y detalle traen `inmueble` con `foto_principal` | Desde el 08/12 (MSJ-05) la bandeja y la cabecera muestran la dirección y la foto | — | — |
| R-7 | **El detalle público no trae el dueño** (`owner` llega `null`) | "Escribirle al locador" queda deshabilitado con el motivo en real (Tanda C). Pasó a P0 (PO, 25/11): en real rompe la prueba de US-24 "un locatario sin alquiler le escribe a un locador" | P0 | backend |
| R-8 | ~~**No hay UNIQUE de conversación por persona y propiedad**.~~ **Resuelto:** `uq_conversacion_no_reclamo_activa` (`20261126000002`) y el back reusa la activa | El front igual busca una existente antes de crear, para no hacer otro `POST` | — | — |
| R-9 | **No queda la fecha de cada cambio de estado** (solo `fecha_creacion` y `fecha_actualizacion`, que se pisa) | Decisión del PO (25/11): en real el detalle muestra solo el estado, sin "En proceso desde…" ni las fechas de resuelto o cancelado, y el chat no tiene las líneas del sistema. En mock quedan | P2 | db |
| R-10 | **Sin foto de perfil en `usuario`** | US-15 pide la foto: se muestran las iniciales | P2 | db |
| R-11 | **403 para un reclamo o una conversación ajenos** (el front espera 404) | El adaptador traduce 403 a "No encontramos este reclamo" | P2 | backend |
| R-12 | ~~**`fotos-reclamos` no tiene política de SELECT**.~~ **Resuelto el 26/11** ("ver fotos reclamos propias", `20261126000002_us24_reglas_mensajeria_atomicas.sql`; verificado en la base el 08/12) | Desde el 08/12 (REC-05) el front borra las fotos subidas si el `POST /reclamos` falla con un 4xx o sin red. Con un 5xx no: el reclamo pudo quedar creado (alta no atómica, REC-01) | — | — |
| R-13 | **`GET /alquileres-locatario` manda `codigo` como el id del contrato** ("17"), no `CT-2026-0001` (ya anotado en US-27) | El selector del registro muestra el código solo si tiene la forma `CT-AAAA-NNNN` (`lib/contratos/codigo.ts`); en real queda "Contrato vigente con Don Barriga", sin el id | P2 | backend |
| R-15 | **Ids adelantados por las pruebas:** el próximo reclamo real es el 7 (`RCL-2026-0007`) y la próxima conversación, la 9 | Opcional: Thiago decide si reinicia las secuencias (`setval`) con las tablas vacías antes de la defensa. El front no toca la base | — | db |
| R-16 | **El bucket no guarda el nombre original de la foto** (la ruta es `<auth.uid>/<uuid>.<ext>`) | En real las fotos del detalle se llaman "Foto 1", "Foto 2"… (en el diseño, "bacha-1.jpg") | — | front |
| ~~R-14~~ | **Resuelta en el front (cierre, 25/11):** "Reclamos recientes" del inicio del locador se arma con `GET /reclamos?rol=locador` (los más recientes primero; el filtro de estado, en el front). No hace falta `GET /panel/reclamos` | — | — | front |

**Pruebas de usuario en real (24/11, front local en modo real contra la API local):**

| US | Prueba | Real | Mock |
|---|---|---|---|
| US-14 | Registrar para una propiedad de la que no se es locatario (falla) | Pasa: el selector solo ofrece las vigentes; el `POST` directo da 403 `SIN_CONTRATO_VIGENTE` (humo) | Pasa (`?propiedad=` ajena se ignora; el service da 403) |
| US-14 | Sin propiedad, sin tipo, sin mensaje (falla) | Pasa: "Elegí una propiedad.", "Elegí un tipo de reclamo.", "Contá qué pasa…" | Pasa |
| US-14 | Mensaje fuera de 50 a 5000 (falla) | Pasa debajo de 50 ("El mensaje tiene 32 caracteres: faltan 18."). **Entre 1001 y 5000 también falla, y no debería** (R-1) | Pasa |
| US-14 | Sin imágenes (pasa) | Pasa (humo) | Pasa |
| US-14 | Más de 10 imágenes (falla) | Pasa: la undécima se rechaza con el motivo; el back da 400 (humo) | Pasa |
| US-14 | Formato que no sea JPG o PNG (falla) | Pasa: "plano.pdf: solo se aceptan imágenes JPG o PNG." | Pasa |
| US-15 | Sin reclamos (pasa) | Pasa: vacío del locatario y del locador | Pasa (Julieta) |
| US-15 | Se muestran todos los datos (listado) | Pasa: foto y dirección, locatario o locador, tipo, estado y fragmento. La foto de perfil son iniciales (R-10) | Pasa |
| US-15 | Se muestran todos los datos (detalle) | Pasa: estado, tipo, la otra parte, mensaje completo, fotos con visor y "Datos del reclamo". En real el estado va sin fecha (R-9) | Pasa, con "En proceso desde…" |

**Pruebas de usuario de la Tanda B en real (25/11, front local en modo real contra la API local; reclamos
3, 4 y 5 creados desde el front y borrados al final, §9):**

| US | Prueba | Real | Mock |
|---|---|---|---|
| US-16 | Resolver sin sesión (falla) | Pasa: el proxy manda a `/login?next=…` | Pasa |
| US-16 | Resolver siendo el locador (falla) | Pasa: el locador no tiene botones; el `PATCH` da 403 (humo) | Pasa |
| US-16 | Resolver siendo otro locatario (falla) | Pasa en mock (Julieta en un reclamo de Sofía: "No encontramos este reclamo"). En real no hay una tercera cuenta con contrato; un id ajeno o inexistente da el mismo aviso | Pasa |
| US-16 | Resolver uno en proceso (pasa) | Pasa (reclamo 3): queda resuelto en el detalle y en el listado | Pasa (0041) |
| US-16 | Resolver uno abierto (falla) | Pasa: botón deshabilitado con "Esperá la respuesta del locador" | Pasa (0043) |
| US-16 | Resolver uno resuelto o cancelado (falla) | Pasa: sin botones; desde otra pestaña, 409 y "Este reclamo ya está resuelto: no se puede cancelar." con refresco | Pasa |
| US-17 | Cancelar sin sesión, como locador o como otro locatario (falla) | Pasa (igual que US-16) | Pasa |
| US-17 | Cancelar uno abierto (pasa) | Pasa (reclamo 4) | Pasa (0040) |
| US-17 | Cancelar uno en proceso (pasa) | Pasa (reclamo 5) | Pasa (0043, después de la respuesta) |
| US-17 | Cancelar uno resuelto o cancelado (falla) | Pasa: sin botones; 409 desde otra pestaña | Pasa |
| US-18 | Responder sin sesión o sin ser el locador (falla) | Pasa: el locatario no tiene "Responder"; con el reclamo abierto ve "Esperando la respuesta de Don Barriga." | Pasa |
| US-18 | Responder uno abierto y verificar que pasa a en proceso (pasa) | Pasa (reclamos 3 y 5) | Pasa (0043) |
| US-18 | Responder vacío o solo con espacios (falla) | Pasa: "Responder" deshabilitado | Pasa |
| US-18 | Se inicia la conversación con el locatario (pasa) | Pasa: la conversación ya existe desde el registro (el back la crea); la primera respuesta queda en ella | Pasa |
| US-18 | En proceso muestra la conversación existente (pasa) | Pasa | Pasa |
| US-18 | El mensaje original y las fotos al inicio (pasa) | Pasa | Pasa |
| US-18 | Más de 100 mensajes y el original sigue visible (pasa) | No se probó en real (habría que crear 101 mensajes en la base de la demo); el back poda con el trigger, verificado en el código | Pasa (0039 tiene 100: con el 101 se descarta el más viejo) |
| US-18 | El reclamo cambió en otra sesión mientras el locador respondía | Pasa: el back da 400 `ESTADO_INVALIDO`, el front muestra "Este reclamo ya está cancelado: no se puede responder." y refresca | Pasa |
| US-24 | Eliminar un mensaje propio (pasa) / uno ajeno (falla) | Pasa: queda "Mensaje eliminado · 03:03"; los ajenos no tienen menú y el `DELETE` da 403 (humo) | Pasa |
| US-24 | Hora de envío visible con minutos (pasa) | Pasa: "25/11/2026 · 03:02" | Pasa |
| US-24 | Editar un mensaje (falla) | Pasa: no hay acción de editar | Pasa |

### US-24 Enviar mensajes (Sprint 5, Tanda C: `/panel/mensajes` y `/panel/mensajes/[id]`)

Conectado a `GET` y `POST /mensajes/conversaciones`, `GET /mensajes/conversaciones/:id`, sus mensajes y
`DELETE /mensajes/:id` (25/11), y para "Nueva conversación" a `GET /mis-alquileres` (locador) y
`GET /alquileres-locatario` (locatario). Las brechas de mensajería son las de la tabla de US-14 a US-18
(R-3, R-6, R-7 y R-8); acá, lo que hace el front con cada una y las pruebas.

- **R-3 (chats de reclamo en el listado):** el adaptador descarta `tipo_tema = 'reclamo'`. Probado en real:
  con un reclamo registrado, su conversación no aparece en Mensajes de nadie.
- **R-6 (el listado no trae el inmueble):** la fila muestra a la persona y la línea de la propiedad vacía;
  no se pide el detalle de cada conversación (decisión del PO, 25/11). El encabezado de la conversación
  abierta sí tiene la dirección (sin foto).
- **R-7 (el detalle publicado no trae el dueño):** "Escribirle al locador" queda deshabilitado con "Por
  ahora no podemos ponerte en contacto con este locador." Probado en real con el inmueble 1.
- **R-8 (sin UNIQUE por persona y propiedad):** antes de crear, el front busca en la bandeja una con esa
  persona y esa propiedad y abre esa. Probado en real.
- **`GET /mis-alquileres` tarda 15 s** (medido el 25/11; ya anotado como S4-21): se pide recién al abrir
  "Nueva conversación", con skeleton, y la respuesta se guarda mientras la página esté abierta
  (`components/mensajes/useDestinatarios.ts`). Al reabrir el modal, aparece al instante.
- **`asunto`** es obligatorio en el back y no se muestra: el front manda "Consulta por <dirección>".
- **Leído / no leído:** no va (decisión del PO, 24/11): sin filtro, contadores ni marcas.

**Pruebas de usuario de US-24 en real (25/11, front local en modo real contra la API local; conversaciones
6 a 8 y mensajes 9 a 14 creados desde el front y borrados al final, §9):**

| Prueba | Real | Mock |
|---|---|---|
| Enviar un mensaje sin sesión (falla) | Pasa: el proxy manda a `/login?next=…` | Pasa |
| Locatario inicia una conversación con un locador sin alquiler vigente (pasa) | Pasa en mock (Julieta a Nicolás por Fructuoso Rivera 785, desde "Escribirle al locador"). En real, el detalle publicado no trae el dueño (R-7) y la única locataria de prueba tiene contrato con Don Barriga: se probó con contrato (conversación 6) | Pasa |
| Locador responde una conversación iniciada por el locatario sin alquiler vigente (pasa) | Probada en mock (Nicolás le responde a Julieta en Rondeau 480). En real no hay una cuenta sin contrato que le escriba a Don Barriga; Don respondió en la conversación 6, que inició Julieta | Pasa |
| Locador inicia una conversación sin alquiler vigente (falla) | Pasa: Don Barriga con el usuario 1 da 403 `REQUIERE_CONTRATO_VIGENTE`; la caja se reemplaza por "No podés iniciar una conversación con … porque no tienen un contrato vigente…" y no se crea nada | Pasa (Nicolás con Julieta por Chacabuco 690) |
| Locador inicia una conversación con contrato vigente (pasa) | Pasa (conversación 7, desde "Nueva conversación") | Pasa (Nicolás a Martín Cabrera) |
| Más de una conversación entre el mismo locador y locatario (pasa) | Pasa: 6 y 7 (por PB 14 y PB 71) y la del reclamo 6, que no aparece en Mensajes | Pasa |
| Mensaje vacío o solo con espacios (falla) | Pasa: Enviar deshabilitado | Pasa |
| Hora de envío visible (pasa) | Pasa: "25/11/2026 · 03:28" | Pasa |
| Editar un mensaje (falla) | Pasa: no hay acción de editar | Pasa |
| Eliminar un mensaje propio (pasa) | Pasa: "Mensaje eliminado · 03:29" | Pasa |
| Eliminar uno del otro (falla) | Pasa: sin menú en los ajenos; el `DELETE` da 403 (humo) | Pasa |
| Historial de hasta 100 mensajes (pasa) | Probada en mock (el chat de RCL-2026-0039 tiene 100 y usa el mismo service); en real no se crearon 101 mensajes en la base de la demo | Pasa |

### Períodos de pago desde el inicio del contrato (US-05, US-08, US-09, US-27; back fe7d158, 10/12)

Desde la migración `20261210000000_us08_periodos_desde_inicio_contrato.sql` cada período empieza el día de
inicio del contrato (no el primero del mes) y vence N días después de empezar. `periodo` (`AAAA-MM`) es el mes
en que empieza, así que puede vencer en el mes siguiente. Los DTO no cambiaron. Ajustes del front (pedido del
back, `CAMBIOS-FRONT-PERIODOS.md`):

- **Totales del mes:** el panel (`resumenPanel.ts`) y `/panel/cobros` (`listado.ts`: filtro, indicadores y
  opciones de mes) agrupan por el mes del **vencimiento** (`lib/cobros/mesDeVencimiento.ts`), no por `periodo`.
  Los reportes de US-28 siguen por `periodo`, igual que el back.
- **Texto del plazo:** `textoPlazo` dice "N días desde el inicio de cada período" (antes "Vence a los N días",
  que se leía como "el día N").
- **Mock:** los contratos firmados en el navegador generan un período por mes de duración desde el día de
  inicio (`periodosDeContrato`), con su fin real y el plazo desde la firma si se firmó con el período empezado;
  `proximoPago` usa la misma regla. Los del elenco empiezan el día 1 y no cambian.
- **A confirmar con el PO:** al filtrar Cobros por un mes, una fila puede decir "Período: Diciembre" y vencer
  en enero. Se podría mostrar el rango ("26/12 al 25/01"): falta sumar `fin` a `PeriodoFila` (el back ya manda
  `fecha_fin`). No se hizo.

### US-28 Generar y emitir histogramas de cobros (Sprint 6, `/panel/reportes`)

Endpoints en [`api-endpoints.md`](api-endpoints.md), "Reportes de cobros". Front:
`services/reportes.service.ts` (rama real con `adapters/reporte.adapter.ts`; rama mock con
`lib/reportes/calculo.ts`, que copia las reglas de `ReporteCobroService` para que mock y real muestren
lo mismo con los mismos datos). Diseño: Claude Design, "Reportes de cobros (US-28)".

Qué hace la pantalla: filtro por propiedad (las de `GET /mis-alquileres`) y por rango (los cuatro del
back; el personalizado no acepta "desde" posterior a "hasta" ni meses posteriores al actual —el
selector no los deja elegir—, y no se pide al back si no es válido. Desde 3189fda (09/12, BUG-05) el
back hace lo mismo y ya no tiene el tope de 60 meses), las cuatro tarjetas, el histograma de barras apiladas (horizontales en móvil), la
tabla "esperado contra cobrado" por mes, el desglose por propiedad y el estado vacío.

- **"Exportar a CSV"** baja `GET /reportes/cobros/csv` con los mismos filtros (en mock lo arma
  `lib/reportes/csv.ts` con el mismo formato). Nombre: `rentar-cobros-<desde>_<hasta>.csv`.
- **"Exportar a PDF"** abre la impresión del navegador con una hoja armada para eso (encabezado,
  tarjetas, histograma, tabla y desglose; sin menú ni filtros), como el comprobante en mock (US-10).
  El usuario elige "Guardar como PDF". Si se quiere un archivo sin el diálogo, hace falta
  `GET /reportes/cobros/pdf` (no existe).
- **Datos del elenco:** los períodos de prueba son de agosto y septiembre de 2026, así que el
  histograma de los últimos 12 meses muestra dos barras.

**Observaciones para backend (revisión del 02/12 de 6c09987; estado después de los ajustes):**

| # | Qué pasa | Qué proponemos |
|---|---|---|
| R-1 | **Resuelto:** un período inconsistente se registra con su ID en el log y se omite; los demás períodos continúan agregándose. La respuesta/CSV expone `periodos_inconsistentes_omitidos`. | **Front (07/12, COB-08):** si el contador es mayor a 0, `/panel/reportes` muestra una advertencia (`reportes-periodos-omitidos`), también junto al estado vacío. Sin el número: incluye los del rango anterior. En mock siempre es 0. |
| R-2 | **Resuelto en backend:** `anio_actual` termina en el mes actual y el promedio divide por los meses transcurridos. Un rango personalizado que incluya meses futuros devuelve `aclaracion_meses_futuros` para que el front lo muestre. | **Front (07/12, COB-08):** el pie del histograma muestra el texto del back (`reportes-aclaracion-meses-futuros`). El mock también corta `anio_actual` en el mes en curso y usa el mismo texto. |
| R-3 | **Resuelto:** el agregado histórico incluye inmuebles inactivos. La lista/selector de propiedades no cambia; solo se validan como filtros propiedades activas propias. | — |
| R-4 | **Resuelto:** US-08, US-09 y US-28 usan `fechaActualCalendario` en `America/Argentina/Cordoba`; el día no cambia a las 21 h locales. | Se agregó cobertura unitaria del límite horario. |
| R-5 | **Resuelto:** el resumen CSV muestra dirección en lugar del ID, etiqueta `Cobrabilidad (%)` y el serializador común usa coma decimal para números no enteros. | US-28 comparte el serializador CSV con US-29. |
| R-6 | **Resuelto:** `obtener_reportes_cobros_locador` y `listar_mis_alquileres_locador` definen `search_path` vacío y revocan ejecución a `PUBLIC`, `anon` y `authenticated`; solo `service_role` puede invocarlas. | La RPC del resumen de `/mis-alquileres` también quedó con `search_path` vacío. |
| R-7 | **Resuelto:** estados `resuelto` (3) y `cancelado` (4) quedan excluidos del conteo de reclamos abiertos tanto en `listar_mis_alquileres_locador` como en `inmueble.repository#poseeReclamosNoResueltos`. | — |

### US-29 Generar y emitir reportes de uso de la plataforma (`/panel/admin/reportes`)

**Front:** terminado y en `develop` (PR #44, 08/12). Cubre todos los criterios de la US: totales
(con "Pagos procesados en <mes>", el mes sale de `periodo.hasta`), seis meses con variación,
"Actividad mes a mes" con la aclaración del mes en curso, B-01 y B-02, embudo, CSV del back y PDF por
impresión. Menú propio del admin y guarda de rutas. Probado en mock (escritorio y 390 px), con error
y con el reporte en cero simulados.

| Qué falta | Quién | Detalle |
| --- | --- | --- |
| ~~500 de `GET /admin/reportes/uso`~~ | backend | **Resuelto en ec2c06f (08/12):** el service ahora exige 7 meses, los que devuelve el RPC, y `reporte-uso.service.unit.test.ts` pasa. Falta probar la pantalla con la cuenta admin real. |
| Cuenta admin | backend | `seed:admin:local` apunta a un archivo que no existe. Confirmar cuál es la cuenta admin de la base remota y cómo se creó. |
| `USAGE_ANALYTICS_HMAC_SECRET` | backend | No es un bug sino configuración, pero falta en `apps/api/.env.example` y en Vercel: sin él, `POST /eventos/uso/busqueda` da 500 y el embudo queda en 0. |
| US-44 y US-45 del mapa (listar, ver, suspender y reactivar cuentas; no son las US-45 a US-47 de Jira) | backend | **Sin back.** El diseño ("Panel de administración" 01, 02 y 04) tiene `/admin/usuarios` y su detalle; el front no lo arma hasta que existan los endpoints. |
| `StatusTag` con `domain="usuario"` | front (design system) | Solo hace falta para la sección "Usuarios" (US-44 y US-45). Se suma a `@rentar/ui` con el OK del PO cuando esa sección tenga back. |

### US-45, US-46 y US-47 Verificación de identidad (`/panel/perfil`, `/panel/admin/verificaciones`; 22/12)

**Front:** conectado con el back de `develop` (rutas `/verificaciones/identidad` y
`/admin/verificaciones`, migraciones `20261211*` a `20261213*`). Probado en modo mock de punta a punta:
envío del DNI (con un archivo falso renombrado a `.jpg`), "En revisión", datos del DNI bloqueados,
solicitud de alquiler frenada, lista del admin, rechazo sin motivo, aprobación y la identidad que vuelve
a "Sin acreditar" al cambiar la fecha de nacimiento. **Falta probarlo en modo real** con la cuenta admin.

- **US-45 (usuario):** bloque "Identidad" en Mi perfil (`IdentidadBloque`): estado, motivo del rechazo,
  las dos fotos (JPG/PNG, 5 MB, se valida el contenido) y "Enviar a revisión". Sube cada foto con
  `POST /verificaciones/identidad/url-subida` + `uploadToSignedUrl` al bucket privado
  `documentos-verificacion` y después `POST /verificaciones/identidad`. El estado sale de `identidad` en
  `GET /usuarios/me`. Un 409 `IDENTIDAD_EN_REVISION` / `IDENTIDAD_YA_ACREDITADA` (cambió desde otra
  pestaña) vuelve a pedir `/usuarios/me` y muestra el estado nuevo. El formulario de las fotos es
  `components/identidad/FormularioDni.tsx`.
- **US-19 + US-45:** después del 201 y del login automático, el registro ofrece el paso "Acreditá tu
  identidad" con el mismo formulario y "Omitir". Si el login automático falló, "Cuenta creada" lleva a
  Mi perfil pasando por `/login`.
- **US-21 + US-45:** con la identidad en revisión, nombre, apellido, DNI y fecha de nacimiento quedan
  deshabilitados (respaldo: 409 `IDENTIDAD_EN_REVISION`); acreditada, si se cambia alguno de esos datos
  se pide confirmación antes de guardar ("Tu identidad va a volver a 'Sin acreditar'…").
- **US-35:** el 403 `IDENTIDAD_NO_VERIFICADA` de `/solicitudes/preparar` y `POST /solicitudes` muestra
  el texto del back y "Ir a Mi perfil" en el modal.
- **US-46 y US-47 (admin):** ítem "Verificaciones" en el menú del admin, lista con filtros (en la URL),
  contadores de pendientes, paginación de a 20, detalle con documentos (enlaces de 5 minutos y
  "Generar enlaces nuevos") y Aprobar / Rechazar (motivo obligatorio, hasta 500) con confirmación. El
  409 `VERIFICACION_YA_RESUELTA` avisa y recarga el detalle; un 404 vuelve a la lista con un aviso. El
  ítem del menú muestra los pendientes (`GET /admin/verificaciones/pendientes`, "Verificaciones (3)"),
  se recuenta en cada navegación y después de resolver.

| Qué falta | Quién | Detalle |
| --- | --- | --- |
| ~~Publicar con identidad y titularidad (US-01)~~ **Hecho en el front (22/12, probado en mock):** ver §7, US-01. | — |
| ~~Mis propiedades, modificar y eliminar con la revisión (US-02, US-03, US-04)~~ **Hecho en el front (23/12, probado en mock):** ver §7, US-02, US-03 y US-04. | — |
| ~~Rechazo automático al dar de baja (US-48) vs. "no se elimina en revisión" (US-04)~~ **Aclarado por backend (24/12):** no se contradicen. Manda US-04: una propiedad en revisión no se elimina (409 `PROPIEDAD_EN_REVISION`) y no hay otro camino de baja (`eliminar_inmueble_logico` es el único). El rechazo automático quedó como resguardo en la base (trigger de `20261222000001`) y solo se ve en solicitudes de propiedades dadas de baja antes del bloqueo. El front está bien como está: no ofrece "Eliminar" en revisión. | — |
| ~~Aprobar o rechazar propiedades (US-48)~~ **Hecho en el front (22/12, probado en mock):** el detalle dice qué pasa al aprobar (`estado_al_aprobar`: "Se va a publicar y aparecer en la búsqueda" o "Queda pausada…"), muestra la identidad del locador (`estado_identidad`) y, si no está acreditada, avisa y deshabilita Aprobar (con enlace a las de identidad si está en revisión). El 409 `IDENTIDAD_LOCADOR_NO_ACREDITADA` muestra el texto del back y recarga. Una rechazada sin revisor dice "Rechazada automáticamente". | — |
| ~~"Rechazada automáticamente" en la lista~~ **Hecho en backend (24/12, `develop` 0a92be5) y en el front (24/12, probado en mock):** cada fila de `GET /admin/verificaciones` suma `revisor` (`{ id, nombre, apellido }` o `null`), `rechazo_automatico` (rechazada sin revisor) y `motivo_rechazo` (solo en las rechazadas). Al filtrar aprobadas o rechazadas, la lista suma la columna "Resolución": fecha, "Por <administrador>" o "Rechazada automáticamente", y el motivo recortado a dos líneas (en las automáticas, el del back: "La propiedad fue dada de baja."). Con una API anterior (sin los campos), la columna muestra solo la fecha. **Falta probarlo en real.** | — |
| ~~Avisos del resultado (US-22 y US-23)~~ **Hecho en el front (23/12, probado en mock):** ver §7, US-22 y US-23. | — |
| ~~Fotos subidas que nunca se enviaron~~ **Hecho en backend (24/12, rama `feature/pendientes_verificaciones`, migración `20261224000000`):** una tarea programada diaria (`GET /tareas/limpiar-documentos-verificacion`, 04:00) borra del bucket privado los DNI y documentos de titularidad con más de un día que no figuran en ninguna verificación. El front no cambia nada. | — |
| Contador en el menú | front (design system) | `AppShellNavItem` no tiene contador: por ahora va en el texto del ítem ("Verificaciones (3)"). Un contador como el de "Mis notificaciones" es un cambio de `@rentar/ui` y necesita el OK del PO. |

### US-22 y US-23 Notificaciones (Sprint 6, `/panel/notificaciones`, campanita y UserMenu)

Solo dentro de la plataforma: **no hay emails** y los garantes no reciben avisos. Endpoints en
[`api-endpoints.md`](api-endpoints.md), "Notificaciones".

Los avisos los crea la base (migración `20261201000000_us22_notificaciones.sql`), con triggers y
tres funciones de contrato redefinidas. La API solo los consulta y los marca como leídos. Si crear
un aviso falla, la operación principal sigue y queda un `WARNING` en el log de la base. No hay carga
retroactiva. La migración `20261202000000_us22_textos_notificaciones.sql` pone el mes y el monto en
el título del pago, y la propiedad en los textos de `reclamo_en_proceso` y `mensaje_nuevo`.

| `tipo` | Cuándo | A quién |
|---|---|---|
| `solicitud_recibida`, `solicitud_cancelada` | El locatario envía o cancela | Locador |
| `solicitud_aceptada`, `solicitud_rechazada` | Respuesta del locador, o rechazo automático al quedar vigente otro contrato | Locatario |
| `reclamo_registrado`, `reclamo_resuelto`, `reclamo_cancelado` | Acciones del locatario | Locador |
| `reclamo_en_proceso` | Primera respuesta del locador (no genera además `mensaje_nuevo`) | Locatario |
| `contrato_enviado_firma` | Se guarda el sobre de DocuSign (si el envío falla, no hay aviso) | Locatario |
| `contrato_firmado_parte` | Firma una parte o un garante y faltan firmas | Locador y locatario, menos quien firmó |
| `contrato_vigente` | Firmaron todos | Locador y locatario |
| `contrato_rechazado` | Rechazo de firma | La otra parte; las dos si rechazó un garante o no se identifica |
| `contrato_reabierto` | El locador reabre un contrato pendiente de firma | Locatario |
| `contrato_descartado` | El locador descarta un borrador que ya se había enviado | Locatario |
| `contrato_finalizado` | El locador finaliza un contrato vigente (`POST /contratos/:id/finalizar`, migración `20261209000006`) | Locatario |
| `pago_registrado` | El locador registra un cobro | Locatario |
| `mensaje_nuevo` | Mensaje común o de reclamo; uno por conversación mientras esté sin leer (`cantidad`) | La otra parte |
| `propiedad_pausada`, `propiedad_eliminada` | Cambio en una propiedad con solicitudes pendientes | Postulantes |
| `identidad_aprobada`, `identidad_rechazada` | El administrador resuelve la identidad (US-47). El rechazo incluye el motivo. Migración `20261222000005` | El usuario (`rol_destino` `locatario`, sin ids) |
| `propiedad_aprobada`, `propiedad_rechazada` | El administrador resuelve el alta o el cambio de dirección de una propiedad (US-48). La aprobada dice si quedó publicada o pausada; la rechazada incluye el motivo. La baja de una propiedad en revisión no avisa (la hizo el locador). Migración `20261222000005` | Locador (con `id_inmueble`) |

`GET /mensajes/conversaciones/:id/mensajes` marca como leído el `mensaje_nuevo` de esa conversación.
La base cambió `registrar_rechazo_contrato`: ahora recibe `p_id_usuario` (quién rechazó).

Fuera de alcance por ahora: avisos por fecha (vencimientos, fin de contrato, ajustes) y borrado.

**Avisos de la verificación (23/12, `feature/vistas`, probado en mock, falta en real):** los cuatro
tipos nuevos están en `TipoNotificacionResponse`. `identidad_*` tiene familia propia (`identidad`,
ícono del DNI) y va a Mi perfil (`/panel/perfil#identidad`); `propiedad_aprobada`/`_rechazada` va al
detalle de la propiedad (sin `id_inmueble`, a Mis propiedades; si se dio de baja, el detalle muestra
"No encontramos esta propiedad"). Los cuatro entran en el filtro "Solicitudes". Los de identidad no
cambian el rol activo al abrirlos (`esAvisoDeLaCuenta`) ni muestran "Como locatario". En mock, resolver
una verificación como admin crea el aviso con los textos de la base (`notificarVerificacionResueltaMock`).

**Front (01/12, `feature/vistas`; probado en mock y en real):**

- `services/notificaciones.service.ts` + `adapters/notificacion.adapter.ts` (ids a `string`, textos
  tal cual). `lib/notificaciones/enlace.ts` arma el destino con `tipo`, `rol_destino` y los `id_*`;
  un id en `null` nunca arma una URL. `mensaje_nuevo` con `id_reclamo` va al reclamo.
- `NotificacionesProvider` (layout del panel) pide `GET /notificaciones?limit=5` al iniciar sesión,
  al cambiar de ruta, al volver a la pestaña, cada 60 s con la pestaña visible y después de marcar
  leídas o de cargar los mensajes de un chat. Si falla en segundo plano, conserva lo último.
- Tocar un aviso lo marca leído, cambia al rol de `rol_destino` si no es el activo y navega
  (pregunta antes si hay cambios sin guardar, US-21).
- `/panel/notificaciones`: filtro Todas / No leídas, "Marcar todo como leído" (confirma con más de
  20), grupos por día con `fecha_actualizacion` y "Ver N anteriores" sin ids repetidos.
- **Filtro por tipo (02/12, `develop` aad67a6; front en `feature/vistas`, probado en mock):**
  `GET /notificaciones` acepta `categoria` (cobros, reclamos, contratos, mensajes, solicitudes;
  propiedad pausada o eliminada va en solicitudes, y desde el 22/12 (US-23) también los cuatro avisos de
  verificación: `identidad_*` y `propiedad_aprobada`/`propiedad_rechazada`). En la pantalla es una segunda fila de pastillas,
  "Todos los tipos" y las cinco categorías, **sin contador** (la API no da cantidades por categoría),
  que se combina con Todas / No leídas. La categoría viaja también en "Ver N anteriores". El subtítulo
  y el contador de "Todas" no cambian con la categoría. Sin avisos de un tipo: "No tenés
  notificaciones de cobros" con "Ver todas" (limpia los dos filtros). "Marcar todo como leído" marca
  todas: con una categoría elegida, la confirmación lo aclara. La campanita no filtra. La categoría
  no se guarda al salir de la pantalla.
  NOTA: la guía de backend pedía llamar a `marcarTodas.pedir()` al cambiar de categoría, "igual que
  `cambiarFiltro`". No se hizo: `cambiarFiltro` no lo llama, y hacerlo marcaría todo como leído (o
  abriría la confirmación) con solo tocar una pastilla.
- "Mis notificaciones" del UserMenu lleva `no_leidas` como contador.
- Campanita (`@rentar/ui`, OK del PO del 01/12): las últimas 5 con título y mensaje, el badge con
  `no_leidas`, "Ver todas las notificaciones" y "Marcar todo como leído"; tocar un aviso hace lo mismo
  que en la página. Debajo de 768px la campana es un link a `/panel/notificaciones`.

| Brecha | Qué pasa hoy | Quién |
|---|---|---|
| `pago_registrado` trae `id_cobro`, pero el comprobante se abre con el id del **período** | El aviso lleva a `/panel/pagos`, no al comprobante. Pedido: sumar `id_periodo` al aviso | backend |

**Prueba en real (01/12):** API local y base de la demo, con Nicolás (`locador@rentar.com`, usuario 1)
y Julieta (`locatario@rentar.com`, usuario 2). Las dos migraciones `us22_*` están aplicadas: los textos
nombran la propiedad. Datos creados: §9, "Notificaciones (01/12)".

| Caso (guía §7) | Resultado | Pasa |
|---|---|---|
| Dos mensajes seguidos | Julieta escribe dos veces en la conversación 15: Nicolás recibe **un** aviso, "Mensajes nuevos / 2 mensajes nuevos de Julieta Peralta sobre Santa Rosa 350." (`cantidad: 2`); tocarlo en la campanita lleva a `/panel/mensajes/15` y queda leído | Sí |
| Registrar y responder un reclamo | Julieta registra el reclamo 13: Nicolás recibe "Nuevo reclamo" → `/panel/reclamos/13`. Nicolás responde: Julieta recibe "Tu reclamo está en proceso" y **ningún** `mensaje_nuevo` | Sí |
| Mensaje en el chat de un reclamo | El aviso de Nicolás ("…te envió un mensaje en el reclamo "Reclamo: Otro" de Santa Rosa 350.") lleva al reclamo, no a Mensajes. Abrir el reclamo sin tocar el aviso también lo marca leído (la campanita se refresca al cargar el chat) | Sí |
| Enviar y rechazar una solicitud | Julieta solicita Obispo Trejo 1050 (inmueble 2): Nicolás recibe "Nueva solicitud de alquiler" → `/panel/solicitudes?propiedad=2`. Al rechazarla, Julieta recibe "Rechazaron tu solicitud" → `/panel/mis-solicitudes` | Sí |
| Registrar un cobro | **Sin probar en real**: consume un número de comprobante correlativo y sin huecos (US-10) y borrarlo dejaría un salto en la numeración de la demo. Probado en mock | — |
| Avisos de contrato (firma, vigente, rechazo, reabierto, descartado) | **Sin probar en real** (necesitan DocuSign). Probado en mock el destino de `contrato_enviado_firma` | — |

### US-27 Consultar mis alquileres (Sprint 3, tanda 4, `/panel/alquiler` y `/panel/alquileres`)

Ficha y listado del locatario **conectados** a `GET /alquileres-locatario` y
`GET /alquileres-locatario/:idContrato` (27/10, `feature/vistas`); en mock, todo sigue igual. Front:
`contratos.service.ts` (`getMiAlquiler`, `listarMisAlquileres`, `contarMisAlquileres`),
`contrato.adapter.ts` (`alquilerResumenDeItem`, `miAlquilerDeDetalle`, `errorDeMiAlquiler`),
`components/contratos/MiAlquiler.tsx`, `DetalleContrato.tsx` (`VistaContrato`), `FichaAlquiler.tsx`,
`ListadoAlquileres.tsx`, `lib/contratos/loQueViene.ts` y `lib/navigation/useCantidadAlquileres.ts`.
El tipo de vista suma `ContratoDetalle.datosApi` (`null` en mock y en el detalle del locador): lo que
solo manda esta ruta (PDF, plazo y fechas de pago y ajuste, expensas, medios de pago).
**`GET /mis-alquileres` no se toca:** sigue siendo de las propiedades del locador.

**Qué hace el front en real** (decisiones del PO para la conexión, 27/10):

- **Firma:** muestra el estado de las firmas que manda el back (locador y locatario), pero **no** el
  botón "Firmar contrato" ni "Rechazar", aunque `puede_firmar` sea `true`. En su lugar: "La firma
  todavía no está disponible en línea." Si alguna de las dos firmas viene `desconocido`, dice "Todavía
  no hay registro del estado de cada firma" (no inventa un "pendiente").
- **Garantes:** se muestran como datos (nombre), sin estado de firma, aunque vengan en `firmas[]`.
- **PDF:** con `pdf_url`, "Descargar PDF" abre ese archivo; en `null`, el botón queda deshabilitado
  con "El PDF todavía no está disponible".
- **Código:** el que manda el back (hoy `String(id)`).
- **Vencimiento del pago:** "Lo que viene" usa `fecha_proximo_vencimiento_pago` y cuenta los días con
  `hoy()`. En las condiciones: "Vence a los N días de cada período" (ver US-05, día de pago).
- **Próximo ajuste:** `fecha_proximo_ajuste` del back, monto "a definir"; sin índice, no se muestra.
- **Locador:** teléfono con el criterio del perfil (con código de país, E.164; sin él, tal cual).
  **Foto:** `foto_principal` directo al bucket (`unoptimized`, como las tarjetas).
- **Errores:** 404 y 400 de id → "No encontramos este alquiler" (sin distinguir); 400 del filtro →
  error genérico (el front no manda filtro).

**Lo que sigue en mock:** firmar y rechazar desde Mi alquiler (US-07).

**Estado del backend y dependencias pendientes**

| # | Qué | Para qué | Dueño |
|---|---|---|---|
| 1 | Aplicar `20261026000000_us27_alquileres_locatario.sql` en Supabase. El 27/10 el front ve en la base las columnas nuevas (`contrato.dias_para_vencimiento`, `pdf_storage_path`, `pdf_sha256`, `contrato_x_usuario.estado_firma`, `fecha_conformidad`) y la tabla `ajuste_contrato`: **falta que backend confirme** que se aplicó entera | Persistir plazo de vencimiento, PDF privado, conformidad/firma por participante e historial de ajustes | db |
| 2 | ~~Conectar `contratos.service.ts` del frontend~~ **Hecho** (27/10, `feature/vistas`) | Listado, conteo y ficha real | front |
| 3 | El flujo actual de alta crea contratos de oferta, pero no inserta `contrato_x_usuario` para locador/locatario; formalización US-05/US-07 debe crear esas relaciones para que US-27 encuentre alquileres | Alimentar el endpoint con contratos reales | backend |
| 4 | El endpoint expone `puede_firmar`, pero las acciones de conformidad y firma pertenecen a las rutas de US-07, que siguen propuestas. Hasta que existan, el front no muestra la firma en real (decisión del PO) | Acción "Firmar contrato" | backend (US-07) |
| 5 | **Ya no corresponde:** el documento es el PDF, sin cláusulas aparte, y US-07 no lleva historial | — | — |
| 6 | **`codigo` con formato `CT-AAAA-NNNN`** (US-05): hoy es `String(id_contrato)` | Código del contrato en la ficha y el listado | backend / db |
| 7 | **Día de pago fijo vs. plazo en días:** ver US-05, "Día de vencimiento" | Condiciones y "Lo que viene" | equipo |
| 8 | **Usuario de prueba**: no hay ningún usuario en Supabase Auth con contratos como locatario. El único locatario con contrato es el usuario 2 (`locatario@rentar.com`, contrato 2 pendiente de firma), que está en `usuario` pero **no en Supabase Auth**. La prueba en real con login quedó pendiente (§9) | Verificar ficha, listado, PDF y firmas en real | backend |
| 9 | **`GET /alquileres-locatario/:id` manda de más (11/11):** cada garante trae `email` y `telefono` (este, siempre `null`), y ninguna pantalla del locatario los usa (US-27 dice solo "garantes"). El front ya los descarta en `miAlquilerDeDetalle`, pero igual viajan al navegador del locatario. Pedido: que la respuesta mande de cada garante solo `nombre` y `apellido` | No exponer datos de contacto de los garantes al locatario | backend |

**Decisiones del PO (tanda 4)**

- **Ficha o listado:** cuentan todos los contratos del usuario como locatario en pendiente de firma,
  vigente y finalizado. Con uno, la ficha en `/panel/alquiler`; con dos o más, el listado en
  `/panel/alquileres` y el menú dice "Mis alquileres". La ficha desde el listado es
  `/panel/alquiler?contrato=<id>`.
- **Monto del próximo ajuste:** "a definir". **Sin ajuste:** no se muestra la fecha del próximo ajuste.
- **Menú sin parpadeo:** mientras no se sabe cuántos son, "Mi alquiler" → `/panel/alquiler`, que redirige
  al listado si son dos o más; `/panel/alquileres` con uno o ninguno vuelve a `/panel/alquiler`.
- Un finalizado se abre en solo lectura y sin "Lo que viene". Los finalizados del listado se ven
  atenuados y sin acciones (solo se abre su ficha).
- La ficha no muestra otras propiedades del locador, solicitudes de terceros ni legajos ajenos.

**"Lo que viene"** (`lib/contratos/loQueViene.ts`, con `hoy()` del reloj único): la API entrega las
fechas de próximo pago, ajuste y fin; el frontend calcula los días restantes. El vencimiento se calcula
sumando `dias_para_vencimiento` desde la disponibilidad mensual del monto (primer día del período, o
fecha efectiva del último ajuste si es posterior), y continúa contando días al pasar de mes. El interés
por mora queda fuera de esta iteración.

### Finalizar contrato (sin US en Sprint 0; `/panel/contratos/[id]`, back 68b847a y cfa820b)

**Estado (10/12/2026):** conectado en `feature/vistas` (`contratos.service#finalizarContrato`), probado en
mock; **sin probar en real**. Pedido del back: `FINALIZAR-CONTRATO-FRONT.md`.

| Punto | Qué hace el front |
|---|---|
| Cuándo se ve el botón | Solo el locador, en su detalle, con `acciones.finalizar === true` (`ContratoDetalle.finalizarDelBack`). No se deduce del estado. En mock, `getDetalleContrato` lo arma como el back (`true` solo con el vigente) |
| Confirmación | `ConfirmActionModal` con las tres consecuencias: no se reactiva; la propiedad queda pausada y hay que volver a publicarla (o sigue publicada si estaba "publicada/alquilada"); no se pueden registrar más cobros |
| 200 | Vuelve a pedir el detalle (`recargar`) y hace `router.refresh()`, como al quedar vigente (`useRegresoDeFirma`). Mis propiedades, Mis alquileres y el detalle de la propiedad cargan sus datos al montarse (`useServiceCall`, sin caché compartido), así que al entrar ya ven la propiedad pausada |
| 409 `CONTRATO_FINALIZADO` | No es un error: vuelve a pedir el detalle y muestra un aviso informativo ("El contrato ya está finalizado.") |
| 409 `CONTRATO_NO_VIGENTE`, 403, 404, 400 | "Solo se puede finalizar un contrato vigente."; "Solo el locador del contrato puede hacer esto."; "No encontramos este contrato."; el texto del back ("El identificador del contrato no es válido."). 5xx: "No pudimos finalizar el contrato. Probá de nuevo en un momento." |
| Aviso `contrato_finalizado` | En la unión de tipos; lleva a `/panel/alquiler?contrato={id}` (el finalizado se abre en solo lectura). Categoría "contratos" e ícono de contrato por el prefijo `contrato_` (`enlace.ts`), en mock y en real. En mock, finalizar deja el aviso al locatario del elenco |
| Locatario | Mi alquiler y Mis alquileres ya muestran el finalizado en solo lectura (US-27) |
| Volver a postularse | Con la propiedad pausada, el detalle público dice "Ya no está disponible" y el 409 "Esta propiedad ya no recibe solicitudes." se muestra como error del formulario (SOL-01). En mock, una aceptada con el contrato finalizado no bloquea ni el envío ni el botón del detalle (`bloqueaNuevaSolicitud`, `contratoFinalizadoDeAceptadaMock`) |

**Pendiente para backend:**

- **`GET /solicitudes/mias` no dice el estado del contrato de cada solicitud.** El botón del detalle
  público decide con la solicitud más reciente: si es una aceptada, muestra "Ya la solicitaste". Con el
  contrato finalizado y la propiedad publicada otra vez, el back acepta una solicitud nueva, pero en real
  el ex locatario no ve el botón para mandarla. Propuesta: sumar `id_contrato` y `estado_contrato` (el
  contrato que originó la solicitud) a `SolicitudResponse`; el front ya lo lee si viene como
  `Solicitud.contrato` (`bloqueaNuevaSolicitud`). Es la misma brecha anotada en `solicitud.adapter.ts`
  para "Iniciar contrato" (US-05).

### US-07 Firmar contrato de alquiler (Sprint 5, firma con DocuSign; `/panel/contratos/[id]` y `/panel/alquiler`)

**Estado (12/11/2026):** el front está conectado a la firma con DocuSign: el **locador y el locatario**
(Tanda A, PR #32, probada en real) y el **garante** (Tanda B: enlace en el detalle y página pública
`/firma-garante/[token]`, probada solo en mock). Falta en real: el rechazo del locatario desde la app, el
`decline`, todo lo del garante y el cierre a vigente (la cuenta de DocuSign está bloqueada, ver abajo). Guía del back: `Seminario/
FRONT-FIRMA-CONTRATOS.md` (10/11). Contrato de las rutas: [`api-endpoints.md`](api-endpoints.md),
"Firma de contratos".

**Decisiones del PO (11/11): se acepta lo que hizo el back.** Reemplazan las de los Sprints 3 y 4.

- **Los garantes firman**, con un enlace público de 48 h y sin cuenta (Tanda B, ver abajo). Cuentan en los
  firmantes, en `faltan` y en "Firmado por todas las partes". Se sacó el filtro de S4-3.
- **Rechazar vuelve el contrato a borrador** y borra todas las firmas (también la del locatario si ya
  firmó). Quien ya firmó no puede rechazar. El garante no rechaza desde RentAR.
- **D1:** el locador también ve "Rechazar firma" mientras no haya firmado, como acción secundaria;
  la principal para volver atrás es "Modificar" (US-06).
- **No hay "Reenviar invitación"** (no hay mails).
- **D3:** el aviso de "firma simulada" pasa a **"firma de prueba"** mientras se use el entorno de prueba
  de DocuSign. Es un `Alert` local (`AvisoFirmaDePrueba.tsx`), no `SimulatedFeatureNotice`
  (propuesta en `.design-sync/NOTES.md`).
- La lectura hasta la última página, la casilla ("Leí el contrato completo y acepto sus condiciones y
  cláusulas") y la confirmación pasan **antes** de `POST /firmar`: la URL que devuelve dura pocos
  minutos y se usa una sola vez. El front redirige enseguida y no la guarda.
- **D5:** en modo mock, DocuSign se simula en `/simulador-firma` (ver "Modo mock").

**Cómo funciona en el front**

| Paso | Qué hace el front |
|---|---|
| Enviar (alta, paso 4) | `POST /contratos/:id/enviar` con `{ confirma_revision: true }`. La confirmación nombra a todos los firmantes (garantes incluidos). Un 502 deja el contrato en borrador: "No pudimos enviar el contrato, probá de nuevo" |
| Firmar | Leer, casilla, confirmación → `POST /contratos/:id/firmar` → `window.location.assign(url)`. El botón aparece con `acciones.firmar` (locador) o `puede_firmar` (locatario) |
| Volver de DocuSign | `useEventoDeFirma` lee `?event=` una vez (lista blanca en `lib/contratos/eventoFirma.ts`; un valor desconocido es "No se completó la firma", nunca el valor crudo) y lo saca de la URL con `history.replaceState`: recargar no repite la espera |
| `signing_complete` | "Estamos registrando tu firma…" y se vuelve a pedir el detalle cada **2,5 s, hasta 45 s** (`useRegresoDeFirma`). Corta cuando la firma de quien mira figura `firmado` (si era la última, cuando el contrato pasa a `vigente`, y hace `router.refresh()`). A los 45 s: "Todavía estamos registrando tu firma" con "Actualizar". **Nunca** muestra "firmado" por el `event`: solo cuando lo confirma el detalle |
| `decline` | "Estamos registrando el rechazo…" hasta que el detalle da 409 `CONTRATO_BORRADOR` (locador → `/editar?envio=rechazado`) o 404 (locatario → "Rechazaste el contrato. Ya no está disponible") |
| `cancel`, `session_timeout`, `ttl_expired`, `exception` | El mensaje de la guía, sin espera. La firma sigue disponible |
| Rechazar | Modal con motivo opcional (300) y confirmación. 200 `{ id, estado: "borrador" }`: el locador va a `/editar?envio=rechazado`; el locatario ve "Rechazaste el contrato" |
| Vigente | El documento es el firmado (`<código>-firmado.pdf`), con el aviso de firma de prueba. La URL del PDF se pide al hacer clic (S4-13): en Mi alquiler `pdf_url` dura 60 s |

**Tanda B (12/11/2026, `feature/vistas`, probada solo en mock):** el garante firma.

- **Enlace en el detalle del locador** (`EnlaceGarante.tsx`): "Generar enlace" en la fila de cada garante
  pendiente. La URL se ve **una sola vez**, en un modal con "Copiar" y "Vence el dd/mm/aaaa a las HH:MM";
  al cerrarlo se descarta (no va a `localStorage`, `sessionStorage`, logs ni a la URL). Con un enlace ya
  generado en la visita, "Generar otro enlace" pide confirmación ("El enlace anterior va a dejar de
  funcionar"). Después de recargar se ve "Generar enlace" con la ayuda "Si ya le mandaste uno, generar
  otro lo anula": el detalle no informa el enlace vigente (TODO(backend) 1 de la tabla de abajo). El
  garante se identifica por posición con `garantes[]` (TODO(backend) 2).
- **Página pública `/firma-garante/[token]`** (`FirmaGarante.tsx`, layout con solo el logo): sin sesión,
  sin `RequireRole` y sin "Rechazar". Muestra el nombre, el código, la propiedad y el vencimiento (solo lo
  del `GET`), el aviso de firma de prueba, la casilla y la confirmación. **D2:** sin el requisito de la
  última página (la API no da el PDF): la ayuda dice "El contrato completo se abre en DocuSign: podés
  leerlo entero y salir sin firmar".
- **Regresos:** `signing_complete` → "Listo, tu firma quedó registrada" y `decline` → "Declinaste la
  firma…", los dos **sin volver a llamar al `GET`** (el enlace puede no servir más). `cancel`,
  `session_timeout`, `ttl_expired`, `exception` u otro → el mensaje y la pantalla de siempre.
- **Errores:** cualquier 404 es "Este enlace no es válido o ya no está disponible.", sin acciones; 429 →
  "Demasiados intentos, esperá unos minutos."; 409 `SOBRE_NO_DISPONIBLE` y 502 se pueden reintentar.
- **Seguridad:** `Referrer-Policy: no-referrer` en la metadata de la página y como header en
  `next.config.mjs` (`/firma-garante/:path*`), `robots: noindex` y título genérico ("Firma del
  contrato"). El token solo viaja en el path de la API (`auth: false`): ni consola ni storage.
- **Pendiente en real:** todo lo del garante (la cuenta de DocuSign está bloqueada, ver abajo).

**Rutas de regreso (verificado):** `/panel/contratos/[id]` existe y muestra el detalle (el redirect a
Mis propiedades es solo de `/panel/contratos`). `/panel/alquiler?contrato=<id>` abre esa ficha aunque el
locatario tenga varios contratos (el listado solo aparece sin `?contrato=`).

**Caso borde anotado (D4, sin resolver):** con una cuenta de dos roles que, en otra pestaña, cambió
"Viendo como" a locatario, el locador que vuelve de DocuSign a `/panel/contratos/{id}` cae en `/panel`
(`RequireRole` mira el rol activo) y se pierde el aviso. La firma igual se registra.

**Lo que falta del back (mejoras opcionales, ninguna bloquea)**

| # | Qué | Para qué | Dueño |
|---|---|---|---|
| 1 | TODO(backend): `enlace_vence_en` por garante en `GET /contratos/:id/detalle` (solo la fecha, nunca el token) | Mostrar "Vence el dd/mm a las HH:MM" después de recargar. Hoy el vencimiento se ve solo al generar el enlace; después, "Generar enlace" con la ayuda "Si ya le mandaste uno, generar otro lo anula" | backend |
| 6 | TODO(backend), opcional: un `pdf_url` (60 s) en `GET /firma-garante/:token` | Que el garante pueda leer el contrato en RentAR antes de ir a DocuSign. Hoy lo lee en DocuSign (D2) | backend |
| 2 | TODO(backend): `id_garante` en cada firmante garante de `firmas.firmantes` (detalle y pestaña Contratos) y el nombre en las firmas de tipo `garante` de `GET /alquileres-locatario/:id` | Hoy el front empareja por posición con `garantes[]` (el back arma las dos listas en el mismo orden) | backend |
| 3 | `acciones.firmar` del detalle no mira si hay sobre (`puede_firmar` sí) | Sin sobre, el locador ve "Firmar" y recibe 409 `SOBRE_NO_DISPONIBLE` (el front muestra "La firma todavía no está lista") | backend |
| 4 | `GET /alquileres-locatario/:id` sigue mandando `email` y `telefono` de los garantes (ver US-27) | El front los descarta | backend |
| 5 | TODO(backend): **distinguir `RECIPIENT_LIMIT_EXCEEDED` del resto de los 502.** Hoy cualquier error de DocuSign al enviar responde 502 "No pudimos enviar el contrato a firmar. Probá de nuevo en unos minutos.", pero con este error reintentar no sirve. Propuesta: un `codigo` propio (por ejemplo, `DOCUSIGN_LIMITE_CUENTA`) para que el front diga que la cuenta de firma llegó a su límite. El front no cambia hasta que exista | Mensaje correcto cuando la cuenta de DocuSign está bloqueada | backend |

**Bloqueo de la cuenta de DocuSign (sandbox), 11/11/2026.** En la prueba en real de la Tanda A, el cuarto
envío del contrato 34 falló: DocuSign respondió **400 `RECIPIENT_LIMIT_EXCEEDED`** en `POST /envelopes`
("You have reached the maximum number of recipients permitted for a single transaction in your account").
Es un **límite acumulado de destinatarios de las cuentas de desarrollador nuevas**, no un error del código:
cada sobre suma sus firmantes (4 en el contrato 34) y la cuenta ya tenía los de la prueba del back del 10/11.
Mientras la cuenta esté bloqueada **no se puede enviar a firmar ningún contrato en real**. Hace falta que
DocuSign suba el límite o usar otra cuenta de desarrollador (dueño: backend). Quedaron pendientes en real el
rechazo del locatario desde la app y el `decline` en DocuSign (ver §9).

**Brechas que se cierran:** las filas 1 (tabla de firmas), 3, 4 y 7 de la versión anterior de esta
sección (firmas, rutas de firma y mails), y S4-3 (filtro de garantes).

**Modo mock**

- Mismas reglas que el back: firman los garantes, rechazar vuelve a borrador (conserva el código y
  vuelve al paso 1, como `/reabrir`), sin reenvío.
- **`/simulador-firma`** (solo con `NEXT_PUBLIC_USE_MOCKS=true`; en real, 404): reemplaza a DocuSign.
  Firmar o Declinar se registran **8 s después** (60 s con "Simular un aviso demorado"), como el aviso de
  DocuSign; "Cerrar sin firmar" y "Dejar vencer la sesión" no registran nada. Sirve también para el
  garante, que llega desde `/firma-garante/[token]`. Los datos viajan en el fragmento de la URL; en `localStorage` (`rentar:mock:firmas-diferidas`) no quedan URLs ni tokens. Detalle en
  `apps/web/src/lib/mocks/README.md`.
- CT-2026-0207 arranca pendiente con 0 de 3 firmas (Nicolás, Julieta y Hugo). En mock,
  `/panel/contratos/<id>` acepta el id interno (`BOR-<n>`) o el código `CT-AAAA-NNNN`.
- Limitación conocida (§10): el DNI de un garante cargado en el navegador vive solo en memoria; después
  de recargar, un contrato que volvió a borrador pide el DNI de nuevo para reenviarlo.

**PDF:** el documento es el PDF que subió el locador (`VisorPdf`, con `pdfjs-dist`). Con el contrato
vigente, el back devuelve el PDF firmado (contrato, hoja de firmas y 4 páginas de DocuSign). En mock,
todos los contratos usan `public/mocks/contrato-ficticio.pdf` (6 páginas, sin datos reales).

**Cómo se cuenta la lectura:** son las páginas reales del PDF, vistas en el visor
(`lib/contratos/lectura.ts`): volver atrás no resta. Al recargar, empieza de nuevo.

**Contratos anteriores a RentAR** (los 5 vigentes del elenco y CT-2023-0041): no tienen firmas
registradas; el detalle lo dice y no las inventa.

### US-05 Registrar contrato de alquiler (Sprint 3, tanda 2, `/panel/contratos`)

**Estado (03/11/2026).** El **registro del contrato** está implementado en el back: iniciarlo desde una
solicitud aceptada, consultarlo, editarlo por pasos (garantes y condiciones) y cargar su PDF. Contrato
de la API en [`api-endpoints.md`](api-endpoints.md), "Contratos". Descartar un borrador
(`DELETE /contratos/:id`) y reabrirlo (`POST /contratos/:id/reabrir`) existen desde el 04/11. **Todavía no
existe** enviar a firmar (`POST /contratos/:id/enviar`).

**Contratos de una propiedad (US-43, 04/11/2026).** `GET /inmuebles/:id/contratos` está
**implementado** (Bearer + rol locador): el historial de contratos de **una propiedad**, para que el
locador los vea desde sus alquileres. **No hay** un listado general `GET /contratos`. Devuelve los
estados borrador, pendiente de firma, vigente y finalizado: **no** la oferta (estado 1) ni los de baja
lógica (`activo = false`). Sin DNI ni contacto y sin los datos de la propiedad (es la de la ruta). Trae `firmas` (quién firmó con fecha y hora y quién falta; en el vigente, `firmado_por_todos_el`) y `pdf` (URL firmada de 5 minutos) en los pendientes de firma y vigentes, con el mismo formato que el detalle (US-42). La respuesta es `{ contratos, solicitud_para_contrato }`: la segunda es la solicitud aceptada sin contrato, para ofrecer "Iniciar contrato" cuando no hay contrato actual. Una
propiedad inexistente, ajena o dada de baja responde **404**. Orden: el más reciente primero (por fecha
de inicio; los borradores sin fecha, arriba). Campos y reglas: `api-endpoints.md`,
`ContratoResumenResponse`. Cambios para el front: los campos son `fecha_inicio_contrato` y
`fecha_fin_contrato` (no `fecha_inicio` / `fecha_fin`), la respuesta no
trae `inmueble`, y ni `GET /contratos` ni `GET /contratos?rol=locatario` existen (el locatario usa
`GET /alquileres-locatario`).

El front (`services/contratos.service.ts`, `services/adapters/contrato.adapter.ts`,
`components/contratos/*`, `lib/contratos/*` y `app/(app)/panel/contratos/*`) funciona en **modo mock**.
En real llama a rutas que no coinciden con las del back: **el back define el contrato de la API** y el
front se adapta (equivalencias en `api-endpoints.md`, "Estado real de los endpoints").

**Cambio de la US-05 (02/11/2026):** el paso 3 pasó de "Cláusulas" a **"Carga"**: el contrato se sube
como **PDF de hasta 5 MB**. Ya no hay plantilla ni cláusulas editables en el alta.

**El bloqueante del esquema, resuelto.** La tabla `contrato` guardaba a la vez las condiciones de la
PUBLICACIÓN y el contrato, y `contrato.id_inmueble` era `UNIQUE`. Se resolvió **sin mover las
condiciones al inmueble** (la propuesta anterior, que tocaba US-01, US-02, US-03 y el front de
propiedades): cada inmueble tiene **dos filas** en `contrato`.

| | Oferta | Contrato en curso |
|---|---|---|
| Qué es | Las condiciones de la publicación | Lo que se negocia, se firma y rige el alquiler |
| Estado | `1` disponible, siempre | `5` borrador → `4` pendiente de firma → `2` vigente → `3` finalizado |
| Cuántas | Una por inmueble | Una en curso por inmueble (los finalizados quedan de historial) |
| Quién la lee | El listado y el detalle públicos | El alta de contrato; "Mis alquileres" cuando está vigente |

Las dos filas se garantizan con índices únicos parciales. El contrato en curso nace de la oferta (no la
modifica), así el precio público no cambia mientras se negocia, y al terminar el contrato la propiedad
vuelve con la misma oferta. Migraciones: `20261102000000` a `20261103000001` (ver
el comentario de cada migración). Endpoints existentes ajustados: listado y detalle de propiedades
(leen la oferta), "Mis alquileres" del locador y la baja lógica de propiedades (US-04, que ahora da 409
si hay un contrato pendiente de firma).

**Ajustes del 03/11/2026** (pedidos del equipo; ya aplicados en la base, migración
`20261103000001_us05_borrador_nulos_y_codigos`, y en la API):

- **Borrador incompleto:** la duración, el monto inicial y el plazo de vencimiento aceptan `null` al guardar
  (`PATCH /contratos/:id`). `contrato.monto_alquiler` pasó a admitir `NULL` solo en un borrador (un `CHECK`
  exige monto en todo contrato que no sea borrador). Lo obligatorio se exige al enviar a firmar.
- **`dias_para_vencimiento` es un plazo en días**, como lo usa `/alquileres-locatario` (US-27): los días que
  tiene el locatario para pagar desde que el monto queda disponible, no el día del mes. El registro se
  alineó con US-27 (rango de 1 a 28, por defecto 10 días) y la US-05 se corrigió en ese sentido.
- **`codigo` en los 409:** el sobre de error pasa a ser `{ success, message, error, codigo }`. Códigos de
  contratos: `SOLICITUD_NO_ACEPTADA`, `SOLICITUD_CON_CONTRATO`, `PROPIEDAD_CON_BORRADOR`,
  `PROPIEDAD_CON_CONTRATO`, `PROPIEDAD_SIN_OFERTA`, `CONTRATO_DUPLICADO`, `CONTRATO_NO_EDITABLE` y, desde US-06, `CONTRATO_VIGENTE`, `CONTRATO_FINALIZADO`, `CONTRATO_FIRMADO_POR_LOCATARIO` y `CONTRATO_YA_EN_BORRADOR`. El manejador
  de errores lo incluye en cualquier error que lo traiga (ver §10, punto 7).

**Lo que se hizo en la base**

| # | Qué | Estado |
|---|---|---|
| 1 | Separar publicación y contrato | Hecho: dos filas (arriba), sin el `UNIQUE` de `id_inmueble` |
| 2 | `estado_contrato`: `borrador` (5) | Hecho. `rescindido` no se agregó |
| 3 | Columnas en `contrato`: `codigo` (único), `id_solicitud` (único), `ultimo_paso_borrador` (1 a 4), `pdf_nombre_original`, `pdf_tamano_bytes`, `pdf_subido_en`. Se reutilizan `dias_para_vencimiento` (plazo de pago en días, 1 a 28; de US-27), `pdf_storage_path` y `pdf_sha256` | Hecho. El monto inicial y la periodicidad usan `monto_alquiler` (acepta `NULL` solo en un borrador) y `frecuencia_ajuste`. La duración y el plazo también aceptan `NULL` |
| 4 | Tabla `garante` (`nombre`, `apellido`, `dni`, `email`; única por contrato en DNI y correo) | Hecho. Trae también las columnas de firma, que todavía no se usan |
| 5 | Cláusulas | **Ya no corresponde** (el paso 3 es un PDF). La tabla `clausula_contrato` se creó y se eliminó en `20261103000000` |
| 7 | "Sin ajuste" se guarda como `indice_aumento` en `NULL` | Hecho |
| 11 | Bucket `contratos-pdf` (privado, de US-27): solo `application/pdf` y hasta 5 MB | Hecho |

**Lo que falta**

| # | Qué | Para qué | Dueño |
|---|---|---|---|
| 6 | Firmas del locador y el locatario: las columnas están en `contrato_x_usuario` (fecha y hora, estado, motivo de rechazo). Faltan `fecha_ultima_invitacion` y sacar la IP y el hash que hoy exige el CHECK en estado `firmado` | US-07 | db |
| 8 | La ruta que falta: `POST /contratos/:id/enviar` (el listado por propiedad ya está: `GET /inmuebles/:id/contratos`, US-43) (valida lo obligatorio y que haya PDF, asigna `CT-AAAA-NNNN` y pasa a pendiente de firma) | Cerrar US-05 | backend |
| 9 | `/solicitudes/recibidas`: sumar `id_contrato` y `estado_contrato` (el contrato que originó la solicitud) e `inmueble_con_contrato` (si el inmueble tiene otro vigente o pendiente) | "Iniciar contrato" / "Continuar contrato". Mientras no vengan, en real el botón aparece en toda aceptada y lo frena el 409 de `POST /contratos` (TODO(backend) en `solicitud.adapter.ts`) | backend |
| 10 | `AdjustmentIndex` (el índice de la publicación) no tiene CAC: el alta de propiedad solo ofrece ICL e IPC. El contrato sí lo ofrece (`IndiceContrato`). Si la publicación tiene que poder usar CAC, se suma a US-01 y al tipo | Coherencia publicación/contrato | front + PO |
| 11 | **PDF subido sin registrar (11/11).** Desde el 11/11 el front sube el PDF recién con "Guardar borrador" o "Enviar a firmar" (antes, al adjuntar). Reemplazar el PDF no deja huérfanos: `registrarPdf` borra el anterior y `descartar` borra el del borrador. Queda un caso: si el archivo llega al bucket (`url-subida` + `uploadToSignedUrl`) pero el `PUT /contratos/:id/pdf` no (pestaña cerrada o red cortada entre los dos pasos), la ruta nueva queda en `contratos-pdf` sin contrato que la apunte. Propuesta: limpieza periódica de los `contrato-<id>/<uuid>.pdf` del bucket que no figuren en `contrato.pdf_storage_path` y tengan más de un día (sin tocar los `firmado-<uuid>.pdf`) | Que el bucket no acumule PDFs con datos personales sin dueño | backend |
| 12 | **`POST /contratos/:id/enviar` ya existe (DocuSign, 09/11), sin conectar en el front.** `ENVIO_A_FIRMA_DISPONIBLE` sigue en `USE_MOCKS` (decisión del PO: la conexión va en un bloque aparte). Diferencias a resolver en esa conexión: (a) el 409 de "ya no es borrador" en `/enviar` es `CONTRATO_NO_BORRADOR`, y en `PATCH` / `PUT /pdf` es `CONTRATO_NO_EDITABLE`, que es lo que el alta espera para llevar al detalle; (b) `/enviar` pide el body `{ "confirma_revision": true }` (si no, 400 `FALTA_CONFIRMAR_REVISION`), y `enviarAFirmar(id)` hoy no manda body; (c) sin PDF en Storage responde 400 `FALTA_PDF`. El orden del alta al enviar queda: subir el PDF pendiente → `PATCH` → `POST /enviar` | Cerrar US-05 en real | front + backend |


**Decisiones del PO de esta tanda**

- **Firmas:** firman locador y locatario. El garante es un dato del contrato y **no firma** este
  sprint (la confirmación del paso 4 nombra solo a los dos).
- **Contrato:** se carga como **PDF de hasta 5 MB** (cambio de la US-05, 02/11/2026). Ya no hay
  plantilla RentAR ni cláusulas fijas, editables o propias en el alta.
- **Pendiente de firma:** la propiedad sigue publicada.
- **PDF (11/11, reporte de Tino):** el PDF adjuntado es un cambio más del borrador. Queda en memoria
  (nunca en `localStorage`: pesa hasta 5 MB y tiene datos personales), dispara el aviso de cambios
  sin guardar y se marca "todavía no está guardado" en Carga y en Revisión. "Guardar borrador" y
  "Enviar a firmar" suben primero el PDF y después hacen el `PATCH`: si la subida falla no se guarda
  nada; si falla el `PATCH`, el PDF ya quedó y el resto sigue sin guardar. Igual en US-06 (borrador
  reabierto) y en mock.
- **Rutas:** `/panel/contratos`, `/panel/contratos/nuevo?solicitud=<id>` y
  `/panel/contratos/[id]/editar`. **`/[id]/editar` no está en `docs/MapaDePantallas.pdf`** (el mapa
  tiene `/nuevo` y `/[id]`): `/[id]` queda para el detalle de US-07. Sin `?solicitud=`, `/nuevo`
  muestra un selector de solicitudes aceptadas sin contrato (nada de carga manual).
- **Después de enviar:** el resultado va dentro del alta (código, firmantes, "Ir a Contratos"). En el
  listado, pendientes, vigentes y finalizados van sin link hasta la tanda 3 (desde la tanda 3,
  linkean al detalle de US-07; el resultado suma "Ver contrato y firmar").
- **Índice por defecto:** el de la publicación (ICL o IPC); si no tiene, "Sin ajuste".
- **Guard:** `RequireRole role="locador"` en `/panel/contratos/*` (`layout.tsx`). Desde el Sprint 4, `/panel/contratos` solo redirige a Mis propiedades (US-43).

**Día de vencimiento: plazo en días, contado desde el inicio del contrato (10/12, resuelve S4-2).**
Con inicio el día D y plazo N, cada período va de D al día anterior del mes siguiente y vence en D + N
(inicio 20, plazo 10: vence el 30; inicio 26: el 5 o 6 del mes siguiente). Son `duracion_meses` pagos
completos. Si D no existe en un mes, se usa el último día. Si la última firma llega con el período
empezado, el plazo corre desde que el contrato queda vigente. `periodo` (`AAAA-MM`) es el mes en que
empieza. Solo para contratos que pasen a vigentes con la migración `20261210000000` aplicada.

**Para el front (10/12), nada bloqueante:** los DTO no cambian. Quedan dos cosas:
- `resumenDelMes` (`lib/cobros/resumenPanel.ts`) y los indicadores de `lib/cobros/listado.ts` filtran por
  `periodo` igual al mes actual. Un período del 26/12 al 25/01 vence el 05/01 y en enero no aparece en
  esos números. Conviene filtrar por el mes de `vencimiento`.
- El mock sigue con el mes calendario: `periodosDeContrato` (`lib/mocks/periodos.mock.ts`), el `fin` de
  `cobro-mock.adapter.ts#calcular` y `proximoPago` (`lib/contratos/loQueViene.ts`).

**Pendiente del front (issue #15):** la regla "mientras el inmueble tenga una solicitud aceptada,
sigue publicado pero no recibe solicitudes nuevas" (tanda 5 del Sprint 2) **no está en el mock**:
`solicitudes.service#propiedadSolicitableMock` solo mira el estado de la propiedad. Con SOL-2026-0031
aceptada, Rondeau 480 sigue recibiendo solicitudes nuevas en mock.

**Datos sensibles:** el DNI de las partes y de los garantes se ve solo en el alta (pasos 1 y 4), nunca
en el listado. En mock, el DNI de los garantes que se cargan no se guarda en `localStorage` (vive en
memoria hasta recargar; ver §10).


**"Sin ajuste" sale del alta (09/12).** El back rechaza enviar a firma sin índice (3efde13:
`contrato-envio.validacion.ts` y el trigger `20261209000005`), así que el paso 2 solo ofrece ICL e IPC y el índice
es obligatorio ("Elegí un índice de ajuste (ICL o IPC).", el texto del back). Si la publicación no tiene índice, el
borrador arranca sin elegir (`sin_ajuste` en el tipo, que queda para mostrar contratos viejos). El criterio de la
US-05 todavía nombra "Sin ajuste": lo corrige el PO.

**BUG-17 (SCRUM-261), 09/12: el cobro se edita en el contrato.** Back en `develop` (9028710: `PATCH /contratos/:id`
acepta `medios_pago`, `interes_por_dia` y `dias_gracia`; la US-05 dejó de pedirlos en solo lectura en 08107f9). En el
paso 2 los tres arrancan con los de la publicación (el back los copia al crear el borrador) y se editan con las mismas
reglas que el alta de la propiedad: al menos un medio, interés de 0 a 5 % por día y días de gracia enteros de 0 a 31,
obligatorios si hay interés (el back lo exige al enviar). Se mandan solo si cambiaron; `medios_pago` reemplaza la lista.
NOTA: "Mercado Pago" (3) y "Débito automático" (4) no se ofrecen; si el contrato los heredó y se tocan los medios, se
pierden. `POST /contratos` también acepta `condiciones` con los tres, pero el front no lo usa: el borrador se crea y se
edita después. Sin probar en real.

### US-20 y US-21 Mi perfil (Sprint 3, tanda 1, `/panel/perfil`; conectado en `feature/conexion-perfil`)

Los datos personales están **conectados**: `GET /usuarios/me` y `PATCH /usuarios/me` (develop,
917e8ff). El 06/11 el back sumó `bloqueo_identidad` al GET, el `codigo` en los 409 y el correo en el PATCH. El legajo se sacó de US-20 y US-21: no se implementa. Contrato, validaciones del back y
cómo traduce el front cada error en [`api-endpoints.md`](api-endpoints.md), "Perfil".
Front: `services/perfil.service.ts`, `services/adapters/perfil.adapter.ts`, `components/perfil/*`.

**Front alineado con el back del 06/11 (09/11, `feature/vistas`).**
- **Correo:** es un campo más de "Datos personales" y viaja en el mismo `PATCH /usuarios/me`. Se
  aplica al guardar, en mock y en real. Se sacó todo el flujo de confirmación por enlace
  (`supabase.auth.updateUser({ email })`, el aviso "pendiente de confirmación", "Pedir el cambio a
  otro correo" y los avisos `?correo=`). `EMAIL_DUPLICADO` → "Ese correo ya está registrado en otra
  cuenta."; el 400 de formato → el mensaje de US-35.
- **Sesión después de cambiar el correo:** la API identifica al usuario por el `sub` del token, no
  por el correo, así que la sesión abierta sigue sirviendo. El token guarda el correo viejo hasta
  renovarse (1 hora): después del 200 el front llama a `supabase.auth.refreshSession()` y a
  `refrescarUsuario()` (relee `/usuarios/me`). El `UserMenu` muestra nombre y rol, no el correo.
- **Bloqueo:** el adaptador lee `bloqueo_identidad`; nombre, apellido y DNI se ven bloqueados antes
  de editar ("Formás parte del contrato CT-…, que está vigente/pendiente de firma"; sin `codigo`, no
  se nombra el contrato). El 409 queda de respaldo.
- **409:** el adaptador decide solo por `codigo`; ya no busca "contrato", "23505" ni "duplicate key".
- **Legajo:** afuera del perfil (bloque, tipos, mocks y precarga en la solicitud). La solicitud
  (US-35) sigue igual, con sus valores por defecto. El menú dice "Mi perfil".
- **`/auth/confirmar`:** queda como redirección simple a `/panel/perfil`, sin lógica, para que un
  enlace viejo de cambio de correo no termine en un 404 (decisión del PO, 09/11). Está en la lista
  de Redirect URLs del proyecto de Supabase.
- **Cambio de correo pendiente del flujo viejo (consulta de solo lectura, 09/11):** un solo usuario,
  el **23**, pidió un cambio el 09/11 a las 18:02 (hora de Argentina) con el front viejo y no
  confirmó ningún enlace. Los enlaces duran 1 hora (`mailer_otp_exp = 3600`, leído de la
  configuración de Auth), así que ya vencieron. Quedan los campos `email_change*` en `auth.users`;
  no se tocaron (lo decide el PO).

**Swagger ↔ código (09/11, para Camila).** Gana el código. Diferencias:
1. El 200 del `PATCH /usuarios/me` no tiene esquema; el código devuelve lo mismo que el GET (con
   `bloqueo_identidad` y `roles`).
2. El 400 no lista el correo con formato inválido ("El correo electrónico no tiene un formato
   válido."), el 400 "No se pudo actualizar el correo electrónico." (Auth rechaza el cambio por otra
   causa) ni las reglas de nombre, apellido y DNI.
3. No dice que el correo se guarda sin espacios y en minúsculas.
4. Mandar nombre, apellido o DNI **sin cambiarlos** igual da 409 si hay contrato bloqueante (el
   front ya manda solo lo que cambió).
5. El comentario de la migración `20261106000000` describe el flujo viejo (el front con
   `updateUser`); el trigger sigue sirviendo, pero el texto confunde.

**Brechas que siguen**

| # | Qué | Para qué | Mientras tanto, en el front | Dueño |
|---|---|---|---|---|
| 1 | **Borrar el teléfono o la fecha de nacimiento** (hoy `""` o `null` dan 400) | US-20 muestra "Sin cargar" para un dato que no está; hoy no hay forma de volver a ese estado | El front frena antes del back: "Por ahora no se puede borrar el teléfono, solo cambiarlo" (y lo mismo con la fecha) | backend |
| 2 | **Teléfonos del seed sin código de país** ("3511112233", 10 dígitos) | US-20 pide mostrar el teléfono en E.123 (`+54 351 …`), y eso necesita el código de país | Se muestran tal cual, sin "+" y sin inventar el 54. Si el usuario no toca el campo, el número no viaja; si lo cambia, se guarda con el código que escriba. Corregir el seed (anteponer `54`) lo resuelve | db |

**Resuelto en el back el 06/11** (`feature/modificar_usuario_contraseña`):
- `GET` y `PATCH /usuarios/me` traen `bloqueo_identidad` (`{ codigo, estado: "vigente" | "pendiente_firma" }` o `null`).
- Los 409 del `PATCH` llevan `codigo`: `DNI_DUPLICADO` (con mensaje propio, no el de Postgres), `EMAIL_DUPLICADO` e `IDENTIDAD_BLOQUEADA_POR_CONTRATO`.
- El Swagger muestra el teléfono sin "+".
- El `PATCH` acepta `email` (ver "Correo" abajo).
- La migración `20261106000000` agrega el trigger `trg_sincronizar_email_usuario`, que copia `auth.users.email` a `usuario.email`.
- **El legajo se sacó de US-20 y US-21**: no se implementa. El front también lo sacó (09/11).

Resuelto en la tanda anterior: el `GET` y el `PATCH` existen, los dos devuelven la misma forma (el usuario
más `roles`), el back repite las validaciones de US-21 y el bloqueo por contrato contempla el estado
4 "pendiente de firma" (migración `20261021120000`). La ruta aparte `/usuarios/me/perfil` que había
propuesto el front ya no hace falta: el back amplió `/me`.

**Contraseña (verificado en real el 06/11: la opción está activa).** El front cambia la contraseña con
`supabase.auth.updateUser({ password, current_password })`. Supabase **solo verifica la contraseña
actual si está activa la opción "Require current password when changing password"** (en las
opciones de contraseña de Authentication del dashboard; guía "Password security" de Supabase. En un
Auth propio: `GOTRUE_SECURITY_UPDATE_PASSWORD_REQUIRE_CURRENT_PASSWORD=true`). **Sin esa opción, Supabase ignora `current_password` y cambia la contraseña
aunque la actual esté mal**: la prueba "cambiar la contraseña ingresando mal la actual (falla)" pasaría
a ser un agujero. Con la opción activa, la actual incorrecta responde **400 `current_password_invalid`**
(el texto dice "Current password required when setting new password.", engañoso: el front mira el
`code`, verificado en `supabase/auth`, `internal/api/user.go`). `same_password` y `weak_password`
son 422. No activar "Secure password change" (pide un código por mail si la sesión tiene más de 24 h:
el front lo traduce, pero no tiene la pantalla para el código).

**Correo (cambio del 06/11, decisión del equipo).** El equipo no trabaja con correos reales y el
servicio de correo por defecto de Supabase rechaza las direcciones inventadas (`@rentar.com`) cuando
tiene que mandar un enlace (error `email_address_invalid`). Por eso **US-21 ya no pide confirmar el
correo desde un enlace**: el cambio se aplica de inmediato.

**Back (hecho y probado en real el 06/11).** `PATCH /usuarios/me` acepta `email`:
- Valida el formato (el de US-35) y lo guarda en minúsculas.
- Cambia `usuario.email` y el correo de login en Supabase Auth con
  `auth.admin.updateUserById(..., { email, email_confirm: true })`, sin mandar mails.
- Si Auth lo rechaza, se revierten los campos ya guardados.
- Si el correo es de otra cuenta, responde **409** con `codigo` `EMAIL_DUPLICADO`.
- El dashboard de Supabase no necesita nada del correo (ni Redirect URLs, ni la plantilla, ni "Secure email change").

**Por qué dos caminos (decisión del 06/11).** La contraseña se sigue cambiando directo con Supabase Auth
(`/auth/v1/user`): vive solo en Auth, no hay nada que sincronizar y Supabase ya verifica la actual. El
correo va por `PATCH /usuarios/me` porque vive en dos tablas y porque Supabase rechaza las direcciones
inventadas: se probó `PUT /auth/v1/user` con `{ email }` incluso con "Confirm email" apagado y sigue
respondiendo `400 email_address_invalid` para `@rentar.com`. Sin enlace de confirmación, quien tenga una
sesión abierta puede cambiar el correo de login; el equipo lo aceptó para las cuentas de prueba.

**Decisiones del PO de esta tanda**

- **(Histórico: el legajo salió de US-20 y US-21 el 06/11; las decisiones de legajo e ingresos de abajo ya no aplican al perfil.)**
- **Ingresos:** en el perfil, 0 falla y vacío pasa (US-21). En la solicitud, un ingreso vacío en el
  perfil se precarga **vacío**, no 0: el 0 de US-35 es "prefiero no informarlo" y lo decide el usuario
  en cada solicitud. El ingreso de la solicitud es **vacío por defecto** también en real, mientras
  `/preparar` no mande el legajo. Es opcional: vacío y 0 se envían igual (`ingresos: null`).
- **Legajo completo** (US-20): situación distinta de "-", ingreso cargado y al menos una garantía
  (`lib/perfil/legajo.ts`).
- **Diseño vs. US** (gana la US): sin "Guardar cambios" global (se guarda por bloque); nombre y DNI
  bloqueados (no "piden confirmación"); garantías de US-35; el legajo se muestra para todos. Quedan
  fuera documentación (FileDropzone), verificación de teléfono, "Cómo te avisamos", "Resumen de la
  cuenta" y "Dar de baja": no están en US-20 ni US-21.
- **Aviso al salir:** cubre recargar, cerrar, los links internos, "Cerrar sesión" (el modal
  aparece antes de `signOut`) y el selector "Viendo como"; **no** cubre el botón Atrás
  (`lib/navigation/AvisoCambiosProvider.tsx`).
- **Datos sensibles en mock:** el DNI que se edita en el perfil vive solo en memoria (no en
  `localStorage`). Ver §10, "Pendientes del front".

### US-39 Iniciar y cerrar sesión

| Brecha | Dueño |
|---|---|
| ~~`/usuarios/me` no devuelve teléfono, DNI ni fecha de nacimiento~~ **Resuelto en `feature/consultar_usuario`:** el back los devuelve (junto con `id, nombre, apellido, email, roles`). Falta que el front los lea en el adaptador y que la pantalla de perfil los muestre. | front |
| No hay estado de cuenta (activa, suspendida): el front asume `activo`. | db |
| `GET /usuarios/me/contextos` para el "Viendo como" (hoy se calcula en el front). | backend |
| En el Swagger de `/usuarios/me` el esquema de seguridad se llama `bearerAuth`, pero el definido en `config/swagger.ts` es `SupabaseBearerAuth`. | backend |

### US-19 Registrar usuario

| Brecha | Dueño |
|---|---|
| El 409 trae el texto crudo del error (en inglés el de Auth, el de Postgres para el DNI). Responder un código por campo (ej. `email_duplicado`, `dni_duplicado`) y el mensaje en español. | backend |
| La contraseña: el front pide al menos 8 caracteres, mayúscula, minúscula y **un número**, solo letras y números (`PASSWORD_REGEX`); el back no exige el número. Sumarlo a su regex. | backend |
| La tabla `usuario` tiene una columna `contrasena`, y un registro la tiene cargada. Supabase Auth ya maneja las contraseñas: revisar si se puede sacar. | db |

### US-34 Consultar propiedades a alquilar

**Desde el 08/12, la búsqueda se resuelve en el servidor.** c80e716 (Thiago) suma varios valores por
filtro, "4 o más", tags con todas las elegidas, provincia, ciudad y `orden=recientes`, trae todo en
una consulta (~0,3 s; antes ~16 s, PROP-06) y corta `limit` en **10**. ae7de03 ordena por precio con
`inmueble.precio_publicado` y responde **400** a una página que no existe; 52d9b93 pone un tope de
999.999.999 a los números. Probado contra la API real el 08/12 (solo GET, 9 disponibles): todos los
filtros, el orden por precio en las dos direcciones y entre páginas, y el 400.

El front (`propiedades.service.ts#buscarPropiedades`) manda la búsqueda con los params del back
(`propiedad.adapter.ts#consultaDeDisponibles`): el barrio va por nombre (catálogo del piloto o, si no
está, el nombre que vino en las ubicaciones), "Córdoba Capital" va como "Córdoba", los números se
recortan al tope y una página que no existe muestra la última. El "Ver N propiedades" pide
`limit=1` y usa `total`. Las opciones de ubicación todavía piden todas las páginas, de a 10.

| Brecha | Dueño |
|---|---|
| ~~**`/disponibles` ignora los filtros**~~ **Resuelto (ce677a4, 29/09; probado el 06/10).** | — |
| ~~**`barrio` filtra por nombre exacto**~~ **Resuelto en el front (08/12):** el front traduce el slug al nombre (`nombresDeBarrio`). Sigue dependiendo de que el texto de la base coincida (ver "texto libre" abajo). | — |
| ~~**Un solo valor por filtro, y `tipo` por id**~~ **Resuelto (c80e716, 08/12): acepta listas separadas por coma; `/buscar` ya filtra en el back.** Lo que sigue es el registro del 17/11/2026 (con las 11 de la demo). El front permite elegir varios barrios, varias tipologías y varias cantidades de dormitorios/ambientes; el back acepta uno de cada uno. `barrio=Nueva Córdoba&barrio=Güemes` da 0 (en vez de 4). `tipo` es el id de `tipo_inmueble` (`tipo=1` = Departamento): `tipo=departamento` (lo que usa la URL del front) o `tipo=1&tipo=2` responden 400 con `invalid input syntax for type integer: "NaN"`. Con un valor anda: `barrio=Nueva Córdoba&tipo=1` devuelve 1, lo mismo que filtra el front. Propuesta: aceptar listas (param repetido o separado por comas) y, para `tipo`, aceptar también el nombre o publicar el catálogo de ids. **Por eso, hoy `/buscar` no le manda ningún filtro al back:** pide `/disponibles?page=1&limit=1000` (`TOPE_DISPONIBLES_CLIENTE`) y filtra, ordena y pagina en el navegador (`propiedades.service.ts#buscarPropiedades` → `lib/search/busqueda.ts#buscarEnLista`). Funciona con las 11 de la demo, pero no escala, y cada búsqueda tarda lo que tarda traer todas (~13 s, ver "Consultas por item"). | — |
| **`tipo` con varios valores da 400** (desde 52d9b93, 08/12). El controlador valida `tipo` como un solo número (`numeroOpcionalQuery`): `tipo=1,2` responde "tipo debe ser un valor entero…" y `tipo=1&tipo=2`, "tipo debe enviarse una sola vez." Con c80e716 andaba. `dormitorios` y `ambientes` usan `numeroOpcionalSimpleQuery` y aceptan listas: usar lo mismo para `tipo`. Mientras tanto, `/buscar` con dos tipologías muestra "No pudimos cargar las propiedades". | backend |
| ~~**"4 o más" dormitorios o ambientes**~~ **Resuelto (c80e716, 08/12):** en la lista, el 4 vale "4 o más" (y existen `dormitoriosMin` y `ambientesMin`). | — |
| ~~**Consultas por item**~~ **Resuelto en `/disponibles` (c80e716, 08/12):** una consulta con los embebidos, ~0,3 s por página (PROP-06). `/mis-alquileres` no se midió de nuevo. | — |
| ~~Expensas sin contrato~~ **Resuelto (29/09, `develop` 8f9bf8c y ce677a4):** el detalle manda `null` sin contrato y el listado vuelve a pedir contrato, así que su `0` es real. El front muestra `0` como "Sin expensas" y `null` (o un `-1` viejo) vacío, nunca "$0". | — |
| ~~Nombre del estado "alquilada con fecha"~~ **Resuelto (29/09, `develop` 2264372):** el back normalizó todo a `'publicado/alquilado'` (validación, `EstadoAlquiler`, `/disponibles`, `/mis-alquileres`, con migración). El alta mandaba `publicado/alquilado` para una alquilada con fecha y `alquilado` sin fecha; la lectura también acepta `alquilado` + fecha, por las viejas. **Desde el 08/12 (af0e4d6, bug 02) el alta ya no ofrece "Alquilada":** ver US-01. | — |
| El item no trae `estado_alquiler`: el front muestra "Disponible desde" si tiene `fecha_disponible`. | backend |
| ~~No filtra por provincia ni ciudad~~ **Resuelto (c80e716, 08/12):** `provincia` y `ciudad`, por texto exacto. | — |
| `orden=recientes` existe (c80e716) y ordena por `publicado_en`, pero las 9 publicadas de la base real lo tienen vacío (al 08/12): entre ellas el orden es por id. Cargarles la fecha. Tampoco se devuelve en el item (PROP-16). | db |
| Ciudades y barrios son texto libre ("Córdoba" vs. "Córdoba Capital"; "Alberdi" no está en el catálogo del front). El filtro compara el texto exacto, así que un barrio cargado distinto ("alta cordoba") no aparece al filtrar por "Alta Córdoba". Hace falta un catálogo de ubicaciones; sin él, las opciones de ubicación se arman pidiendo todas las páginas de `/disponibles`. | db |
| ~~El tag "Apto profesional" del front no existe en `tags_inmueble`~~ **Resuelto (09/12):** el front lo sacó (RentAR no alquila locales). Las características son las 4 de la base. | — |
| El índice CAC de la base no está en el front (US-01 habla solo de ICL e IPC): se muestra sin índice. | front / PO |

### US-03 Modificar y US-04 Eliminar mis propiedades (Sprint 2, tanda 3)

**US-03 y US-04 no tienen criterios de aceptación** (ni en `Documentación/md/US/` ni en Jira,
SCRUM-20 y SCRUM-21): se usó el diseño ("Detalle de propiedad del locador" · 01, 05 y 06) como
criterio, igual que con US-41. El PO tiene una propuesta de criterios para cargar.

| Brecha | Dueño |
|---|---|
| **No existe `GET /mis-alquileres/:id`** (el detalle de una propiedad del dueño, con dirección exacta, condiciones, fotos, tags y contrato vigente; 404 si no es suya). Ver `api-endpoints.md`. **Puente (09/10):** `getMiPropiedad` pide `GET /mis-alquileres` (todas las del dueño) y busca el id; si no está, "No encontramos esta propiedad". No escala: cuando exista la ruta, se borra `propiedad.adapter.ts#misAlquileresItemToDetalleResponse` y se pide solo esa. | backend |
| **`/mis-alquileres` no manda `contrato.estado` ni `fecha_fin_contrato`.** Con el puente, **el contrato vigente se DEDUCE de `estado_alquiler`** (`alquilado` o `publicado/alquilado` = vigente). Es una aproximación: en la base hay `publicado/alquilado` cuyo contrato está en estado "disponible" (inmueble 13) y el front los toma como vigentes (bloquea precio, ajuste y eliminar); y no se usa el locatario porque hay contratos vigentes sin él (inmueble 3). Además, el contrato va **sin fecha de fin**: el encabezado dice "Contrato vigente" (sin "hasta…"), "Lo que sigue" no muestra el vencimiento y el aviso de eliminar no dice hasta cuándo. Sumar los dos campos al item (o a la ruta nueva). | backend |
| **Contratos vigentes sin locatario** en los datos de prueba (inmueble 3: contrato 3 vigente, sin fila de locatario en `contrato_x_usuario`). El front muestra "—" en "Locatario". `ContratoVigenteResumen.tenantName` y `endDate` pasaron a admitir `null` (`@rentar/shared-types`). | db |
| **Catálogos por texto:** `/mis-alquileres` manda tipo, tags, índice y medios de pago como descripción, no como id. El puente los vuelve a ids con los mapeos del Sprint 1 (CAC → sin índice; "Débito automático" no se ofrece en el front y se descarta). La ruta nueva debería mandar ids, como el cuerpo de `POST /inmuebles`. | backend |
| No hay fecha de publicación (`publishedAt` va en `null`: el encabezado no dice "publicada el…"). | db |
| ~~**`PUT /inmuebles/:id` ampliado**~~ **Ya no aplica (11/10):** el `PUT` real (`develop` b5acfa7) es parcial y solo modifica el inmueble, sus fotos y sus tags. **Actualización (04/11):** el `PUT` ahora acepta también `condiciones_contrato` y modifica la oferta en la misma transacción (ver `api-endpoints.md`). Ver US-03 más abajo. | — |
| ~~**Con contrato vigente, el precio y el ajuste no se modifican**~~ **Resuelto (10/10):** con el inmueble `alquilado` o `publicado/alquilado`, el `PUT` rechaza **cualquier** cambio con 409. El front no muestra el formulario (aviso de bloqueo, §7 US-03). | — |
| ~~**`DELETE /inmuebles/:id` lógico**~~ **Hecho (09/10, `develop` b7ebf48):** baja lógica con `activo = false` (booleano, no un estado nuevo: el inmueble sigue `publicado` o `pausado`). El 409 sale de `estado_alquiler`, **no del contrato vigente**: ver la sección US-04 de abajo y §10. | — |
| ~~**Al eliminar, las solicitudes `pendiente` y `aceptada` del inmueble pasan a `cancelada`**, con un mail a cada postulante.~~ **Resuelto en de99bd8 (07/12):** la baja **rechaza** las pendientes y las aceptadas sin contrato vigente ni finalizado, con aviso en las notificaciones (no hay mail). El modal avisa "Las N solicitudes de esta propiedad se van a rechazar" en mock y en real (`prepararBajaDePropiedad`, SOL-03). | — |
| **Fotos de la edición:** el front sube las nuevas a Storage solo si cambiaron las fotos, antes del `PUT`; si el `PUT` falla, las borra (como el alta). Las que se **sacan** quedan en el bucket: §10, punto 27. | backend |
| ~~**La precarga de `/editar` pierde "Débito automático" y el índice CAC**~~ **Ya no es un riesgo de borrado (11/10, confirmado en el código):** la precarga sigue sin mostrarlos (el front no los ofrece), pero en `/editar` las condiciones son de solo lectura y no viajan en el `PUT`, y la función SQL `actualizar_propiedad_completa` solo actualiza columnas de `inmueble`, `foto_inmueble` e `inmueble_x_tag` (rechaza con 400 cualquier clave del contrato). Nota actualizada en `propiedad.adapter.ts#misAlquileresDetalleToPropiedadLocadorDetalle`. | — |
| **Fotos del seed que no existen:** las del inmueble 1 (y otras cargadas a mano) apuntan a `https://rentar.com/fotos/...`, que da 404. El front muestra la foto de respaldo, pero el navegador registra el 404 en la consola. Reemplazarlas por fotos del bucket o borrarlas. | db |
| **Decidido (tanda 3):** solo la pestaña Resumen; sin "Pausar" (no tiene US ni endpoint); "Eliminar" con contrato vigente queda habilitado y abre el aviso de bloqueo. | — |

**Probado en real el 09/10** (`locador@rentar.com`, 390 y 1440 px, rama `feature/conexion-detalle`):
`/mis-alquileres` trae todas las del dueño, también las pausadas (14, 18) y las alquiladas (2, 3), así
que el puente las encuentra. El 1 (publicada) y el 14 y el 18 (pausadas) salen sin contrato; el 2 y el 3
(alquiladas) con "Contrato vigente" y el ajuste ICL del 01/03/2027, el 2 con locatario y el 3 con "—".
La precarga de `/editar` del 1 trae todos los campos. Un id que no es del dueño (999999) muestra
"No encontramos esta propiedad". En `/propiedad/[id]`, el 14 (pausada) y el 999999 dan 404 del back
y la pantalla "Esta publicación ya no está disponible". Con sesión, todos los pedidos llevan
`Authorization: Bearer …`.

### US-02 Consultar mis propiedades

| Brecha | Dueño |
|---|---|
| **Revisión del administrador (22/12, migración `20261222000004_us02_mis_propiedades_validacion.sql`):** cada fila trae `estado_publicacion`, `estado_validacion`, `estado_al_aprobar` y `rechazo`. **Front (23/12, `feature/vistas`, probado en mock):** el estado sale de `estado_publicacion` (`propiedad.adapter.ts#statusDePublicacion`; `PropertyStatus` suma `en_revision` y `rechazada`, con su `StatusTag`). Pestañas nuevas "En revisión" y "Rechazadas"; "Pausadas" ya no las incluye. En revisión dice "Se publica cuando la aprueben" (si corresponde) y no ofrece editar, publicar ni eliminar; rechazada muestra el motivo y "Modificar y reenviar". Sin la migración (sin `estado_publicacion`), se vuelve a leer `estado_alquiler`. Los cuatro campos van en `backend-dtos.ts#MisAlquileresItemConRevision`. **Desde el 24/12 (back, rama `feature/pendientes_verificaciones`) también están en `MisAlquileresItem` de `@rentar/shared-types`, como opcionales** (con `EstadoPublicacionInmueble` y `EstadoValidacionInmueble`): el front puede borrar su tipo aparte. **Falta probarlo en real.** | front (borrar el tipo aparte) |
| Desde el 29/09 `/mis-alquileres` trae `contrato.locatario`, `contrato.fecha_proximo_ajuste` y `posee_reclamos_no_resueltos` (sí/no, no la cantidad). El front todavía no los muestra: van en el próximo PR (hoy esas columnas siguen en "—"). **Estado del pago (10/12):** conectado; el back lo manda en `contrato.pago` y el adaptador lo lee (`docs/CAMBIOS-FRONT-ESTADO-ALQUILER.md`). | front |
| **`/mis-alquileres` ignora sus filtros:** documenta `barrio`, `tipo`, `estado` y `reclamos`, pero `findByLocadorId` no los aplica. Sin impacto en el front (US-02 filtra en el cliente). | backend |
| **`reclamos` se lee con `Boolean(req.query.reclamos)`**: cualquier texto, incluido `"false"`, da `true`. Comparar con `=== 'true'`. | backend |
| No hay fecha de alta: el orden "Más recientes" no tiene efecto. | db |
| En el inmueble 1, `precio_publicado` es $360.000 y `contrato.monto_alquiler`, $350.000. El front muestra el publicado para las no alquiladas y el del contrato para las alquiladas: confirmar cuál manda. | backend / db |
| ~~**`/mis-alquileres` de `locador@rentar.com` responde 400**~~ **Arreglado en código (30/09, sin probar contra la API; falta confirmar en `develop`):** el error era "JSON object requested, multiple (or no) rows returned". `contrato.repository#getLocatarioByContratoId` usaba `maybeSingle()` sobre `contrato_x_usuario` (`tipo_firmante = 2`) y, con los firmantes duplicados del contrato 2, traía dos filas y fallaba **toda la lista**. Ahora usa `limit(1)`. Además, `contrato.repository#findByInmuebleId` tenía el mismo problema con `maybeSingle()` si un inmueble tenía más de un contrato: ahora trae todos y devuelve el más reciente que no esté finalizado (estado 3) o, si no hay, el último. Esto también alcanza a `/inmuebles/disponibles` y su detalle, que usan la misma función. | — |
| El contrato del inmueble 2 tiene los firmantes duplicados en `contrato_x_usuario`. Ya no rompe la API, pero son datos sucios: borrar las filas repetidas. | db |
| ~~`contrato.repository#deleteByInmuebleId` borra solo un contrato si el inmueble tiene varios~~ **Ya no aplica (09/10):** eliminar un inmueble es una baja lógica (`eliminar_inmueble_logico`) que finaliza e inactiva **todos** sus contratos; `inmueble.service#delete` ya no llama a `deleteByInmuebleId`. | — |

### US-03 Modificar mis propiedades

**Con la revisión del administrador (22/12, migración `20261222000003_us03_modificar_con_revision.sql`).
Front del 23/12 (`feature/vistas`, probado en mock, falta en real):**

| Caso | Lo que hace el front |
|---|---|
| En revisión | Sin formulario: `editar-propiedad-en-revision`. El 409 `PROPIEDAD_EN_REVISION` muestra el texto del back con "Ir a mis propiedades". |
| Rechazada | El motivo arriba (`editar-propiedad-motivo-rechazo`), la titularidad opcional en "Fotos" y "Guardar y reenviar a revisión" (habilitado aunque no haya cambios: manda el `PUT` igual). |
| Aprobada, cambia la dirección | Con el criterio del back (`propiedad.adapter.ts#cambiaLaDireccion`: provincia, ciudad, barrio, calle, altura o piso, sin espacios ni mayúsculas) aparece el aviso `editar-propiedad-direccion-cambiada` y la titularidad obligatoria; al guardar se confirma (`editar-propiedad-confirmar-direccion`). |
| Quedó en revisión | `editar-propiedad-en-revision-exito` con los textos del `message` del back. |
| Errores | 403 `IDENTIDAD_NO_VERIFICADA`: texto del back con "Ir a Mi perfil"; 400 `TITULARIDAD_REQUERIDA`: marca el campo; 413: "supera los 5 MB". `errorDeActualizarPropiedad` mira `codigo` antes que el status. |
| Documentos sin usar | backend: como en el alta, si el `PUT` falla y no se reintenta, los documentos quedan en el bucket privado. |

Cambio del back del 10/10 (`develop` a68f44b y b5acfa7). **Conectado en el front el 11/10**
(`feature/conexion-editar`): `propiedades.service#actualizarPropiedad` llama al `PUT` con un cuerpo
parcial y `propiedad.adapter.ts#errorDeActualizarPropiedad` traduce los errores. La función SQL
está aplicada en la base (revisado el 11/10 con una consulta de solo lectura: coincide con la migración).

**Decisión (confirmada con backend):** el `PUT` solo modifica datos del inmueble. Las condiciones del
alquiler (plazo, índice, medios de pago, días de gracia, depósito y cualquier otro dato del contrato)
no se editan en este endpoint ni en este sprint. Ninguna US cubre editarlas: §10, punto 29.

Campos del formulario de `/editar`:

| Campo | Columna | En `/editar` |
|---|---|---|
| Tipo, calle, número, barrio | `tipo`, `direccion`, `numero`, `barrio` | Editable |
| Piso y departamento | `piso` (van juntos: "7° B") | Editable |
| Ambientes, dormitorios, baños, antigüedad, superficie total y cubierta | columnas homónimas | Editable |
| Características | `tags` (ids; el `PUT` reemplaza la lista) | Editable. Las 5 de `tags_inmueble` (con "Gas natural", id 5, BUG-10) |
| Descripción | `descripcion` | Editable |
| Disponible desde | `fecha_disponible` | Editable |
| Fotos y principal | `fotos` (el `PUT` reemplaza la lista) | Editable |
| Precio mensual | `precio_publicado` | Editable (ver §10, punto 25) |
| Ciudad y provincia | `ciudad`, `provincia` | Fijas (Córdoba Capital), como en el alta: nunca salen como cambio |
| Estado de la publicación | `estado_alquiler` | Solo lectura en `PUT`; publicar y pausar se cambian por `PATCH /inmuebles/:id/publicacion` |
| Expensas, interés por día, días de gracia, medios de pago, índice, frecuencia, depósito y duración | contrato | Solo lectura (deshabilitados, sin textos extra) |
| — (no está en el formulario) | `servicios` | No se manda: se conserva |

Cómo se arma el cuerpo (`propiedad.adapter.ts#cambiosToUpdateInmueble`):

- Se compara **contra la precarga de la pantalla**, no contra la base (decisión del PO): si otra pestaña
  cambió un campo que acá no se tocó, comparar contra la base lo mandaría con el valor viejo y lo pisaría.
- Los dos lados se traducen a la forma del back con las reglas del alta y van solo las claves distintas
  (así piso + depto o el barrio no salen como cambio si no se tocaron).
- `tags`: se comparan como conjunto de ids; si cambió, va la lista completa (`[]` borra todos).
- `fotos`: si cambió la lista, el orden o la principal, va la lista **completa** en el orden final. Las
  guardadas viajan con su `url`, `peso_kb` y `formato` (la precarga los conserva desde `/mis-alquileres`;
  en la base todas tienen peso mayor que 0); las nuevas se suben antes a Storage.
- Si no hay nada para el back, no se llama al `PUT` y la pantalla muestra "No hay cambios para guardar.".
- La precarga toma el precio de `precio_publicado` (antes salía de `contrato.monto_alquiler`, y un precio
  editado habría vuelto con el valor viejo). El depósito se sigue pasando a meses sobre el monto del contrato.

| Status del back | Lo que ve el locador (arriba del formulario) |
|---|---|
| 403 (no es el dueño o no tiene el rol) y 404 (no existe o está dada de baja) | "No encontramos esta propiedad." (mismo mensaje, para no revelar que una propiedad ajena existe) |
| 409 (alquilada) | "No podés editar una propiedad alquilada." Solo llega si la pantalla quedó vieja |
| 400 | El texto del back, sin traducir: los mensajes de la función SQL ya están en español; un error de la base (tipo o clave foránea) llega con el texto de Postgres y no se disfraza |
| 401, 5xx, sin red | Sin traducir |

**Alquilada (`alquilado` o `publicado/alquilado`):** `/editar` muestra el aviso "No podés editar una
propiedad alquilada" ("<dirección> está alquilada a <locatario>. Para editarla, primero tiene que
terminar el contrato.") sin formulario y sin llamar al back, como el aviso de eliminar. El detalle no
ofrece "Editar publicación" ni "Editar fotos", y Mis propiedades saca "Editar" del menú.

**Probado en modo mock el 11/10** (cuenta del elenco del locador, 1440 px):

| Caso | Resultado |
|---|---|
| Campos | Estado, expensas, interés, días de gracia, medios de pago, índice, frecuencia, depósito y duración deshabilitados; precio editable |
| Guardar precio y descripción | "Guardamos los cambios."; el contador vuelve a "Sin cambios" y el elenco guardado tiene los dos valores nuevos |
| Cambio que no llega al back (un espacio al final del piso) | "No hay cambios para guardar."; no se actualiza lo guardado (el contador sigue en 1) |
| Alquilada (Obispo Trejo 1250) | Aviso de bloqueo sin formulario; en el detalle no están `mi-propiedad-editar-button`, `-editar-movil` ni `-editar-fotos` |

**Probado en real el 11/10** (`locador@rentar.com`, `dev:api` local contra la base, 390 y 1440 px,
`feature/conexion-editar`). Con una propiedad de prueba propia, dada de alta desde la app como
pausada (inmueble 25, §9):

| Caso | Cuerpo del `PUT /inmuebles/25` | Resultado |
|---|---|---|
| Precio y descripción | `{"descripcion": "…", "precio_publicado": 320000}` | 200, "Guardamos los cambios.", el contador vuelve a "Sin cambios". En la base: `precio_publicado` 320.000 y la descripción nueva; el contrato 22 **sin tocar** (`monto_alquiler` 300.000, expensas, índice, frecuencia, depósito y duración iguales) |
| Sumar Cochera y Balcón | `{"tags": [2, 4]}` | 200; la precarga vuelve con las dos marcadas |
| Sacar las dos | `{"tags": []}` | 200; en la base, sin filas en `inmueble_x_tag` |
| Fotos: agregar una, marcarla principal y sacar otra | `{"fotos": [3 fotos]}`: las 2 guardadas con su URL, `peso_kb` y `formato`, y la nueva (subida antes a Storage, `POST …/fotos-propiedades/…` 200) con `es_principal: true` | 200. En la base: `foto_inmueble` 79, 80 y 81 (las filas 76 a 78 se reemplazaron), la nueva como principal y con `orden` 3. La foto sacada **sigue en el bucket** (§10, punto 27) |
| Cambio que no llega al back (un espacio al final del piso) | — (ningún `PUT`) | "No hay cambios para guardar."; el contador sigue en 1 |
| Alquilada (inmueble 2) | — (ningún `PUT`) | `/editar`: "No podés editar una propiedad alquilada · Bv. Chacabuco 720, 2A está alquilada a Ana Inquilina. Para editarla, primero tiene que terminar el contrato.", sin formulario. Detalle: sin `mi-propiedad-editar-button`, `-editar-movil` ni `-editar-fotos`. Mis propiedades (390): el menú de la alquilada solo tiene "Ver detalle"; el de la 25, "Ver detalle" y "Editar" |
| Id inexistente (999999) | — | "No encontramos esta propiedad" (no está en `/mis-alquileres`) |
| Campos a 390 | — | Estado y condiciones deshabilitados, precio editable, sin scroll horizontal |

Todos los pedidos llevan `Authorization: Bearer …`. Consola sin errores. No se forzaron el 409
(habría que alquilar la propiedad entre que se abre la pantalla y se guarda), el 404 del `PUT`
(habría que dar de baja la propiedad con la pantalla abierta), el 403 de una propiedad de otro
locador (no se llega al `PUT`: la precarga ya da "No encontramos esta propiedad") ni un 400 del back
(el front valida lo mismo antes); el mapeo está en `errorDeActualizarPropiedad`. La propiedad de
prueba quedó pausada a propósito: no aparece en `/buscar`, así que el punto 25 (precio editado que
no se ve en la búsqueda) se confirmó en la base (`precio_publicado` 320.000 contra `monto_alquiler`
300.000) y en el código, no en pantalla. Capturas en
`Desktop/RentAR/Capturas vistas/Sprint2/implementado/editar-real/`.

Lo que hace el back:

| Qué hace | Detalle |
|---|---|
| `PUT /inmuebles/:id` | Bearer + rol `locador`. El controlador toma el id del usuario del token y llama a `inmueble.service#update(id, idLocador, data)`, que a su vez llama a la función SQL `actualizar_propiedad_completa(p_id_inmueble, p_id_locador, p_data)` (migración `20261010000000_actualizar_propiedad_atomica.sql`): bloquea la fila, valida y actualiza datos, fotos y tags en una sola transacción. |
| Campos editables | `tipo, descripcion, provincia, ciudad, barrio, direccion, numero, piso, m2_totales, m2_cubiertos, ambientes, dormitorios, banos, antiguedad, precio_publicado, fecha_disponible, servicios`. Todos opcionales: la clave que no se envía conserva su valor. |
| Fotos y tags | Si se envía `fotos`, **reemplaza** todas las existentes (3 a 50, con `url`, `formato` y `peso_kb` válidos, una principal como máximo; si ninguna es principal, lo es la primera). Si se envía `tags` (ids), reemplaza los existentes; `[]` los borra. |
| Qué no se puede cambiar | `estado_alquiler` y los datos del contrato (monto, expensas, índice, depósito, etc.): 400. Se sacó `estado_alquiler` de `UpdateInmuebleDTO`. |
| Respuestas | 200 con el inmueble actualizado, 400 id inválido o datos incorrectos, 401 sin sesión, 403 si el inmueble es de otro locador, 404 si no existe o está inactivo, 409 si está `alquilado` o `publicado/alquilado`. |
| Errores de la función SQL | `error.middleware` traduce los `RAISE EXCEPTION` (código `P0001`) a 404, 403, 409 o 400 según el mensaje; los errores de integridad (`23503`) y de conversión (`22P02`) dan 400, y todo lo demás 500 (antes el valor por defecto era 400). |
| Se quitó `inmueble.repository#update` | Era código muerto, reemplazado por `actualizarPropiedadCompleta`. |

| Brecha | Dueño |
|---|---|
| ~~`inmuebles.routes.ts` registra dos veces `router.put("/:id")`~~ **Ya no pasa en `develop` b5acfa7** (revisado el 11/10: hay un solo `router.put`). | — |
| La US-03 no tiene archivo en `Documentación/md/US/` (solo está en el Sprint 0): faltan los criterios de aceptación para confirmar los campos editables y las validaciones. | PO / backend |
| El service valida dueño y estado, y la función SQL lo vuelve a validar (doble chequeo; el de SQL es el que protege ante concurrencia). | — |

### US-04 Eliminar mis propiedades

**Desde el 22/12 (migración `20261222000002_us04_no_eliminar_en_revision.sql`):** una propiedad en
revisión no se elimina (409 `PROPIEDAD_EN_REVISION`). **Front (23/12):** el detalle no ofrece
"Eliminar" en una en revisión (ni la "Zona sensible", ni el menú, ni la hoja móvil) y
`errorDeEliminarPropiedad` mira `codigo` antes que el texto: muestra el del back. Una rechazada sí se elimina.

Cambio del back del 09/10 (`develop` b7ebf48). **Conectado en el front el 09/10** (`feature/vistas`):
`propiedades.service#eliminarPropiedad` llama al `DELETE` y `propiedad.adapter.ts#errorDeEliminarPropiedad`
traduce los errores:

| Status del back | Lo que ve el locador (en el modal) |
|---|---|
| 403 (no es el dueño o no tiene el rol) y 404 (no existe o ya estaba dada de baja) | "No encontramos esta propiedad." (mismo mensaje, para no revelar que una propiedad ajena existe) |
| 409 (alquilada) | "No podés eliminar una propiedad con contrato vigente." |
| 400, 401, 5xx, sin red | Sin traducir (el 400 puede ser un error de la base, §10.4: no se disfraza de "no encontrada") |

El aviso de bloqueo del front ("No podés eliminar una propiedad con contrato vigente", sin llamar al
back) sigue igual: con el puente del detalle, el contrato vigente se deduce de `estado_alquiler`, la
misma regla que usa el back para el 409. El 409 solo llega si la pantalla quedó vieja.

| Qué hace | Detalle |
|---|---|
| `DELETE /inmuebles/:id` | Bearer + rol `locador`. Llama a la función SQL `eliminar_inmueble_logico(p_id_inmueble, p_id_locador)` (migración `20261009000000_us04_eliminacion_logica_inmueble.sql`), que bloquea la fila, valida y actualiza en una sola transacción. |
| Baja lógica | El inmueble queda `activo = false` y sus contratos `estado = 3` (finalizado) y `activo = false`. No se borra ninguna fila (fotos, tags y reclamos se conservan). |
| Regla de negocio | **Confirmada por backend (Camila) el 09/10: una propiedad se puede eliminar siempre que NO esté alquilada.** En el código: `alquilado` o `publicado/alquilado` da 409 "No se puede eliminar un inmueble que está alquilado."; `publicado` y `pausado` se eliminan; cualquier otro valor da 409 "El estado del inmueble no permite eliminarlo." (ver §10, punto 23). |
| Estados en la base (09/10) | `inmueble.estado_alquiler` es `varchar` sin CHECK ni enum. Valores: `publicado`, `pausado`, `alquilado` y `publicado/alquilado` (el alta aceptaba los cuatro; desde af0e4d6, 08/12, solo `publicado` y `pausado`). `contrato.estado`: 1 disponible, 2 vigente, 3 finalizado. |
| El front frente a la regla | El aviso de bloqueo sale de `activeContract`, que el puente del detalle deduce de `estado_alquiler` (`alquilado` o `publicado/alquilado`): **bloquea exactamente lo alquilado, ni más ni menos**, para los cuatro valores de la base. Solo difiere con un valor fuera de esos cuatro (§10, punto 23). |
| Respuestas | 200 éxito, 400 id inválido, 401 sin sesión, 403 si el inmueble es de otro locador, 404 si no existe o ya estaba inactivo, 409 por el estado. El front las trata según la sección 6 (el 409 es `conflict`). |
| Qué ocultan los listados | Con `activo = false` el inmueble sale de `/inmuebles/disponibles`, del detalle público, de `/mis-alquileres` y de los barrios del locador; y `/inmuebles/disponibles` también descarta inmuebles con contrato inactivo o finalizado. |

| Brecha | Dueño |
|---|---|
| ~~Faltaba la columna `activo`~~ **Resuelto (09/10):** la migración `20261009000000_us04_eliminacion_logica_inmueble.sql` ahora agrega `activo BOOLEAN NOT NULL DEFAULT TRUE` a `inmueble` y a `contrato` (con `IF NOT EXISTS`). En la base real las columnas se crearon a mano en el SQL Editor y se verificó con `information_schema.columns`. | — |
| ~~Un inmueble dado de baja se podía leer y editar~~ **Resuelto (09/10, sin probar):** `inmueble.repository#findById`, `findAll` y `contrato.repository#findByInmuebleId` filtran por `activo`, y `inmueble.service#update` responde 404 si el inmueble no existe o está inactivo. **Resuelto (10/10, `develop` b5acfa7):** `PUT /inmuebles/:id` ahora exige rol `locador` y valida que el inmueble sea del que lo edita (403). | backend |
| ~~El comentario Swagger de `DELETE /inmuebles/:id` tenía el formato roto~~ En `develop` b7ebf48 el bloque `@openapi` está bien formado (revisado el 09/10). | — |
| **El bloqueo no mira el contrato vigente** (`contrato.estado = 2`), solo `estado_alquiler`. Ver §10, punto 17. | backend |
| ~~**No cancela solicitudes ni avisa por mail.**~~ **Resuelto en de99bd8 (07/12):** las rechaza y avisa en las notificaciones. Sigue sin mail (ninguna US lo pide hoy). | — |
| **Las fotos quedan en el bucket público** después de la baja. Ver §10, punto 20. | backend / PO |
| La US-04 no tiene archivo en `Documentación/md/US/` (solo está en el Sprint 0): faltan los criterios de aceptación. La regla "no eliminar si está alquilada" la confirmó backend el 09/10 (arriba); falta que el PO la cargue en la US. | PO |

**Probado en real el 09/10** (`locador@rentar.com`, `dev:api` local contra la base, 390 y 1440 px,
`feature/vistas`). Con una propiedad de prueba propia (inmueble 24, §9):

| Caso | Resultado |
|---|---|
| Modal de confirmar | "¿Eliminar Calle de Prueba Eliminar 999?", sin texto de solicitudes (en real no hay módulo) |
| Confirmar | `DELETE /inmuebles/24` → 200 con `Authorization: Bearer`; vuelve a Mis propiedades con "Eliminaste Calle de Prueba Eliminar 999." y la lista pasa de 12 a 11 filas. En la base: `activo = false` y el contrato 21 con `estado = 3`, `activo = false` |
| Confirmar con la pantalla vieja (otra pestaña) | `DELETE` → 404 "Inmueble no encontrado."; el modal muestra "No encontramos esta propiedad." |
| `/panel/propiedades/24` y `/propiedad/24` después | "No encontramos esta propiedad" y "Esta publicación ya no está disponible" (404 del back) |
| Alquilada (inmueble 2, de `locador@rentar.com`) | Aviso de bloqueo ("…está alquilada a Ana Inquilina…"), sin ningún `DELETE` |
| Modo mock | Igual que antes: el modal avisa "La solicitud de esta propiedad se va a cancelar…" y elimina |
| 409 | No se forzó (habría que alquilar una propiedad entre que se abre la pantalla y se confirma); el mapeo está en `errorDeEliminarPropiedad` |

Consola: solo 404 esperados (el `DELETE` repetido, `/disponibles/24`, `/solicitudes/mias`, que no
existe, y `favicon.ico`). Capturas en `Desktop/RentAR/Capturas vistas/Sprint2/implementado/eliminar-real/`.

### US-01 Registrar mis propiedades

| Brecha | Dueño |
|---|---|
| ~~`POST /inmuebles` exigía `requireRole("locador")`~~ **Resuelto (29/09, d88deca):** acepta a cualquier usuario con sesión. | — |
| ~~Asignar el rol locador al crear la primera propiedad~~ **Resuelto (29/09, d88deca):** lo hace `registrar_propiedad_completa`, en la misma transacción del alta. | — |
| **Expansión de roles en `/usuarios/me`:** para las cuentas nuevas no hace falta: el registro guarda la fila de locatario y al publicar se suma la de locador, así que `/me` devuelve las dos (en ese orden, `["locatario", "locador"]`; el front no depende del orden). Queda para las cuentas locadoras viejas que no tienen la fila de locatario (ej. `locador@rentar.com`): `/me` les devuelve solo `["locador"]`. | backend / db |
| ~~Faltaba la política de SELECT para borrar las fotos de un alta que falla~~ **Resuelto (30/09):** aplicada (sección 8). | — |
| Medios de pago: el front tiene transferencia y efectivo; la base, 4. **Las dos opciones de MercadoPago (débito y crédito, "Simulado") se sacaron del alta el 09/12 por pedido del PO:** el front ya no manda el id 3 y, si una propiedad vieja lo trae (o el 4, "Débito automático"), lo descarta al leer. ~~El recargo por medio se perdía~~ **El PO sacó el recargo por medio de pago (09/12, SCRUM-259):** ya no se pide ni se muestra en ninguna pantalla. | — |
| `frecuencia_ajuste` es texto ("Semestral"); el front la maneja en meses. Se manda el nombre ("Mensual", "Trimestral", "Semestral", "Anual"…) o "N meses". | db |
| `deposito` es un monto; el front lo pide en meses. Se manda meses × precio. | db |
| ~~El tag "Apto profesional" no existe~~ **Resuelto (09/12):** el front lo sacó por completo (§10, punto 28). | — |
| El back tiene un solo campo `piso`: piso y departamento viajan juntos ("3° B"). | db |
| "Pausada" la acepta la validación del back y la base no la restringe (se guardaría `pausado`); hoy la base solo usa `publicado` y `alquilado`. | — (informativo) |
| **Verificación de la propiedad (22/12, `develop` 6fdb585):** `POST /inmuebles` exige la identidad acreditada (403 `IDENTIDAD_NO_VERIFICADA`) y `documentos_titularidad` (1 a 5, subidos con `POST /verificaciones/titularidad/url-subida` al bucket privado). La propiedad queda en revisión y pausada; el estado elegido va a `estado_al_aprobar`. **Front (22/12, `feature/vistas`, probado en mock):** antes del formulario mira `identidad.estado` de `/usuarios/me` y, si no es `aprobada`, muestra el motivo con "Ir a Mi perfil" (`alta-identidad-requerida`); el 403 en `url-subida` o en el alta muestra lo mismo. El paso "Fotos" suma "Documentación de titularidad" (`TitularidadField`, se valida tipo, peso y contenido). Los documentos se suben al enviar; si el alta falla por otro dato, se reusan las rutas (salvo un 400 que nombra la titularidad). El éxito dice "Tu propiedad quedó en revisión" y qué pasa al aprobarla. `PATCH /inmuebles/:id/publicacion` con 409 `PROPIEDAD_EN_REVISION` / `PROPIEDAD_RECHAZADA` muestra el texto del back. **Falta probarlo en real.** | — |
| Documentos de titularidad sin usar | backend | Si el alta falla y el usuario no reintenta, los documentos subidos quedan en el bucket privado: el front no los puede borrar (sin política de borrado). |
| ~~**Alta como "Alquilada"**~~ **Cambiado (08/12, af0e4d6, bug 02):** `POST /inmuebles` y el trigger `trg_validar_estado_inicial_inmueble` (aplicado en la base real) solo aceptan `publicado` o `pausado`; con `alquilado` o `publicado/alquilado` responden 400. El front ya no ofrece "Alquilada" en el alta (`ESTADO_ALTA_OPTIONS`), la regla del formulario y `registrarPropiedad` la frenan (por un borrador viejo) y la edición la sigue mostrando de solo lectura. Así no se crean más propiedades alquiladas sin contrato (PROP-02); la que ya existe en la base sigue sin salida. **Hay que corregir el criterio de US-01** ("publicado, pausado o alquilado"). | PO |

### US-41 Consultar detalle de propiedad (Sprint 2, `/propiedad/[id]`)

El front usa `GET /inmuebles/disponibles/:id` (existe; conectado y revisado contra la base real el
09/10). Lo que le falta lo cubre el adaptador (`propiedad.adapter.ts#inmuebleDetalleToPropiedadDetalle`)
sin inventar datos: la sección que no tiene datos no se muestra. Con sesión, el pedido lleva
`Authorization: Bearer …` (la ruta hoy lo ignora).

NOTA: el back no tiene un detalle del dueño aparte. El dueño que abre su publicación en
`/propiedad/[id]` ve lo mismo que cualquier usuario con sesión, y una suya pausada o alquilada sin
fecha le da 404; su detalle completo está en `/panel/propiedades/[id]`.

| Brecha | Dueño |
|---|---|
| **Dueño:** no trae el locador (id y nombre). La tarjeta del dueño va sin nombre ("el dueño") y el front no puede saber si la publicación es propia (para no ofrecer "Solicitar alquiler" a su dueño). Sumar `locador: { id, nombre, apellido }`. Sin teléfono ni email: el contacto se habilita al aceptar la solicitud. | backend |
| **Estado:** no trae `estado_alquiler`. Hoy se deduce (con `fecha_disponible` → alquilada/publicada) y una alquilada sin fecha o pausada responde 404. Decidir si el detalle responde esas con su estado (el diseño muestra "Ya no está disponible") o se queda el 404. | backend / PO |
| **Condiciones del contrato:** faltan `duracion_meses`, `frecuencia_ajuste` y `deposito` (hoy solo viene `indice_ajuste`). Sin ellas, "Condiciones del contrato" no se muestra. | backend |
| **Medios de pago:** faltan los del contrato (`medio_pago_x_contrato`). Sin ellos, "Cómo se paga" no se muestra. | backend |
| ~~**"Ya la solicité"**~~ **Conectado (13/10, tanda 5):** el botón usa `GET /solicitudes/mias?inmueble=:id`. Sigue como alternativa más barata que el detalle devuelva `mi_solicitud` cuando llega con token. | backend |
| **`-1` o `null` en `precio` y `expensas`:** desde el 29/09 manda `null` sin contrato; el adaptador también acepta el `-1` viejo. Confirmar que ya no se manda `-1`. | backend |
| No hay fecha de publicación (el diseño dice "Publicada hace 6 días"). | db |
| **Dirección exacta sin token:** la ruta es pública y manda `direccion`, `numero` y `piso` a cualquiera. El adaptador la recorta sin sesión ("Av. Colón al 1500"), pero es solo cosmético (`api-endpoints.md`, observación 🔴). Sin token, mandar calle y cuadra, nunca la altura ni el piso. | backend |
| `fotos` sale con `select *` (`id_inmueble`, `peso_kb`, `formato`), que el detalle público no necesita. `servicio` tampoco se muestra. **Corrección (09/12, BUG-10):** US-41 sí pide mostrar gas natural e internet; el gas se resolvió como el tag 5 de `tags_inmueble` (se ve en Características, el alta, la edición y los filtros). TODO(db): el tag 5 está en la base real pero falta en las migraciones y en `seed.sql`. Internet sigue sin mostrarse (`inmueble.servicios` guarda uno solo). | backend |

### US-35 a US-38 Solicitudes de alquiler (Sprint 2; conectadas en la tanda 5, 13/10)

El módulo está en `develop` desde el 12/10 (Thiago: f003e3a, 26fbd25, fae15e7, 46ac7c5 y 0060e0a).
El front lo usa desde `feature/conexion-solicitudes`: `services/solicitudes.service.ts` (rama
real), `services/adapters/solicitud.adapter.ts` (DTOs, vistas y errores traducidos) y
`services/shared/backend-dtos.ts` (copia de `apps/api/src/dtos/solicitud.dto.ts`). Lo que el back
todavía no hace se apaga en real con constantes del service (`avisaPorMail`, `puedeCancelarAceptada`,
`muestraCanceladas`, todas `= USE_MOCKS`); ninguna pantalla lee `USE_MOCKS`.

**Brechas del back (13/10).** Archivo y línea en `develop` 0060e0a (la 17, en el front de `feature/conexion-solicitudes`).

| # | Brecha | Dónde | Qué hace el front mientras tanto | Dueño |
|---|---|---|---|---|
| 1 | **El locador no puede cancelar una aceptada (US-38).** `PATCH /:id/cancelar` solo acepta al postulante (`solicitud.id_locatario !== user.id` → 404) y solo desde `pendiente`. | `apps/api/src/services/solicitud.service.ts:317` y `:321` | En real se oculta "Cancelar solicitud"; el detalle del postulante dice "Por ahora no se puede dar de baja una solicitud aceptada." y los textos que prometían la baja no la nombran (`puedeCancelarAceptada`). Decisión del PO, tanda 5. | backend |
| 2 | ~~**Aceptar no controla "una sola aceptada por inmueble"**~~ **Resuelto en 7112eda (07/12):** `aceptar_solicitud` lo controla (409 `PROPIEDAD_CON_SOLICITUD_ACEPTADA`; una aceptada con contrato finalizado no cuenta) y bloquea el inmueble con `FOR UPDATE`. **Sigue sin cambiar el estado del inmueble.** | `20261207000001_us35_solicitudes_sin_duplicados.sql` | El front muestra un texto propio para ese 409 (SOL-02) y el mock sigue la misma regla (SOL-10). Solo en real, el modal de aceptar avisa: "Una vez aceptada, por ahora no vas a poder darla de baja ni aceptar a otro postulante para esta propiedad." | — |
| 3 | **Las canceladas no se devuelven nunca:** `/mias` y `/recibidas` filtran `neq('id_estado_solicitud', 4)`, también con `?estado=cancelada` (siempre vacío). | `apps/api/src/repositories/solicitud.repository.ts:121` y `:159` | En "Cerradas": "Las solicitudes canceladas todavía no se muestran." Una cancelada en la visita queda en pantalla hasta recargar (`muestraCanceladas`). | backend |
| 4 | **`/mias` (y las respuestas de los `PATCH` y del `POST`) mandan el DNI, el teléfono, el email y el legajo** del propio usuario. Habíamos propuesto que no. | `apps/api/src/repositories/solicitud.repository.ts:432` a `:446` (`findByIdWithRelations`, la usan todas las rutas) | El adaptador los descarta salvo en el detalle del postulante (vista `'locador-detalle'`). No se guardan ni se loguean. | backend |
| 5 | **No hay `GET /solicitudes/:id`.** | `apps/api/src/routes/v1/solicitudes.routes.ts` | Puente: `getSolicitudRecibida(id, propertyId)` pide `GET /recibidas?inmueble=:propertyId` y busca el id. La lista ya no trae datos sensibles; el detalle los pide aparte. | backend |
| 6 | **No se mandan los mails** de US-35 (al locador, al crear), US-37 (al locatario, al aceptar) ni US-38 (al locatario, al cancelar una aceptada). | `apps/api/src/services/solicitud.service.ts` (`create`, `aceptarSolicitud`, `cancelarSolicitud`) | En real no se dice "Le avisamos por mail…" (`avisaPorMail`); el éxito del envío dice "Vas a ver su respuesta en Mis solicitudes." | backend |
| 7 | **El teléfono vuelve sin el "+"**: se guarda solo con dígitos (migración `20261012000002`) y así sale en `postulante.telefono` y en `/preparar`. | `apps/api/src/services/solicitud.service.ts:225`; `apps/api/src/repositories/solicitud.repository.ts:435` | El adaptador le agrega el "+" (E.164) antes de mostrarlo en E.123. | backend |
| 8 | ~~**`POST /solicitudes` no valida que la propiedad esté publicada**~~ **Resuelto en de99bd8 (07/12):** responde 409 "Esta propiedad ya no recibe solicitudes." (sin `codigo`; el front lo distingue por el texto, SOL-01). **Sigue sin validar las garantías exigidas** (no existen en ninguna capa, S6). | `apps/api/src/services/solicitud.service.ts:34-38` | — | backend (garantías) |
| 9 | **`/preparar` no detecta una solicitud duplicada**: el 409 llega recién al enviar. | `apps/api/src/services/solicitud.service.ts:29` (`prepare`) | El botón del detalle ya muestra "Ya la solicitaste" con `/mias?inmueble=`; si se escapa, el modal explica el 409 del envío. | backend |
| 10 | ~~**`DELETE /inmuebles/:id` no cancela las solicitudes** del inmueble.~~ **Resuelto en de99bd8 (07/12):** las rechaza (`20261207000000_us04_baja_rechaza_solicitudes.sql`). | — | El modal de eliminar cuenta las que se rechazan con `prepararBajaDePropiedad` (SOL-03). | — |
| 11 | **Mensajes en tuteo o técnicos:** "No puedes solicitar una propiedad propia." (`:44`, `:125`), "Debe iniciar sesión…" (`:34`, `:115`…), "No se encontró el perfil del usuario autenticado." (401, `:58`). | `apps/api/src/services/solicitud.service.ts` | El adaptador los reemplaza: los 400 que repiten una regla del front, por `MENSAJES_SOLICITUD`; el resto, por los mensajes del front o el genérico. | backend |
| 12 | **Un 5xx expone el texto crudo de Supabase/Postgres** en `error` (el middleware devuelve `err.message`). | `apps/api/src/gateway/middlewares/error.middleware.ts:11` y `:46` | El adaptador muestra "Ocurrió un error inesperado. Probá de nuevo." | backend |
| 13 | **`/mias` y `/recibidas` hacen 6 consultas por fila** (N+1: `findByIdWithRelations` por cada solicitud). | `apps/api/src/repositories/solicitud.repository.ts:142`, `:180` y `:373` | Nada (no cambia la pantalla); se nota con muchas solicitudes. | backend |
| 14 | **`estado` es texto libre** (`estado_solicitud.nombre`), no un enum. | `apps/api/src/dtos/solicitud.dto.ts` (`SolicitudResponse.estado`) | El adaptador lo valida: en una lista descarta la fila con `console.warn` (solo id y estado); en una respuesta de un elemento, error `server`. | backend |
| 15 | **`garantias_exigidas` siempre vacío** en `/preparar`: el esquema no guarda las garantías que exige el inmueble. | `apps/api/src/services/solicitud.service.ts:95` | En real ninguna propiedad exige garantías (ya anotado para el Sprint 3, abajo). | db / backend |
| 16 | ~~**En real, el dueño ve "Solicitar alquiler" en su propia propiedad**~~ **Resuelto:** `GET /inmuebles/disponibles/:id` trae `locador` (id, nombre y apellido) y el adaptador arma `owner` con él (`propiedad.adapter.ts`, `owner: dto.locador`). El front detecta "es tuya" igual que en mock (comentarios actualizados el 08/12, SOL-14). | — | El 403 de `/preparar` sigue como respaldo. | — |

**Cómo se resolvió lo que no es brecha (tanda 5)**

| Tema | Detalle |
|---|---|
| Ingresos | El back usa `null` para "no informa" (y convierte un 0 en `null`). El front sigue con 0 = no informa: el adaptador manda `null` y convierte `null` en 0 al leer. |
| 409 por duplicado | Es por inmueble ("Ya tenés una solicitud activa para esta propiedad", pendiente o aceptada). Coincide con `esSolicitudActiva`; se muestra "Ya habías enviado una solicitud para esta propiedad." |
| Precarga del modal | `GET /solicitudes/preparar?id_inmueble=` (`prepararSolicitud`): nombre, apellido y DNI (de solo lectura), teléfono y email (editables, solo para esta solicitud) y garantías exigidas. Su 409 se muestra como "Esta propiedad ya no recibe solicitudes." y su 403 como "No podés solicitar tu propia publicación.", antes del formulario. Resuelve el "`/usuarios/me` no devuelve el teléfono" y el "DNI —" de la tanda 4. |
| Botón del detalle y contador | `GET /mias?inmueble=:id` (la más reciente decide el botón) y `GET /mias?estado=pendiente` (el front excluye la propiedad actual). Como `/mias` no trae canceladas, una cancelada se ve como "Solicitar alquiler": es correcto, porque no bloquea. |
| Detalle del postulante | La lista (`listarSolicitudesRecibidas`) no trae DNI, contacto ni legajo (sí el resumen de la tanda C, abajo); el detalle los pide con `getSolicitudRecibida` (puente de la brecha 5). Después de aceptar o rechazar, la fila se actualiza con la respuesta y el detalle se vuelve a pedir; la lista no se recarga. |
| Panel del locador | `getSolicitudesPendientes` pide `GET /recibidas?estado=pendiente`. |
| Motivo del rechazo (tanda B del testing) | `PATCH /rechazar` con `{ mensaje_rechazo }` solo si el locador escribió un motivo (opcional, ≤ 200, US-37); el 400 por largo se muestra como "El motivo puede tener hasta 200 caracteres.". `SolicitudResponse.mensaje_rechazo` llega a las dos vistas: US-36 lo muestra en los listados truncado a 80 (Mis solicitudes lo despliega con "Ver motivo completo") y completo en el detalle del postulante. En la tanda 5 no se mandaba (se había leído que US-37 no lo pedía). |
| Resumen y tiempo en la lista (tanda C del testing, US-36) | El resumen de cada fila (convivientes, mascotas, garantías y "Declaró ingresos: sí/no") sale del `legajo` que `GET /recibidas` ya manda en cada solicitud: **no hace falta endpoint nuevo**. El adaptador lo arma con `resumenDeLegajo` (`Solicitud.summary`) y descarta el monto y el DNI. Sigue abierta la brecha de que el back los mande igual en la lista (viajan por la red aunque no se muestren). El tiempo de las pendientes ("hace 3 h", "hace 2 días") se calcula con `fecha_creacion` completa (TIMESTAMPTZ; el adaptador no le saca la hora). |

**Pendientes de las tandas anteriores que siguen abiertos**

| Tema | Detalle | Dueño |
|---|---|---|
| **Contradicción de la US: ingresos** | La US dice "un número entero superior a 0" y "por defecto debe ser cero (0)". El front interpreta **0 = no lo informa** (pasa), entero positivo (pasa), negativo o con decimales (falla); al locador le muestra "No informó". Decisión del PO; **Thiago, corregir la redacción de la US**. | PO / Thiago |
| **Interpretación: "garantías exigidas marcadas"** | La US dice "se deben marcar las garantías solicitadas explícitamente por el locador". El front las **señala** ("La pide el dueño" y un aviso arriba del grupo) pero **no las tilda solas**, para que nadie declare sin querer una garantía que no tiene. Alcanza con ofrecer **al menos una** de las exigidas ("propietaria **o** caución"). Si un día una propiedad exige todas, se suma un modo. **Thiago, confirmar.** | PO / Thiago |
| **Pendiente para el Sprint 3: garantías que exige el locador** | El dato no existe en el back ni lo cargan el alta ni la edición (brecha 15). En el front es `requiredGuarantees` (solo el elenco lo trae: Rondeau 480). Toca US-01 y US-03 (campo nuevo en el alta y la edición) y el `POST`/`PUT` de inmuebles. | db / backend / front |
| **Supuesto: "metros cuadrados (reales)"** | Se muestra la **superficie cubierta**; si la propiedad no la tiene, la total, con la etiqueta que corresponda ("m² cubiertos" / "m² totales"). | PO |
| **Decisión del front: detalle de mascotas** | Hasta **300** caracteres, con contador. El back pone el mismo tope. | — |
| **Dirección exacta con sesión** | Con sesión, la exacta en el modal, el detalle, Mis solicitudes y Solicitudes recibidas. Es cosmético mientras `/disponibles` la mande sin token (§10). | backend |
| **Decidido (tanda 2): sin bloqueo de 30 días.** | Solo bloquean una nueva solicitud las `pendiente` o `aceptada`; una `rechazada` o `cancelada` permite volver a solicitar enseguida (el back hace lo mismo). | — |
| Repetir en el back la tabla de transiciones de `lib/validation/solicitud.rules.ts` (`TRANSICIONES_SOLICITUD`) | Hoy el back cubre aceptar, rechazar y la cancelación del postulante; falta la del locador (brecha 1). La regla de una sola aceptada (brecha 2) está hecha desde el 04/11: `PATCH /aceptar` responde 409 `PROPIEDAD_CON_SOLICITUD_ACEPTADA`. | backend |

### `/panel` (inicio del locatario)

Versión mínima del diseño ("Panel de inicio" · 05b): saludo, "Buscar propiedades" y "Publicá tu
propiedad". No pide nada al back (el nombre sale de `/usuarios/me`). El panel completo del
locatario (US-11, US-12) es de otro sprint.

### `/panel` (inicio del locador)

Cobros, reclamos y contratos son módulos de sprints futuros. En modo real esos bloques
se muestran vacíos ("Todavía no hay cobros registrados", etc.), no con error. Los conteos de
propiedades salen de `GET /mis-alquileres/resumen` (01/12, `develop` 1571a41, solo cantidades), y las
solicitudes pendientes, de
`GET /solicitudes/recibidas?estado=pendiente` (tanda 5). Rutas propuestas: [`api-endpoints.md`](api-endpoints.md#panel-del-locador-panel).

**`nuevas_este_mes` llega siempre `null`** en `/mis-alquileres/resumen`, así que el "+N este mes" de
"Propiedades cargadas" solo se ve en mock. El back dice que falta guardar la fecha de alta; confirmar,
porque `inmueble` parece tener `created_at` (`inmueble.repository#create` lo excluye).

## 8. Bucket de fotos

**El bucket `fotos-propiedades` existe desde el 29/09/2026.** Lo creó Ivan desde el dashboard de
Supabase, fuera de las migraciones del repo. Como Ivan no estaba disponible, el front lo versionó en
`supabase/migrations/20260929000002_bucket_fotos_propiedades.sql` (primero se llamó `20260929000001_…`, la misma versión que `20260929000001_rename_estado_publicado_alquilado.sql` de Thiago; se renombró para que no choquen en `schema_migrations`): copia exacta del bucket y sus dos
políticas, idempotente (`on conflict do nothing`, `drop policy if exists` + `create policy`). **No se
aplicó** (la base ya lo tenía): sirve para que un entorno nuevo quede igual. El comentario del
archivo anota que faltan políticas de UPDATE y SELECT, sin agregarlas. Configuración (leída con el MCP, solo lectura): público, límite de 358400 bytes (350 KB), solo
`image/jpeg` e `image/png`, y dos políticas sobre `storage.objects` para el rol `authenticated`:
"subir fotos propias" (INSERT) y "borrar fotos propias" (DELETE), las dos limitadas a la carpeta
`<auth.uid>/`. Coincide con lo que espera el front (paso 1 de abajo).

**Cómo sube el front (desde el 29/09, `propiedades.service.ts#subirFotoPropiedad`):**

1. Cada foto va a `fotos-propiedades/<auth.uid>/<uuid>.<jpg|png>`, con la sesión del usuario,
   `upsert: false` y su `contentType`. Antes de subir se vuelve a validar JPG/PNG y 358400 bytes.
2. Devuelve la URL pública (`getPublicUrl`), **`peso_kb` redondeado hacia arriba**
   (`Math.ceil(bytes / 1024)`, así coincide con el `peso_kb > 350` del back) y `formato` (`jpg`/`png`).
3. Se suben en paralelo. Si falla alguna, se intentan borrar las que subieron; si `POST /inmuebles`
   falla después de subirlas, también (el alta del back es una transacción, así que no queda nada en
   la base).
4. `images.remotePatterns` de `apps/web/next.config.mjs` ya acepta
   `*.supabase.co/storage/v1/object/public/**`. Sacar `rentar.com` cuando no queden fotos del seed.

**Probado en real el 29/09**, desde la pantalla: la cuenta 18 (locadora, 1440 px) y una locataria
nueva (19, 390 px, alquilada con fecha → pasó a locadora y apareció en `/buscar`). Filas y archivos
en la sección 9.

**Borrado de las fotos de un alta que falla: resuelto (30/09).** Storage exige DELETE **y SELECT**
para `remove()`, y el bucket no tenía SELECT: las fotos quedaban en el bucket, sin error. La política
"ver fotos propias" (SELECT, `authenticated`, solo la carpeta propia) está versionada en
`supabase/migrations/20260930000000_bucket_fotos_select_propias.sql` y **aplicada desde el SQL Editor**
el 30/09. Probado: forzando un error del alta, las 3 fotos subidas se borraron.

## 9. Datos de prueba para borrar

Creados durante la conexión del front. Todos los mails de prueba llevan `+test`.

| Qué | Ids | Dónde |
|---|---|---|
| Usuarios `rentar.qa+test-rol-locador@example.com`, `+test-sin-rol`, `+test-t3-locador-1440`, `+test-t3-locatario-390` | **11, 12, 15 y 16** | Supabase Auth, `usuario` y `usuario_x_rol` |
| Usuario `rentar.qa+test-roles-390@example.com` (registro sin rol, 27/09, rama `feature/roles-publicar`) | **17** | Supabase Auth, `usuario` y `usuario_x_rol` |
| Usuario `rentar.qa+test-rol-publicar@example.com` (prueba del rol al publicar, 29/09, `feature/vistas`) | **18**; `usuario_x_rol` **18** (locatario) y **19** (locador) | Supabase Auth, `usuario` y `usuario_x_rol` |
| Inmueble "[TEST] Prueba del rol al publicar (feature/vistas, 29/09) - borrar" | inmueble **5**; `foto_inmueble` **13, 14 y 15**; `inmueble_x_tag` **7**; `contrato` **5**; `medio_pago_x_contrato` **7** | cada tabla |
| Usuario `rentar.qa+test-fotos-390@example.com` (alta real con fotos, 29/09) | **19**; `usuario_x_rol` **21** (locatario) y **22** (locador) | Supabase Auth, `usuario` y `usuario_x_rol` |
| Inmuebles del alta real con fotos (29/09): "Calle de Prueba Fotos 300" (usuario 18, publicado) y "Calle de Prueba Alquilada 400" (usuario 19, `publicado/alquilado`) | inmuebles **6 y 7**; `foto_inmueble` **16 a 21**; `contrato` **6 y 7**; `medio_pago_x_contrato` **8 y 9** (sin tags) | cada tabla |
| Archivos del bucket `fotos-propiedades` | los 6 de `foto_inmueble` 16 a 21 (carpetas de los usuarios 18 y 19). Los 3 huérfanos de la primera prueba del borrado se borraron el 30/09 | `storage.objects` |
| Usuario `nicoartaz+test3009@gmail.com` (QA de `develop` en real, 30/09, `feature/vistas`: registro, login/logout, alta con 3 fotos y pase a locador) | **20**; `usuario_x_rol` **23** (locatario) y **24** (locador) | Supabase Auth, `usuario` y `usuario_x_rol` |
| Inmueble "Calle QA 30-09 1234" (Güemes, usuario 20, publicado) | inmueble **8**; `foto_inmueble` **22, 23 y 24**; `inmueble_x_tag` **8**; `contrato` **8**; `medio_pago_x_contrato` **10** | cada tabla |
| Archivos del bucket `fotos-propiedades` del inmueble 8 | los 3 de `foto_inmueble` 22 a 24 (carpeta `6ac3e808-…`, del usuario 20) | `storage.objects` |
| Usuario `rentar.qa+test-perfil-2210@example.com` (verificación real del perfil, 22/10, `feature/conexion-perfil`). Se le cambiaron nombre, teléfono y fecha durante la prueba y **se dejaron como estaban**: "Perfil Prueba", DNI 41200777, teléfono `3515550177` (10 dígitos, sin código de país, como el seed) y fecha 1995-05-10. **Borrarlo al cerrar el Sprint 3** | **31**; `usuario_x_rol` de locatario | Supabase Auth, `usuario` y `usuario_x_rol` |
| Inmueble "[TEST] Carga de prueba de feature/conexion-back" | inmueble **4** | `inmueble` |
| Sus filas asociadas | `inmueble_x_tag` **5 y 6**; `foto_inmueble` **10, 11 y 12**; `contrato` **4**; `medio_pago_x_contrato` **5 y 6** | cada tabla |
| Inmuebles con datos que no son verosímiles (vistos en la prueba de la landing, 06/10): **17** ($ 1.000.000.000 por mes, 10 m²) y **13** (PH de 20 ambientes y 15 dormitorios, dirección "bispo Trejo al 1200"). Corregir o borrar | inmuebles **13 y 17** | `inmueble`, `contrato` y asociadas |
| Fotos repetidas de personas reales: la misma foto (carpeta `3e12c119-…`) es la principal de los inmuebles **12, 13, 15, 16 y 17**. El repo es público y la landing las muestra: reemplazarlas por fotos de ambientes | `foto_inmueble` de esos 5 inmuebles | `foto_inmueble` y `storage.objects` |
| Inmueble "[TEST] Prueba de eliminar (US-04, 09/10) - no usar" ("Calle de Prueba Eliminar 999", Güemes, monoambiente, `locador@rentar.com`). **Ya eliminado (baja lógica, `activo = false`)** en el recorrido de US-04 | inmueble **24**; `foto_inmueble` **70, 71 y 72**; `contrato` **21** (`estado = 3`, `activo = false`); `medio_pago_x_contrato` **38**; sin tags | cada tabla |
| Archivos del bucket `fotos-propiedades` del inmueble 24: 3 PNG grises de 1×1 px (67 bytes), sin nada identificable. Siguen públicos después de la baja (§10, punto 20) | `3e12c119-0702-46ec-a9a2-597c2f5c884f/3a0620ed-b680-412d-bf4a-560df0d8c48c.png`, `3e12c119-0702-46ec-a9a2-597c2f5c884f/032451de-b9a9-4d97-a2ce-3a24a3883570.png` y `3e12c119-0702-46ec-a9a2-597c2f5c884f/178df7bc-bfcf-4b76-a186-69e0898f4992.png` | `storage.objects` |
| Inmueble "[TEST] Prueba de editar (US-03, 11/10) - no usar" ("Calle de Prueba Editar 777, 2° A", Güemes, departamento, **pausado**, `locador@rentar.com`). Editado en el recorrido de US-03: precio 320.000 (el contrato quedó en 300.000), sin tags | inmueble **25**; `foto_inmueble` **79, 80 y 81** (las 76 a 78 las reemplazó el `PUT`); `contrato` **22**; `medio_pago_x_contrato` **39** | cada tabla |
| Archivos del bucket `fotos-propiedades` del inmueble 25: 4 PNG de color liso de 64×48 px, sin nada identificable. Uno (`8b74d05b-…`) ya no está en `foto_inmueble`: se sacó en la edición y quedó en el bucket (§10, punto 27) | `3e12c119-0702-46ec-a9a2-597c2f5c884f/c6d06f89-6e92-45ef-be07-991e923a4299.png`, `…/1800e362-9907-4700-800b-9973d62b8d4e.png`, `…/8fac0b62-1476-41f3-aa21-61a62c43fa36.png` y `…/8b74d05b-db0e-43af-b924-388002d47a2d.png` | `storage.objects` |
| Solicitud **4** (A): usuario **12** sobre el inmueble **8**, **cancelada** por el postulante. Mensaje "[TEST tanda 5] Solicitud A del usuario 16 - borrar". Recorrido real de la tanda 5 (13/10, `feature/conexion-solicitudes`) | `solicitud` **4** (sin filas en `solicitud_x_garantia`) | `solicitud` |
| Solicitud **5** (B): usuario **12** sobre el inmueble **8**, **aceptada** por el locador (usuario 20). Mensaje "[TEST tanda 5] Solicitud B del usuario 16 - borrar". **Deja el inmueble 8 con una aceptada que no se puede dar de baja** (§7, "US-35 a US-38", brechas 1 y 2): el equipo ya está avisado | `solicitud` **5** (sin filas en `solicitud_x_garantia`) | `solicitud` |
| Solicitud **6** (C): usuario **16** sobre el inmueble **8**, **rechazada** por el locador (usuario 20). Mensaje "[TEST tanda 5] Solicitud C del usuario 12 - borrar" | `solicitud` **6** (sin filas en `solicitud_x_garantia`) | `solicitud` |
| Solicitud **21** (tanda B, A): usuario **16** sobre el inmueble **8**, **rechazada sin motivo** por el locador (usuario 20); el `PATCH` salió sin cuerpo y `mensaje_rechazo` quedó `null`. Mensaje "[TEST tanda B] Solicitud A del usuario 16 - borrar". Recorrido real de la tanda B del testing (16/10, `feature/fix-testing-s2-b`). NOTA: hasta este día la tabla tenía cruzados los usuarios de las solicitudes 4, 5 y 6 (se corrigió mirando la base: 4 y 5 son del usuario 12 y 6 del 16; el texto de sus mensajes conserva el número equivocado) | `solicitud` **21** (sin filas en `solicitud_x_garantia`) | `solicitud` |
| Solicitud **22** (tanda B, B): usuario **16** sobre el inmueble **8**, **rechazada con un motivo de 81 caracteres** por el locador (usuario 20): "Gracias por tu interés. Elegimos a otra persona que podía mudarse antes de princi". Mensaje "[TEST tanda B] Solicitud B del usuario 16 - borrar" | `solicitud` **22** (sin filas en `solicitud_x_garantia`) | `solicitud` |

**Contratos para probar en real (relevados en la base el 05/11).** No borrarlos hasta cerrar el Sprint 4. Sin credenciales.

| Contrato | Estado | Inmueble | Locador | Locatario | Sirve para |
|---|---|---|---|---|---|
| **31** | Borrador, sin PDF | 17 | Usuario 1 (en Supabase Auth) | Usuario 23 (en Supabase Auth) | US-05 y US-06 |
| **2** | Pendiente de firma | 2 | Usuario 1 | Usuario 2 (**no** está en Supabase Auth) | US-42, US-43 y reabrir, del lado del locador |
| **3** | Vigente, sin locatario, sin plazo y sin períodos | 3 | Usuario 1 | — | US-43, a medias |

**Contratos vigentes de Carlos Propietario (usuario 1) firmados con DocuSign (relevado el 12/11, solo lectura).**
Los dos cerraron por el webhook (`completar_contrato`) y el trigger de US-08 generó sus períodos. No hay
cobros. **Todos los períodos empiezan el 01/12/2026**: hasta esa fecha, `/panel/cobros` muestra el estado
vacío "Todavía no hay períodos para cobrar" (`cobros-vacio-proximo`) y no aparece "Registrar cobro". El
contrato 3 no tiene períodos y no se le hace backfill (decisión del PO, 12/11: no tiene locatario).

| Contrato | Código | Inmueble | Locatario | Vigencia | Vence | Períodos |
|---|---|---|---|---|---|---|
| **31** | CT-2026-0001 | 17 | Usuario 23 | 01/12/2026 → 30/11/2029 | día 14 (S4-2) | 36 (2026-12 a 2029-11); expensas S4-24 |
| **34** | CT-2026-0002 | 13 | Usuario 23 | 01/12/2026 → 30/11/2028 | día 10 (S4-2) | 24 (2026-12 a 2028-11) |

Falta que backend cargue: un locatario en Supabase Auth con un contrato vigente y otro pendiente; un
contrato vigente coherente con períodos pendiente, vencido y pagado; y un contrato finalizado.

**Prueba en real del PDF al guardar (11/11, US-05 y US-06, `feature/vistas`, usuario 1).** No se creó
ningún contrato ni se aceptó ninguna solicitud: se usó el borrador **34** que ya existía. Quedó modificado:

| Qué | Ids | Dónde |
|---|---|---|
| Contrato **34** (borrador, inmueble **13**, solicitud **23** aceptada). Antes de la prueba no tenía PDF. Quedó con `nuevo-contrato.pdf` (7602 bytes, el PDF ficticio del elenco, sin datos reales), depósito **654321** y fecha de inicio **01/12/2026** (la anterior, 10/11/2026, había vencido). No se envió a firmar | `contrato` **34**; `pdf_storage_path` `contrato-34/e6f37c85-0eb9-4da6-aed1-d43d06797a4f.pdf` | `contrato` y bucket `contratos-pdf` |
| PDFs anteriores de la misma prueba (`contrato-34/e43ba7b5-….pdf` y el de `otro-contrato.pdf`) | — | El back los borró al reemplazarlos (`registrarPdf`); verificar que no queden en `contratos-pdf/contrato-34/` |

Para borrar: descartar el borrador 34 (`DELETE /contratos/34`, borra también su PDF y devuelve la
solicitud 23 a pendiente) o, si se quiere conservar, volver el depósito y la fecha a mano.
**"Reabrir" (US-06, `POST /contratos/:id/reabrir`) quedó sin probar en real:** el único contrato
pendiente de firma de la cuenta es el **2**, que se usa para US-42 y US-43, y el front todavía no puede
volver a enviarlo a firmar. Probarlo cuando backend arme un contrato pendiente de firma descartable.

**Prueba en real de la firma con DocuSign (US-07, Tanda A del Sprint 5, 11/11, `feature/vistas`).** Front
(`dev:web`) y API (`dev:api`) locales; el aviso de DocuSign llega a la API de Vercel `develop`, que escribe
en la misma base. Contrato **34** (inmueble **13**, solicitud **23**), locador usuario **1** y locatario
usuario **23** (cuenta de un integrante del equipo, usada con su acuerdo). Ningún contrato pasa a vigente:
los garantes 10 y 11 no firman nunca. Sin credenciales ni correos.

Estado del contrato 34 **antes** de la prueba (para dejarlo igual):

| Campo | Antes |
|---|---|
| Estado | Borrador (5), sin código, sin sobre (`docusign_envelope_id` vacío) |
| `ultimo_paso_borrador` | **3** |
| Garantes | **10** ("Tomás Rosales") y **11** ("Chiqui Tapia"), los dos pendientes y sin enlace. No se tocan |
| PDF | `nuevo-contrato.pdf` (7602 bytes, el PDF ficticio del elenco) |
| Condiciones | Inicio **01/12/2026**, 24 meses, monto 3.000.000, depósito 654.321, plazo 10 días |
| Solicitud 23 | Aceptada |
| `docusign_evento` | Sin eventos del contrato |

Recorrido y estado final:

| Paso | Resultado | Sobres creados |
|---|---|---|
| 1. Enviar (locador) | Pasa: `CT-2026-0002`, pendiente de firma, 4 firmantes (locador, locatario y garantes 10 y 11). 11 s | **1** |
| 2. Firmar y "Terminar más tarde" en DocuSign | Pasa: vuelve con `cancel`, "No firmaste…", la firma sigue disponible, faltan 4 de 4 | — |
| 3. Firmar (locador) | Pasa: de vuelta en RentAR a los 6 s de "Finalizar"; "Estamos registrando tu firma…" y confirmada a los **29 s** de "Finalizar". Faltan 3 de 4. Recargar no repite la espera | — |
| 4. "Modificar" (US-06, `/reabrir`) | Pasa: vuelve a borrador con el aviso, se borra la firma del locador y se anula el sobre (`voided`) | — |
| 5. Reenviar y "Rechazar firma" (locador) | Pasa: borrador, `/editar?envio=rechazado` con el aviso, firmas borradas, mismo código | **2** |
| 6. Reenviar; firmar (locatario, usuario 23) | Pasa: de vuelta a los 10 s de "Finalizar"; confirmada a los **31 s**. El aviso llegó a la base a los **25 s** (igual que la del locador). URL con `?contrato=34` y sin `event` | **3** |
| 7. "Modificar" bloqueado y "Rechazar firma" (locador, con el locatario firmado) | Pasa: "Ulises ya firmó: el contrato no se puede modificar"; la confirmación avisa que se borra también la firma del locatario. Vuelve a borrador; el locatario, al recargar, ve "No encontramos este alquiler" | — |
| 8. Reenviar (cuarto envío) | **Falla en DocuSign:** 400 `RECIPIENT_LIMIT_EXCEEDED` ("You have reached the maximum number of recipients permitted for a single transaction in your account") en `POST /envelopes`; la API responde **502** y el front muestra "No pudimos enviar el contrato, probá de nuevo. El contrato sigue en borrador." No se creó el sobre. Se cerró la Tanda A acá (decisión del PO): quedan **pendientes en real** el rechazo del locatario en la app (motivo de 300) y el `decline` en DocuSign (§7, "Bloqueo de la cuenta de DocuSign") | no se creó |

Estado del contrato 34 después de los pasos del locador (leído en la base, solo lectura): borrador, **código
`CT-2026-0002`** (antes no tenía: el código se conserva al volver a borrador), **`ultimo_paso_borrador` 1**
(antes 3: lo deja así el rechazo, no se corrige), sin sobre, garantes 10 y 11 igual que antes, mismo PDF y
condiciones. En `docusign_evento` quedaron los avisos de los dos sobres (`sent`, `delivered`, `completed`,
`voided` y `rechazo-en-app`).

Después del intento fallido (paso 8): borrador, código `CT-2026-0002`, **`ultimo_paso_borrador` 4** (lo guardó
el alta al llegar a la Revisión antes de enviar), sin sobre, garantes 10 y 11 sin cambios, firmas en cero.
**Estado final del contrato 34 (cierre de la Tanda A):** igual que después del paso 8. Diferencias con el
estado inicial: código **`CT-2026-0002`** (antes ninguno) y **`ultimo_paso_borrador` 4** (antes 3); el resto
(PDF, condiciones, garantes 10 y 11, solicitud 23 aceptada) quedó igual. No se corrigió nada a mano en la base.
**Sobres creados en el sandbox de DocuSign: 3, los tres anulados** (uno por "Modificar" y dos por rechazos).
Avisos en `docusign_evento`: ids **8 a 14**.

**Cómo probar el garante en mock (Tanda B, 12/11).** No hace falta crear nada: CT-2026-0207 tiene a Hugo
Peralta como garante. El paso por paso para cerrarlo (locador → locatario → enlace de Hugo → firma de
Hugo) está en `apps/web/src/lib/mocks/README.md`, "Cerrar CT-2026-0207 en mock". En el navegador quedan
solo el hash del token y su vencimiento (`rentar:mock:contratos`); "Reiniciar datos de prueba" los borra.
En real no se probó: la cuenta de DocuSign está bloqueada (§7).

**Prueba en real de US-20 y US-21 (05/11, Tanda 0, usuario 1).** Pasan la consulta del perfil, las
validaciones de nombre, DNI, teléfono y fecha, cancelar, el aviso de cambios sin guardar y el
`PATCH /usuarios/me` del teléfono (se cambió y se dejó como estaba). No se probaron el cambio de correo y
de contraseña, el DNI duplicado ni el bloqueo por contrato (el 06/11 se probaron con Thunder Client: la
contraseña directo en Supabase y el correo con `PATCH /usuarios/me`). El formato E.123 no se pudo verificar: el
teléfono del usuario 1 no tiene código de país y se muestra tal cual. De US-27, solo el estado vacío.

**Prueba en real de US-20 y US-21 (09/11, `feature/vistas`, usuario 1, solo lectura).** Con las US
nuevas (sin legajo y con el correo inmediato). Toda escritura se bloqueó en la red y no salió
ninguna: la única llamada a la API fue `GET /usuarios/me`. Pasan:
- `bloqueo_identidad`: el contrato 2, pendiente de firma y **sin código**. El aviso se ve antes de
  editar y nombre, apellido y DNI quedan deshabilitados.
- La pantalla sin legajo y el menú "Mi perfil".
- Los roles.
- El correo con formato inválido (validación del front, sin `PATCH`), el teléfono con letras o corto
  y la fecha de un menor de edad.
- La contraseña nueva que no cumple las reglas o no coincide.
- Cancelar y el aviso de cambios sin guardar.
- `/panel/perfil/<id>`: 404.

El cambio de correo **no se probó en real**: no hay cuenta de prueba (decisión del PO); se probó en
mock, incluido entrar con el correo nuevo. No quedó nada para borrar.

**Prueba en real de US-42 y US-43 (05/11, Tanda 1, usuario 1, solo lectura).** Pasan: inmueble 2 / contrato 2 (pestaña y detalle), inmueble 3 / contrato 3 ("Sin dato"), inmueble 17 / contrato 31 (el 409 redirige al alta), propiedad ajena e inexistente, contrato ajeno, inexistente y con id inválido, y el 500 dentro de la pestaña con "Reintentar". Los contratos 2 y 3 no tienen registro de firmas ni PDF, así que en real no se vieron firmas con fecha ni la descarga: falta el dato de prueba.

**Para borrar al cerrar el Sprint 4:** el contrato **31** con sus cambios (tabla de abajo), el `garante` **5**, el PDF
del bucket `contratos-pdf`, la re-aceptación de la solicitud **23** (dejarla como esté el dato de origen que quiera el
equipo) y el usuario **31** del Sprint 3 (`rentar.qa+test-perfil-2210@example.com`, tabla de arriba).

**Prueba en real de US-05 y US-06 (05/11, Tanda 2, usuario 1). Queda para borrar al cerrar el sprint:**

| Qué | Antes | Ahora |
|---|---|---|
| Contrato **31**, `dias_para_vencimiento` | 15 | **14** |
| Contrato **31**, `ultimo_paso_borrador` | 3 | **1** |
| Contrato **31**, garantes | 2 | **3**: se sumó `garante` **5**, "Garante Ficticio" (DNI 99999901, `garante.ficticio@rentar.test`) |
| Contrato **31**, PDF | Sin PDF | `contrato-ficticio.pdf` (7.602 bytes, sin datos reales) |
| Bucket `contratos-pdf` | Vacío | `contrato-31/9b2568aa-880a-4b3c-9869-628ca820a6b8.pdf` |
| Solicitud **23** (inmueble 13) | Aceptada | **Aceptada** otra vez, con `fecha_respuesta` del 05/11: en la Tanda 2 quedó pendiente (se creó el contrato **32** y se descartó, mide S4-11) y en la Tanda 3 se re-aceptó con `PATCH /solicitudes/23/aceptar` desde la pantalla |
| Contrato **32** | No existía | No existe: el `DELETE` lo borró. Solo avanzó la secuencia de ids |

No se reabrió el contrato 2. El contrato 2 y el 3 siguen sin PDF. La prueba real de la Tanda 3 (05/11) solo
escribió la re-aceptación de la solicitud 23: los contratos 2, 3 y 31 siguen en el mismo estado.

**Prueba del precio (05/11, auditoría de las guías del back).** Se editó el inmueble **17** y se dejó como
estaba: `precio_publicado` pasó de 600.500 a 600.600 y volvió a **600.500**. La oferta (contrato **17**) no
cambió: siguió en 1.000.000.000. Con 600.600, `GET /inmuebles/disponibles/17` y el detalle público mostraron
$ 1.000.000.000. `/buscar` no se confirmó en pantalla: la propiedad no apareció en el texto de la primera
carga. El `PUT` se mandó solo con `precio_publicado` desde la sesión, porque en ese momento la pantalla no
dejaba guardar (§7, S4-23, ya resuelta). El recorrido por los contratos 2 y 31 fue de solo lectura.

Las pruebas reales de las Tandas 4 y 5 y del cierre (05/11) no escribieron nada: la base sigue con 0 períodos y 0 cobros. Se probaron
los estados vacíos, los no encontrados y los errores, con una guarda que cortaba toda escritura. El detalle con
"No disponible por ahora" se probó con respuestas simuladas en el navegador. El usuario 1 solo tiene el rol
locador: el panel del locatario se probó simulando ese rol en `/usuarios/me`, con las rutas de cobros reales.

**Prueba en real de US-27 pendiente (27/10).** La conexión de Mi alquiler / Mis alquileres no se pudo
probar con login: no hay ningún usuario en Supabase Auth con contratos como locatario (el único
locatario con contrato, el usuario 2 `locatario@rentar.com`, no está en Supabase Auth). Queda
pendiente de que backend cree un usuario de prueba con un contrato **vigente** y otro **pendiente de
firma** como locatario (`tipo_firmante = 2`) y le pase la contraseña al PO por privado. No se
insertaron filas para armar el caso. Cuando exista, anotarlo en esta tabla para borrarlo al cerrar el sprint.

**Reclamos y mensajería (Sprint 5, 24/11): no queda nada.** La prueba de humo (con la API local) y el
recorrido de la Tanda A (desde el front en modo real) usaron las cuentas de la demo de la vecindad
(usuario 2, locataria, y usuario 3, locador; inmueble 12, contrato 17). Lo que crearon (reclamos 1 y 2,
conversaciones 1 y 2, mensajes 1 a 4, fotos 1 y 2 y sus archivos en `fotos-reclamos`) se borró por id al
terminar: `reclamo`, `foto_reclamo`, `conversacion` y `mensaje` volvieron a 0 y el bucket quedó vacío. Las
secuencias quedaron adelantadas (el próximo reclamo real es el 3, `RCL-2026-0003`). La contraseña del usuario
3 se cambió desde Supabase Auth para la prueba, con el OK del PO; la vuelve a cambiar el PO.

**Tanda B (25/11): tampoco queda nada.** El recorrido desde el front en modo real creó los reclamos 3, 4 y 5
(los tres en los inmuebles 12, 14 y 15, de Don Barriga, registrados por Julieta), sus conversaciones 3, 4 y 5,
los mensajes 5 a 8 y la foto 3 con su archivo. Se borró todo por id y los conteos volvieron a 0 (verificado
también con una consulta aparte). El próximo reclamo real es el 6 (R-15).

**Tanda C (25/11): tampoco queda nada.** El recorrido de Mensajes en real creó las conversaciones 6 y 7
(Julieta y Don Barriga, por los inmuebles 12 y 14), el reclamo 6 con su conversación 8 (para ver que no
aparece en Mensajes) y los mensajes 9 a 14. Se borró todo por id y los conteos volvieron a 0 (verificado
también con una consulta aparte). El próximo reclamo real es el 7 y la próxima conversación, la 9 (R-15).

**Notificaciones (01/12): pendiente de borrar.** La prueba en real de US-22 y US-23 (§7) creó estas filas,
todas con `[PRUEBA notificaciones 01/12]` en el texto. El conector de Supabase de la sesión era de solo
lectura y **no se borraron**. Antes de la prueba la tabla `notificacion` tenía 0 filas.

| Qué | Ids |
|---|---|
| `notificacion` | **1, 3, 4, 5, 6, 7 y 8** (la 2 no existe: la consumió el agrupado de `mensaje_nuevo`) |
| `mensaje` | **50 y 51** (conversación 15) y **52 a 54** (conversación 17) |
| `conversacion` | **17** (la del reclamo 13) |
| `reclamo` | **13** (inmueble 1, sin fotos) |
| `solicitud` y `solicitud_x_garantia` | solicitud **4** (inmueble 2, rechazada) y su garantía |

```sql
begin;
delete from public.notificacion where id in (1,3,4,5,6,7,8);
delete from public.mensaje where id in (50,51,52,53,54);
delete from public.conversacion where id = 17 and id_reclamo = 13;
delete from public.reclamo where id = 13;
delete from public.solicitud_x_garantia where id_solicitud = 4;
delete from public.solicitud where id = 4;
commit;
```

Después, la base vuelve a: 0 notificaciones, mensajes hasta el 49, conversaciones hasta la 16, reclamos
hasta el 12 y solicitudes hasta la 3 (solo avanzan las secuencias).

## 10. Observaciones para backend

Encontradas al integrar. No se tocó `apps/api` (el PR #2 se cerró sin mergear): quedan para el equipo.

1. **Publicaciones: resuelto (29/09).** El back sacó `publicacion.service.ts`, sus rutas y su
   controller (`develop` 07b3475), y `apps/api` vuelve a compilar (`tsc --noEmit` sin errores).
   El front nunca usó `/publicaciones`.
2. **`packages/shared-types/dist/` está trackeado** aunque `.gitignore` excluye `dist`, y
   `apps/api` toma los tipos de ahí: un cambio en `src/` no llega a la API si no se regenera y
   commitea el `dist`. Definir si se sigue commiteando o si la API lo compila en su build.
3. **El test de la API está desactualizado:** `apps/api/tests/api/us01-registrar-propiedades.test.ts`
   manda `x-user-id`, que el middleware ya no lee (todos sus pedidos dan 401), y escribe en la base.
4. ~~**El manejador de errores responde 400 por defecto**~~ **Cambiado el 10/10 (`develop` b5acfa7):**
   el default pasó a 500, pero sin ponerles antes el status a los `throw new Error(...)` de los
   services, que era lo que pedía este punto. Ver el punto 24. El texto de `error` se sigue
   mostrando tal cual: tiene que estar en español.
5. **Lockfile (resuelto en esta rama):** `package-lock.json` traía solo `@esbuild/linux-x64` y
   `dev:api` no arrancaba en Windows; se rearmó con los binarios de todas las plataformas (tsx pasó
   de 4.23.13 a 4.23.15, patch). También quedó una sola copia de Next (16.3.5) y de `react-dom`.
6. **`supabase/.temp/` está commiteada** (`project-ref`, `pooler-url`, versiones): sumarla al
   `.gitignore`.
7. **`.gitignore` no ignora `apps/api/node_modules`** (hoy no hay nada trackeado ahí, pero ya pasó
   una vez).
8. ~~**El `package.json` raíz vuelve a declarar dependencias**~~ **Resuelto (06/10, en
   `feature/nuevo-landing`, a pedido de Thiago; commit 16f6bbc).** El raíz declaraba `next ^16.3.6`,
   `@supabase/ssr` y `@supabase/server` (041bea0 y ead9eb8) sin actualizar el lock: `npm ci` fallaba
   y un `npm install` traía Next 16.4.0 además de 16.3.5. Además, en la raíz convivían `react`
   19.3.0 y `react-dom` 19.2.8 (500 en `/propiedad/[id]` con `next dev`). Se sacaron las tres del
   raíz (cada paquete declara lo que usa; `@supabase/server` no lo importa nadie) y se fijaron
   `react` y `react-dom` en 19.2.8 con `overrides`. **Después de traer el cambio: borrar
   `node_modules` y correr `npm ci`.**

9. ~~**🔴 Crítico · `PUT /inmuebles/:id` no chequea que el inmueble sea del que llama**~~ **Resuelto
   (10/10, `develop` b5acfa7):** el service y la función SQL `actualizar_propiedad_completa` validan
   el dueño (403) y la función actualiza solo columnas editables (ya no pasa el body a `.update()`).
10. **🔴 Alto · `GET /inmuebles` está abierto** (sin token) y devuelve todos los inmuebles con la
    dirección exacta y el `id_locador`. El front no la usa: sacarla o protegerla con rol administrador.
11. ~~**`DELETE /inmuebles/:id` borra en duro y en cascada**~~ **Resuelto en parte (09/10, b7ebf48):**
    es una baja lógica y valida el dueño. Sigue sin mirar el contrato vigente, sin cancelar solicitudes
    y sin limpiar Storage (puntos 17 a 20).
12. ~~**🟡 Bajo · 400 en lugar de 404** en `PUT`~~ **Resuelto (10/10, `develop` b5acfa7):** el service
    responde 404 si el inmueble no existe o está inactivo.
13. ~~**🟠 Fotos huérfanas en el bucket al editar**~~ **Resuelto en parte (10/10):** el `PUT` ya guarda
    las fotos, así que las nuevas quedan referenciadas (si el `PUT` falla, el front las borra). Las que
    se **sacan** en una edición siguen en el bucket: punto 27.

14. ~~**`GET /inmuebles/disponibles` y `/disponibles/:id` devuelven calle, altura y piso sin
    token.**~~ **Descartado (10/12):** el front dejó de mostrar la dirección aproximada ("Rondeau al
    400") porque era solo cosmética y confundía (la misma propiedad salía con dos alturas). Ahora las
    tarjetas muestran calle y altura y el detalle la dirección con el piso, con o sin sesión (US-41:
    "la dirección, altura, número de piso"). No hace falta que el back la esconda.
15. **🟠 Medio · El registro (US-19) pide el DNI, pero la tabla `usuario` no lo guarda** (no hay
    columna). La US-35 actualizada lo muestra en la solicitud y al locador: con el back real va "—".
    Sumar la columna. `/usuarios/me` ya devuelve `telefono`, `numero_documento` y `fecha_nacimiento`
    (`feature/consultar_usuario`).

16. **🔴 Alto · Contraseña de prueba expuesta en el repo (dueño: testing).** El test de Selenium
    `Tests_Selenium/Sprint 1/US-02 Consultar mis propiedades.side` (commit del 30/09, ya en
    `develop`) guarda en texto plano la contraseña real de una cuenta de prueba del back. Cambiar esa
    contraseña en Supabase Auth, sacarla del `.side` (Selenium IDE la puede leer de una variable o
    pedirla al correr) y tenerla en cuenta en el historial de git. Anotado el 09/10, al conectar el
    detalle.

17. **🟠 Medio · `DELETE /inmuebles/:id` bloquea por `estado_alquiler`, no por contrato vigente**
    (`eliminar_inmueble_logico`). Un inmueble `publicado` o `pausado` con un contrato en estado 2
    (dato inconsistente, pero posible) se elimina y **su contrato vigente queda finalizado sin aviso**.
    Al revés, uno `publicado/alquilado` con el contrato "disponible" (inmueble 13) no se puede
    eliminar. Propuesta: 409 si existe un contrato con `estado = 2`, además del estado. Para Camila.
18. **🟡 Bajo · 403 para un inmueble ajeno, chequeado antes de ver si está inactivo:** con distintos
    ids se puede saber cuáles existen (403) y cuáles no (404). Propuesta: 404 en los tres casos (no
    existe, ya dado de baja, de otro), como pide el front. El front ya los muestra igual. Para Camila.
19. **🟠 Medio · No cancela las solicitudes del inmueble ni avisa a los postulantes** (decisión del
    PO, §7). Queda para cuando exista el módulo de solicitudes. Para Camila.
20. **🟠 Medio · Fotos en el bucket público después de la baja:** las filas de `foto_inmueble` se
    conservan (es lógica) y los archivos siguen en `fotos-propiedades`, con sus URLs públicas
    abriendo. Decidir si se borran, se mueven o se deja el bucket privado. Para Camila / PO.
21. **🟡 Bajo · Inactiva también los contratos históricos:** todos los del inmueble pasan a
    `estado = 3` y `activo = false`, y las lecturas filtran por `activo`: el historial no se borra,
    pero queda oculto. Confirmar con el PO ("se conservan contratos y reclamos"). Para Camila.
22. **🟡 Bajo · Detalles del `DELETE`:** un error de la RPC caía al 400 por defecto (punto 4; desde el
    10/10, al 500, salvo los `P0001`, que van a 400); el
    `if (!eliminado) 404` del controller nunca se ejecuta (el service tira o devuelve `true`); el 403
    por rol tiene un texto técnico ("Acceso denegado: Se requiere el rol 'locador'…"). Para Camila.

23. **🟡 Bajo · Un `estado_alquiler` fuera de los cuatro conocidos se bloquea con 409.** La regla
    confirmada es "se elimina siempre que no esté alquilada", pero `eliminar_inmueble_logico` rechaza
    cualquier valor que no sea `publicado` ni `pausado` ("El estado del inmueble no permite
    eliminarlo."). Hoy no hay ninguno en la base, pero la columna es `varchar` sin CHECK y el `PUT`
    no valida `estado_alquiler`, así que puede aparecer. En ese caso el front (que lo trata como no
    alquilado) dejaría confirmar y mostraría el 409 como "No podés eliminar una propiedad con
    contrato vigente.", que no es la causa. Propuesta: un CHECK con los cuatro valores (o un enum) y
    validar el estado en el `PUT`. Además, con `estado_alquiler` en `NULL` la función lo deja
    eliminar (`NOT IN` con `NULL` no entra al `IF`). No se corrigió en el front. Para Camila.

**Anotados al conectar `PUT /inmuebles/:id` (US-03, 11/10). Para Camila, en orden de prioridad:**

24. **🔴 Alto · El default 500 de `error.middleware` cambia el código de las validaciones del alta
    (US-01).** Los 23 `throw new Error(...)` de `inmueble.service` sin `statusCode` (por ejemplo,
    "Se deben cargar al menos tres fotos de la propiedad.", "Las fotos no deben superar los 350kb
    de peso.") antes salían como 400 y ahora salen como **500**. Qué pasa en el front (revisado en
    el código, sin cambios): el `apiClient` toma igual el texto de `error`, así que el formulario de
    publicar muestra "No pudimos publicarla · <texto del back> Tus datos siguen acá: no perdiste
    nada.", pero el error queda como `server` en vez de `validation`, y **el alta ofrece "Intentar de
    nuevo" en errores que van a volver a fallar** (son datos inválidos, no una caída). Casi no se ve
    porque el front valida lo mismo antes de mandar. Propuesta: ponerles `statusCode: 400` a esas
    validaciones (o una clase `ValidationError`). También un NOT NULL de la base (`23502`) sale
    como 500. No se corrigió en el front.
25. **🔴 Alto · El precio editado no se ve en la búsqueda.** Es lo único de la edición que ven los
    inquilinos: el precio viejo en `/buscar` y el filtro por precio sobre el valor equivocado. El `PUT` cambia `precio_publicado`, pero
    `/inmuebles/disponibles` (y su filtro de precio) y `/inmuebles/disponibles/:id` muestran
    `contrato.monto_alquiler` (`inmueble.service`, `precio: contrato?.monto_alquiler ?? …`). Un
    locador edita el precio en `/editar`, lo ve en Mis propiedades y en su detalle, y `/buscar` y el
    detalle público siguen con el viejo. Propuesta: que el `PUT` actualice también el monto del
    contrato cuando no hay uno vigente, o que las vistas públicas lean `precio_publicado`.
    **Actualización (05/11):** `20261104000001_us03_modificar_oferta.sql` lo resuelve, pero no está
    aplicada. Sigue abierto hasta aplicarla (§7, S4-22).
26. **🟡 Bajo · Línea suelta en la migración.** `supabase/migrations/20261010000000_actualizar_propiedad_atomica.sql`
    empieza con una línea `sql` (resto de un bloque de código): `supabase db push` falla. En la base la
    función está aplicada (se cargó a mano). Borrar esa línea.
27. **🟠 Medio · Fotos sacadas en una edición quedan en el bucket.** El `PUT` reemplaza las filas de
    `foto_inmueble`, pero los archivos que dejaron de estar en la lista siguen en `fotos-propiedades`,
    con su URL pública. El front no los borra (decisión del PO). Definir quién los borra (el back
    después del `PUT`, o un proceso de limpieza), junto con el punto 20.
28. ~~**Falta crear el tag "Apto profesional"**~~ **Descartado (09/12, pedido del PO):** RentAR no
    alquila locales, así que el front sacó "Apto profesional" de los filtros, del detalle, del alta,
    de los tipos y del elenco mock. Las características son las 4 de `tags_inmueble`. No hace falta
    crear nada en la base.
29. **PO · Ninguna US cubre editar las condiciones de una publicación** (precio del contrato, expensas,
    plazo, índice, medios de pago, días de gracia, depósito). La US-06 es para el contrato de una
    solicitud aceptada, no para la publicación. Hoy esos datos se cargan en el alta y no se pueden
    cambiar después.

Los puntos 9 a 12 y 14 tienen un texto de issue para GitHub (lo abre el PO).

### Pendientes del front anotados en el QA de `develop` (30/09)

No se arreglaron en el PR del QA; quedan anotados para cuando toque:

1. **Bloqueo por rol de las páginas del locador (actualizado en el Sprint 3, tanda 2).** Con
   `RequireRole role="locador"`: `/panel/propiedades` (listado, detalle y edición), `/panel/solicitudes`,
   `/panel/reportes` y `/panel/suscripcion` (tanda 2) y `/panel/contratos` con todas sus subrutas
   (un `layout.tsx`, tanda 2). **Sin guard a propósito:** Cobros, Reclamos y Mensajes, porque también
   van a ser del locatario con su panel; cuando se implementen, cada pantalla decide qué muestra según
   el rol activo (y el back responde 403 a lo que no corresponda, ver §6). Un locatario no las ve en
   el menú (`navConfig.tsx`), pero hoy entra si escribe la URL: son placeholders.
2. **Doble "Publicar propiedad" en Mis propiedades.** En escritorio aparece en el encabezado del
   panel (`AppShell#headerAction`, regla de roles del 27/09) y otra vez en el `PageHeader` de la
   pantalla (`mis-propiedades-publicar`); en móvil, además del menú, está el CTA fijo de abajo
   (`mis-propiedades-publicar-movil`). Lo decide el PO con el diseño: no se tocó.
3. **Accesibilidad (menor): las flechitas de los `InputNumber` dicen "Increase Value" / "Decrease
   Value".** Es el `aria-label` de los botones de subir y bajar (por ejemplo, Antigüedad y Superficie
   en el alta). Está fijo en inglés en `@rc-component/input-number` (`StepHandler.js`): no pasa por
   el locale `es_ES` ni hay una prop para cambiarlo. El PO decidió dejarlas como están (30/09).
   Revisarlo cuando se actualice antd, por si una versión futura lo expone en el locale o como prop.
4. **Datos sensibles en `localStorage` en modo mock (Sprint 3, anotado; no se arregla en esta
   tanda).** En mock, el registro (US-19) guarda la cuenta nueva con el **DNI y la contraseña** en
   `rentar:mock:usuarios`, y las solicitudes (US-35) guardan el legajo con los **ingresos** en
   `rentar:mock:solicitudes`. El perfil (US-21) ya no suma datos sensibles: el DNI que se edita ahí
   vive solo en memoria (`services/perfil.service.ts`). La contraseña que se cambia
   en el perfil sí va a `rentar:mock:usuarios`, igual que la del registro (para poder entrar con la
   nueva). En modo real no se guarda nada de esto en el navegador.
   **Contratos (Sprint 3, tanda 2):** el borrador se guarda en `rentar:mock:contratos` **sin el DNI
   de los garantes**, que vive en memoria hasta recargar (`services/adapters/contrato-mock.adapter.ts`);
   al recargar, el borrador pide el DNI de nuevo. El DNI de las partes no se guarda en el contrato:
   se lee del perfil.
   **Limitación del mock (11/11, no se arregla por ahora):** lo mismo pasa con un contrato **reabierto**
   (US-06, "Modificar" en el detalle). Mientras no se recargue, el wizard tiene el DNI de los
   garantes; al recargar `/panel/contratos/[id]/editar`, el DNI queda vacío y el paso Partes no deja
   avanzar ("El DNI tiene 7 u 8 números, sin puntos") hasta volver a cargarlo. Para las pruebas de
   Selenium sobre un reabierto en mock: no recargar entre "Modificar" y los pasos siguientes. En real
   no pasa (el DNI viene del back).
   **También vale para un contrato que volvió a borrador por un rechazo** (US-07, 11/11): después de una
   recarga completa (la firma en el simulador lo es), el paso Partes pide el DNI del garante para reenviarlo.
5. **Firma con DocuSign: tres detalles que quedan como están (US-07, Sprint 5, decisión del PO del
   11/11).**
   - **"Firmar" se oculta durante la espera.** Mientras se espera el aviso de DocuSign ("Estamos
     registrando tu firma…" y "Todavía estamos registrando…"), la firma no se ofrece, para no pedir
     otra URL. Con un `?event=signing_complete` escrito a mano sin haber firmado, el botón vuelve
     recién al recargar la página.
   - **Mi alquiler después de un `decline` y una recarga.** Al volver de DocuSign con `decline` se ve
     "Rechazaste el contrato. Ya no está disponible". Si después se recarga, el `?event=` ya se sacó de
     la URL y el contrato es un borrador: se ve "No encontramos este alquiler". Es correcto, aunque
     el mensaje es menos claro.
   - **El DNI del garante en mock** (punto 4 de esta lista): se pierde al recargar un contrato que
     volvió a borrador.


## 11. Numeración de las User Stories

En todo el código y los docs se usa la numeración del Sprint 0
(`Documentación/md/Estudio Inicial/Sprint 0.md`). El Mapa de pantallas y Claude Design usan otra.
Equivalencias:

| Mapa de diseño | Sprint 0 / Jira |
|---|---|
| US-01, US-02, US-04, US-19, US-34 | iguales |
| US-35 Consultar detalle de publicación | **US-41** Consultar detalle de propiedad (Jira, Sprint 2; no está en el Sprint 0) |
| US-36 Solicitar alquiler | **US-35** Enviar solicitud de alquiler |
| US-37 / US-38 Solicitudes recibidas (consultar, aceptar o rechazar) | **US-36 / US-37** |
| US-39 Mis solicitudes / cancelar | **US-36 / US-38** |
| US-40 Publicar o pausar propiedad | sin US en Sprint 0 |
| US-42 Iniciar y cerrar sesión | **US-39** |
| US-43 Recuperar contraseña | **US-40** |
| US-44 y US-45 (administración de usuarios) | sin US en Sprint 0 |

Desde el Sprint 2, el código y los docs usan la numeración de Jira (`Documentación/md/US/`), que
coincide con la del Sprint 0 y suma las US nuevas (US-41). Cuando algo no tiene US, el código lo
dice así: "sin US en Sprint 0 (mapa US-xx)".

**Pendiente del PO (anotado en la tanda 4 del Sprint 3, no resuelto acá):** en Jira, **US-27 Consultar
mis alquileres** está en la épica **"Gestionar notificaciones"** (debería estar en "Gestionar
alquileres"), y en el backlog corregido **US-27 es "Responder mensaje"**. El código usa la numeración
de Jira (US-27 = Consultar mis alquileres) hasta que el PO lo corrija.

## 12. `data-testid` para Selenium

**Modales de confirmación (11/11):** el `data-testid` de cada `ConfirmActionModal` (`aviso-salida`,
`contrato-*-modal`, `mi-propiedad-eliminar-*modal`, etc.) está en el panel visible del modal, con
`confirm-action-ok` y `confirm-action-cancel` adentro. Antes estaba en la raíz de antd (0×0): esperarlo
como visible fallaba. Ahora alcanza con esperar el testid visible y buscar los botones dentro.

**Antes de correr Selenium o Playwright (11/11):** `npm run build` y `npm run dev:web` usan la misma
carpeta `apps/web/.next`. Correr el build con el dev levantado deja al dev sirviendo páginas en blanco
(en la consola de Next, "Jest worker encountered 2 child process exceptions"). Frenar el dev antes del
build y, si ya pasó, borrar `apps/web/.next` y volver a levantarlo.

**Mi perfil: Guardar deshabilitado (12/11, US-21):** en `/panel/perfil`, `perfil-datos-guardar` y
`perfil-password-guardar` ("Cambiar la contraseña") **arrancan deshabilitados** (atributo `disabled`)
y solo se habilitan cuando el bloque tiene cambios respecto de lo guardado y ningún campo tiene error.
Las reglas corren al escribir, no al guardar. Los testids no cambiaron, pero hay que ajustar las
pruebas que:
- hacen clic en Guardar sin cambiar nada (antes cerraba la edición; ahora el clic no hace nada);
- esperan el error recién después de hacer clic en Guardar (ahora el mensaje sale en el campo al
  escribir y el botón queda deshabilitado: verificar el mensaje y que el botón esté deshabilitado,
  sin hacer clic);
- vacían un teléfono o una fecha ya guardados y esperan el error del service al guardar (ahora el
  error sale en el campo al vaciarlo).

Siguen esperando el clic los errores del back: DNI o correo ya registrados (`perfil-datos-error` y
el mensaje en el campo; el botón queda deshabilitado hasta cambiar ese campo, y el cartel se va al
cambiarlo) y la contraseña actual incorrecta (mensaje en `perfil-password-actual`, mismo
comportamiento). El DNI vacío ahora es válido si la cuenta no tenía uno guardado.

**Lo que cambió en el Sprint 4 (para Selenium):**

| Pantalla | Salen | Entran |
|---|---|---|
| `/panel/contratos` | Todo el listado: ahora redirige a `/panel/propiedades` | Pestaña Contratos: `propiedad-tab-contratos`, `propiedad-contrato-actual`, `propiedad-contratos-anteriores`, `propiedad-contrato-iniciar`, `propiedad-contrato-continuar`, `propiedad-contrato-pdf` |
| Alta (paso 3) | Los de cláusulas (`contrato-paso-clausulas` y sus campos) | `contrato-paso-carga`, `contrato-pdf-dropzone`, `contrato-pdf-cargado`, `contrato-pdf-nombre`, `contrato-pdf-tamano`, `contrato-pdf-abrir`, `contrato-pdf-error`, `contrato-plazo-vencimiento` |
| Detalle y firma | `contrato-cancelar-envio` (y `-motivo`, `-modal`), `contrato-visor-hoja`, `contrato-visor-progreso`, `contrato-visor-numero`, `contrato-documento-detalle`, los del historial | `contrato-modificar` (y `-motivo`, `-modal`), `contrato-firma-faltan`, `contrato-firma-visor` (y `-pagina`, `-anterior`, `-siguiente`, `-cargando`, `-error`), `contrato-descargar-pdf-error`, `contrato-detalle-calendario` |
| Cobros, Mis pagos y panel del locatario | El placeholder | Las filas de `/panel/cobros`, `/panel/cobros/[id]` y `/panel/pagos` de la tabla de abajo |

> **`@rentar/shared-types`:** `packages/shared-types/dist/` no está versionado. La web y `@rentar/ui` leen `src/`
> por `paths` del `tsconfig.json`, así que no necesitan compilarlo. La API sí usa `dist/`, y su `npm run build` lo
> compila con el `prebuild`. Un tipo nuevo se exporta a mano en `src/index.ts`: si falta, `npm run typecheck` da
> "has no exported member".

Las acciones clave de cada pantalla tienen `data-testid`, así los tests no dependen de clases CSS
ni del texto visible.

**Convención:** `<pantalla>-<elemento>[-<acción>]`, en minúsculas y con guiones. En listas, todos
los ítems comparten el testid (`buscar-tarjeta`, `panel-cobro`, `data-table-row`); en grupos de
opciones el testid lleva la clave (`mis-propiedades-tab-alquilada`,
`alta-medio-transferencia`, `user-menu-role-locatario`).

**Cambio de esta rama:** se borró `login-remember-checkbox` (se sacó "Recordarme": con Supabase la
sesión dura hasta cerrarla).

| Pantalla | `data-testid` |
|---|---|
| Header y landing | Sin sesión: `header-login-button`, `header-publish-button`, `header-drawer-login-button`, `header-drawer-publish-button`. Con sesión (29/09): `header-panel-button`, `header-user-menu` (adentro, `user-menu-item-panel`, `user-menu-item-publicar`, `user-menu-item-perfil` y `user-menu-logout`), `header-drawer-panel`, `header-drawer-publish-button`, `header-drawer-logout`; mientras se confirma la sesión, `header-session-pending`. Desde el 09/12 (SCRUM-257), la campanita: `header-notificaciones` (escritorio) y `header-notificaciones-movil` (debajo de 992 px), con el modal `header-notificaciones-*` de "Marcar todo como leído". Con sesión NO están `header-login-button`, `header-publish-button` ni `header-drawer-login-button`. Siempre: `header-menu-toggle` |
| Landing (`/`) | Buscador: `landing-buscador` (el formulario), `landing-buscador-barrio`, `landing-buscador-tipo`, `landing-buscador-precio-min`, `landing-buscador-precio-max`, `landing-buscador-dorm` (desde 768 px), `landing-buscador-submit`, `landing-buscador-mas-filtros` (abre y cierra), `landing-buscador-mas-filtros-contador`, `landing-buscador-mas-filtros-panel`, `landing-buscador-mas-filtros-cerrar` (móvil), `landing-buscador-dorm-movil-<todos\|1\|2\|3\|4>` (móvil), `landing-buscador-amb-<todos\|1\|2\|3\|4>`, `landing-buscador-tag-<clave>`, `landing-buscador-m2-min`, `landing-buscador-m2-max`, `landing-buscador-indice-<todos\|IPC\|ICL>`, `landing-buscador-limpiar`, `landing-buscador-mas-filtros-buscar`, `landing-buscador-chip-<barrio>`. Recién publicadas: `landing-recientes`, `landing-ver-todas`, `landing-tarjeta`, `landing-cargando`, `landing-sin-propiedades`, `landing-sin-propiedades-publicar`, `landing-error`, `landing-reintentar`. Resto: `landing-barrios`, `landing-barrio-<barrio>`, `landing-como-funciona`, `landing-como-funciona-paso-<1..4>`, `landing-publicar` |
| `/login` | `auth-revisando-sesion` (con sesión, mientras redirige; también en `/registro`), `login-email-input`, `login-password-input`, `login-submit-button`, `login-error-alert`, `login-register-link`, `login-forgot-link`, `login-forgot-link-mobile`, `auth-server-error`, `auth-retry-button` |
| `/registro` | `registro-login-link`, `registro-<campo>-input`, `registro-terminos-checkbox`, `registro-submit-button`, `registro-email-taken-alert`, `registro-error-alert`, `registro-success`, `registro-success-buscar`, `registro-success-publicar`, `registro-email-simulado`, `auth-server-error`, `auth-retry-button`. Borrados el 27/09 (registro en un paso, sin rol): `registro-rol-locador`, `registro-rol-locatario`, `registro-continuar-button`, `registro-back-button`, `registro-success-cta`, `registro-success-panel-link` |
| `/buscar` | `buscar-resultados`, `buscar-tarjeta`, `buscar-conteo`, `buscar-orden`, `buscar-paginacion`, `buscar-mostrando`, `buscar-sin-resultados`, `buscar-error`, `buscar-reintentar`, `buscar-abrir-filtros`, `buscar-drawer-ver`, `search-sidebar-*` / `search-drawer-*` (filtros) |
| AppShell y UserMenu | `app-shell-logo-link`, `app-shell-menu-toggle`, `app-shell-role-chip`, `app-shell-publicar` ("Publicar propiedad" del encabezado), `app-shell-publicar-drawer` (el mismo, en el menú hamburguesa), `user-menu-trigger`, `user-menu-item-<key>` (`user-menu-item-header-action`: "Publicar propiedad" en la hoja móvil), `user-menu-role-<rol>`, `user-menu-logout`, `role-context-switcher` |
| `/panel` (locatario) | `panel-locatario`, `panel-locatario-buscar`, `panel-locatario-publicar` |
| `/panel` (locador) | `panel-publicar`, `panel-registrar-pago`, `panel-pendientes`, `panel-stat-<cifra>`, `panel-cobro`, `panel-reclamo`, `panel-contrato`, `panel-error-<bloque>`, `panel-onboarding`, `panel-onboarding-publicar` |
| `/panel/propiedades` | `mis-propiedades-tab-<estado>`, `mis-propiedades-buscar`, `mis-propiedades-filtro-<barrio\|tipo\|reclamos>`, `mis-propiedades-orden`, `data-table-row` (escritorio), `data-table-card` (móvil), `mis-propiedades-ver-detalle`, `mis-propiedades-mas` (adentro, `mis-propiedades-editar`, US-03; no está en las alquiladas ni en las en revisión; en las rechazadas dice "Modificar y reenviar"), `mis-propiedades-tab-en_revision`, `mis-propiedades-tab-rechazada`, `mis-propiedades-se-publica`, `mis-propiedades-motivo-rechazo`, `mis-propiedades-eliminada` (aviso "Eliminaste <dirección>." que llega con `?eliminada=<id>`), `mis-propiedades-abrir-filtros`, `mis-propiedades-drawer-aplicar`, `mis-propiedades-limpiar`, `mis-propiedades-vacio`, `mis-propiedades-sin-resultados`, `mis-propiedades-error`, `mis-propiedades-reintentar` |
| `/panel/propiedades/[id]` (US-03, US-04, Sprint 2) | `mi-propiedad`, `mi-propiedad-cargando`, `mi-propiedad-error`, `mi-propiedad-reintentar`, `mi-propiedad-no-encontrada`. Encabezado: `mi-propiedad-ver-fotos` (abre `mi-propiedad-fotos-modal`), `mi-propiedad-editar-button` (no está si la propiedad está alquilada, US-03), `mi-propiedad-mas` (adentro, `mi-propiedad-ver-publica` y `mi-propiedad-menu-eliminar`), `mi-propiedad-precio`, `mi-propiedad-contrato`. Resumen: `mi-propiedad-ficha`, `mi-propiedad-condiciones`, `mi-propiedad-fotos`, `mi-propiedad-editar-fotos` (no está si está alquilada), `mi-propiedad-lo-que-sigue`, `mi-propiedad-ver-publica-acceso`, `mi-propiedad-zona-sensible`, `mi-propiedad-eliminar-button`. Eliminar: `mi-propiedad-eliminar-modal` (con `mi-propiedad-eliminar-solicitudes` y, si falla, `mi-propiedad-eliminar-error`), `mi-propiedad-eliminar-bloqueado-modal` y `mi-propiedad-eliminar-pendiente-firma-modal` (un solo botón, `confirm-action-ok`). Móvil: `mi-propiedad-editar-movil` (no está si está alquilada), `mi-propiedad-acciones-button`, `mi-propiedad-acciones-movil`, `mi-propiedad-acciones-eliminar`. Pausar y reanudar (PROP-01): `mi-propiedad-publicacion` (tarjeta), `mi-propiedad-pausar-button` / `mi-propiedad-reanudar-button`, `mi-propiedad-menu-pausar` / `mi-propiedad-menu-reanudar` (menú ⋯), `mi-propiedad-acciones-pausar` / `mi-propiedad-acciones-reanudar` (hoja móvil), `mi-propiedad-pausar-modal` (con `mi-propiedad-pausar-pendientes`), `mi-propiedad-reanudar-modal`, `mi-propiedad-publicacion-error`, `mi-propiedad-publicacion-exito`. Revisión (US-02, 23/12): `mi-propiedad-en-revision` (aviso; sin editar, eliminar ni publicar), `mi-propiedad-rechazada` con `mi-propiedad-motivo-rechazo` (el botón principal dice "Modificar y reenviar") |
| `/panel/propiedades/[id]/editar` (US-03, Sprint 2) | `editar-propiedad`, `editar-propiedad-cargando`, `editar-propiedad-no-encontrada`, `editar-propiedad-error-carga`, `editar-propiedad-aviso`, `editar-propiedad-indice-<ubicacion\|caracteristicas\|fotos\|condiciones>`, `editar-propiedad-errores`, `editar-propiedad-cambios`, `editar-propiedad-descartar`, `editar-propiedad-guardar`, `editar-propiedad-exito`, `editar-propiedad-sin-cambios` ("No hay cambios para guardar."), `editar-propiedad-error`, `editar-propiedad-salir-modal`, `editar-propiedad-bloqueada` y `editar-propiedad-bloqueada-volver` (alquilada: aviso sin formulario). Revisión (US-03, 23/12): `editar-propiedad-en-revision` y `editar-propiedad-en-revision-volver-detalle` (en revisión: sin formulario), `editar-propiedad-rechazada` con `editar-propiedad-motivo-rechazo`, `editar-propiedad-direccion-cambiada`, `editar-propiedad-confirmar-direccion`, `editar-propiedad-en-revision-exito` con `editar-propiedad-en-revision-volver`, `editar-propiedad-error-volver` (409 en revisión), `editar-propiedad-ir-identidad` (403 de identidad); la titularidad usa los del alta (`alta-titularidad-*`). **Se fueron (11/10):** `editar-propiedad-bloqueado-<priceMonthly\|adjustmentIndex\|adjustmentEveryMonths\|status>` (una alquilada ya no llega al formulario). Los campos conservan los `data-testid` del alta (`alta-calle`, `alta-precio`, `alta-fotos-dropzone`…), porque son los mismos componentes |
| Alta | `alta-<campo>` (ej. `alta-calle`, `alta-precio`), `alta-fotos-dropzone`, `alta-foto`, `alta-foto-principal`, `alta-foto-quitar`, `alta-medio-<transferencia\|efectivo>-check` (el `-recargo` se fue el 09/12, SCRUM-259; `alta-medio-mercadopago_debito` y `alta-medio-mercadopago_credito` se fueron el 09/12, con las opciones de MercadoPago), `alta-garantias` con `alta-garantia-<propietaria\||recibo_sueldo>` y su `-check` (SCRUM-256), `alta-indice-<ICL\|IPC>`, `wizard-next-button`, `wizard-prev-button`, `wizard-finish-button`, `alta-mobile-volver`, `alta-mobile-salir`, `alta-errores`, `alta-publicando`, `alta-error-publicar`, `alta-reintentar`, `alta-error-login`, `alta-exito` (con `alta-exito-estado` y `alta-exito-sigue`), `alta-exito-mis-propiedades` (solo si la cuenta ya es locadora), `alta-exito-panel` (sin el rol locador), `alta-exito-otra`. US-01 (22/12): `alta-revisando-identidad`, `alta-identidad-requerida` (con `alta-ir-identidad`), `alta-titularidad` (con `alta-titularidad-elegir`, `-rechazos`, `-lista`, `-documento` y `-quitar`), `alta-resumen-titularidad`. Se fue `alta-exito-ver` (la propiedad nueva queda en revisión, no se ve en la búsqueda) |
| `/propiedad/[id]` (US-41, Sprint 2) | `detalle-propiedad`, `detalle-propiedad-cargando`, `detalle-propiedad-direccion` (`data-precision` se sacó el 10/12: ya no hay aproximada), `detalle-propiedad-galeria` (adentro, `photo-gallery-main` y `photo-gallery-thumbnail`), `detalle-propiedad-precio`, `detalle-propiedad-disponible-desde`, `detalle-propiedad-caracteristicas`, `detalle-propiedad-dueno-card`, `detalle-propiedad-dueno`, `detalle-propiedad-condiciones`, `detalle-propiedad-medios-pago`, `detalle-propiedad-enviar-mensaje-button` (deshabilitado), `detalle-propiedad-similares`, `detalle-propiedad-similares-cargando`, `detalle-propiedad-similar`, `detalle-propiedad-similares-ver-todas`, `detalle-propiedad-no-encontrada`, `detalle-propiedad-error`, `detalle-propiedad-reintentar-button`, `detalle-propiedad-buscar-button`, `detalle-propiedad-volver-button`. Botón según el estado (tarjeta del dueño): `detalle-propiedad-solicitar-login-button` (sin sesión), `detalle-propiedad-solicitar-button` (puede solicitar), `detalle-propiedad-solicitud-estado` + `detalle-propiedad-solicitud-tag` + `detalle-propiedad-ver-solicitudes-link` (ya la solicitó), `detalle-propiedad-propia`, `detalle-propiedad-no-disponible` + `detalle-propiedad-ver-similares-button`. La barra fija de móvil (`detalle-propiedad-barra-movil`) repite el botón con el prefijo `detalle-propiedad-barra-` (ej. `detalle-propiedad-barra-solicitar-button`) Desde el 09/12 (SCRUM-256): `detalle-propiedad-garantias`. |
| Modal "Solicitar alquiler" (US-35, sobre `/propiedad/[id]`) | `solicitar-modal`, `solicitar-propiedad`, `solicitar-nombre`, `solicitar-dni`, `solicitar-telefono`, `solicitar-email`, `solicitar-ocupacion`, `solicitar-ingresos`, `solicitar-convivientes` (con `-menos` y `-mas`), `solicitar-mascotas-si`, `solicitar-mascotas-no`, `solicitar-mascotas-detalle`, `solicitar-garantias-exigidas` (aviso de las garantías que pide el dueño), `solicitar-garantias-opcional` (si no pide ninguna) y `solicitar-garantias-pdf` (la zona para adjuntar los PDF; desde el 09/12, SCRUM-256), `solicitar-mensaje` (contador "N / 600"), `solicitar-acepto`, `solicitar-pendientes-otras`, `solicitar-errores` (resumen al tocar "Enviar"), `solicitar-enviar-button`, `solicitar-cancelar-button`, `solicitar-error`; mientras carga `/preparar`: `solicitar-preparando`; si `/preparar` falla: `solicitar-preparar-error` + `solicitar-preparar-reintentar` (error del servidor o de red) o `solicitar-no-solicitable` (es suya, no existe o ya no recibe solicitudes); 409: `solicitar-duplicada`, `solicitar-ver-mi-solicitud-button`, `solicitar-cerrar-button`; 401 con mensaje escrito: `solicitar-sesion-vencida`, `solicitar-reingresar-button`, `solicitar-volver-button`; éxito: `solicitar-exito`, `solicitar-exito-mail` (solo si el back manda el mail; si no, `solicitar-exito-respuesta`), `solicitar-ver-solicitudes-button`, `solicitar-seguir-buscando-button` |
| Garantías en solicitudes (SCRUM-256, 09/12) | Detalle del postulante: `solicitudes-detalle-garantias` (con `-item` y `-ver` por PDF) o `solicitudes-detalle-sin-garantias`. Mis solicitudes: `mis-solicitudes-garantias` (con `-item` y `-ver`). |
| Garantías en el contrato (SCRUM-256, 09/12) | Paso 1: `contrato-garantias-exigidas`, `contrato-garantias-pdf` (con `-item` y `-ver`) o `contrato-garantias-sin-pdf`, `contrato-garantias-ofrecidas` (solo solicitudes viejas) y `contrato-garantes-no-exigidos` (un borrador con garantes que ya no se piden). La sección de garantes y `contrato-garante-agregar` aparecen solo si la publicación pide "Garante con recibo de sueldo". Revisión: `contrato-revision-garantias` (con `contrato-revision-garantias-pdf`). Detalle: `contrato-detalle-garantias`. Mi alquiler: `mi-alquiler-garantias`. |
| `/panel` (locador), tanda 2 | `panel-solicitudes-link` ("N solicitudes nuevas" dentro de `panel-pendientes`, lleva a `/panel/solicitudes`) |
| `/panel/solicitudes` (US-36 a US-38, Sprint 2) | `solicitudes`, `solicitudes-tab-<pendientes\|aceptadas\|cerradas\|todas>`, `solicitudes-filtro-propiedad`, `solicitudes-orden`, `solicitudes-grupo`, `solicitudes-fila` (la elegida lleva `aria-current="true"` en el botón del nombre, solo en escritorio), `solicitudes-fila-tiempo` ("hace 3 h", "hace 2 días" o "aceptada el 14/09"), `solicitudes-fila-resumen` (convivientes, mascotas, garantías y si declaró ingresos), `solicitudes-fila-mensaje` (extracto de 2 líneas o "Sin mensaje."). **Acciones de la fila, solo en móvil (<768 px; en escritorio están en el detalle, tanda C):** `solicitudes-aceptar-button`, `solicitudes-aceptar-bloqueado` (envuelve al "Aceptar" deshabilitado cuando la propiedad ya tiene una aceptada; el motivo va en el tooltip), `solicitudes-rechazar-button`, `solicitudes-cancelar-button` (aceptada, US-38), `solicitudes-ver-detalle` (rechazada o cancelada). En todos los anchos: `solicitudes-motivo-rechazo` (rechazada con motivo, truncado a 80), `solicitudes-aviso-aceptar`, `solicitudes-cerradas-aviso` (en "Cerradas", modo real: las canceladas no llegan). Detalle del postulante (panel del costado en escritorio; en móvil, dentro de `solicitudes-detalle-drawer`): `solicitudes-detalle`, `solicitudes-detalle-legajo` (con `solicitudes-detalle-contacto` adentro) o `solicitudes-detalle-sin-legajo`; mientras se piden los datos del postulante, `solicitudes-detalle-cargando`; si fallan, `solicitudes-detalle-error` + `solicitudes-detalle-reintentar`; aceptada en modo real, `solicitudes-detalle-aviso-aceptada`; `solicitudes-detalle-mensaje`, `solicitudes-detalle-motivo-rechazo` (rechazada: el motivo completo o "No escribiste un motivo."), `solicitudes-detalle-aceptar-button`, `solicitudes-detalle-aceptar-bloqueado`, `solicitudes-detalle-rechazar-button`, `solicitudes-detalle-cancelar-button` (solo en mock: en real se oculta, §7 brecha 1). Modales: `solicitudes-aceptar-modal` (en real, con `solicitudes-aceptar-aviso`), `solicitudes-rechazar-modal` (con `solicitudes-rechazar-motivo`, el TextArea opcional de 200), `solicitudes-cancelar-modal`, con `confirm-action-ok` y `confirm-action-cancel` adentro; error de la acción: `solicitudes-accion-error` + `solicitudes-accion-reintentar`; 409: `solicitudes-conflicto`. Estados: `solicitudes-cargando`, `solicitudes-vacio` (con `data-caso` = `sin_propiedades`, `sin_publicadas` o `con_publicadas`; adentro, `solicitudes-vacio-publicar` y/o `solicitudes-vacio-propiedades`), `solicitudes-sin-resultados`, `solicitudes-error`, `solicitudes-reintentar` |
| `/panel/reclamos` (US-15, Sprint 5) | `reclamos-page` (con `data-rol` = `locador` o `locatario`), `reclamos-registrar-button` (locatario), `reclamos-registrado` (aviso que llega con `?registrado=RCL-…`), `reclamos-tab-<todos\|abierto\|en_proceso\|resuelto\|cancelado>`, `reclamos-filtro-tipo`, `reclamos-orden`, `reclamos-grupo` (locador; adentro, `reclamos-grupo-locatario`), `reclamos-lista-locatario`, `reclamos-fila-<id>` (link al detalle, con `data-estado`), `reclamo-tipo`, `reclamos-cargando`, `reclamos-error` + `reclamos-reintentar`, `reclamos-vacio` (con `data-rol`; adentro, `reclamos-vacio-propiedades` o `reclamos-vacio-registrar`), `reclamos-sin-resultados` + `reclamos-limpiar-filtros` |
| `/panel/reclamos/nuevo` (US-14, Sprint 5) | `reclamo-nuevo-page`, `reclamo-nuevo-form`, `reclamo-nuevo-propiedad` (+ `-error`), `reclamo-nuevo-tipo-<pintura\|reparacion_inmueble\|reparacion_artefactos\|cobros\|otro>` (`role="radio"`, `aria-checked`) + `reclamo-nuevo-tipo-error`, `reclamo-nuevo-mensaje` + `reclamo-nuevo-mensaje-contador` + `reclamo-nuevo-mensaje-error`, `reclamo-nuevo-fotos-dropzone` (es el `<input type="file">`), `reclamo-nuevo-fotos`, `reclamo-nuevo-foto`, `reclamo-nuevo-foto-quitar`, `reclamo-nuevo-foto-agregar`, `reclamo-nuevo-fotos-rechazos`, `reclamo-nuevo-error` + `reclamo-nuevo-reintentar`, `reclamo-nuevo-volver`, `reclamo-nuevo-submit`. Carga: `reclamo-nuevo-cargando`, `reclamo-nuevo-cargar-error` + `reclamo-nuevo-cargar-reintentar`, `reclamo-nuevo-sin-propiedades` + `reclamo-nuevo-sin-propiedades-volver` |
| `/panel/reclamos/[id]` (US-15 a US-18, Sprint 5) | `reclamo-detalle`, `reclamo-cargando`, `reclamo-error` + `reclamo-reintentar`, `reclamo-no-encontrado` + `reclamo-no-encontrado-volver`, `reclamo-registrado` (llega con `?registrado=1`), `reclamo-conflicto` (el estado cambió en otra pestaña), `reclamo-ver-propiedad`, `reclamo-barra`, `reclamo-estado` (con `data-estado`), `reclamo-tipo`, `reclamo-resolver-button`, `reclamo-resolver-bloqueado` (envuelve al deshabilitado; motivo en el tooltip) + `reclamo-resolver-motivo`, `reclamo-cancelar-button`, `reclamo-resolver-modal` y `reclamo-cancelar-modal` (con `confirm-action-ok` y `confirm-action-cancel`), `reclamo-accion-error`, `reclamo-mensaje-original`, `reclamo-mensaje-texto`, `reclamo-fotos`, `reclamo-foto`, `reclamo-datos` (con `reclamo-datos-estado`), `reclamo-chat-caja`. Chat (`ConversacionChat`, prefijo `reclamo`): `reclamo-chat`, `reclamo-mensaje` (con `data-propio` y `data-eliminado`), `reclamo-mensaje-hora`, `reclamo-mensaje-menu`, `reclamo-mensaje-eliminado`, `reclamo-evento`, `reclamo-texto`, `reclamo-enviar` (dice "Responder" o "Enviar"), `reclamo-aviso` (en lugar de la caja), `reclamo-envio-error` + `reclamo-envio-reintentar` + `reclamo-envio-descartar`, `reclamo-eliminar-modal`, `reclamo-eliminar-error` |
| `/panel/mensajes` y `/panel/mensajes/[id]` (US-24, Sprint 5) | `mensajes-page`, `mensajes-nueva-button`, `mensajes-buscar`, `mensajes-bandeja`, `mensajes-conversacion-<id>` (link; adentro, `mensajes-conversacion-propiedad`, vacía en real), `mensajes-sin-resultados`, `mensajes-cargando`, `mensajes-error` + `mensajes-reintentar`, `mensajes-vacio` + `mensajes-vacio-nueva`, `mensajes-ninguna-abierta`, `mensajes-panel`, `mensajes-panel-nueva` (conversación nueva desde `?con=`), `mensajes-cabecera`, `mensajes-volver` (móvil), `mensajes-ver-propiedad`, `mensajes-no-encontrada`, `mensajes-bloqueo` (locador sin contrato vigente). Chat (`ConversacionChat`, prefijo `mensajes`): `mensajes-chat`, `mensajes-mensaje`, `mensajes-mensaje-hora`, `mensajes-mensaje-menu`, `mensajes-mensaje-eliminado`, `mensajes-texto`, `mensajes-enviar`, `mensajes-envio-error` + `mensajes-envio-reintentar` + `mensajes-envio-descartar`, `mensajes-eliminar-modal`. Modal: `mensajes-nueva-modal`, `mensajes-nueva-cargando`, `mensajes-nueva-error-carga` + `mensajes-nueva-reintentar`, `mensajes-nueva-sin-destinatarios`, `mensajes-nueva-destinatario` (`role="radio"`), `mensajes-nueva-texto`, `mensajes-nueva-error`, `mensajes-nueva-volver`, `mensajes-nueva-enviar` |
| `/panel/notificaciones` (US-22 y US-23, Sprint 6) | `notificaciones-page`, `notificaciones-marcar-todas` (+ `notificaciones-marcar-todas-confirmar`, con más de 20 sin leer, y `notificaciones-marcar-error`), `notificaciones-filtro` con `notificaciones-tab-todas` y `notificaciones-tab-no_leidas` y, abajo, `notificaciones-categoria-tab-<todos\|cobros\|reclamos\|contratos\|mensajes\|solicitudes>` (02/12), `notificaciones-grupo-<hoy\|ayer\|semana\|anteriores>`, `notificaciones-item` (`data-id`, `data-tipo`, `data-leida`; adentro, `notificaciones-item-sin-leer`), `notificaciones-ver-mas` (+ `notificaciones-ver-mas-error`), `notificaciones-cargando`, `notificaciones-error` + `notificaciones-reintentar`, `notificaciones-vacio` (`data-filtro` y `data-categoria`) + `notificaciones-vacio-ver-todas`. Campanita (`AppShell`): `app-shell-notificaciones` (en móvil, un link a la página), `notification-bell-item` (`data-read`), `notification-bell-ver-todas`, `notification-bell-marcar-todas` y `app-shell-notificaciones-marcar-todas-confirmar` (con más de 20 sin leer) |
| `/panel/reportes` (US-28, Sprint 6) | `reportes`, `reportes-exportar-csv`, `reportes-exportar-pdf` (deshabilitados sin datos o mientras carga), `reportes-exportar-error`, `reportes-filtros`, `reportes-filtro-propiedad`, `reportes-rango-tab-<ultimos_12\|ultimos_6\|anio_actual\|personalizado>`, `reportes-filtro-meses` ("Desde / hasta"), `reportes-rango-error`, `reportes-cargando`, `reportes-error` + `reportes-reintentar`, `reportes-vacio` (+ `reportes-vacio-reiniciar`, con otros filtros), `reportes-contenido`, `reportes-stat-<cobrado\|no-cobrado\|promedio\|cobrabilidad>`, `reportes-histograma` con un `reportes-histograma-mes` por mes (`data-mes` = `AAAA-MM`), `reportes-total`, `reportes-tabla` (adentro, `reportes-mes-estado`), `reportes-por-propiedad` con un `reportes-propiedad` por propiedad, `reportes-periodos-omitidos` (aviso de períodos omitidos) y `reportes-aclaracion-meses-futuros` (pie del histograma, solo con meses futuros) |
| `/panel/admin/reportes` (US-29, 08/12) | `admin-uso`, `admin-uso-exportar-csv`, `admin-uso-exportar-pdf`, `admin-uso-exportar-error`, `admin-uso-cargando`, `admin-uso-error` + `admin-uso-reintentar`, `admin-uso-contenido`, `admin-uso-cobertura` (fuentes con datos parciales), `admin-uso-total-<usuarios\|propiedades\|contratos\|pagos>`, `admin-uso-stat-<altas\|publicaciones\|contratos>`, `admin-uso-actividad` con un `admin-uso-actividad-mes` por mes (`data-mes` = `AAAA-MM`), `admin-uso-mes-incompleto`, `admin-uso-beneficio-<b01\|b02>`, `admin-uso-embudo`. Panel sin rol reconocido: `panel-sin-rol` + `panel-sin-rol-cerrar-sesion` |
| `/recuperar` (US-40, placeholder) | `recuperar-en-construccion`, `recuperar-volver-login` (08/12, USR-23: ya no dice que se mandó un link) |
| `/propiedad/[id]` (US-24, Sprint 5) | `detalle-propiedad-enviar-mensaje-button` ("Escribirle al locador": link a Mensajes, o el botón deshabilitado), `detalle-propiedad-enviar-mensaje-bloqueado` (con el motivo) |
| Mi alquiler y `/panel` (Sprint 5) | `mi-alquiler-registrar-reclamo` (contrato vigente; lleva `?propiedad=<id>`), `panel-reclamo-link` (al detalle del reclamo) |
| `/panel/mis-solicitudes` (US-36, Sprint 2) | `mis-solicitudes`, `mis-solicitudes-tab-<todas\|pendientes\|aceptadas\|cerradas>`, `mis-solicitudes-fila`, `mis-solicitudes-estado-texto`, `mis-solicitudes-motivo-rechazo` (rechazada con motivo; adentro, `mis-solicitudes-motivo-rechazo-texto` y, si pasa de 80, `mis-solicitudes-motivo-rechazo-toggle` con `aria-expanded`), `mis-solicitudes-cancelar-button` (pendiente), `mis-solicitudes-ver-button` (pendiente o aceptada), `mis-solicitudes-ver-similares-button` (rechazada o cancelada), `mis-solicitudes-cancelar-modal` (con `confirm-action-ok` y `confirm-action-cancel`), `mis-solicitudes-accion-error` + `mis-solicitudes-accion-reintentar`, `mis-solicitudes-conflicto`, `mis-solicitudes-cargando`, `mis-solicitudes-vacio`, `mis-solicitudes-vacio-buscar`, `mis-solicitudes-sin-resultados`, `mis-solicitudes-error`, `mis-solicitudes-reintentar`, `mis-solicitudes-cerradas-aviso` (en "Cerradas", modo real). Borrado: `placeholder-screen` en esta ruta |
| `/panel/perfil` (US-20, US-21, Sprint 3; correo y sin legajo desde el 09/11) | `perfil`, `perfil-cargando`, `perfil-error`, `perfil-reintentar`. Cada bloque: `perfil-datos`, `perfil-acceso`, `perfil-roles`, y en móvil su `-toggle` (pliega y despliega, con `aria-expanded`). Datos personales: `perfil-nombre`, `perfil-apellido`, `perfil-dni`, `perfil-email`, `perfil-telefono`, `perfil-fecha-nacimiento`, `perfil-sin-cargar-<dni\|telefono\|fecha-nacimiento>` con `perfil-completar-<campo>`, `perfil-bloqueo-contrato`, `perfil-datos-editar`, `perfil-datos-form`, `perfil-<nombre\|apellido\|dni\|email\|telefono\|fecha-nacimiento>-input`, `perfil-datos-guardar`, `perfil-datos-cancelar`, `perfil-datos-error`, `perfil-datos-exito`. Contraseña: `perfil-password-editar`, `perfil-password-form`, `perfil-password-actual`, `perfil-password-nueva`, `perfil-password-repetir`, `perfil-password-fuerza`, `perfil-password-guardar`, `perfil-password-cancelar`, `perfil-password-error`, `perfil-password-exito`. Roles: `perfil-rol-<locatario\|locador>`, `perfil-ser-locador`, `perfil-ser-locador-link`. Aviso de salida: `aviso-salida` (modal, con `confirm-action-ok` = "Salir sin guardar" y `confirm-action-cancel` = "Seguir editando"). Se sacaron el 09/11 los `perfil-email-*` del flujo con enlace (`-cambio`, `-cambiar`, `-form`, `-enviar`, `-cancelar`, `-pendiente`, `-simular-confirmacion`, `-exito`, `-error`, `-enlace`) y todos los `perfil-legajo-*`. Borrado: `placeholder-screen` en esta ruta |
| `/panel/propiedades/[id]`, pestañas y Contratos (US-43, Sprint 4) | Pestañas: `mi-propiedad-pestanias`, `mi-propiedad-tab-resumen`, `mi-propiedad-tab-contratos`. Pestaña: `propiedad-contratos`, `propiedad-contratos-cargando`, `propiedad-contratos-error`, `propiedad-contratos-reintentar`, `propiedad-contratos-aviso`, `propiedad-contratos-error-accion`. Actual: `propiedad-contrato-actual` (con `data-estado`), `propiedad-contrato-firmas`, `propiedad-contrato-sin-firmas`, `propiedad-contrato-firmado`, `propiedad-contrato-ver`, `propiedad-contrato-pdf`, `propiedad-contrato-continuar`, `propiedad-contrato-eliminar`, `propiedad-contrato-eliminar-modal`. Sin contrato: `propiedad-sin-contrato`, `propiedad-contrato-iniciar`, `propiedad-ver-solicitudes`. Anteriores: `propiedad-contratos-anteriores`, `propiedad-contratos-anteriores-toggle`, `propiedad-contrato-anterior-ver` |
| `/panel/contratos/nuevo` y `/[id]/editar` (US-05, Sprint 3) | Selector (sin `?solicitud=`): `contrato-selector`, `contrato-selector-cargando`, `contrato-selector-error`, `contrato-selector-reintentar`, `contrato-selector-solicitud`, `contrato-selector-iniciar`, `contrato-selector-vacio`, `contrato-selector-solicitudes`, `contrato-selector-volver`. Alta: `contrato-cargando`, `contrato-no-disponible` (409/404, con `contrato-ir-propiedades`, `contrato-ir-propiedad` y `contrato-reintentar`), `contrato-no-editable`, `contrato-alta`, `contrato-wizard` (con `wizard-prev-button`, `wizard-next-button`, `wizard-finish-button`), `contrato-guardar-borrador`, `contrato-eliminar-borrador`, `contrato-borrador-guardado`, `contrato-error`, `contrato-error-paso`. Paso 1: `contrato-paso-partes`, `contrato-contexto`, `contrato-ver-solicitud`, `contrato-parte-locador`, `contrato-parte-locatario`, `contrato-garantias-ofrecidas`, `contrato-garante` (uno por garante, con `contrato-garante-nombre`, `-dni`, `-email` y `-quitar`), `contrato-garante-agregar`, `contrato-garantes-maximo`. Paso 2: `contrato-paso-condiciones`, `contrato-inicio`, `contrato-duracion`, `contrato-fin`, `contrato-monto`, `contrato-deposito`, `contrato-plazo-vencimiento`, `contrato-indice-<sin_ajuste\|ICL\|IPC>` (`-CAC` solo en un borrador que ya lo tenía: SCRUM-245, 09/12), `contrato-periodicidad`, `contrato-ajustes`, `contrato-cobro` (con `contrato-medio-<transferencia\|efectivo>-check`, `contrato-interes` y `contrato-dias-gracia`, BUG-17). Paso 3: `contrato-paso-clausulas`, `contrato-clausulas-contador`, `contrato-ver-completo` (abre `contrato-ver-completo-modal` con `contrato-documento` y `contrato-ver-completo-cerrar`), `contrato-clausula` (con `data-tipo="fija\|editable\|propia"`; adentro, `contrato-clausula-bloqueada`, `-editar`, `-eliminar`, `-titulo`, `-texto`, `-restaurar` y `-error`), `contrato-clausula-agregar`. Paso 4: `contrato-paso-revision`, `contrato-revision-<partes\|garantes\|condiciones\|clausulas>` (cada uno con su `-editar`), `contrato-al-enviar`, `contrato-revision-acepto`, `contrato-revision-acepto-error`, `contrato-enviar-modal` y `contrato-eliminar-modal` (con `confirm-action-ok` / `confirm-action-cancel`). Resultado: `contrato-enviado`, `contrato-enviado-codigo`, `contrato-enviado-firmantes`, `contrato-enviado-ir-contratos` | Desde la Tanda 2: `contrato-paso-carga`, `contrato-pdf-dropzone`, `contrato-pdf-cargado`, `contrato-pdf-nombre`, `contrato-pdf-tamano`, `contrato-pdf-abrir`, `contrato-pdf-error`, `contrato-pdf-miniatura`, `contrato-pdf-miniatura-paginas`, `contrato-revision-pdf`, `contrato-revision-miniatura`, `contrato-fecha-vencida`. Se fueron el 11/11 (el envío ya existe en real): `contrato-envio-no-disponible` y `contrato-enviar-deshabilitado`. Desde el 11/11: `contrato-pdf-pendiente` (paso 3) y `contrato-revision-pdf-pendiente` (paso 4), el aviso de un PDF adjuntado que todavía no se subió.
| `/panel/solicitudes`, solicitud aceptada (US-05, Sprint 3) | `solicitudes-detalle-iniciar-contrato-button` / `solicitudes-iniciar-contrato-button` (fila, móvil), `…-continuar-contrato-button` (hay un borrador), `…-contrato-estado` (ya originó un contrato; adentro, `…-ver-contrato` lleva al detalle, US-07) y `…-contrato-bloqueado` (la propiedad tiene otro). `?pestania=aceptadas` abre esa pestaña |
| `/panel/contratos/[id]` (US-07; firma con DocuSign desde el 11/11) | Carga y errores: `contrato-detalle-cargando`, `contrato-no-encontrado` (con `contrato-ir-propiedades`), `contrato-detalle-error-carga` (con `contrato-reintentar`). Detalle: `contrato-detalle` (con `data-estado`), `contrato-detalle-error`, `contrato-estado` (franja), `contrato-faltan-firmas`, `contrato-firmado-todas`, `contrato-sin-registro`, `contrato-firmantes`, `contrato-firmante` (uno por firmante, con `data-rol` = `locador`/`locatario`/`garante`, `data-garante` = 1, 2… en los garantes y `data-estado`; adentro `contrato-firmante-detalle` y `contrato-firmante-estado`), `contrato-datos`, `contrato-detalle-garantes`. Firma (`FirmaContrato`): `contrato-firma`, `contrato-firma-visor` (+ `-pagina`, `-anterior`, `-siguiente`, `-cargando`, `-error`), `contrato-firma-aviso-prueba`, `contrato-firma-faltan`, `contrato-firma-acepto`, `contrato-firma-requisitos`, `contrato-firma-firmar`, `contrato-firma-modal` (+ `contrato-firma-error`), `contrato-firma-rechazar` (locador y locatario), `contrato-rechazo-modal` con `contrato-rechazo-motivo`, `contrato-rechazo-motivo-error` y `contrato-rechazo-error`. Regreso de DocuSign: `contrato-regreso-esperando`, `contrato-regreso-confirmado`, `contrato-regreso-demorado`, `contrato-regreso-rechazo-esperando`, `contrato-regreso-rechazo-demorado`, `contrato-regreso-sin-firma` y `contrato-regreso-actualizar`. Documento: `contrato-documento-detalle`, `contrato-documento-aviso-prueba` (vigente: documento firmado), `contrato-visor`. Los modales, con `confirm-action-ok` / `confirm-action-cancel`. Alta: `contrato-enviado-ver` (resultado) y `contrato-ver-detalle`. PDF: `contrato-descargar-pdf` (+ `-error`), `contrato-pdf-abrir` (+ `-error`), `propiedad-contrato-pdf` | Se fueron el 11/11: `contrato-reenviar`, `contrato-reenviar-motivo`, `contrato-reenviar-aviso` (no hay reenvío), `contrato-firmante-motivo` y `contrato-rechazo-explicacion` (rechazar vuelve a borrador), `contrato-detalle-aviso` (lo reemplazan los `contrato-regreso-*`) y `contrato-firma-aviso` (ahora `contrato-firma-aviso-prueba`). Siguen: `contrato-detalle-calendario`, `contrato-calendario-fila` (con `data-tipo`), `contrato-detalle-solicitud`, `contrato-modificar`, `contrato-modificar-motivo`, `contrato-modificar-modal`, `contrato-visor-pagina`, `contrato-visor-anterior`, `contrato-visor-siguiente`, `contrato-visor-cargando`, `contrato-visor-error`. |
| `/panel/contratos/[id]`: finalizar (10/12, back 68b847a) | `contrato-finalizar` (solo el locador, con `acciones.finalizar`), `contrato-finalizar-modal` (con `confirm-action-ok` / `confirm-action-cancel`; adentro, `contrato-finalizar-consecuencias`), `contrato-finalizado-ok` (el aviso del 200) y `contrato-ya-finalizado` (el aviso del 409 `CONTRATO_FINALIZADO`). Los errores, en `contrato-detalle-error`. |
| Visor del PDF del contrato (`VisorPdf`: detalle, firma y Mi alquiler; solo modo mock, 12/11) | `visor-pdf-aviso-demo`: aviso "Modo demo: este es un PDF de ejemplo…" cuando se ve el PDF de ejemplo del elenco (el subido solo vive en la pestaña donde se subió). No aparece con un PDF recién subido en la misma pestaña ni en modo real |
| `/panel/cobros` (US-08 y US-09, Sprint 4) | `cobros`, `cobros-cargando`, `cobros-error` (con `cobros-reintentar`), `cobros-vacio` (con `cobros-ir-contratos`, que dice "Ir a Propiedades"), `cobros-vacio-proximo` (hay períodos pero todos empiezan después de hoy: dice la fecha del primero; mismo `cobros-ir-contratos`), `cobros-sin-resultados` (con `cobros-limpiar-vacio`), `cobros-aviso`, `cobros-registrar`, `cobros-indicadores`, `cobros-indicador-cobrado`, `cobros-indicador-vencido`, `cobros-tab-<estado>`, `cobros-filtro-propiedad`, `cobros-filtro-mes`, `cobros-limpiar`, `cobros-tabla`, `cobros-fila-estado`, `cobros-fila-atraso`, `cobros-ver-detalle`. Modal: `cobro-modal`, `cobro-modal-resumen`, `-propiedad`, `-periodo`, `-fecha`, `-medio`, `-nota`, `-adjunto`, `-adjunto-nombre`, `-adjunto-quitar`, `-monto`, `-mora`, `-total`, `-submit`, `-cancelar`, `-error`, `-error-carga`, `-error-monto`, `-sin-periodos` | Los modales de confirmación, con `confirm-action-ok` / `confirm-action-cancel` |
| `/panel/cobros/[id]` y `/comprobante` (US-09 y US-10, Sprint 4) | Detalle: `cobro-detalle` (con `data-estado`), `cobro-detalle-cargando`, `cobro-detalle-error` (con `cobro-detalle-reintentar`), `cobro-no-encontrado`, `cobro-detalle-aviso`, `cobro-detalle-datos`, `-estado`, `-contrato`, `-cargos`, `-alquiler`, `-mora`, `-total`, `-cobros`, `-cobro`, `-cobros-no-disponible`, `-historial`, `-historial-no-disponible`, `-registrar`, `-ver-comprobante`, `-comprobante`, `-adjunto`. Comprobante: `comprobante`, `comprobante-cargando`, `comprobante-error` (con `comprobante-reintentar`), `comprobante-no-encontrado`, `comprobante-hoja`, `-numero`, `-locatario`, `-locador`, `-domicilio`, `-periodo`, `-mora`, `-total`, `-letras`, `-medio`, `-fecha-pago`, `-leyenda`, `-imprimir`, `-descargar`, `-descargar-error` | — |
| `/panel/pagos` y `/panel` del locatario (US-09 y US-12, Sprint 4) | Mis pagos: `mis-pagos`, `mis-pagos-cargando`, `mis-pagos-error` (con `mis-pagos-reintentar`), `mis-pagos-vacio`, `mis-pagos-sin-resultados` (con `mis-pagos-limpiar-vacio`), `mis-pagos-pendiente` (con `data-estado` y `mis-pagos-pendiente-detalle`), `mis-pagos-indicadores`, `mis-pagos-tab-<estado>`, `mis-pagos-filtro-anio`, `mis-pagos-filtro-medio`, `mis-pagos-limpiar`, `mis-pagos-tabla`, `mis-pagos-indice`, `mis-pagos-recargo`, `mis-pagos-fecha`, `mis-pagos-comprobante`. Tarjeta: `proximo-alquiler` (con `data-variante`), `-chip`, `-monto`, `-periodo`, `-aviso`, `-aclaracion`, `-desglose`, `-recargo`, `-detalle`, `-comprobante`, `-total-mes`, `-cargando`, `-error`, `-reintentar`, `-sin-contrato`. Panel: `panel-ultimos-pagos`, `panel-ultimo-pago`, `panel-ver-historial`, `panel-ultimos-pagos-error`, `panel-ultimos-pagos-reintentar` | Mi alquiler: `mi-alquiler-monto`, `mi-alquiler-monto-error`, `mi-alquiler-monto-reintentar`, `mi-alquiler-ajuste`, `mi-alquiler-sin-ajuste` |
| `/panel/alquiler` (US-07 y US-27, Sprint 3) | `mi-alquiler-cargando`, `mi-alquiler-vacio` ("Todavía no tenés un contrato activo", con `mi-alquiler-buscar`), `mi-alquiler-no-encontrado` y `mi-alquiler-error` (con `mi-alquiler-ir` y `mi-alquiler-reintentar`). Ficha: `mi-alquiler-propiedad` (con `mi-alquiler-direccion`, `mi-alquiler-estado`, `mi-alquiler-codigo`), `mi-alquiler-lo-que-viene` (con `mi-alquiler-proximo-pago`, `mi-alquiler-proximo-ajuste` —no está sin ajuste— y `mi-alquiler-fin`), `mi-alquiler-condiciones`, `mi-alquiler-locador` (con `mi-alquiler-locador-email` y `-telefono`), y los mismos testids del detalle (`contrato-detalle`, `contrato-firmantes`, `contrato-firma`, `contrato-firma-rechazar`, `contrato-descargar-pdf`…). Después de un rechazo (propio o `decline`): `mi-alquiler-no-disponible` (con `mi-alquiler-ir`). Solo en modo real (27/10): `mi-alquiler-documento-pdf`, `contrato-pdf-no-disponible` (junto al botón deshabilitado) y `contrato-firmas-sin-registro` (firmas en `desconocido`). Se fue el 11/11: `mi-alquiler-firma-no-disponible` (la firma ya existe en real). |
| `/simulador-firma` (US-07, solo modo mock, Sprint 5) | `simulador-firma`, `simulador-firma-invalido`, `simulador-firma-demora` (casilla de 60 s), `simulador-firma-firmar`, `simulador-firma-declinar`, `simulador-firma-cancelar`, `simulador-firma-vencer`, `simulador-firma-error` | Se fueron el 12/11 (Tanda B): `simulador-firma-garantes` y `simulador-firma-garantes-aviso` ("Firmar como garantes") |
| Enlace del garante en `/panel/contratos/[id]` (US-07, Tanda B) | `contrato-garante-enlace-generar` (en la fila `contrato-firmante` del garante), `contrato-garante-enlace-ayuda`, `contrato-garante-enlace-error`, `contrato-garante-enlace-confirmar` (modal de "Generar otro enlace", con `confirm-action-ok`), `contrato-garante-enlace-modal` con `contrato-garante-enlace-url`, `contrato-garante-enlace-copiar`, `contrato-garante-enlace-vence` y `contrato-garante-enlace-listo` | — |
| `/firma-garante/[token]` (US-07, Tanda B) | `firma-garante-cargando`, `firma-garante-datos` (con `firma-garante-vence`, `firma-garante-aviso-prueba`, `firma-garante-acepto`, `firma-garante-ayuda` y `firma-garante-firmar`), `firma-garante-modal` (+ `firma-garante-error`, `confirm-action-ok`), `firma-garante-aviso` (regreso sin firmar), `firma-garante-listo` (`signing_complete`), `firma-garante-declinado` (`decline`), `firma-garante-invalido` (cualquier 404), `firma-garante-limite` (429), `firma-garante-error-carga` (+ `firma-garante-reintentar`) | — |
| `/panel/alquileres` (US-27, Sprint 3) | `mis-alquileres`, `mis-alquileres-cargando`, `mis-alquileres-error` (+ `mis-alquileres-reintentar`), `mis-alquileres-tabla` (filas clickeables; adentro `mis-alquileres-direccion` y `mis-alquileres-estado`), en móvil `mis-alquileres-ficha-movil` (la dirección) y `mis-alquileres-ver-movil` (no en los finalizados). Mis propiedades: `mis-propiedades-ver-contrato` |
| `/panel/perfil`, bloque Identidad (US-45, 22/12) | `perfil-identidad` (y `perfil-identidad-toggle` en móvil), `perfil-identidad-estado`, `perfil-identidad-sin-acreditar`, `perfil-identidad-en-revision`, `perfil-identidad-acreditada`, `perfil-identidad-rechazo` (con `perfil-identidad-motivo`), `perfil-identidad-perfil-incompleto`, `perfil-identidad-<frente\|dorso>` (con `-elegir`, `-quitar`, `-preview` y `-error`), `perfil-identidad-enviar`, `perfil-identidad-error`, `perfil-identidad-exito`. Datos personales: `perfil-bloqueo-revision`, `perfil-aviso-identidad-acreditada`. Datos personales: `perfil-datos-confirmar-identidad` (confirmación con la identidad acreditada). Estado cambiado desde otra pestaña: `perfil-identidad-estado-cambiado`. Registro: `registro-identidad` (paso del DNI, con `registro-identidad-<frente\|dorso>`, `registro-identidad-enviar`, `registro-identidad-error` y `registro-identidad-omitir`), `registro-success-identidad-aviso`, `registro-success-identidad`, `registro-success-identidad-enviada`. Solicitar alquiler: `solicitar-identidad-requerida`, `solicitar-ir-identidad-button` |
| `/panel/admin/verificaciones` y `/[id]` (US-46 y US-47, 22/12) | Lista: `verificaciones`, `verificaciones-pendientes-<total\|identidad\|propiedad>`, `verificaciones-filtro-estado` (con `verificaciones-estado-<pendiente\|aprobada\|rechazada>`), `verificaciones-filtro-tipo`, `verificaciones-tabla` (filas `data-table-row`, con `verificaciones-fila-tipo`, `verificaciones-fila-reenviada` y, en las resueltas, `verificaciones-fila-revisor`, `verificaciones-fila-automatica` y `verificaciones-fila-motivo`), `verificaciones-paginacion`, `verificaciones-vacio`, `verificaciones-error` (+ `verificaciones-reintentar`), `verificaciones-aviso-no-existe`. Detalle: `verificacion-cargando`, `verificacion-error` (+ `verificacion-reintentar`, `verificacion-volver`), `verificacion-detalle` (con `data-estado`), `verificacion-aviso`, `verificacion-estado`, `verificacion-envios`, `verificacion-revisor`, `verificacion-fecha-resolucion`, `verificacion-motivo`, `verificacion-rechazo-anterior`, `verificacion-<nombre\|apellido\|dni\|fecha-nacimiento>`, `verificacion-propiedad`, `verificacion-renovar-enlaces`, `verificacion-enlaces-vencen`, `verificacion-sin-documentos`, `verificacion-documento-<dni_frente\|dni_dorso\|titularidad>`, `verificacion-aprobar`, `verificacion-rechazar`, US-48: `verificacion-identidad-locador`, `verificacion-locador-sin-identidad` (con `verificacion-ir-identidad-locador`), `verificacion-al-aprobar`, `verificacion-aprobar-modal` y `verificacion-rechazar-modal` (con `confirm-action-ok` / `confirm-action-cancel`; adentro, `verificacion-motivo-input`, `verificacion-motivo-error` y `verificacion-decision-error`) |
| Herramientas de desarrollo | `dev-tools-toggle`, `dev-tools-reset-mock-data` |

Para ver todos: `grep -rn "data-testid" apps/web/src packages/ui/src`.

### Landing nueva: testids viejos → nuevos (01/10/2026)

La landing se rehízo (rama `feature/nuevo-landing`) y sus testids pasaron a un set nuevo en español
con el prefijo `landing-` (decisión del PO). `<barrio>` es el slug del catálogo (`nueva-cordoba`,
`guemes`, `centro`, `general-paz`, `cofico`, `alta-cordoba`).

| Antes | Ahora |
|---|---|
| `hero-search-cta` | `landing-buscador-submit` |
| `hero-how-it-works-cta` | Se sacó: "Cómo funciona" está en el Header y el Footer (`/#como-funciona`). La sección es `landing-como-funciona`. |
| `search-neighborhood-select` | `landing-buscador-barrio` (select nativo). Los atajos de barrio: `landing-buscador-chip-<barrio>`. |
| `search-type-select` | `landing-buscador-tipo` |
| `search-price-min-input`, `search-price-max-input`, `search-price-slider` | `landing-buscador-precio-min`, `landing-buscador-precio-max` (selects con montos fijos; ya no hay slider) |
| `search-bedrooms-select` | `landing-buscador-dorm` (desde 768 px); en móvil, `landing-buscador-dorm-movil-<valor>` dentro de "Más filtros" |
| `search-characteristics-chips` | `landing-buscador-tag-<clave>` (casillas dentro de "Más filtros") |
| `search-result-count` | Se sacó: la landing ya no filtra ni cuenta, lleva a `/buscar` (`buscar-conteo`). |
| `landing-more-properties-button` | `landing-ver-todas` |
| `property-card-detail-button` | `landing-tarjeta` (la tarjeta de `/buscar`: la tarjeta entera es el link) |
| `landing-error`, `landing-reintentar` | Sin cambios |

Nuevos, sin equivalente anterior: `landing-buscador`, `landing-buscador-mas-filtros*`,
`landing-buscador-amb-<valor>`, `landing-buscador-m2-min` / `-max`, `landing-buscador-indice-<valor>`,
`landing-buscador-limpiar`, `landing-recientes`, `landing-cargando`, `landing-sin-propiedades*`,
`landing-barrios`, `landing-barrio-<barrio>`, `landing-como-funciona-paso-<n>` y `landing-publicar`.

## 13. Tipos compartidos

- Los modelos del back (`Inmueble`, `MisAlquileresItem`, `CreateInmuebleCompletoPayload`,
  `Usuario`, `Rol`, `Contrato`, `Reclamo`, `EstadoReclamo`…) están arriba de
  `packages/shared-types/src/index.ts`. `Publicacion` ya no existe.
- Los tipos de vista del front están en archivos propios (`propiedad.ts`, `filters.ts`, `panel.ts`,
  `solicitud.ts`, `status.ts`, `usuario-sesion.ts`, `neighborhood.ts`) y se exportan al final de `index.ts`.
- Qué adaptador conecta cada modelo con cada tipo de vista: `packages/shared-types/README.md`.
- DTOs que el back todavía no exporta (`UsuarioMeResponse`, `InmueblesDisponiblesResponse`,
  `InmuebleDetalleResponse`, `RegistrarUsuarioRequest`) y los de solicitudes (`CrearSolicitudRequest`,
  `SolicitudResponse`, `SolicitudPreparacionResponse`, copias de `apps/api/src/dtos/solicitud.dto.ts`): copiados en `apps/web/src/services/shared/backend-dtos.ts`, con
  `TODO(backend)` para moverlos a `shared-types`.

## 14. Qué queda para el sprint 2

- Subida de fotos al bucket y alta completa desde la pantalla (sección 8).
- ~~Detalle de la propiedad del locador con editar (US-03) y eliminar (US-04)~~: hecho en el
  front (tanda 3). En real: el `DELETE` lógico está conectado desde el 09/10 y el `PUT` parcial desde
  el 11/10 (§7); falta `GET /mis-alquileres/:id` (hoy, puente). Publicar/pausar ya tiene endpoint (`a4a973e`, con la migración
  aplicada, verificado el 08/12); falta conectarlo en el front (la función sin usar `cambiarEstadoPublicacion` se
  borró el 08/12, TRANS-11).
- ~~Detalle público (`/propiedad/[id]`) y solicitudes (US-35 a US-38)~~: hecho en el front (tandas 1
  y 2, modo mock; el back no tiene el módulo de solicitudes).
- Recuperar contraseña (US-40) y perfil (US-20, US-21).
- Panel del locatario (hoy un placeholder).
- Cobros, reclamos, contratos y notificaciones de verdad.
- **Accesibilidad, para `feature/vistas`** (las marcó Lighthouse el 02/10/2026; no son de la
  landing):
  - `/login`: el ícono de mostrar contraseña del `Input.Password` de antd es un objetivo táctil
    chico (`target-size`).
  - `/buscar`: el texto de la paginación (`paginationText` en `Buscar.module.css`) no llega al
    contraste mínimo, y los links de la paginación de antd no son rastreables (`crawlable-anchors`,
    SEO).
