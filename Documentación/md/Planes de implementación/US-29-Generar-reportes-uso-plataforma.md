# Plan de implementación: US-29 Generar y emitir reportes de uso de la plataforma

## Objetivo y alcance

Implementar únicamente el backend de reportes de uso de RentAR, con agregados seguros de actividad, embudo, indicadores de beneficios esperados, exportación CSV y los datos necesarios para que una implementación frontend posterior genere el PDF.

El alcance de esta implementación incluye:

- backend Express como única frontera de datos;
- consultas agregadas en PostgreSQL, sin descargar filas operativas para agregarlas en Node;
- instrumentación mínima de eventos para métricas que hoy no tienen historial;
- rutas exclusivas para usuarios con rol `administrador`;
- exportación CSV generada en backend mediante la misma interfaz compartida con US-28.

No se implementan la página administrativa, los gráficos del frontend ni la generación del archivo PDF en esta etapa. El backend devuelve un DTO agregado estable que permitirá que el frontend implemente el PDF más adelante sin recalcular métricas.

El reporte no muestra montos, medios de pago, nombres, correos, direcciones, solicitudes individuales ni datos de firma por persona. El total de pagos es una cantidad, nunca un importe.

## 1. Evidencia y brechas del estado actual

Ya existen:

- Rol `administrador` en `supabase/seed.sql` y middleware genérico `requireRole('administrador')`.
- `usuario` y `usuario_x_rol` para cuentas y permisos.
- `inmueble.estado_alquiler` y `inmueble.activo` para conocer el estado actual de publicación.
- `contrato.estado`, `contrato.activo` y su ciclo de firma DocuSign.
- `solicitud.fecha_creacion`, `fecha_respuesta` y `id_estado_solicitud`.
- `cobro.fecha_cobro` para contar pagos por mes sin exponer montos.
- `contrato_x_usuario.fecha_firma`, `garante.fecha_firma`, `contrato.docusign_enviado_en` y el webhook de firma.
- API JSON y CSV para US-28; PDF de esa US se plantea desde frontend.

Brechas verificadas:

- No hay rutas backend de administración para reportes ni una página administrativa; la página queda fuera de este alcance.
- No hay registro de visitantes que realizaron búsquedas ni identificador de visita anónima.
- `usuario` no tiene fecha de alta y `inmueble` no tiene fecha de publicación/alta.
- `solicitud.fecha_respuesta` se actualiza al responder, pero no es una columna semántica exclusiva para aceptación ni un historial append-only.
- El contrato pasa a vigente en `completar_contrato`, pero no conserva una fecha estable de firma completa propia.
- No hay DTO, endpoint, agregación mensual, embudo ni exportación de US-29.
- La web no declara una biblioteca de gráficos o generación de PDF para reportes; ambas decisiones quedan fuera de esta implementación backend.

Por estas brechas no se pueden reconstruir todos los seis meses anteriores con precisión solo desde las tablas actuales. La migración debe preservar las fechas existentes que sí sean recuperables y dejar como desconocida la historia no registrada; nunca asignar a datos viejos la fecha de despliegue como si fuera fecha real de creación.

## 2. Definiciones de métricas

Todas las fechas se agrupan en meses calendario de `America/Argentina/Cordoba`. El periodo predeterminado contiene el mes actual y los cinco anteriores.

### Totales históricos

- `usuarios_registrados`: cantidad total de filas de `usuario`; no incluye nombres, correo ni identificadores.
- `propiedades_publicadas`: cantidad actual de inmuebles activos cuyo estado de publicación sea `publicado` o `publicado/alquilado`.
- `contratos_vigentes`: cantidad actual de contratos activos con estado vigente (`estado = 2`).
- `pagos_procesados_mes`: cantidad de filas de `cobro` cuya `fecha_cobro` cae en el mes actual. No sumar ni devolver `monto`.

### Actividad mes a mes

La serie contiene seis meses, incluso los meses sin actividad:

- `altas`: usuarios con `created_at` o evento de alta en el mes;
- `publicaciones`: eventos de primera publicación o republicación en el mes;
- `contratos_firmados`: eventos de transición completada a contrato vigente en el mes.

La variación para cada métrica compara el mes más reciente mostrado con el mes calendario anterior:

