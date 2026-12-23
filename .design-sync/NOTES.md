# Notas de `/design-sync` — @rentar/ui

## Desde el 02/11/2026 el design system es un artifact: la publicación va aparte (leer antes de sincronizar)

- El design system ahora es el artifact **"RentAR Design System"**
  (https://claude.ai/artifact/MKqgNDtwCYbULDujieaMPB).
- El proyecto de Claude Design `3dd3f68f-0040-4a31-86ee-6cf1352cc696` (el `projectId` de
  `config.json`) **quedó de solo lectura el 02/11**: no se sube nada ahí. No correr `/design-sync`
  completo ni ningún `finalize_plan`, `write_files` o upload contra ese proyecto.
- **La publicación se hace aparte, fuera de `/design-sync`, y la hace el PO.** Desde el repo solo se
  generan los archivos: `cfg.buildCmd` y el driver (`node .ds-sync/resync.mjs …`, ver "Re-sync del
  Sprint 2" más abajo) en local, y se copian los que pida el PO con las rutas del artifact (`project/…`).
- 25/11: primera vez con este procedimiento, para el cambio de `StatusTag` (`cerrado` → `cancelado`,
  más abajo). También se cambió `cerrado` por `cancelado` en `dtsPropsFor.StatusTag` de `config.json`.
  El PO publicó desde el chat el bundle, los tipos, la vista previa y el README de `StatusTag` y la
  plantilla de Reclamos con el `StatusTag` real.

**Procedimiento para actualizar el design system (desde el 25/11):**

1. Claude Code arma el bundle con este mismo procedimiento (`cfg.buildCmd` y el driver desde la raíz,
   con `DS_CHROMIUM_PATH` apuntando al navegador instalado), sin publicar nada: no usa el `projectId`
   de `config.json` ni ningún `finalize_plan`, `write_files` o upload.
2. Deja la salida en una carpeta fuera del repo (por ejemplo, `_sprint-N/<tema>/ds-sync/`), con las
   rutas del artifact (`project/…`). Lo que el driver no genera no se inventa: se avisa.
3. Desde el chat se compara esa salida con el artifact y se publica solo lo que cambió. Ojo: la
   estructura del driver no es la del artifact (componentes en carpetas por categoría, el bundle en la
   raíz como `_ds_bundle.js`, la vista previa como `<Nombre>.html` y la documentación como
   `<Nombre>.prompt.md`); la vista previa y el README se toman del artifact.

## Fuente de verdad: este repo (desde 2026-09-23)

El frontend de RentAR se mudó al repo del equipo (`SEM-Alq`, rama `feature/vistas` → `develop`).
**Desde ahora, `/design-sync` se corre solo desde este repo.** El repo anterior
(`LandingSeminario/versionCompleta`) queda como histórico: no se sincroniza más desde ahí, así
no hay dos fuentes empujando versiones distintas de `@rentar/ui` al mismo proyecto de Claude Design.

Cambios de `@rentar/ui` hechos en la migración, a tener en cuenta en el próximo sync:
- `Header`/`Footer`: los botones y links apuntan a rutas reales (`/login`, `/buscar`,
  `/panel/propiedades/nueva`); el link a `/design-system` solo aparece en desarrollo. Sin cambios
  visuales.
- `RoleSwitcher`: ahora es una pestaña plegable al borde izquierdo, con `role`/`onChange` opcionales
  y el botón "Reiniciar datos de prueba" (`onResetMockData`).
- `PropertyCard`: etiqueta para el tipo nuevo `monoambiente`.
- `.ds-sync/` se copió sin `node_modules` y sigue en el `.gitignore` (se regenera en cada sync).

Cambios de la tanda 2 (autenticación), **pendientes de subir** con `/design-sync` al final del
Sprint 1 (con aprobación del PO), para que Claude Design quede alineado:
- **Nuevo: `PasswordStrengthMeter`** (`components/forms/`): barra de 4 segmentos, etiqueta
  "Fuerza: …" y checklist. Lo pedía "Autenticación" · 03 como componente nuevo. Solo muestra: el nivel
  y los requisitos los calcula `apps/web`. Sin "Un símbolo": el back no acepta símbolos.
- `UserMenu` ("Mi perfil y legajo" · 02): cabecera del menú desplegado (avatar con iniciales, nombre
  y `subtitle`), contador opcional por ítem (`badgeCount`), separador antes de "Cerrar sesión" y,
  debajo de 768px, hoja desde abajo en vez de dropdown. Props nuevas opcionales: la API anterior
  sigue funcionando.
- `AppShell`: `user.subtitle` opcional, que pasa al `UserMenu`.
- `AuthLayout` ("Autenticación" · 02): debajo de 640px la tarjeta ocupa todo el ancho, sin sombra
  ni borde. Solo CSS; la API no cambia.

Cambios de la tanda 3 (búsqueda, US-34), también **pendientes de subir** al final del Sprint 1:
- **Nuevo: `SearchSidebarFilters`** (`components/forms/`): la barra lateral de filtros de
  "Búsqueda de propiedades" · 01 (ubicación con provincia, ciudad y barrios múltiples, precio,
  tipología, dormitorios y ambientes de selección múltiple, superficie, características e índice) y,
  con `variant="drawer"`, el contenido del Drawer móvil (· 03: tipología en pastillas y precio con
  slider). Trabaja sobre un borrador y aplica con `onApply`. `data-testid` con prefijo
  `search-sidebar-` o `search-drawer-` según la variante. Sin "Dúplex" (no existe en el sistema).
  `SearchFilters` (la barra horizontal) no cambió.
- `PropertyCard`: prop `layout="busqueda"` (componente interno `PropertyCardBusqueda`) con la
  tarjeta de /buscar: precio en dorado "por mes", expensas, dirección (calle y altura desde el 10/12), "barrio · título",
  descripción en 2 líneas y disponibilidad (estas dos las pide US-34, no el diseño), chips y carrusel
  si hay más de una foto. Link "estirado" para que las flechas del carrusel sean botones válidos.
  `adjustmentIndex` acepta `null` (sin badge). La API anterior no cambió.

Sprint 2, tanda 1 (detalle público, US-41, y solicitudes, US-35). **Sin cambios en `@rentar/ui`.**
Candidatos a pasar al design system (necesitan el OK del PO antes de tocar el paquete):
- **`OwnerCard`** ("Detalle de propiedad" · 01 lo presenta como componente nuevo): hoy es local,
  `apps/web/src/components/detalle-propiedad/OwnerCard.tsx`, armada con `Card` y `Avatar` de antd.
  Avatar con iniciales, nombre (o "El dueño" si no se conoce), la acción principal como slot,
  "Enviar mensaje" deshabilitado con tooltip y secciones extra como `children`. Sin WhatsApp (no hay
  teléfono del dueño en ninguna fuente).
- `PhotoGallery` en móvil: el diseño (· 03) pide carrusel con swipe y puntos, sin miniaturas. Hoy
  se usa tal cual (imagen grande + miniaturas en todos los anchos).

Sprint 2, tanda 2 (solicitudes: US-36, US-37 y US-38), **pendiente de subir** (aprobado por el PO
el 2026-10-07):
- **`ConfirmActionModal`: props opcionales `children` y `confirmLoading`.** `children` va debajo de
  `description` (el diseño "Flujo de solicitudes" · 03 lo pide así: "con el cuerpo extra como
  children"); `confirmLoading` deja el spinner en el botón de confirmar mientras corre la acción.
  Los usos anteriores no cambian. Ejemplo nuevo en `/design-system` ("Aceptar solicitud").
- Sin componentes nuevos: la fila de solicitud ("RequestCard") quedó local en
  `apps/web/src/components/solicitudes/` y `mis-solicitudes/`. Candidata a pasar al design system
  si se repite en otra pantalla.
- **Pendiente de corregir en el template "Flujo de solicitudes" (Claude Design), no se tocó:** el
  dominio `solicitud` de `StatusTag` ya existe (la hoja dice que falta); el "no puede volver a
  solicitar por 30 días" no va (el motivo opcional al rechazar sí va, desde la tanda B del testing); el locador cancela una aceptada (US-38); una
  sola aceptada por propiedad ("Podés aceptar a más de una persona" ya no vale); el locatario ve la
  dirección aproximada en Mis solicitudes.
- **Texto nuevo para el template "Flujo de solicitudes" · 06 (vacío del locador), pedido por el PO
  el 2026-10-07:** el diseño tiene dos casos y la app tres. Con propiedades publicadas: "Todavía no
  recibiste solicitudes" + "Ver mis propiedades". Sin ninguna propiedad: "Publicá tu primera
  propiedad" (el del diseño). **Nuevo:** con propiedades pero ninguna publicada (ej. solo
  alquiladas o pausadas): "Ninguna de tus propiedades está publicada. Las solicitudes llegan solo a
  las publicadas.", con "Publicar una propiedad" (primario) y "Ver mis propiedades".

Sprint 2, tanda 3 (detalle de la propiedad del locador: US-03 y US-04), **pendiente de subir**
(aprobado por el PO el 2026-10-07):
- **`ConfirmActionModal`: prop opcional `hideCancel`.** Saca el botón secundario y deja solo el de
  confirmar, para avisos sin nada que elegir ("No podés eliminar una propiedad con contrato
  vigente" · "Entendido"). La cruz y Escape siguen cerrando. Los usos anteriores no cambian. Ejemplo
  nuevo en `/design-system` ("Aviso sin botón secundario").
- **Desvío del diseño, "Eliminar" con contrato vigente:** "Detalle de propiedad del locador" · 01 dice
  que las acciones destructivas bloqueadas van "deshabilitadas con tooltip". En la app, "Eliminar"
  queda **habilitado** y abre el aviso de bloqueo (· 05, "Bloqueado por contrato vigente"): un botón
  deshabilitado no recibe foco ni toque, y el tooltip no se ve en móvil. Decisión del PO.
- **Pendiente de corregir en el template "Detalle de propiedad del locador" (Claude Design), no se
  tocó:** la numeración (la pestaña Contrato dice US-03 y Cobros/Reclamos US-04; en Jira US-03 es
  modificar y US-04 es eliminar); en esta tanda solo va la pestaña Resumen; sin "Pausar" (no tiene
  US ni endpoint); el aviso de bloqueo no ofrece pausar ni "Ver el contrato"; eliminar es lógico y
  avisa cuántas solicitudes se cancelan; sin "Modificado · antes …" por campo en la edición.
- **Desvío del diseño, edición (US-03, 11/10):** "Detalle de propiedad del locador" · 06 muestra, con
  contrato vigente, el formulario con precio, índice y frecuencia bloqueados ("Lo fija el contrato").
  En la app, una alquilada **no muestra el formulario**: `/editar` da un aviso de bloqueo y el detalle
  no ofrece "Editar publicación" (el `PUT` rechaza con 409 cualquier cambio de una alquilada). Sin
  contrato, el estado y las condiciones del alquiler (todo menos el precio) van deshabilitados, sin
  textos extra: el `PUT` solo modifica datos del inmueble. "Apto profesional" se sacó del front por
  completo el 09/12 (RentAR no alquila locales). Decisión del PO. No se tocó `@rentar/ui`.

Cambios de la tanda 4 (locador: /panel, US-02 y US-01), también **pendientes de subir** al final del
Sprint 1. Todas las props son nuevas y opcionales: los usos anteriores no cambian.
- `WizardLayout` ("Alta de propiedad" · 01, 06, 07 y 09): `status: 'error'` por paso (el Steps lo
  marca en rojo), `navigableSteps` (volver a un paso anterior tocándolo; hacia adelante nunca),
  `loading` (botones en carga y pasos bloqueados), `nextLabel`. Debajo de 768px el Steps se
  reemplaza por nombre del paso + "Paso N de M" + barra de tramos + "Siguiente: X", y los botones
  quedan fijos abajo a todo el ancho (en el último paso, solo el primario).
- `DataTable` ("Listado de propiedades" · 02 y 03): `onRowClick` (la fila entera abre el detalle:
  cursor, fondo #f4f7fa al pasar, Tab + Enter), `rowLabel` (texto accesible), `cardHeader` y
  `cardActions` para la tarjeta móvil, y `hideInCard` por columna.
- `UserMenu` ("Cambio de rol" · 04): sección **"Viendo como"** (`roleOptions` + `onRoleChange`):
  una fila de 52px por rol, ✓ en el activo y contador rojo en el otro. **Reemplaza al ítem
  "Cambiar a mi panel de…" de la tanda 2.** Apertura controlada opcional (`open`/`onOpenChange`).
  En móvil el botón muestra solo el avatar.
- `AppShell` ("Cambio de rol" · 04): barra móvil ☰ · `mobileTitle` · campanita · avatar; con
  `activeRoleLabel` (dos roles), debajo de 768px un chip con el rol activo que abre la misma hoja que
  el avatar. `mobileHeader` reemplaza la barra en flujos enfocados (el alta: "‹ Publicar propiedad ·
  Salir"). Pasa `roleOptions`/`onRoleChange` al `UserMenu`.
- `PropertyCard` / `PropertyCardBusqueda`: prop opcional `referenceDate?: Date` (el "hoy" contra el que
  se decide "Disponible desde" o "Disponible ahora"; por defecto, la fecha actual). `apps/web` le
  pasa su "hoy", fijo en modo mock.
- Compuestos en `apps/web` (no en `@rentar/ui`, aprobado por el PO): la carga de fotos del alta, el
  contador ±, las tarjetas de medios de pago e índice, las StatCards compactas del panel móvil y
  las tarjetas del onboarding.
- Lo que no se tomó de los templates (decisión del PO, anotado para no "corregirlo" en el próximo
  sync): tipos Local y Cochera, el mapa del alta, la antigüedad por rangos, "Disponible" como estado,
  amenities fuera del catálogo de 5, el banner de suscripción del panel y las personas y barrios del
  export que no están en el elenco.

Cambios posteriores a la subida del 2026-09-24, **pendientes de subir** en el próximo `/design-sync`:
- `AppShell` (2026-09-25, pedido del PO): el layout llega siempre al alto de la pantalla. antd
  pisaba el `min-height: 100vh` con su `.ant-layout { min-height: 0 }` (misma especificidad, se
  inyecta después), y con poco contenido el sidebar quedaba corto. Arreglo: clase doble en
  `.layout` y `.layoutCompact`. No cambia props ni el aspecto con contenido largo.
- `AppShell` (2026-09-25, pedido del PO): el logo del menú lateral y del menú móvil es un link a la
  landing. Prop nueva y opcional `logoHref` (por defecto `/`), `data-testid="app-shell-logo-link"`.
  NOTA: el mapa decía que el logo del AppShell lleva a `/panel`; el PO lo cambió a la landing.

Cambios de la conexión con el back (`feature/conexion-back`, 2026-09-25):
- **Se sacó "Recordarme"** del login (`apps/web/src/components/auth/LoginForm.tsx`, decisión del PO).
  Con Supabase Auth la sesión dura hasta que la persona la cierra, así que la opción no hacía nada.
  No es un cambio de `@rentar/ui` (el formulario vive en `apps/web`), pero **el template de Claude
  Design "Autenticación" · 01 y 02 todavía lo muestra**: actualizarlo ahí, y no volver a agregarlo
  si se implementa desde un export. "¿Olvidaste tu contraseña?" queda solo, alineado a la derecha
  arriba del botón en escritorio y debajo del botón en móvil (como ya estaba). Se borró el
  `data-testid` `login-remember-checkbox` (avisado a QA).
- **`SimulatedFeatureNotice`: prop opcional `reason`** (aprobada por el PO, **pendiente de subir**).
  Es el motivo de la simulación como oración completa; sin `reason`, el texto es exactamente el de
  antes ("… — no hay backend conectado en esta etapa."). El registro la usa en modo real: "El
  servidor todavía no envía emails de confirmación." Ejemplo sumado en `/design-system`; al subir,
  agregar una historia `ConMotivo` en `previews/SimulatedFeatureNotice.tsx`.
- **Fotos que no cargan → placeholder** (aprobado por el PO). El `ImageComponent` que `apps/web`
  inyecta en el `NextBridgeProvider` de `@rentar/ui` (`AppImage`, en `apps/web/src/lib/next-bridge.tsx`)
  ahora pasa a `/placeholder-propiedad.svg` si la imagen falla, en vez del ícono de imagen rota
  (`lib/imagenes/fotoConRespaldo.ts`). Afecta a todo lo que dibuja imágenes por el puente
  (`PropertyCard`, `PropertyCardBusqueda`, logos). **El `DefaultImage` de `@rentar/ui` (el `<img>` de
  las previews de Claude Design) no cambió**: en el proyecto de Claude Design una foto rota se sigue
  viendo rota. Si se quiere lo mismo ahí, sumar el respaldo al `DefaultImage` en el próximo sync.

Cambios del modelo de roles (2026-09-27, rama `feature/roles-publicar`), **pendientes de subir**.
Regla del equipo: todos se registran como locatarios y pasan a ser también locadores al publicar
su primera propiedad. Exports leídos en `.design-exports/roles/` (Paneles · 05b, Autenticación ·
03 y 05, `templates/_shared/publicar-propiedad.js`).
- **`AppShell`: prop opcional `headerAction`** (`AppShellHeaderAction`: `label`, `href`, `icon?`,
  `data-testid?`), la que el template anuncia en `_shared/publicar-propiedad.js`. Desde 768px es
  un botón blanco con borde antes de la campanita; debajo de 1024px también va primero en el menú
  hamburguesa (`<testid>-drawer`); debajo de 768px sale de la barra y pasa a la hoja del
  `UserMenu`. Es un link y no un `ReactNode` porque se dibuja en tres lugares. Al subir: borrar
  `templates/_shared/publicar-propiedad.js` y su línea en cada `ds-base.js`, y sumar una historia
  con `headerAction` en `previews/AppShell.tsx`.
- **`UserMenu`: prop opcional `sheetLeadingItem`** (un `UserMenuItem`): va primero en la hoja
  móvil, en azul y negrita; no aparece en el dropdown de escritorio. La pasa `AppShell` desde
  `headerAction` (`data-testid` `user-menu-item-header-action`).
- **`EmptyState`: prop opcional `actionBlock`** (por defecto `false`, igual que antes): debajo de
  640px la acción ocupa todo el ancho, como los botones de Paneles · 05b en móvil. Hoy la usa solo el
  panel del locatario (`apps/web/src/components/panel/PanelLocatario.tsx`). Al subir, sumar una
  historia `AccionAnchoCompleto` en `previews/EmptyState.tsx`.
- **Contradicciones del diseño con la regla nueva (no se tocaron; pendientes para quien lleva
  Claude Design):**
  1. Paneles · 06 ("Locatario nuevo · Onboarding"), paso "Cuenta creada": dice "Podés activar
     también el rol de locadora cuando quieras, desde tu perfil". Con la regla nueva el rol de
     locador no se activa desde el perfil: se gana al publicar. La app usa la versión mínima (05b),
     no este checklist.
  2. `templates/_shared/context-switcher.js` (el shim de "Viendo como" de los templates) ofrece
     "Activar mi rol de locador · Se activa desde mi perfil, sin crear otra cuenta". En la app ese
     texto no existe y "Viendo como" (`RoleContextSwitcher`) quedó sin cambios, por decisión del PO.

Cambios del Header público con sesión (2026-09-29, rama `feature/header-sesion`), **pendientes de
subir**. Export leído en `.design-exports/header/` (`templates/header-publico/HeaderPublico.dc.html`,
que pide "sumar la prop `user` en código").
- **`Header`: props opcionales `session` y `sessionPending`.** Sin props, el Header sin sesión de
  siempre. `session` (`HeaderSession`: nombre, rol activo, avatar, `panelHref`, `publishHref`,
  `menuItems` y `onLogout`) cambia "Iniciar sesión" + "Publicar propiedad" por "Ir a mi panel" + el
  `UserMenu`; en móvil, el menú hamburguesa trae el usuario, "Ir a mi panel", "Publicar propiedad",
  los links y "Cerrar sesión". `sessionPending` muestra un placeholder con la forma de la variante
  con sesión (sin "Iniciar sesión") mientras la app la confirma. Se llamó `session` y no `user`
  (como dice el template) porque trae también las acciones, no solo el usuario.
- **`PublicLayout`: prop opcional `header`** para recibir el Header ya armado (el layout es un
  Server Component y no le puede pasar funciones al Header).
- Al subir: sumar historias `ConSesion` y `CargandoSesion` en `previews/Header.tsx`.
- **Pendiente de sumar al template "Autenticación" (Claude Design): el estado "Revisando tu
  sesión…"** de `/login` y `/registro`. Con la sesión abierta, esas pantallas llevan a `/panel` y,
  mientras se confirma la sesión o se redirige, muestran un spinner de antd centrado con el texto
  "Revisando tu sesión…" en vez del formulario (`apps/web/src/components/auth/RevisandoSesion.tsx`,
  `data-testid` `auth-revisando-sesion`). No es un cambio de `@rentar/ui`: vive en `apps/web`, pero
  el template todavía no tiene ese estado. Sumarlo en la sección 05 ("Estados de carga, error y
  éxito") para que el diseño quede alineado.

Cambios del QA de `develop` (2026-09-30, `feature/vistas`), **pendientes de subir** (a confirmar con
el PO: no cambian nada visual):
- **`UserMenu`: `aria-label` en el botón que abre el menú** (`"<nombre>, <rol>. Menú de la cuenta"`).
  Debajo de 768px el nombre y el rol se ocultan y el botón quedaba solo con el avatar, sin nombre
  para un lector de pantalla. El label arranca con el texto visible en escritorio. Se puede pisar
  con `aria-label` en las props (va antes del `...rest`).
- **`SearchSidebarFilters`: nombre en español del botón de borrar** de Provincia, Ciudad y Barrio
  (`allowClear={{ label: 'Borrar la provincia' }}`, etc.). antd lo dejaba en inglés ("Clear").

Cambios de la landing nueva (2026-10-01, rama `feature/nuevo-landing`), **pendientes de subir**
(aprobados por el PO en el plan de la landing):
- **Tokens nuevos** (`tokens/primitives.ts` y `css-vars.css`; `design-sync-fonts.css` regenerado):
  `spacing['2xl']` (6rem), `breakpoints` (sm 576 · md 768 · lg 992 · xl 1200, los de antd),
  `layout.containerMax` (1200 px, `--rentar-container-max`), `motion` (duraciones de 160, 240 y
  400 ms, curvas `out`, `inOut` y `drawer`, escalonado de 60 ms; `--rentar-motion-*`) y los tamaños
  de `typography` como variables (`--rentar-font-size-display|headline|title|body|label`). Además
  (aprobado por el PO el 02/10/2026, a partir de la revisión final de impeccable) un escalón nuevo,
  `typography.displayHero` / `--rentar-font-size-display-hero` (`clamp(2.25rem, 5vw, 4rem)`): el H1
  de la landing desde 768 px; en móvil sigue en `display`.
  NOTA: `--rentar-color-sky-rgb` vale el celeste CLARO (#E3F2FB), no #A0D1EF. Quedó solo anotado
  en `css-vars.css`; no se cambió.
- **Nuevo: `HeroSearch`** (`components/forms/`): el buscador del hero ("A · La consola"). Controles
  nativos con la piel de los campos de `/buscar`, dentro de un `<form method="get">` que funciona
  sin JS; con `onSearch`, el envío lo resuelve la app. "Más filtros" es un `<details>`: panel
  flotante desde 768 px y hoja desde abajo en móvil (con JS, diálogo modal con el foco atrapado y
  `aria-expanded` en el resumen). Con JS, cierra animado por donde entró (la hoja baja en 240 ms; el
  panel se desvanece hacia su botón en 160 ms); con "reducir movimiento", al instante. Una columna en móvil, dos desde 768 px y una sola fila cuando el
  buscador mide 70rem o más. NOTA: ese corte es un container query (con un corte por pantalla, en
  992 px, los selects se cortaban entre 992 y 1167 px y en `/design-system`). `data-testid` con el
  prefijo que se le pase (la landing usa `landing-buscador`). Al subir: sumar
  `previews/HeroSearch.tsx` con historias de escritorio, de 768 px y de móvil con la hoja abierta.
- **`PropertyCardBusqueda`: hover nuevo** (también en `/buscar`, decisión del PO): solo con
  puntero fino, la foto se acerca (`scale(1.04)`) y la sombra pasa a `lifted` con una capa de
  opacidad. Con "reducir movimiento", sin zoom. La API no cambia.
- **`Header`: el nav completo aparece desde 992 px** (antes 768) y los links van con `nowrap`:
  entre 768 y 991 px se partían en dos líneas. En ese rango queda el menú hamburguesa. La API no
  cambia.
- **`SearchFilters` (la barra horizontal) quedó sin uso:** la landing usa `HeroSearch` y `/buscar`
  usa `SearchSidebarFilters`. Candidato a borrar de `@rentar/ui` y de Claude Design en el próximo
  sync (consultarlo con el PO). Sigue en `/design-system` con esa nota.
- Quedan en `apps/web` (no en `@rentar/ui`): las secciones de la landing
  (`components/landing/`), el motivo `ProcessLoopMotif` (mejorado: tokens, ícono de "Postulate",
  órbita circular y estados `quieto`/`corriendo`/`pausado`) y `RevealAlEntrar`. Se borraron
  `SearchBar`, la `PropertyCard` de la landing, `HowItWorks` y `useInView`.
- **`Header` y `Footer`: el mismo contenedor que las páginas públicas** (aprobado por el PO): contenido
  de hasta 1200 px (`--rentar-container-max`) más el margen lateral, que pasa de 1rem a 1.5rem desde
  992 px (antes 640), como `/buscar`. Antes medían 72rem con el margen adentro: en 1440 px el logo
  quedaba 48 px corrido respecto de `/buscar` y 24 px respecto de la landing. El `Footer` pone logo y
  links en fila desde 768 px (antes 640). La API no cambia.

Preparación del `/design-sync` del Sprint 2 (2026-10-08, `feature/vistas` con `develop` y el PR #10):
- **`SearchFilters` deprecado** (decisión del PO, 08/10/2026): JSDoc `@deprecated` ("sin uso desde el
  PR #10; lo reemplazan `HeroSearch` y `SearchSidebarFilters`"). **No se borra en este sync**: se
  borra de `@rentar/ui`, de `previews/` y de Claude Design cuando se actualicen las vistas de Claude
  Design que todavía lo usan (entra en el prompt del Sprint 2 para Claude Design). Leído en Claude
  Design el 08/10/2026 (16 de las 23 vistas; las 7 sin abrir son de panel sin búsqueda: cambio de
  rol, detalle de cobro, mensajes, mi perfil, notificaciones, pagar alquiler y suscripción):
  **ninguna vista monta `RentarUI.SearchFilters`**. Solo lo nombran como texto
  `templates/busqueda-propiedades/BusquedaPropiedades.dc.html` (recuadro "Componentes nuevos en
  juego: PropertyCard · SearchFilters") y `templates/mapa-de-pantallas/MapaDePantallas.dc.html`
  (lista de componentes: "SearchSidebarFilters · SearchFilters"). NOTA: "Búsqueda de propiedades"
  dibuja los filtros y las tarjetas a mano (solo monta `Header`, `Footer`, `IndexBadge`,
  `EmptyState` y `ThemeProvider`): al actualizarla, que use `SearchSidebarFilters` y
  `PropertyCard layout="busqueda"`. La landing no tiene vista en Claude Design.
- **Previews nuevas o ampliadas:** `previews/HeroSearch.tsx` (`Escritorio`, `Tablet768`,
  `MovilConHojaAbierta`) y `previews/ConfirmActionModal.tsx` (`ConCuerpoYCarga`, con `children` y
  `confirmLoading`; `AvisoSinCancelar`, con `hideCancel`). NOTA: en `HeroSearch` la fila única es un
  container query (sigue al ancho de la historia), pero el panel flotante o la hoja y el lugar de
  "Dormitorios" siguen al ancho del viewport de la card (media query + `matchMedia`).

## Para el `/design-sync` del cierre del Sprint 3 (lista exacta)

Componentes de `@rentar/ui` cambiados en el Sprint 3 que **todavía no se subieron** (los de
`StatusTag` y `HeroSearch` del 21/10 ya están subidos, ver abajo). Correr `/design-sync` después del
merge de `feature/vistas` en `develop`:

| Componente | Cambio | Preview |
|---|---|---|
| `IndexBadge` | `index` acepta `'ICL' \| 'IPC' \| 'CAC' \| 'sin_ajuste'` (tipo `IndiceContrato` de `@rentar/shared-types`; antes `AdjustmentIndex`, que sigue entrando). CAC con su explicación; "Sin ajuste" en neutro (`--rentar-status-neutral-*`) | `previews/IndexBadge.tsx`: historia nueva `Contrato` |
| `ActivityTimeline` | prop opcional `dateFormat` (`'relative' \| 'absolute'`, por defecto `'relative'`) | `previews/ActivityTimeline.tsx`: historia nueva `FechaAbsoluta` |

Sin APIs exclusivas de React 19 (regla del 09/10): los dos cambios son props y estilos. Ningún otro
componente cambió. Si `dtsPropsFor` de `config.json` llegara a listar alguno de los dos, actualizar
la unión (hoy no los lista).

## Pendiente de subir (Sprint 6): `NotificationBell` y `AppShell` para las notificaciones (2026-12-01)

Aprobado por el PO el 01/12 (consulta "Consulta al PO: notificaciones en @rentar/ui", US-22 y US-23,
con los ajustes del backend). Todas las props nuevas son opcionales: sin ellas, los dos componentes
se comportan como antes.

- **`NotificationBell`:**
  - `onSelect` ya existía; ahora `AppShell` lo pasa (`onNotificationSelect`).
  - `unreadCount?`: total sin leer para el badge (el de la API); sin él, se cuentan las de la lista.
  - `NotificationItem.description?`: segunda línea (el `mensaje` del aviso), una línea con elipsis,
    junto al cuándo. El título también va en una línea con elipsis.
  - `NotificationItem.dateLabel?`: el cuándo ya escrito por la app. Sin él, `formatRelative(date)`
    con el reloj del sistema (en la app, el mock vive el 23/09/2026 y diría "hace 2 meses").
  - `href?`: "Ver todas las notificaciones" en el pie y, debajo de 768px (`Grid.useBreakpoint`,
    como `UserMenu`), la campana pasa a ser un link a esa página, sin desplegable (· 03 móvil).
  - `onMarkAllRead?`: "Marcar todo como leído" en el pie, solo con alguna no leída.
  - `emptyText?`: por defecto "Estás al día. Te avisamos acá cuando pase algo con tus propiedades,
    contratos o pagos." (antes, "No tenés notificaciones.").
  - No leída: fondo celeste, título en negrita y punto (antes, todo el ítem en negrita).
  - `data-testid` de los ítems y del pie: `notification-bell-item` (`data-read`),
    `notification-bell-ver-todas`, `notification-bell-marcar-todas`. Se exporta `NotificationBellProps`.
- **`AppShell`:** `onNotificationSelect?`, `unreadCount?`, `notificationsHref?` y `onMarkAllRead?`,
  pasados a la campanita, que ahora lleva `data-testid="app-shell-notificaciones"`.
- Decisiones tomadas con los defaults de la consulta (el PO no las cambió): `dateLabel` sí; la campana
  navega directo solo debajo de 768px (de 768 a 1023 sigue el desplegable); "Marcar todo" del
  desplegable confirma con más de 20 sin leer, igual que la página (la confirmación es de la app).
- Actualizados las previews (`previews/NotificationBell.tsx`: `ConNoLeidas`, `SinPendientes` y
  `Vacia` nueva; `previews/AppShell.tsx`) y el catálogo `/design-system`.
- Para publicar: bundle, tipos, vista previa y README de `NotificationBell` y `AppShell`.

## Pendiente de subir (Sprint 5): `StatusTag` de `reclamo` con `cancelado` en vez de `cerrado` (2026-11-24)

Aprobado por el PO (decisión con Thiago del 24/11, US-17). En el dominio `reclamo` de
`tokens/status-meta.ts`, `cerrado` ("Cerrado", neutral, `CheckCircleFilled`) pasa a ser
`cancelado: { label: 'Cancelado', colorKey: 'neutral', icon: StopFilled }`. Los estados del reclamo
quedan abierto → en proceso → resuelto, o cancelado: "cerrado" no existe más.

- `ClaimStatus` (`@rentar/shared-types`) cambió igual, así que un `StatusTag domain="reclamo"
  status="cerrado"` ya no compila (y en runtime cae en el fallback de estado desconocido).
- Actualizados la preview (`.design-sync/previews/StatusTag.tsx`), el catálogo `/design-system` y la
  tabla de dominios de `docs/DESIGN.md`.
- En el próximo `/design-sync`, revisar que las plantillas `Reclamos.dc.html` de Claude Design ya
  usen `cancelado`.

## Propuesta (Sprint 5): `SimulatedFeatureNotice` con prop `title` (2026-11-11)

- **Qué pasa hoy:** el aviso de la firma con DocuSign (US-07) tiene que decir "firma de prueba", y
  `SimulatedFeatureNotice` arma el título fijo "Esta función (…) todavía es simulada". Por eso el front
  usa un `Alert` local de antd: `apps/web/src/components/contratos/AvisoFirmaDePrueba.tsx` (decisión D3
  del PO, 11/11). No se tocó `@rentar/ui`.
- **Propuesta para cuando `/design-sync` vuelva a andar:** sumar a `SimulatedFeatureNotice` una prop
  opcional `title` que reemplace el texto armado (sin `title`, igual que hoy), con una historia
  `ConTitulo` en `previews/SimulatedFeatureNotice.tsx`. Después, reemplazar `AvisoFirmaDePrueba` por
  `<SimulatedFeatureNotice title="Firma de prueba: …" />` en `FirmaContrato.tsx` y `DetalleContrato.tsx`.
- Consultar con el PO antes de cambiar `@rentar/ui` (regla del `CLAUDE.md`).

## Pendiente de subir (Sprint 4): `ConfirmActionModal` con el `data-testid` en el panel (2026-11-11)

- **Qué cambió:** el `data-testid` ya no va a la raíz del `Modal` de antd (`.ant-modal-root`, que
  mide 0×0 y Selenium y Playwright no la dan por visible), sino a un `div` que envuelve el panel del
  modal (`modalRender`): título, cuerpo y botones quedan adentro, así que `confirm-action-ok` y
  `confirm-action-cancel` siguen siendo descendientes del testid. Sin cambios visuales ni de props.
- **Por qué:** el aviso de salida (`aviso-salida`, `AvisoCambiosProvider`) no se podía esperar como
  visible en las pruebas del PDF del contrato (US-05). Afecta a todos los usos con testid:
  `aviso-salida`, `contrato-enviar-modal`, `contrato-eliminar-modal`, `contrato-modificar-modal`,
  `contrato-firma-modal`, `contrato-rechazo-modal`, `editar-propiedad-salir-modal`,
  `mi-propiedad-eliminar-modal`, `mi-propiedad-eliminar-bloqueado-modal`,
  `propiedad-contrato-eliminar-modal` y los de `ModalAccionSolicitud`. Antes de cambiarlo se buscó en
  el repo: no hay suites de Selenium ni Playwright que dependan del nodo anterior.
- Sin APIs exclusivas de React 19: `modalRender` es una prop de antd.
- **No se corrió `/design-sync`** (hoy da 403). Subirlo en la próxima corrida; el preview no cambia.

## Hecho (Sprint 3, cierre): `IndexBadge` con CAC y "Sin ajuste" (2026-10-21)

- El alta de contrato (US-05) ofrece cuatro opciones de ajuste: Sin ajuste, ICL, IPC y CAC. Antes,
  CAC y "Sin ajuste" se mostraban como texto (`IndiceAjuste.tsx`, que se borró): ahora el alta, la
  revisión, el listado de contratos, el detalle, Mi alquiler y Mis alquileres usan `IndexBadge` para
  los cuatro. Ejemplo en `/design-system`.
- NOTA: en el back, `AdjustmentIndex` (`@rentar/shared-types`) tampoco tiene CAC (HANDOFF §7, US-05).

## Pendiente de subir (Sprint 3): `ActivityTimeline` con `dateFormat` (2026-10-21)

**Hecho en `@rentar/ui` con el OK del PO (tanda 3); falta el `/design-sync`**, que corre el PO al final
del Sprint 3 junto con lo de `IndexBadge`.
- **`ActivityTimeline`: prop opcional `dateFormat`** (`'relative' | 'absolute'`, por defecto
  `'relative'`: los usos de antes no cambian). Con `'absolute'`, cada evento muestra
  "22/09/2026 a las 11:40" (`formatDate`) en lugar de "hace 2 horas". Motivo: US-07 pide el historial
  del contrato "con fecha y hora", y la fecha relativa se calcula contra el reloj real (en modo mock,
  donde "hoy" es el 23/09/2026, decía "hace un mes").
- Lo usa el historial del contrato (`apps/web/src/components/contratos/DetalleContrato.tsx`). Ejemplo
  sumado en `/design-system`.
- Al subir: sumar una historia `FechaAbsoluta` en `previews/ActivityTimeline.tsx` y la unión de
  `dateFormat` en `dtsPropsFor` si el componente está ahí.

## Re-sync del 2026-10-21, segunda corrida (`StatusTag` con `borrador`)

- Sincronizado desde `feature/vistas` en `5b87c71`, camino atómico, mismo comando y Edge. Ancla
  local igual a la remota (`bundleSha12` `c3609354a326`).
- Diff: 33 `unchanged`, 1 `changed` (`StatusTag`, cambió su preview). Se capturó y se calificó
  `good` en las dos celdas (`Dominios`, `DominiosOscuro`). Render check 34/34 limpias con
  `--render-sample 0`; `conventions.md` sigue válido (no enumera estados).
- Subidos 178 archivos (aviso + 176 + ancla), 0 borrados.

## (Subido el 2026-10-21) `StatusTag`: estado `borrador` en `contrato` (2026-10-21)

- `ContractStatus` (`@rentar/shared-types`) suma `borrador`: quedan `borrador`, `pendiente_firma`,
  `vigente`, `finalizado` y `rescindido`. Se agregó a `statusMeta.contrato` como
  `{ label: 'Borrador', colorKey: 'neutral', icon: EditFilled }`. El lápiz lo separa de los otros
  neutros (anulado, cancelada), que usan `StopFilled`. Los otros cuatro no cambian: `pendiente_firma`
  ya era `warning`, y `rescindido` (`error`, cruz) ya se distinguía de `finalizado` (`info`, bandera).
- Se actualizaron la unión de `status` en `dtsPropsFor.StatusTag` (`config.json`), el preview
  (`previews/StatusTag.tsx`), el catálogo `/design-system`, la tabla de `docs/DESIGN.md` y los tests
  (los cinco estados con su color, y rescindido ≠ finalizado).
- NOTA: el pedido decía alinear con "el enum `estado_contrato` de la migración del Sprint 3", pero
  esa migración no está en ninguna rama de `origin`. Hoy `estado_contrato` es una tabla de catálogo
  (`init_rentar_schema.sql`) con `disponible`, `vigente` y `finalizado` en `seed.sql`. El front quedó
  con los cinco valores pedidos; está anotado como `TODO(db)` en `status.ts`.
- Antes decía "no existe un estado `borrador`, quedó fuera del MVP" (`status.ts` y el preview). Lo
  cambió el pedido del equipo del 21/10. `PropertyStatus` sigue sin `borrador`.

## Re-sync del 2026-10-21 (`HeroSearch` y `StatusTag`)

- Aprobado por el PO. Sincronizado desde `feature/vistas` en `95d9d73` (commits `61bcb65` y
  `95d9d73`), camino atómico, mismo comando y `DS_CHROMIUM_PATH` (Edge) que el 16/10.
- Ancla: la copia local `ds-bundle/_ds_sync.json` de la subida anterior coincidía con el
  `_ds_sync.json` del proyecto (mismos `bundleSha12`, `styleSha`, 34 render hashes y 102
  `sourceHashes`), así que se usó como `remote-sync.json`. Verificarlo siempre antes de reusarla.
- Diff: 34 componentes `unchanged`, 0 a regradear; cambian el bundle, los estilos y aux. Los
  `.d.ts` de `StatusTag`/`DataTable` salen de `dtsPropsFor` (no cambian) y el JSDoc nuevo de
  `DataTableColumn#render` no llega al `.prompt.md` (se sintetiza del JSDoc del componente).
- Render check 34/34 limpias. `conventions.md` validado contra el build, sin cambios. Subidos 178
  archivos (aviso + 176 + ancla), 0 borrados. No se tocan `templates/`, `uploads/` ni `screenshots/`
  (son del equipo en Claude Design).

## (Subido el 2026-10-21) `HeroSearch` sin custom property local (2026-10-21)

- `HeroSearch.module.css` declaraba `--hero-search-control: 2.5rem` en `.form`, y el sistema de
  diseño avisaba por ser una custom property fuera de `:root`. No es un token de tema y solo la usa
  `HeroSearch`: se reemplazó por `2.5rem` directo en sus cuatro usos (`.select`, `.summary`,
  `.input` y `.submit` en la fila única) y se borró la declaración. Mismo valor: sin cambios
  visuales ni de API (medido con Edge a 1440, 900 y 390 px, antes y después: mismas alturas y
  capturas idénticas píxel a píxel). Si otro componente necesita ese alto, pasarlo a un token en
  `:root` (por ejemplo `--rentar-control-height-sm`) en vez de repetir el número.
- NOTA (ya pasaba antes, sin tocar): en la fila única `.submit` mide **44 px, no 40**. Su
  `height: 2.5rem` empata en especificidad con `:where(.css-…).ant-btn { height:
  var(--ant-control-height) }` de antd, que se inyecta después y gana. Igualarlo a los selects es un
  cambio visual: consultarlo con el PO.

## (Subido el 2026-10-21) `StatusTag` tolera estados desconocidos (2026-10-21)

- **`getStatusMeta` nunca devuelve `undefined`.** Con un dominio o un estado que no están en
  `statusMeta` (o con `status` vacío), devuelve `{ label: String(status ?? '—'), colorKey:
  'neutral', icon: QuestionCircleFilled }` y, solo en desarrollo, un `console.warn` con `domain` y
  `status`. Antes, un estado nuevo del back rompía la pantalla con "Cannot read properties of
  undefined (reading 'icon')". El parámetro `status` acepta también `null`/`undefined`; el tipo de
  retorno sigue siendo `StatusMeta`, que ahora es cierto en ejecución. Usa `Object.hasOwn`, así que un
  estado como `"constructor"` cae al fallback en vez de devolver algo del prototipo.
- **`StatusTag`**: si una entrada no tiene ícono, el `Tag` sale sin ícono; si el `colorKey` no
  tiene clase, usa la de `neutral`. La API no cambia y los estados conocidos se ven igual.
  `StatusTag` es el único que consume `getStatusMeta`/`statusMeta` en `packages/ui` y `apps/web`.
- **`DataTable`**: el JSDoc de `columns[].render` aclara que la firma es `render(record)`, **no** la
  de antd (`render(value, record, index)`). Solo documentación: la API no cambia.
- **Tests nuevos en `@rentar/ui`** (`npm test --workspace=@rentar/ui`): Vitest + jsdom + Testing
  Library (`vitest.config.mts`), `src/components/data/StatusTag.test.tsx`.
  `tsconfig.types.json` excluye los `*.test.ts(x)` para que no lleguen al `.d.ts` de `/design-sync`.

## Re-sync del 2026-10-16 (`Header#loginHref`): proyecto de la cuenta nueva

- **Desde el 16/10, `config.json` apunta al proyecto de la cuenta nueva:
  `3dd3f68f-0040-4a31-86ee-6cf1352cc696` ("RentAR Design System", creado en la migración del
  13/10).** Antes apuntaba a `0f707fbd-bf3d-4fbc-a8f3-74c68d6e4cb7`, de la cuenta vieja, que ya no se
  usa (hoy da "project not found"). Si `get_project` vuelve a dar 404, no adoptar otro proyecto sin
  preguntar al PO.
- **Render check con Edge:** en esta máquina ya no hay Chrome. `DS_CHROMIUM_PATH="C:/Program Files
  (x86)/Microsoft/Edge/Application/msedge.exe"` anda igual (34/34 limpias); lo leen
  `package-validate.mjs` y `package-capture.mjs`.
- Resultado: ningún componente cambió de render (los 34 quedaron verificados por la subida
  anterior). Se subieron `Header` (`.d.ts` y `.prompt.md` con `loginHref`), el bundle y los estilos:
  176 archivos más el aviso y el ancla, 0 borrados. Sincronizado desde `develop` en `fd8762e` (PRs
  #17 y #18). La tanda C (#19, re-merge en #20) no toca `@rentar/ui`.

## (Subido el 2026-10-16) `Header#loginHref` (testing del Sprint 2, 2026-10-15)

- `Header`: prop nueva opcional `loginHref?: string` (por defecto `/login`), que usan los dos
  botones "Iniciar sesión" (`header-login-button` y `header-drawer-login-button`). `apps/web`
  (`components/PublicHeader.tsx`) le pasa `/login?next=<página actual>` para volver ahí después
  del login (US-39, Prueba 6 del testing). Va por prop porque `@rentar/ui` no depende de
  `next/navigation`. Sin cambios visuales; `PublicLayout` sigue usando `<Header />` sin props.

## Tarea aparte: peso del JS común (Lighthouse móvil), para después del merge de la landing

Decisión del PO (01/10/2026): no se resuelve en `feature/nuevo-landing`. Queda acá y en la
descripción del PR de la landing.

**Números** (build de producción en modo mock, Lighthouse 12 con el perfil móvil por defecto, Edge
sin interfaz):

| Página | Performance (simulado) | LCP simulado | Performance (estrangulamiento real) | JS transferido |
|---|---|---|---|---|
| `/` (landing) | 76–77 (3 corridas) | 6,0 s | 94 (LCP 1,8 s, CLS 0) | ~750 KB en 20 archivos |
| `/login` | 76 | 5,9 s | — | ~746 KB |
| `/buscar` | 72 | 6,9 s | — | ~757 KB |

Accesibilidad, buenas prácticas y SEO dan 100 en la landing.

**En modo real** (06/10/2026, build de producción contra la API local, Lighthouse 12.8.2, perfil
móvil, Edge sin interfaz, mediana de 3): `/` da Performance 70 (69, 71 y 70), FCP 1,2 s, LCP 6,4 s,
TBT 340 ms y CLS 0; accesibilidad, buenas prácticas y SEO, 100. Con el hero azul, el LCP pasó a ser
la ilustración de la ciudad (`/landing/hero/ciudad-750.webp`), no el titular. "Recién publicadas"
no pesa en el LCP: llega por streaming dentro de `Suspense` (el esqueleto a ~140 ms; las tarjetas
cuando responde `/disponibles`, 7–10 s). Con estrangulamiento real (devtools, mismo día, mediana de
3): Performance 87, FCP 2,07 s, LCP 2,08 s (la ilustración), TBT 412 ms y CLS 0.

**Numeración de los RNF (para corregir aparte, 06/10/2026):** `docs/PRODUCT.md` no sigue la
numeración del Estudio Inicial, que es la que manda para la cátedra. Por ejemplo, `PRODUCT.md` usa
RNF-12 para "liviano en conexiones móviles" y RNF-10 para usabilidad, pero en el Estudio Inicial
RNF-12 es "persistencia sobre Supabase" y RNF-10 es eficiencia de desempeño (búsqueda fluida en
conexiones móviles estándar). El responsive es RNF-02 en los dos. Revisar todas las menciones de RNF
en `PRODUCT.md` (y en `DESIGN.md`, si las hay) contra el Estudio Inicial.

**Diagnóstico.** El LCP medido es el titular y coincide con el FCP (~0,2 s en local). La diferencia
viene del método simulado: cuenta como dependencia del LCP todo pedido que no sea imagen y que haya
empezado antes del pintado, y los ~750 KB de JS empiezan a bajar a los 35–90 ms. Ese JS es del
armazón común (layout raíz, providers y Header), no de la landing: `/login` pesa lo mismo. Los
chunks más grandes:
- antd y sus dependencias (`@ant-design/cssinjs`, `@rc-component/*`, `rc-util`): ~205 KB
  transferidos en el chunk principal más otros ~100 KB.
- El cliente de Supabase (`@supabase/ssr`, GoTrueClient, realtime) junto con el store de mocks:
  ~69 KB transferidos (262 KB sin comprimir). Se carga en todas las páginas, también en modo mock.
- Las herramientas de desarrollo (`DevTools` → `RoleSwitcher` importado del barril de
  `@rentar/ui`): ~32 KB. `DevTools` devuelve `null` en producción, pero el import estático lo
  deja en el bundle.
- `react-dom`: ~64 KB (no se puede sacar).

**Desglose del LCP de `/`** (Lighthouse 12, perfil móvil, mediana; build de producción en modo mock,
02/10/2026). El LCP es el H1 ("Alquilá directo con el dueño"):
- **Observado** (la traza sin estrangular): TTFB 26 ms + retraso de render 195 ms = LCP 221 ms, igual
  al FCP. Sin "load delay" ni "load time": es texto.
- **Simulado:** TTFB 456 ms + retraso de render 5.867 ms = LCP 6,3 s (FCP simulado: 1,2 s). El modelo
  simulado de Lighthouse (Lantern) cuenta como dependencia del LCP todo pedido que no sea imagen y
  que arranque antes del pintado observado: 26 pedidos y 823 KB (el documento, la fuente, 4 hojas de
  estilo y 20 scripts, que empiezan a bajar entre los 35 y los 90 ms). El FCP solo cuenta lo que
  bloquea el render, por eso da 1,2 s. Con estrangulamiento real (devtools) el LCP es 1,9 s y
  coincide con el FCP.
- **Qué no lo retrasa (verificado):** la fuente (League Spartan con `next/font`, `display: 'swap'`,
  precargada por la cabecera HTTP `Link`: sale a los 29 ms con prioridad alta y llega a los 38 ms)
  y la hidratación (el H1 y el buscador están en el HTML inicial, antes del primer límite de
  `Suspense`, y el H1 se pinta antes del DOMContentLoaded; no tiene animación de entrada).
- **Qué marca el piso del pintado:** 4 hojas de estilo que bloquean el render (21 KB; Lighthouse
  estima 456 ms de ahorro) y el CSS de antd en línea que mete el registry SSR (`AntdRegistry`) en el
  `<head>`, antes del titular: 55 KB en `/`, 183 KB en `/login` y 201 KB en `/buscar` (el HTML de
  `/` pesa 183 KB sin comprimir).
- **Conclusión:** la landing y `HeroSearch` no demoran el titular; lo que pesa es del armazón común.

**Propuesta de arreglo** (una rama aparte, con mediciones antes y después; los comandos y opciones están en la documentación de Next 16 instalada, `node_modules/next/dist/docs/01-app/02-guides/package-bundling.md`):
1. **Supabase solo cuando hace falta.** En `lib/auth/AuthProvider.tsx`, `services/auth.service.ts`
   y `services/propiedades.service.ts`, cambiar el import estático de `getSupabaseBrowserClient`
   (y el de `isAuthApiError`/`isAuthRetryableFetchError` de `@supabase/supabase-js`) por
   `await import('@/lib/auth/supabase/client')` dentro de las ramas reales (`USE_MOCKS === false`).
   En modo mock no se baja nunca; en modo real sale del bundle inicial y llega después de hidratar.
   Ahorro esperado: ~69 KB por página.
2. **Herramientas de desarrollo fuera del bundle de producción.** En `lib/AppProviders.tsx`,
   montar `DevTools` con `next/dynamic(() => import('@/components/dev/DevTools'), { ssr: false })`
   y solo si `process.env.NODE_ENV !== 'production'`. En `DevTools.tsx`, importar `RoleSwitcher`
   desde su archivo y no desde el barril. Ahorro esperado: ~32 KB.
3. **antd en las páginas públicas.** Medir con el analizador de bundles (`next experimental-analyze`
   en Next 16, o `@next/bundle-analyzer`). Después: en las páginas públicas, importar los componentes
   de `@rentar/ui` desde sus archivos (el barril, con sus CSS modules, impide descartar lo que no se
   usa), cargar el Drawer del menú móvil del Header recién al abrirlo y probar
   `experimental.optimizePackageImports` con `antd`, `@ant-design/icons` y `@rentar/ui`.
4. **CSS que bloquea el render.** Medir `experimental.inlineCss` (Next 16, documentado en
   `node_modules/next/dist/docs/01-app/03-api-reference/05-config/01-next-config-js/inlineCss.md`):
   cambia las 4 hojas por `<style>` en el `<head>`, a costa de que los que vuelven no las tengan en
   caché. Y evaluar la extracción estática de los estilos de antd (`@ant-design/static-style-extract`,
   documentada por antd 6) para servir un CSS cacheable de los componentes que usan las páginas
   públicas, en vez de 55 a 201 KB de CSS en línea por página.
5. **Precarga de la ilustración del hero, solo en `/`** (sumado el 02/10/2026, decisión del PO).
   Con el hero azul, el LCP de `/` pasó a ser la ciudad ilustrada (`LandingHero`, ver
   `apps/web/public/landing/IMAGES.md`): 2,35 s con estrangulamiento real (mediana de 3; antes, con
   el titular, 2,25 s). Desglose con estrangulamiento real: TTFB ~40 ms, **load delay ~630 ms**,
   load time 1,3–1,5 s (16 KB, compitiendo por la red con el CSS y el JS del armazón) y render delay
   200–400 ms. El load delay viene de dónde está la `<img>`: en el **byte 61 K** de un HTML de
   150 KB, justo después de un `<head>` de ~59 KB (casi todo CSS de antd en línea del registry SSR),
   así que el escáner la encuentra tarde. Probar un `<link rel="preload" as="image" imagesrcset
   media fetchpriority="high">` (uno por recorte: 1200/1600 desde 768 px y 480/750 por debajo) al
   principio del `<head>`, solo para `/`, sin tocar el layout común. `preload()` de `react-dom`
   desde el componente **no sirve**: la página es dinámica y esa precarga sale solo en el payload
   RSC, después del `<head>` (probado). Bajar el CSS en línea (punto 4) también acerca la `<img>`
   al principio del HTML.
6. **Objetivo y verificación:** bajar el JS común de ~750 KB a menos de 450 KB transferidos, y
   Performance simulado ≥ 90 en `/`, `/login` y `/buscar` (mediana de 3 corridas), sin romper la
   sesión real (login, `/me`, logout) ni el modo mock.

## Regla: nada exclusivo de React 19 en `@rentar/ui` (2026-10-09)

**Los componentes de `@rentar/ui` no usan APIs exclusivas de React 19 (`useEffectEvent`, `use`,
etc.): las plantillas de Claude Design corren con React 18.3.1.** Las tarjetas de preview cargan
React 19.2.8 de `_vendor/` (por eso el render check pasaba), pero las plantillas
(`templates/*/support.js`) cargan React 18.3.1 desde unpkg. Pasó con `HeroSearch`: la landing de
Claude Design no renderizaba por "useEffectEvent is not a function". Se arregló con una ref
actualizada en `useLayoutEffect` + `useCallback`. En el mismo componente, `NativeSelect` recibía
`ref` como prop común (React 19); en React 18 no llega, así que pasó a `forwardRef`. Antes de
sumar un hook o patrón nuevo, chequear que exista en React 18.3. La regla también está en
`conventions.md`, para el agente de Claude Design.

## Re-sync del 2026-10-09 (borrado de `SearchFilters` y React 18)

- **`SearchFilters` borrado** (pedido del PO, anotado como pendiente el 08/10): componente, CSS,
  export, `previews/SearchFilters.tsx` y su entrada en `/design-system`; `apps/web` no lo
  importaba en ningún otro lado. En Claude Design, el diff del driver lo da como `removed` y borra
  `components/forms/SearchFilters/*` y `_preview/SearchFilters.*`. Quedan 34 componentes.
- **Los 7 `--rentar-motion-*` con `/* @kind other */`** en `tokens/css-vars.css` (aviso de
  `check_design_system`), con `design-sync-fonts.css` regenerado. Ojo al hacerlo con una regex: la
  línea de `--rentar-motion-stagger` va seguida de una línea en blanco y del comentario de la
  sección siguiente, y un lookahead `(?!\s*/\*)` la saltea.
- **`HeroSearch` sin `useEffectEvent` ni `ref` como prop común** (ver "Regla: nada exclusivo de
  React 19"). Probado en la app (Escape y clic afuera, escritorio y 390 px) y en las tarjetas con
  React 18.3.1 (ver el riesgo de abajo).

## Re-sync del Sprint 2 (2026-10-08)

Segundo re-sync desde este repo (camino atómico, anclado en el `_ds_sync.json` del 24/09), con
`feature/vistas` ya mergeada con `develop` (PR #10, landing nueva).

- **Comando** (desde la raíz, después de `cfg.buildCmd`): `node .ds-sync/resync.mjs --config
  .design-sync/config.json --node-modules ./node_modules --out ./ds-bundle --remote
  .design-sync/.cache/remote-sync.json`. `--node-modules` es el de la raíz: con npm workspaces
  `packages/ui` no tiene `node_modules` propio, y `node_modules/@rentar/ui` es el symlink al paquete
  (el converter lee `dist-types/`). Sin `--entry`.
- **Render check con el Chrome instalado:** no hay chromium en la caché de Playwright
  (`%LOCALAPPDATA%/ms-playwright` solo tiene la carpeta del `playwright-cli`). Se instaló
  `playwright` dentro de `.ds-sync/` con `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1` (sin bajar navegadores)
  y se corrió todo con `DS_CHROMIUM_PATH="C:/Program Files/Google/Chrome/Application/chrome.exe"`
  (lo leen `package-validate.mjs` y `package-capture.mjs`). `.ds-sync/` entero está en el
  `.gitignore`, así que ni `playwright` ni su `package.json` entran al repo: se reinstalan en cada sync.
- **No correr el driver con la terminal parada adentro de `ds-bundle/`:** el build lo borra y
  rehace, y en Windows falla con `EPERM` sobre ese directorio.
- **`HeroSearch`: tarjeta en `cardMode: "column"` con `viewport: "1280x1500"`.** Con el viewport por
  defecto (900) la celda medía ~650 px y `Escritorio` salía en dos columnas (la fila única es un
  container query de 70rem). **Truco del iframe en `MovilConHojaAbierta`:** la hoja desde abajo y
  el lugar de "Dormitorios" dependen del ancho de la PANTALLA (media query + `matchMedia`) y la card
  tiene un solo viewport, así que con la card ancha la historia se recarga a sí misma
  (`?story=MovilConHojaAbierta`) dentro de un iframe de 375 px; adentro (`innerWidth < 768`) se
  dibuja el componente real y se abre el `<details>`. Si algún día el harness permite un viewport
  por historia, sacar el iframe.
- **`EmptyState`: `cardMode: "column"`** (lo pidió `[GRID_OVERFLOW]` por `AccionAnchoCompleto`).
- **`conventions.md`:** la línea de componentes de negocio recomienda `HeroSearch`,
  `SearchSidebarFilters` y `FilterBar`, y aclara que `SearchFilters` está deprecado (pedido del PO).
- Resultado: 35 componentes (34 + `HeroSearch`), 0 floor cards, render check sin `bad`, 35 grades
  `good` (31 cambiados + 4 verificados por la subida anterior). 183 archivos escritos, 0 borrados.
  No se tocó `templates/`. Verificado después en Claude Design: el README trae el encabezado nuevo y
  `HeroSearch` aparece en `components/forms/`.

## Re-sync del Sprint 1 desde SEM-Alq (2026-09-24)

Primer re-sync desde este repo (camino atómico, anclado en el `_ds_sync.json` del proyecto).

- **`buildCmd` cambió**: ahora es `npm run build --workspace=@rentar/shared-types && npm run build:types --workspace=@rentar/ui`.
  En SEM-Alq, `packages/ui/tsconfig.json` resuelve `@rentar/shared-types` a su `src/` (así la app no
  necesita compilarlo), y eso hacía fallar el build de declaraciones con TS6059 (archivos fuera de
  `rootDir`). `build:types` usa `packages/ui/tsconfig.types.json`, que lee `shared-types` desde
  `dist/`: por eso hay que compilar `shared-types` antes.
- **Tres previews faltaban en este repo** (`FileDropzone`, `MoneyInput`, `WizardLayout`): el proyecto
  las tenía (se subieron desde `feature/design-sync-setup` del repo anterior) pero no se habían
  copiado. Sin ellas, esas fichas habrían perdido su preview. Se recuperaron de esa rama. **Si otro
  `_preview/<Name>.js` del proyecto no tiene su `.tsx` en `previews/`, buscarlo ahí antes de subir.**
- **Previews nuevas**: `PasswordStrengthMeter`, `SearchSidebarFilters` y `SearchFilters`. **Historias nuevas** con las
  props del sprint: `WizardLayout` (`PasoConError`, `Publicando`), `DataTable` (`FilaClickeable`),
  `UserMenu` (`ViendoComo`, con `open`) y `PropertyCard` (`Busqueda`, con `referenceDate` fija).
- **Overrides nuevos** (por `[GRID_OVERFLOW]`): `PasswordStrengthMeter`, `SearchSidebarFilters` y
  `WizardLayout` en `cardMode: "column"` (`SearchSidebarFilters` con `viewport: 900x1400` para que no
  se recorte). `UserMenu` en `single` con `primaryStory: "ViendoComo"` y `viewport: 900x480`: con
  menos de 768px de ancho el `UserMenu` se dibuja como hoja móvil, no como dropdown. En la preview, el
  botón va arriba a la izquierda para que el dropdown se abra hacia abajo.
- **Cambios de fin de línea**: los fuentes pasaron de CRLF a LF, y eso cambia el hash del `.prompt.md`
  de casi todos los componentes aunque el texto sea idéntico (verificado con `DetailList`). Es ruido
  esperable de una sola vez, no un cambio real.
- **Known render warns** (triaged): `RoleSwitcher` se ve casi vacía (es una pestaña de 14px al borde,
  así se ve de verdad). `SearchFilters` mostraba "undefined" en el select de dormitorios: no tenía
  preview autorada y la floor card lo renderizaba con props vacías. Se autoró su preview (valores
  reales, sin tocar el componente).
- Resultado: 34 componentes, 0 floor cards, render check sin `bad`.
- **Subido desde el commit `98bd25d4455e27991dbf2b9066e3bd4158bc4a69`** (`chore(ui): Preparar la subida de /design-sync del Sprint 1`; era
  `7a26b94` antes del rebase sobre `origin/develop` — el rebase solo sumó cambios de `apps/api`, el
  contenido de `packages/`, `.design-sync/` y `apps/web` es idéntico),
  el 2026-09-24: 178 archivos escritos (136 de `components/`, 34 de `_preview/`, 2 de `_vendor/`, 4 de
  la raíz, el aviso `_ds_needs_recompile` y `_ds_sync.json` al final), 0 borrados. No se tocó `templates/`.
  Lo que está en Claude Design corresponde exactamente a ese commit.

## Contexto de esta corrida (2026-09-22)

Re-sync sobre `feature/fundaciones-app` (rama activa, ramificada de `develop`) contra el proyecto
"RentAR Design System" (`projectId: 0f707fbd-bf3d-4fbc-a8f3-74c68d6e4cb7`), que ya tenía una
sincronización previa de 24 componentes — hecha, aparentemente, desde `feature/design-sync-setup`
(rama hermana, nunca mergeada a `develop`). No había `.design-sync/config.json` en este working
tree; se reconstruyó desde cero en esta corrida.

**Alcance de previews**: el usuario eligió el camino rápido — floor cards para los 32 componentes
(igual que estaban los 24 originales, no es una regresión) + preview autoral solo para los 2 que
renderizaban en blanco (`MoneyAmount`, `NotificationBell`). El resto queda como oferta permanente
para autorar incrementalmente en cualquier sync futuro.

## Decisiones de config (por qué quedaron así)

- `pkg: "@rentar/ui"` — faltaba en el primer intento y el error del build (`required: --config
  --node-modules --out`) no lo señala directamente; si vuelve a pasar, es casi siempre `cfg.pkg`
  vacío, no un flag de CLI faltante.
- `globalName: "RentarUI"` — fijado a mano. Sin esto, la auto-derivación desde `@rentar/ui` da
  `RentarUi` (I minúscula), distinto del `window.RentarUI` que ya usan las 20 pantallas armadas en
  `templates/*.dc.html` de este proyecto. **Si algún día se quita este override, revisar que las
  plantillas existentes no queden rotas.**
- `cssEntry: "src/design-sync-fonts.css"` — ver la sección de abajo, es el único slot de CSS extra
  que admite el conversor (un solo archivo, sin resolver `@import` locales).
- `provider: { component: "ThemeProvider" }` — sin esto, todo antd (Button, Select, Tag...) usa el
  azul default de antd en vez del azul de marca. Restaurado en esta corrida (ver próxima sección).

## `ThemeProvider` restaurado

`packages/ui/src/components/ThemeProvider.tsx` no existía en `feature/fundaciones-app` — vivía
solo en `feature/design-sync-setup` (commit `271dcca`), rama que nunca se mergeó a `develop`. Se
recreó en esta corrida con el mismo contenido (wrapper de `ConfigProvider` + `antdTheme`/
`antdThemeDark` + `antdLocale`), exportado desde `components/index.ts`, y cableado como
`cfg.provider` para que las previews de Claude Design apliquen el tema de marca. **Si en algún
futuro merge `develop` diverge de esto (por ejemplo, alguien borra `ThemeProvider` a propósito
porque `apps/web` arma su propio `ConfigProvider` a mano y nunca lo usa), hay que decidir de nuevo
si mantenerlo solo para este propósito.**

## `design-sync-fonts.css` — riesgo de desincronización (leer antes del próximo sync)

`cfg.cssEntry` solo admite **un** archivo, y el conversor lo copia tal cual (no resuelve
`@import` locales — confirmado empíricamente: un `@import` relativo a otro archivo del paquete
queda roto una vez servido desde `ds-bundle/`, tira `[CSS_IMPORT_MISSING]`). Por eso
`packages/ui/src/design-sync-fonts.css` es la **concatenación** de:
1. Un header fijo (`design-sync-fonts.css.header`, sí commiteado): el `@import` remoto de Google
   Fonts para League Spartan + la regla `body { font-family: ... }` (necesaria porque acá no hay
   `next/font` ni `globals.css` de `apps/web`).
2. Una **copia pegada a mano** del contenido completo de `packages/ui/src/tokens/css-vars.css`.

**Si `tokens/css-vars.css` cambia, hay que regenerar el archivo combinado antes del próximo
`/design-sync`:**

```bash
cat packages/ui/src/design-sync-fonts.css.header packages/ui/src/tokens/css-vars.css \
  > packages/ui/src/design-sync-fonts.css
```

Si este paso se olvida, el build igual funciona (no hay ningún check automático que lo detecte) —
pero los tokens `--rentar-*` que vea Claude Design van a quedar desactualizados en silencio.

## Fuente de la tipografía

League Spartan se carga vía `@import` remoto a Google Fonts (no está self-hosteada en el bundle,
a diferencia de `apps/web` que la sirve vía `next/font/google`). `[FONT_REMOTE]` en el validate es
esperado y no bloquea — la familia carga en runtime desde el navegador de quien vea el diseño.

## Known render warns (triaged, no perseguir en el próximo sync)

`[RENDER_THIN]` en `StatCard`, `FormSection`, `AuthLayout` — floor cards legítimos (nunca se
autoró una preview para estos tres), muestran solo el nombre del componente. No es una regresión.

- `EmptyState` · `AccionAnchoCompleto` se ve igual que `Default`: `actionBlock` solo actúa debajo de
  640 px de PANTALLA, y la card mide más. La historia queda para documentar la prop (08/10/2026).
- (Resuelto el 2026-10-21) `check_design_system` avisaba por `--hero-search-control: 2.5rem`
  dentro de `.HeroSearch_form`. Se reemplazó por `2.5rem` directo (ver "HeroSearch sin custom
  property local"); si el aviso vuelve a aparecer, es una regresión.
- `Header` muestra el link "Sistema de diseño" en las previews: el componente lo esconde solo en
  producción de `apps/web`. Es esperable.

## Re-sync risks

- **El render check corre con React 19.2.8 y las plantillas con React 18.3.1.** Las tarjetas
  cargan `_vendor/react.js`, que el converter arma desde el `react` del repo; ni el config ni
  `package-validate.mjs` tienen una opción para cambiar la versión. Por eso el render check pasó
  con `useEffectEvent` y la landing de Claude Design se rompió. Chequeo manual (09/10/2026, las 34
  tarjetas dieron bien): servir `ds-bundle/` con `node .ds-sync/storybook/http-serve.mjs
  ./ds-bundle`, bajar `https://unpkg.com/react@18.3.1/umd/react.development.js` y
  `https://unpkg.com/react-dom@18.3.1/umd/react-dom.development.js`, y en Playwright reemplazar
  `**/_vendor/react.js` y `**/_vendor/react-dom.js` con esos dos (`page.route` + `route.fulfill`),
  abrir cada `components/*/*/<Name>.html` y buscar `pageerror`. Hacerlo en cada sync que toque
  hooks.

- **El índice de componentes del README pierde las letras acentuadas** ("vaco", "ttulo", "pgina"):
  lo arma el converter desde la primera línea del JSDoc y descarta lo que no es ASCII. Los
  `.prompt.md` sí llevan los acentos. Visto el 08/10/2026; no se tocó el converter.
- **El iframe de `previews/HeroSearch.tsx#MovilConHojaAbierta`** depende de que la card responda a
  `?story=`; si el harness cambia eso, la historia se vería vacía.

- **`design-sync-fonts.css` puede quedar desactualizado** si `tokens/css-vars.css` cambia y nadie
  corre el `cat` de arriba — ver la sección dedicada.
- **20 pantallas ya armadas en `templates/`** (los `.dc.html` del proyecto) dependen de
  `window.RentarUI` con esa capitalización exacta y de que los 32 componentes existan con estos
  nombres — no renombrar componentes ni cambiar `globalName` sin revisar esas plantillas primero.
- **(Histórico, 2026-09-22; desde el 2026-09-24 hay 0 floor cards)** 11 componentes seguían en floor card (`ActivityTimeline`, `AppShell`, `ConfirmActionModal`,
  `DataTable`, `EmptyState`, `NextBridgeProvider`, `PageHeader`, `PhotoGallery`,
  `RoleContextSwitcher`, `RoleSwitcher`, `ThemeProvider`) + los 3 "thin" de abajo — están para
  autorar cuando alguien tenga tiempo, no arrastran ningún problema urgente. `StatusTag` salió de
  esta lista (autorado en el sync de 2026-09-22, ver la sección de componentes genéricos). `AppShell`
  es floor card por una causa aparte al logo (crashea antes de llegar a renderizarlo, ver `firstErr`
  en `.render-check.json` si hace falta debuggearlo) — no confundir con el bug del logo de abajo.
- **`ThemeProvider` es de esta rama, no de `develop`** — si `feature/fundaciones-app` se mergea y
  alguien decide después que `ThemeProvider` no debería vivir en `apps/web`/`packages/ui` en
  producción (porque `apps/web/layout.tsx` arma su propio `ConfigProvider` a mano), avisar antes
  de borrarlo: sigue haciendo falta acá, para `cfg.provider`.
- **`docsDir` nunca se configuró** — los 32 `.prompt.md` se sintetizan solo desde `.d.ts` + JSDoc,
  ninguno matchea un doc real (`docs: 0/32 components matched`). Si en algún momento se arma
  documentación por componente, apuntar `cfg.docsDir`.
- **`cfg.buildCmd` (`npm run build:types --workspace=@rentar/ui`) es ahora obligatorio antes de
  cada sync** — ver la sección "Componentes genéricos" de abajo. Si se corre el converter sin
  regenerar `packages/ui/dist-types/` primero (o si ese directorio se borra y nadie lo regenera),
  el converter cae de vuelta al modo synth-desde-`src/`, que **silenciosamente vuelve a romper**
  `StatusTag`/`DataTable` (genérico sin clase `<...>`, `D`/`T` sueltos en el `.d.ts` — ver abajo).
  No hay ningún check automático que lo detecte; `resync.mjs` no corre `buildCmd` por vos, hay que
  correrlo a mano antes.
- **`cfg.dtsPropsFor.StatusTag`/`.DataTable` son uniones a mano, van a quedar desactualizadas
  solas** — si se agrega un dominio/estado nuevo a `packages/shared-types/src/status.ts`, o un
  campo nuevo a `DataTableColumn`, hay que actualizar el body de `dtsPropsFor` a mano (no hay forma
  de que el extractor lo derive automáticamente — ver la sección de abajo). Buscar
  `"StatusTag":` / `"DataTable":` en `.design-sync/config.json`.

## Componentes genéricos (`StatusTag<D>`, `DataTable<T>`) — por qué necesitan `dtsPropsFor`

Investigado a fondo en el sync de 2026-09-22 (pedido: "el card de StatusTag cae al fallback").
Root cause real, dos capas:

1. **Sin un `.d.ts` real compilado, el converter usa el modo synth-desde-`src/`** (porque
   `package.json` de `@rentar/ui` tiene `"types": "src/index.ts"` — código fuente, no un build).
   En synth mode, `propsBodyFor` (`.ds-sync/lib/dts.mjs`) nunca encuentra la interfaz `<Name>Props`
   como declaración nombrada (el `Project` de ts-morph solo carga el barrel `src/index.ts`, no cada
   `.tsx`) y cae a un fallback que **fuerza `generics: ''` sin importar si el componente es
   genérico** — de ahí `export interface StatusTagProps { domain: D; ... }` con `D` suelto (ni
   siquiera es el bug de "generic sin default" que sugería el pedido original — pasa igual con o
   sin default).
   **Fix**: se agregó `packages/ui/package.json#publishConfig.types` apuntando a
   `dist-types/index.d.ts` (un build de solo-declaraciones, `npm run build:types`, sin tocar
   `main`/`types` que sigue usando `apps/web`) + `cfg.buildCmd` en la config. `findTypesRoot`
   prefiere `publishConfig.types` sobre `types` — con esto el converter encuentra la interfaz real
   y SÍ preserva la cláusula `<D extends StatusDomain = StatusDomain>`.
2. **Aún con un `.d.ts` real, un genérico cuyos miembros referencian un tipo nombrado de OTRO
   paquete no queda resuelto** — `StatusDomainMap` (de `@rentar/shared-types`) nunca se importa en
   el `.d.ts` aplanado que emite el converter (solo agrega `import * as React from 'react'`, nada
   más), así que `status: StatusDomainMap[D]` queda como referencia colgante igual, aunque el
   `<D...>` de la interfaz ahora sí esté. Esto parece ser una limitación real del converter con
   genéricos + tipos externos, no algo resoluble solo con `publishConfig`.
   **Fix**: `cfg.dtsPropsFor.StatusTag`/`.DataTable` — body a mano con la unión ya resuelta a texto
   literal (mismo criterio que "types are fully resolved into body" que ya usa el converter para
   props que SÍ son unions). Pierde la correlación real domain↔status (en el componente real,
   `domain="propiedad"` limita `status` a `PropertyStatus`; en el `.d.ts` aplanado, `status` acepta
   cualquier string de cualquier dominio) — degradación aceptada y documentada, igual que el resto
   de "generics ... resolve to their structural shape" en los Known Limitations del skill.

**Si aparece el mismo síntoma en otro componente genérico nuevo**: primero confirmar que
`packages/ui/dist-types/` existe y está actualizado (`npm run build:types --workspace=@rentar/ui`)
y que el `.d.ts` ahí SÍ tiene la cláusula `<...>` — si la tiene pero el converter igual la pierde,
es la causa (2) y hace falta `dtsPropsFor`; si no la tiene ahí tampoco, revisar que
`publishConfig.types` siga apuntando bien.

## Logo roto en el bundle (`logo.src` undefined) — arreglado 2026-09-22

`packages/ui/src/assets/logo-rentar.svg` se importaba directo (`import logo from
'./logo-rentar.svg'`) y se leía como `logo.src`/`logo.width`/`logo.height` — funciona en Next
(devuelve `StaticImageData`), pero el build de esbuild de `/design-sync` usa el loader `dataurl` y
devuelve un string plano, así que `logo.src` quedaba `undefined` en 6 lugares (`AppShell` ×2,
`AuthLayout`, `Header` ×2, `Footer`) y el `<img>` salía sin fuente en las cards. Se agregó
`packages/ui/src/assets/logo.ts` (`LOGO.{src,width,height}`, normaliza los dos formatos — el
fallback de tamaño, 202×113, sale del `viewBox` del SVG) y los 6 usos leen de ahí. Verificado con
capturas del render check: el logo se ve bien en `Header`/`Footer`/`AuthLayout` (no son floor card,
así que es el render real). Es el único asset importado así en el paquete — si se agrega uno
nuevo con el mismo patrón (`import x from './algo.svg'` + `.src`), aplicar el mismo helper.

## `MoneyInput`: solo montos enteros (S4-14, 05/11/2026) — pendiente de subir

Aprobado por el PO. La API pública no cambió, pero sí el comportamiento:

- La coma tipeada no entra: aparece "Ingresá un monto entero, sin centavos", el valor queda como
  estaba y no entran más dígitos hasta borrar, reemplazar el monto o volver al campo.
- El punto tipeado es separador de miles y se descarta: "150.000" queda en $ 150.000. Al salir del
  campo, si un punto no separa grupos de 3 dígitos ("1000.5"), aparece "Revisá el monto: el punto separa
  miles" y el valor no cambia.
- Al pegar, "1.500" y "$ 2.500" pasan; "1000,5", "1000.5" y "1.500,00" no.
- Vaciar el campo lo deja vacío. Antes mostraba "$ 0" con el cursor adelante del cero y lo tipeado
  después quedaba multiplicado por 10. `onChange` sigue mandando 0.
- El componente renderiza el aviso debajo del input. Sin APIs exclusivas de React 19.

## Re-sync del 2026-11-05 (cierre del Sprint 4): verificado y NO subido

**La subida quedó bloqueada.** `finalize_plan` pasó, pero `write_files` respondió 403 desde el primer archivo:
"This design system moved to Claude. /design-sync can't send updates to Claude yet, so this upload stopped". No se
escribió nada: el proyecto y su `_ds_sync.json` siguen como antes. No reintentar con otro proyecto sin preguntar al PO.

Cuando se pueda volver a subir, correr el driver de nuevo. Sube `MoneyInput` (S4-14), `ActivityTimeline` (`dateFormat`
y el ejemplo "por las 2 partes"), `IndexBadge` (CAC y "Sin ajuste"), el bundle y los estilos: 178 archivos, 0 borrados.

- **Render check con Edge:** Chrome ya no está en esta máquina. `DS_CHROMIUM_PATH` con `msedge.exe`: 34 de 34, sin
  `bad`, `thin` ni variantes iguales.
- **React 18.3.1:** 33 de 34 tarjetas sin errores. `RoleSwitcher` queda vacía, igual que con React 19: no renderiza
  nada en ese entorno, no es una regresión. `MoneyInput` probado con tipeo en su tarjeta. En el bundle, 0 usos de
  `useEffectEvent` y de `React.use(`. No se probó en las plantillas: corren en la app, después de subir.
- **No correr `finalize_plan` con la terminal parada en `ds-bundle/`:** con `localDir` relativo busca
  `ds-bundle/ds-bundle`. Usar la ruta absoluta.

## `HistogramaCobros` (US-28, 02/12/2026): candidato a `@rentar/ui`, sin subir

El diseño "Reportes de cobros" lo marca como "Histograma: a construir en @rentar/ui". Por ahora vive en
`apps/web/src/components/reportes/HistogramaCobros.tsx` (con su `.module.css` y `LeyendaHistograma`):
pasarlo al paquete es un cambio del design system y se consulta antes con el PO. Si se aprueba, sumar
su tarjeta al catálogo y al bundle de `/design-sync`.

- Barras apiladas cobrado / pendiente / vencido con `--rentar-color-blue`, `--rentar-color-sky` y
  `--rentar-status-error-bg` + borde; eje desde $0 con escala "redonda"; mes en curso resaltado.
- En móvil (< 640 px) pasa a filas con barras horizontales, solo de los meses con períodos.
- Al imprimir mantiene los colores (`print-color-adjust: exact`) y la versión de escritorio.

## `PhotoGallery` y `Header` (09/12/2026): cambios de `@rentar/ui` con OK del PO, sin subir

- **`PhotoGallery` (BUG-15, SCRUM-255):** el `Image` de antd envuelve la foto en un `div` (`.ant-image`) sin
  alto, así que una foto más apaisada que 16:10 dejaba un hueco abajo del recuadro. `PhotoGallery.module.css`
  le da `width/height: 100%` a ese `div` (`.mainWrap :global(.ant-image)`). Sin cambios de API.
- **`Header` (SCRUM-257, "la campana visible en todo el sistema"):** `HeaderSession` suma `notifications?`
  (`HeaderNotifications`: `items`, `unreadCount`, `href`, `onSelect`, `onMarkAllRead`). Con sesión, la
  campanita (`NotificationBell`) va entre "Ir a mi panel" y el `UserMenu`; debajo de 992 px, al lado del menú
  hamburguesa. Sin la prop, el Header de siempre. `apps/web` la arma con `components/notificaciones/useCampanita`,
  el mismo hook que usa el panel. Nuevos `data-testid`: `header-notificaciones` y `header-notificaciones-movil`.
- Al volver a subir con `/design-sync`: sumar al catálogo la variante del Header con campanita.

## `SearchSidebarFilters`: "Aplicar filtros" siempre a la vista (09/12/2026), sin subir

- En una notebook (1366x768, 1440x800) el botón quedaba al final de la barra lateral de `/buscar` y había
  que scrollear todos los filtros para llegarle. Ahora el panel tiene encabezado ("Limpiar") y pie
  ("Aplicar filtros") fijos y un cuerpo con scroll propio (`<div className={styles.body}>` envuelve las
  secciones; el botón va dentro de `.footer`). En la variante `sidebar` el pie además es sticky contra el
  borde de abajo de la ventana, para cuando la barra todavía no se pegó al Header. El alto máximo lo pone
  quien lo contiene (`apps/web/src/components/buscar/Buscar.module.css`, `.sidebar`: columna flex con
  `max-height` = ventana menos Header). La variante `drawer` no cambia (el pie es el del Drawer).
  Sin cambios de API ni de `data-testid`. Consultar con el PO antes de subirlo con `/design-sync`.

## Sin dirección aproximada (10/12/2026), sin subir

- El front dejó de redondear la altura ("Rondeau al 400"): las tarjetas de `/buscar` y la landing muestran
  calle y altura ("Rondeau 480") y el detalle, la dirección con el piso, con o sin sesión (US-41). Era solo
  cosmético (el back manda la altura sin token) y confundía. En `@rentar/ui` solo cambian comentarios de
  `PropertyCardBusqueda` (la prop `address` no cambia); el preview de `PropertyCard` usa "Rondeau 480". Los
  templates de Claude Design ("Búsqueda de propiedades", "Detalle de propiedad", "Flujo de solicitudes")
  todavía muestran "Rondeau al 400" y el texto "Mostramos la cuadra…": actualizarlos al sincronizar.

## `StatusTag`: dominios `identidad` y `verificacion` (22/12/2026), aprobado por el PO el 23/12/2026, sin subir

- US-45 a US-47. `StatusDomain` (`@rentar/shared-types/status.ts`) suma `identidad` (`sin_acreditar`
  "Sin acreditar" neutral, `pendiente` "En revisión" warning, `aprobada` "Acreditada" success,
  `rechazada` "Rechazada" error) y `verificacion` (`pendiente` "Pendiente", `aprobada` "Aprobada",
  `rechazada` "Rechazada"), con sus entradas en `tokens/status-meta.ts`. Solo se agregan dominios: los
  existentes no cambian. El catálogo `/design-system` los muestra. Las pantallas que los usan (bloque
  "Identidad" de Mi perfil y "Verificaciones" del admin) no tienen diseño en Claude Design: siguen el
  estilo de Mi perfil y de "Uso de la plataforma".

## `StatusTag`: estados `en_revision` y `rechazada` del dominio `propiedad` (23/12/2026), aprobado por el PO el 23/12/2026, sin subir

- US-02 con US-48. `PropertyStatus` suma `en_revision` ("En revisión", neutral, reloj) y `rechazada`
  ("Rechazada", error, cruz). "En revisión" va en neutral y no en warning a propósito: las indicaciones
  del back piden un color distinto del de "Pausada" (warning), y no es algo que el locador decidió. Los
  cuatro estados de antes no cambian. El catálogo `/design-system` los muestra. Las pantallas que los
  usan (Mis propiedades, el detalle y la edición) no tienen diseño para estos casos en Claude Design.
