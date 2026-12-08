# `services/` — la frontera con el backend

Todo lo que una pantalla le pide al backend pasa por acá. **Ninguna página ni componente importa
mocks ni llama a `fetch` directo**: llaman a una función de un service y reciben un tipo de vista de
`@rentar/shared-types`.

## Los services

| Archivo | Funciones | US |
|---|---|---|
| `auth.service.ts` | `login`, `logout` (Supabase Auth, no pasan por la API), `registrarUsuario` | US-39, US-19 |
| `usuarios.service.ts` | `getUsuarioActual` (`GET /usuarios/me`: nombre y roles del usuario del token) | US-39 |
| `propiedades.service.ts` | `listarPropiedadesPublicadas`, `listarPropiedadesRecientes` (landing), `buscarPropiedades`, `contarPropiedades`, `listarUbicaciones` | US-34 |
| | `getPropiedad`, `listarSimilares` (`GET /inmuebles/disponibles/:id`, existe) | US-41 |
| | `listarMisPropiedades` | US-02 |
| | `registrarPropiedad`, `subirFotoPropiedad` (Supabase Storage, bucket `fotos-propiedades`) | US-01 |
| | `getMiPropiedad` (`GET /mis-alquileres/:id`, propuesto; hoy, puente con `GET /mis-alquileres` + buscar el id), `actualizarPropiedad(id, guardada, editada)` (`PUT /inmuebles/:id`, conectado: manda solo lo que cambió respecto de la precarga y solo datos del inmueble; errores en `propiedad.adapter.ts#errorDeActualizarPropiedad`) y `eliminarPropiedad` (`DELETE /inmuebles/:id`, conectado: baja lógica; errores en `propiedad.adapter.ts#errorDeEliminarPropiedad`). En mock, actualizar y eliminar escriben en el mockStore con las mismas reglas que el back (actualizar no toca el contrato ni una alquilada; eliminar es lógico y rechaza las mismas solicitudes que el back). `cambiarEstadoPublicacion` (`PATCH /inmuebles/:id/publicacion`, conectado el 08/12, PROP-01) y `contarPendientesDePropiedad`: pausar y reanudar desde el detalle. `prepararBajaDePropiedad`: para el modal de eliminar, cuántas solicitudes se rechazan y si hay un contrato pendiente de firma (`GET /solicitudes/recibidas?inmueble=` + `GET /inmuebles/:id/contratos`) | US-03, US-04 |
| `solicitudes.service.ts` | `prepararSolicitud` (precarga del modal, `GET /solicitudes/preparar`), `enviarSolicitud` (con contacto, legajo y aceptación; valida con `errorDeSolicitudNueva`), `getMiSolicitudParaPropiedad`, `contarMisSolicitudesPendientes`. Conectadas (13/10); errores traducidos en `adapters/solicitud.adapter.ts` | US-35 |
| | `listarMisSolicitudes`, `listarSolicitudesRecibidas` (sin datos sensibles), `getSolicitudRecibida` (con DNI, contacto y legajo, para el detalle del postulante; puente con `/recibidas?inmueble=`) | US-36 |
| | `aceptarSolicitud`, `rechazarSolicitud(id, mensaje?)` (el motivo opcional, ≤ 200, viaja como `mensaje_rechazo` solo si hay texto) | US-37 |
| | `cancelarSolicitud`: el locador una aceptada (US-38; en real el back todavía no lo permite) o el postulante una pendiente (sin US en Sprint 0). Una sola aceptada por propiedad: en mock `aceptarSolicitud` da 409 si ya hay otra; en real lo sostiene la pantalla | US-38 |
| | Constantes según el modo: `avisaPorMail`, `puedeCancelarAceptada`, `muestraCanceladas` (en real, `false` mientras el back no cierre las brechas de HANDOFF §7) | US-35 a US-38 |
| `notificaciones.service.ts` | `listarNotificaciones({ filtro, pagina, limite })` (`GET /notificaciones`), `marcarNotificacionLeida(id)` (`PATCH /notificaciones/:id/leida`), `marcarTodasLasNotificacionesLeidas()` (`PATCH /notificaciones/leidas`). Existen en `develop` desde el 01/12; adaptador en `adapters/notificacion.adapter.ts`. La lista trae los avisos de los dos roles. El estado compartido (campanita, contador y página) vive en `lib/notificaciones/NotificacionesProvider.tsx` | US-22, US-23 |
| `panel.service.ts` | `getResumenCobros`, `getResumenReclamos`, `getEventosContratos`, `getSolicitudesPendientes`, `getResumenRoles` | `/panel` (sin US en Sprint 0) |

## Cómo está armada cada función

```ts
/**
 * US-02 Consultar mis propiedades — …qué hace…
 * @backend GET /api/v1/mis-alquileres   (existe · …qué le falta…)
 * @returns PropiedadLocador[]
 * TODO(backend): …lo que falta en la API…
 */
export async function listarMisPropiedades(): Promise<PropiedadLocador[]> {
  if (USE_MOCKS) {
    await delay()                                   // latencia simulada
    return misPropiedadesMock(requireSessionUserId()) // rama mock: el elenco
  }
  const items = await apiRequest<MisAlquileresItem[]>('/mis-alquileres') // rama real
  return items.map(misAlquileresItemToPropiedadLocador)                   // adaptador
}
```

- El bloque `@backend` dice método, ruta y estado: `(existe)`, `(en curso en <rama>)` o
  `(no existe — propuesto)`. La lista completa está en `docs/api-endpoints.md`.
- La **firma** (nombre, parámetros y tipo de retorno) es el contrato con las pantallas: al conectar
  el back se cambia el cuerpo o el adaptador, nunca la firma.
- Las dos ramas tiran el mismo `ServiceError` (`shared/errors.ts`), así la pantalla no sabe de
  dónde vino el error.

## Carpetas

| Carpeta / archivo | Qué hay |
|---|---|
| `shared/config.ts` | `USE_MOCKS` (`NEXT_PUBLIC_USE_MOCKS`, por defecto `true`), `API_BASE_URL` (`NEXT_PUBLIC_API_URL`) y las dos de Supabase (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`). |
| `shared/apiClient.ts` | El único cliente HTTP: URL + query, `Authorization: Bearer <token de Supabase>` (salvo `auth: false`), sobre `{ success, data, error }` y status → `ServiceError`. |
| `shared/errors.ts` | `ServiceError` y sus códigos (`validation`, `unauthorized`, `forbidden`, `not_found`, `conflict`, `server`, `network`). |
| `shared/mockStore.ts` | Lo que se crea en modo mock, guardado en `localStorage` (`rentar:mock:*`) encima del elenco. |
| `shared/session.ts` | Quién está en sesión, para la rama mock. |
| `shared/delay.ts` | Latencia simulada de la rama mock. |
| `shared/backend-dtos.ts` | Copias de DTOs del back que `@rentar/shared-types` todavía no exporta. |
| `adapters/` | DTO del back ↔ tipo de vista, campo por campo, con `TODO(backend)` en lo que falta. `*-mock.adapter.ts` hace lo mismo desde el elenco. |

## Probar la rama real

`NEXT_PUBLIC_USE_MOCKS=false` y las dos variables de Supabase en `apps/web/.env.local` (ver
`.env.example`), `npm run dev:api` y reiniciar `npm run dev:web`. La sesión es la de Supabase Auth
(clientes en `lib/auth/supabase/`). Paso a paso y brechas conocidas: `docs/HANDOFF-BACKEND.md`.