- si ambos valores son cero, variación `0`;
- si el mes anterior es cero y el actual es positivo, variación `null` y etiqueta “Sin base de comparación”;
- en los demás casos: `(actual - anterior) / anterior * 100`, redondeado a dos decimales.

Si el mes actual está incluido, mostrar barras reales parciales y el texto `Mes incompleto: N de D días`. No extrapolar ni proyectar.

### Beneficios esperados

- `dias_promedio_aceptacion_a_firma`: promedio de días entre la fecha de aceptación de la solicitud vinculada y la fecha de firma completa. Incluir contratos con ambas fechas válidas y no negativas; devolver `null` y cantidad de casos válidos si la muestra está vacía.
- `porcentaje_firma_remota`: contratos firmados en los seis meses con al menos una firma remota, sobre el total de contratos firmados en esos seis meses. Devolver `0` si el denominador es cero y exponer numerador/denominador para contexto.

La firma remota se cuenta desde un dato persistido en el evento de firma completa, no se infiere de la IP ni de información individual expuesta al administrador. Con el flujo actual, la evidencia será que el contrato completó un sobre de DocuSign. Si en el futuro se admite firma presencial u otro proveedor, el evento conservará el método sin cambiar el contrato HTTP.

### Embudo del período

El embudo utiliza las mismas seis fechas de actividad del reporte y presenta cantidades por etapa:

1. `visitantes_buscaron`: sesiones de visitante distintas con al menos una búsqueda exitosa;
2. `usuarios_registrados`: usuarios distintos registrados en el periodo;
3. `usuarios_con_solicitud`: usuarios locatarios distintos que enviaron una solicitud;
4. `solicitudes_aceptadas`: solicitudes que pasaron a estado aceptada;
5. `contratos_firmados`: contratos cuya firma completa ocurrió en el periodo;
6. `contratos_con_garante`: contratos firmados en el periodo con uno o más garantes asociados.

Son cantidades por etapa, no tasas de conversión individualizadas. El DTO puede incluir porcentajes entre etapas, calculados solo si el denominador anterior es mayor a cero. No se debe intentar reconstruir identidades cruzadas entre una visita anónima y un usuario registrado.

## 3. Cambios de base de datos

Crear una migración nueva, por ejemplo `20261203000000_us29_reportes_uso.sql`.

La migración debe asegurar el rol `administrador` con un `INSERT ... ON CONFLICT (descripcion) DO NOTHING` y crear la RPC restringida `provisionar_administrador_inicial(auth_user_id, email)`. La RPC valida que el correo sea exactamente `admin@rentar.com`, crea o vincula el perfil `usuario` (nombre visible `Administrador`, email y UUID de Auth) y asigna `usuario_x_rol` dentro de una transacción. Debe ser idempotente y ejecutable solo por `service_role`; no recibe ni almacena contraseñas.

La cuenta inicial solicitada (`admin@rentar.com`, contraseña inicial `Admin123`) se aprovisiona mediante un script backend idempotente posterior a la migración, usando `supabase.auth.admin.createUser` para que la contraseña quede administrada y hasheada por Supabase Auth; luego llama a la RPC para crear el perfil y asignar el rol. El script debe fallar si detecta un entorno de producción y las credenciales se limitan al seed local de desarrollo. No insertar `Admin123` en `auth.users`, `usuario.contrasena`, una función SQL ni una migración versionada: la tabla `usuario` no es la fuente de credenciales. Cualquier uso fuera de desarrollo requiere una contraseña fuerte configurada fuera del repositorio y rotación inmediata.

### Fechas faltantes

1. Agregar `usuario.created_at TIMESTAMPTZ` con `DEFAULT now()` para altas nuevas. Mantenerlo nullable hasta resolver perfiles legacy sin fecha.
2. Intentar backfill de `usuario.created_at` desde `auth.users.created_at` usando `auth_user_id`, solo para asociaciones válidas. Dejar en `NULL` los perfiles sin correspondencia; el reporte marca los meses históricos incompletos.
3. Agregar `inmueble.publicado_en TIMESTAMPTZ` nullable. Para nuevas propiedades, asignarlo al crear la publicación; no backfillear fechas inventadas.
4. Agregar `solicitud.aceptada_en TIMESTAMPTZ` nullable. Al transición a estado aceptado, asignar `now()` de forma atómica; para las aceptaciones históricas se puede copiar `fecha_respuesta` si el estado actual sigue siendo aceptada.
5. Agregar `contrato.firmado_completo_en TIMESTAMPTZ` y `contrato.firmado_remotamente BOOLEAN NOT NULL DEFAULT false`. La RPC `completar_contrato` los asigna en la misma transacción que cambia el estado a vigente, tomando como fecha de firma la mayor `fecha_firma` de los firmantes requeridos. El valor remoto se deriva del sobre DocuSign validado por el webhook.
6. Los registros preexistentes con evidencia completa pueden backfillearse desde `fecha_firma` de locador, locatario y garantes, y `docusign_enviado_en`. Si no puede determinarse la fecha/método con certeza, conservar `NULL`/`false` y excluirlos de los indicadores que dependan de esa evidencia.

### Registro de eventos mínimos

Crear `public.plataforma_uso_evento` append-only con:

- `id BIGSERIAL PRIMARY KEY`;
- `tipo VARCHAR(40)` con valores controlados: `busqueda_exitosa`, `usuario_registrado`, `propiedad_publicada`, `solicitud_enviada`, `solicitud_aceptada`, `contrato_firmado`;
- `ocurrido_en TIMESTAMPTZ NOT NULL`;
- `clave_evento VARCHAR(200) NOT NULL UNIQUE` para idempotencia;
- `visitante_hash CHAR(64) NULL` solo en búsquedas;
- referencias nullable a `id_usuario`, `id_inmueble`, `id_solicitud`, `id_contrato`, con reglas de borrado compatibles con retención;
- `firma_remota BOOLEAN NULL` y `tiene_garante BOOLEAN NULL` solo para `contrato_firmado`.

No guardar email, nombre, DNI, dirección, IP, user-agent, texto de búsqueda, ingreso, alquiler, monto del cobro, archivo, token ni payload de DocuSign. La tabla activa RLS, no tiene políticas para `anon` ni `authenticated`, revoca permisos generales y concede acceso solo a `service_role`.

Índices sugeridos:

```sql
CREATE INDEX idx_plataforma_uso_tipo_fecha
  ON public.plataforma_uso_evento (tipo, ocurrido_en DESC);
CREATE INDEX idx_plataforma_uso_fecha
  ON public.plataforma_uso_evento (ocurrido_en DESC);
CREATE INDEX idx_plataforma_uso_contrato
  ON public.plataforma_uso_evento (id_contrato)
  WHERE id_contrato IS NOT NULL;
```

La política de retención de identificadores se debe acordar con el PO. Recomendación: conservar eventos identificables solo el tiempo necesario para los reportes y eliminar o anonimizar referencias tras 13 meses; mantener únicamente agregados mensuales si el producto necesita historia más larga.

### Origen de los eventos

- `usuario_registrado`: trigger de inserción sobre `usuario`, con `created_at`.
- `propiedad_publicada`: trigger cuando una propiedad entra por primera vez en estado publicable y eventos explícitos de republicación si se requiere contarlas como nuevas publicaciones.
- `solicitud_enviada`: trigger de inserción sobre `solicitud`.
- `solicitud_aceptada`: trigger de transición de estado hacia aceptada; registrar una sola vez por ciclo de aceptación y actualizar `aceptada_en`.
- `contrato_firmado`: insertar dentro de `completar_contrato`, en la misma transacción del cambio a vigente. Registrar fecha completa, `firmado_remotamente` y si existe al menos un garante. La idempotencia del webhook y `clave_evento` evitan duplicados.
- `busqueda_exitosa`: frontend envía evento solo después de una búsqueda iniciada por una acción real de la persona y con resultados HTTP válidos. El cliente genera un ID aleatorio de primera parte; la API almacena solo su hash HMAC y no la dirección IP. Aplicar deduplicación por visitante/ventana y limitación de frecuencia.

## 4. Contrato HTTP

Todas las rutas administrativas requieren `authenticateGateway` y `requireRole('administrador')`. No se acepta un ID de administrador enviado por el cliente.

### `GET /api/v1/admin/reportes/uso`

Devuelve un único agregado completo para evitar múltiples round-trips:

```json
{
  "success": true,
  "data": {
    "generado_en": "2026-12-02T15:00:00Z",
    "periodo": {
      "desde": "2026-07",
      "hasta": "2026-12",
      "dias_transcurridos_mes_actual": 2,
      "dias_totales_mes_actual": 31,
      "mes_actual_incompleto": true,
      "datos_historicos_incompletos": true
    },
    "totales": {
      "usuarios_registrados": 250,
      "propiedades_publicadas": 90,
      "contratos_vigentes": 32,
      "pagos_procesados_mes": 28
    },
    "actividad": {
      "variaciones": {
        "altas_pct": 10.5,
        "publicaciones_pct": null,
        "contratos_firmados_pct": -4.25
      },
      "meses": []
    },
    "beneficios": {
      "dias_promedio_aceptacion_a_firma": 8.4,
      "casos_con_fechas_validas": 12,
      "contratos_firma_remota": 10,
      "contratos_firmados": 12,
      "porcentaje_firma_remota": 83.33
    },
    "embudo": {
      "visitantes_buscaron": 800,
      "usuarios_registrados": 40,
      "usuarios_con_solicitud": 25,
      "solicitudes_aceptadas": 15,
      "contratos_firmados": 12,
      "contratos_con_garante": 9
    }
  }
}
```

La respuesta solo incluye cifras agregadas. `datos_historicos_incompletos` permite explicar que los eventos anteriores a la instrumentación no están disponibles; no completar meses ausentes con estimaciones.

### `GET /api/v1/admin/reportes/uso/csv`

- Reutiliza el mismo reporte agregado y filtros/rango que JSON.
- Devuelve todas las métricas y series mensuales del DTO, sin información por persona.
- Usa el exportador CSV compartido con US-28: UTF-8 con BOM, separador `;`, escape de comillas y filename `rentar-reporte-uso-YYYY-MM.csv`.
- `Content-Type: text/csv; charset=utf-8` y `Content-Disposition: attachment`.

### `POST /api/v1/eventos/uso/busqueda`

Endpoint público de instrumentación, separado de los endpoints administrativos:

- recibe un identificador aleatorio de visitante y una clave idempotente; no recibe query, IP ni user-agent;
- aplica validación estricta, rate limit por ventana y deduplicación del mismo visitante;
- calcula HMAC con una clave del backend y persiste solo el hash;
- responde `202` si registra o deduplica el evento, `400` si el cuerpo es inválido y `429` si excede el límite;
- no devuelve ni revela el hash guardado.

La instrumentación backend queda lista con esta ruta. El cliente web deberá llamarla tras una búsqueda exitosa en una etapa posterior; hasta esa integración, `visitantes_buscaron` queda en cero y el reporte indica esa fuente como no instrumentada.

Estados para ambos endpoints: `200`, `401`, `403`, `400` ante rango inválido si se habilitan filtros y `500` ante error interno. Para la primera versión, el rango queda fijo en los últimos seis meses y no requiere parámetros.

### PDF

La generación del archivo PDF y su interfaz quedan fuera de esta implementación, que se limita al backend. El backend debe devolver el DTO agregado completo desde `GET /uso`; una etapa frontend posterior podrá componer su PDF con esos mismos valores. No crear endpoint PDF ni depender de clases React en `apps/api`.

## 5. Clases y métodos backend

### `ReporteUsoController`

Archivo propuesto: `apps/api/src/controllers/reporte-uso.controller.ts`.

- `obtener(req, res, next)`: toma el usuario autenticado del middleware, llama al service y envuelve el DTO en `ApiResponse`.
- `exportarCsv(req, res, next)`: solicita el mismo DTO al service, pasa el resultado al generador CSV y responde con headers de descarga. No vuelve a consultar tablas por separado.
- `parsearRango(query)`: valida parámetros opcionales si se habilita rango personalizado; rechaza fechas incompletas, meses inválidos y rangos mayores al máximo acordado.

### `ReporteUsoService`

Archivo propuesto: `apps/api/src/services/reporte-uso.service.ts`.

- `obtenerReporte(now?)`: fija una única fecha de corte, define los seis meses, consulta una única agregación del repository y ensambla respuesta, variaciones, estado de mes incompleto y calidad histórica.
- `normalizarPeriodo(now)`: calcula `desde`, `hasta`, días transcurridos y días totales en la zona horaria del producto, sin depender de la zona local del servidor.
- `calcularVariacion(actual, anterior)`: aplica las reglas de cero y `null` definidas para la comparación mensual.
- `validarAgregados(raw)`: verifica que existan exactamente seis meses, valores enteros no negativos y denominadores válidos; falla con error interno controlado ante datos imposibles.
- `construirIndicadores(raw)`: normaliza el promedio, el porcentaje de firma remota y los tamaños de muestra; no calcula montos ni expone identificadores.
- `construirEmbudo(raw)`: mapea las seis etapas y calcula tasas opcionales sin dividir por cero.
- No arma CSV ni replica escapado; entrega el DTO agregado al controller, que lo adapta al documento común de exportación.

### `ReporteUsoRepository`

Archivo propuesto: `apps/api/src/repositories/reporte-uso.repository.ts`.

- `obtenerReporteAgregado(desde, hasta, mesActual)`: llama a una RPC `obtener_reporte_uso_plataforma` que devuelve totales históricos, seis buckets mensuales, indicadores de beneficios y etapas del embudo en una respuesta. La consulta corre en PostgreSQL y no transfiere eventos individuales a Node.
- `registrarBusqueda(visitorId, occurredAt?)`: calcula el HMAC del identificador aleatorio recibido, valida formato y deduplicación, e inserta el evento mediante función SQL segura. Nunca persiste el identificador original.

### Interfaz compartida `ICsvReportExporter`

Archivos propuestos:

- `apps/api/src/services/reportes/csv/csv-report.dto.ts`;
- `apps/api/src/services/reportes/csv/csv-report-exporter.ts`;
- `apps/api/src/services/reportes/csv/reporte-cobros-csv.mapper.ts`;
- `apps/api/src/services/reportes/csv/reporte-uso-csv.mapper.ts`.

El contrato de exportación es independiente del dominio:

```ts
export type CsvCell = string | number | boolean | null;

export interface CsvReportSection {
  title: string | null;
  headers: string[];
  rows: CsvCell[][];
}

export interface CsvReportDocument {
  filename: string;
  sections: CsvReportSection[];
}

export interface ICsvReportExporter {
  exportar(document: CsvReportDocument): { buffer: Buffer; filename: string };
}
```

Métodos de las clases y adaptadores:

- `CsvReportExporter.exportar(document)`: serializa cada sección con configuración común, agrega BOM UTF-8, separador `;` y retornos CRLF; devuelve buffer y nombre de archivo.
- `CsvReportExporter.validarDocumento(document)`: comprueba que cada fila tenga la misma cantidad de celdas que encabezados y que el nombre de archivo no incluya rutas ni caracteres de control.
- `CsvReportExporter.serializarCelda(value)`: convierte `null` en campo vacío, escapa delimitadores, comillas y saltos de línea, y neutraliza prefijos de fórmula (`=`, `+`, `-`, `@`, tabulador) en texto. Los datos numéricos conservan su formato.
- `ReporteUsoCsvMapper.toDocument(reporte)`: adapta el DTO de US-29 a secciones de totales, actividad, beneficios y embudo; solo números agregados, sin PII ni montos.
- `ReporteCobrosCsvMapper.toDocument(reporte)`: refactoriza el generador actual de US-28 para producir el mismo `CsvReportDocument`, conservando las columnas actuales del histograma.

`ReporteUsoController.exportarCsv` y `ReporteCobroController.csv` usan la misma implementación de `ICsvReportExporter`, cada uno con su adaptador de dominio. El exportador común no consulta base ni decide qué métricas pertenecen a cada informe. De este modo, formato, codificación, escape, separador y headers quedan uniformes sin acoplar US-28 a US-29.

### `EventoUsoRepository` (opcional si se separa la escritura analítica)

Archivo propuesto: `apps/api/src/repositories/evento-uso.repository.ts`.

- `registrarBusqueda(visitorHash, fecha)`: inserta una búsqueda con clave idempotente y rechaza hashes mal formados.
- `registrarEventoDeDominio(evento)`: solo se usa si una operación de dominio no puede registrar el evento con trigger/RPC; valida tipo permitido y claves de referencia.

Decisión recomendada: los eventos derivados de usuario, propiedad, solicitud y contrato se registran en triggers/RPC de la misma transacción. Mantener en Node únicamente el ingreso de la búsqueda anónima.

### `EventoUsoController`

Archivo propuesto: `apps/api/src/controllers/evento-uso.controller.ts`.

- `registrarBusqueda(req, res, next)`: valida el identificador aleatorio y la clave idempotente, delega el registro al service y responde `202` sin devolver datos persistidos.

### `EventoUsoService`

Archivo propuesto: `apps/api/src/services/evento-uso.service.ts`.

- `registrarBusqueda(visitorId, idempotencyKey)`: valida formato y longitud, aplica reglas de deduplicación y rate limit, calcula un HMAC con secreto del servidor y solicita la inserción.
- `crearVisitorHash(visitorId)`: genera el hash pseudónimo de ámbito de analítica; no registra ni devuelve el identificador original en logs.

### `AdministradorBootstrapService`

Archivo propuesto: `apps/api/src/services/admin-bootstrap.service.ts`, invocado por un script explícito de desarrollo, nunca por el arranque normal de la API.

- `crearAdministradorInicial(email, password)`: valida que el entorno sea local/desarrollo, busca o crea la identidad en Supabase Auth con `auth.admin`, y luego llama a la RPC migrada para crear/vincular el perfil y asignar `administrador`.
- `verificarConfiguracionSegura()`: rechaza ejecución si `NODE_ENV=production`, si falta una variable de confirmación de seed local o si la cuenta objetivo no coincide con la allowlist `admin@rentar.com`.
- `provisionarPerfil(authUserId, email)`: llama a la RPC idempotente; si falla después de crear Auth, un reintento vincula el perfil existente en vez de crear otra identidad.

El password de desarrollo `Admin123` se pasa al script solo en el perfil local solicitado y no se escribe en la migración ni en logs. La cuenta debe rotarse antes de cualquier ambiente compartido.

## 6. Funciones PostgreSQL

### `obtener_reporte_uso_plataforma`

RPC de solo lectura y solo invocable por `service_role`:

- recibe inicio/fin de periodo y el mes actual;
- calcula los cuatro totales históricos con agregados `COUNT`;
- genera siempre los seis meses con `generate_series` y joins a eventos agregados por mes;
- calcula altas, publicaciones y contratos firmados por mes;
- calcula solicitudes aceptadas y tiempo entre aceptación y firma con `solicitud.id_contrato`/`contrato.id_solicitud`;
- cuenta contratos remotos y con garante sin seleccionar datos personales;
- cuenta visitantes distintos desde `visitante_hash`;
- devuelve solo números y etiquetas de periodo, nunca filas de evento o entidades;
- usa índices por tipo y timestamp, y filtros de fechas sargables;
- no incluye `cobro.monto`, medios, nota, `comprobante_storage_path` ni referencias de usuario en su retorno.

### Escritura transaccional

- El trigger de solicitud genera `solicitud_aceptada` solo cuando el estado cambia efectivamente a aceptada; la aceptación de una solicitud ya aceptada no duplica el evento.
- La función `completar_contrato` inserta el evento antes de terminar su transacción; si falla la activación del contrato, tampoco queda el evento.
- Alta de usuario y publicación deben quedar ligados a la transacción que crea el registro.
- Las funciones de inserción revocan `PUBLIC`, `anon` y `authenticated`, conceden solo a `service_role` y son idempotentes.

## 7. Frontera con el frontend (fuera de alcance)

Esta US se implementa solo en `apps/api` y `supabase`. El frontend futuro consumirá `GET /api/v1/admin/reportes/uso`, descargará CSV desde su endpoint y generará el PDF usando el DTO JSON. Esta etapa no crea páginas, componentes, hooks, navegación, clientes HTTP ni exportación PDF. La ruta backend sigue protegida aunque el control visual de acceso se implemente después.

## 8. Seguridad y privacidad

- Todas las consultas administrativas pasan por `authenticateGateway` + `requireRole('administrador')`.
- No crear una ruta para que un usuario se asigne el rol administrador. La asignación queda restringida a seed/operación controlada.
- RLS activo en la tabla de eventos y ninguna política de lectura pública.
- Prohibir `SELECT *` en los métodos de reporte; usar exclusivamente agregación SQL.
- Los DTOs, CSV y PDF no incluyen PII, direcciones, importes, medios de pago, notas, IDs internos ni eventos individuales.
- La búsqueda anónima usa identificador aleatorio first-party y hash HMAC en servidor; no fingerprinting, IP, user-agent ni consulta escrita.
- Registrar auditoría mínima del acceso administrativo (actor, fecha, endpoint) solo si la política de privacidad del producto lo permite; no registrar el contenido completo del reporte.
- Agregar límite de frecuencia al ingreso de eventos anónimos para que no se pueda inflar el embudo fácilmente.

## 9. Pruebas

### Unitarias de `ReporteUsoService`

- periodo contiene exactamente seis meses y respeta zona horaria argentina;
- mes actual reporta días transcurridos/días totales y no proyecta valores;
- variación con anterior cero devuelve `null` o `0` según las reglas;
- actividad mensual rellena meses sin eventos con ceros;
- promedio acepta solo contratos con aceptación y firma válidas;
- porcentaje remoto usa solo contratos firmados como denominador;
- embudo cuenta entidades distintas por definición y no divide por cero;
- DTO y CSV no incluyen importes ni identificadores internos;
- agregados inválidos producen error controlado.

### Integración API y base de prueba

- sin token devuelve `401`;
- locador/locatario reciben `403`; administrador autorizado recibe `200`;
- usuario no puede asignarse el rol llamando al endpoint;
- doble evento/reintento de webhook no duplica contratos firmados;
- aceptación repetida no duplica solicitudes aceptadas;
- búsqueda anónima con el mismo visitante se deduplica dentro de la ventana acordada;
- el mes actual devuelve la nota de periodo incompleto;
- el reporte no devuelve correos, direcciones, nombres, montos ni notas de cobro;
- la RPC es ejecutable solo con `service_role`;
- registros previos sin timestamp se marcan incompletos y no se asignan falsamente al mes de migración;
- CSV contiene exactamente los datos del DTO de reporte.

Las pruebas de acceso, contrato JSON y CSV se ejecutan contra la API. Las pruebas de interacción del panel y el PDF quedan para la etapa frontend y no bloquean el criterio de terminado backend.

## 10. Secuencia de implementación

1. Confirmar con PO la definición de “visitante”, periodo del embudo y retención de identificadores pseudónimos.
2. Confirmar qué meses históricos podrán reconstruirse desde Auth y los datos de firma existentes.
3. Crear migración para timestamps, `plataforma_uso_evento`, índices, RLS, permisos y triggers.
4. Actualizar alta de usuario, publicación, aceptación y `completar_contrato` para persistir fechas/eventos transaccionalmente.
5. Añadir registro de búsqueda exitosa con identificador de primera parte anonimizado.
6. Crear DTOs, RPC agregada y `ReporteUsoRepository`.
7. Implementar `ReporteUsoService`, fórmulas, estado incompleto y validación de datos.
8. Implementar exportación CSV desde el mismo DTO.
9. Crear controller, router administrativo, `requireRole('administrador')` y OpenAPI.
10. Refactorizar el CSV de US-28 para implementar el mismo contrato `ICsvReportExporter` y sus adaptadores.
11. Agregar el bootstrap local del administrador (`admin@rentar.com` / `Admin123`) con guard de entorno y asociación idempotente al rol.
12. Agregar pruebas unitarias, integración y escenarios de privacidad.
13. Actualizar `docs/api-endpoints.md` y `docs/HANDOFF-BACKEND.md` con endpoints, métricas, permisos y límites de historia.

## 11. Criterio de terminado

- Solo administradores autenticados pueden consultar/descargar el reporte en los endpoints.
- Los cuatro totales históricos usan definiciones verificables y los pagos solo se cuentan, nunca se suman.
- La serie muestra seis meses, sus variaciones y la nota exacta de mes incompleto.
- El tiempo promedio y porcentaje remoto documentan denominadores y tamaño de muestra.
- El embudo incluye las seis etapas con medición anónima respetuosa de privacidad.
- Los eventos necesarios se registran sin duplicación y con origen/fecha confiables.
- La información histórica desconocida se declara; no se inventan timestamps previos.
- JSON y CSV contienen los mismos agregados y ningún dato personal o financiero sensible; PDF queda como consumidor futuro del DTO, fuera del backend.
- US-28 y US-29 comparten interfaz y serializador CSV, con adaptadores separados para sus estructuras de reporte.
- La migración crea/asegura el rol administrador; el script local idempotente crea la identidad Supabase Auth y vincula el perfil, sin almacenar la contraseña en SQL.
- OpenAPI, RLS, privilegios y pruebas cubren el contrato administrativo.
