# Modificación de User Stories: verificación de identidad y de propiedades

Fecha: 11/12/2026. Estado: definido, en implementación.

Un administrador pasa a aprobar o rechazar dos cosas: la identidad de los usuarios (con las fotos del
DNI) y el alta de las propiedades (con un documento de titularidad). Este documento reúne los cambios
en las US existentes y las US nuevas. Los mismos textos ya están en los archivos de
[`Documentación/md/US/`](../Documentación/md/US/); si algo cambia, hay que actualizar los dos lugares.

## Cómo funciona

1. El usuario se registra. Todavía no hay nada para revisar.
2. Carga el frente y el dorso del DNI, al terminar el registro o desde su perfil. Ahí se genera la
   solicitud de verificación.
3. El administrador la aprueba o la rechaza con un motivo. Con la identidad acreditada, el usuario puede
   publicar propiedades y solicitar alquileres.
4. Al registrar una propiedad, adjunta la documentación de titularidad. La propiedad queda en revisión.
5. El administrador la aprueba y la propiedad toma el estado que el locador eligió en el alta (publicada
   o pausada), o la rechaza con un motivo.
6. Si hay un rechazo, el usuario corrige y reenvía. Se reabre la misma solicitud, no se crea otra.

**Estados de la identidad:** sin acreditar, en revisión, acreditada, rechazada.
**Estados de validación de una propiedad:** en revisión, aprobada, rechazada.

Qué puede hacer el locador con cada propiedad:

| Estado | Publicar o pausar | Modificar | Eliminar | Reenviar |
| --- | --- | --- | --- | --- |
| En revisión | No | No | No | No |
| Rechazada | No | Sí | Sí | Sí |
| Aprobada | Sí | Sí | Sí | No hace falta |

Para una propiedad aprobada siguen valiendo las reglas actuales: si está alquilada, no se puede modificar
ni eliminar.

## Decisiones

| Tema | Decisión |
| --- | --- |
| Qué habilita a publicar o solicitar | La identidad aprobada. No alcanza con haber cargado el DNI. |
| Propiedades que ya existen | Se consideran aprobadas, sin pedir documentación de titularidad. Para las nuevas es obligatoria. |
| Usuarios que ya existen | También tienen que acreditar la identidad para publicar una propiedad nueva, cambiar la dirección de una existente o enviar una solicitud nueva. Los contratos, publicaciones y solicitudes en curso no se tocan. |
| Documento de titularidad | Un solo campo de archivos, sin indicar el tipo. Lo evalúa el administrador. |
| Cambio de nombre, apellido, DNI o dirección | Requiere una nueva aprobación. No se pueden cambiar mientras hay una revisión en curso. |
| Reenvío después de un rechazo | Reabre la misma solicitud. Hay una sola por usuario y una sola por propiedad. Se conservan la cantidad de envíos y el último motivo de rechazo. |
| Garantes | No tienen cuenta, así que no acreditan identidad. |
| Suspender o reactivar cuentas | Fuera de este alcance. |

**Límites:** 5 MB por archivo, tanto para las fotos del DNI como para la titularidad (hasta 5 archivos), y
500 caracteres para el motivo de rechazo. Los 5 MB son el mismo límite que ya usan los contratos y las
garantías. Los archivos se suben directo a Supabase Storage, sin pasar por la API.

La numeración nueva sigue a la última US de Jira, la US-44. El Mapa de pantallas usa "US-44 y US-45" para la
administración de cuentas, pero es una numeración propia del mapa (ver las equivalencias en
[`HANDOFF-BACKEND.md`](HANDOFF-BACKEND.md), sección 11).

El orden en que se desarrollan y el estado de cada una están en [`orden_desarrollo.md`](orden_desarrollo.md).

## Épica nueva

Pendiente de pasar a la lista de épicas del Sprint 0.

- **Gestionar verificaciones:** Como administrador del sistema quiero poder revisar y aprobar o rechazar la
  identidad de los usuarios y la titularidad de las propiedades para que solo operen en la plataforma
  personas y propiedades acreditadas.

Agrupa las cuatro US nuevas: US-45, US-46, US-47 y US-48. Las US existentes que se modifican siguen en la
épica que ya tienen.

No se suma a "Administrar usuarios" porque esa épica trata sobre crear y gestionar cuentas y roles, y la
verificación también alcanza a las propiedades. Tampoco a "Gestionar solicitudes de alquiler", que es entre
locador y locatario, sin intervención del administrador.

## 1. Modificaciones en las US existentes

No cambian US-29 (reportes de uso), US-34 (buscar propiedades) ni US-41 (detalle de una propiedad): solo
toman en cuenta propiedades publicadas, y una propiedad sin aprobar nunca llega a ese estado.

| US | Nombre | Qué cambia |
| --- | --- | --- |
| [US-01](../Documentación/md/US/US-01-Registrar-mis-propiedades.md) | Registrar mis propiedades | Para registrar una propiedad hace falta la identidad acreditada y un documento de titularidad. La propiedad se publica recién cuando un administrador la aprueba. |
| [US-02](../Documentación/md/US/US-02-Consultar-mis-propiedades.md) | Consultar mis propiedades | El locador distingue una propiedad en revisión o rechazada de una que pausó él mismo. |
| [US-03](../Documentación/md/US/US-03-Modificar-mis-propiedades.md) | Modificar mis propiedades | Una propiedad en revisión no se puede modificar. Se agrega el reenvío después de un rechazo, y cambiar la dirección exige una nueva aprobación. |
| [US-04](../Documentación/md/US/US-04-Eliminar-mis-propiedades.md) | Eliminar mis propiedades | Una propiedad en revisión no se puede eliminar. |
| [US-19](../Documentación/md/US/US-19-Registrar-usuario.md) | Registrar usuario | Al terminar el registro se ofrece cargar el DNI. Registrarse no genera ninguna solicitud: la genera la carga de las fotos. |
| [US-20](../Documentación/md/US/US-20-Consultar-usuario.md) | Consultar usuario | El perfil muestra el estado de la identidad. |
| [US-21](../Documentación/md/US/US-21-Modificar-usuario.md) | Modificar usuario | Cambiar nombre, apellido, DNI o fecha de nacimiento obliga a acreditar la identidad otra vez. No se pueden cambiar mientras la identidad está en revisión. |
| [US-22](../Documentación/md/US/US-22-Recibir-notificacion.md) | Recibir notificación | Se suman los avisos del resultado de cada verificación. |
| [US-23](../Documentación/md/US/US-23-Consultar-notificacion.md) | Consultar notificación | Los avisos de verificación se incluyen en el filtro Solicitudes y llevan al perfil o a la propiedad. |
| [US-35](../Documentación/md/US/US-35-Enviar-solicitud-de-alquiler.md) | Enviar solicitud de alquiler | Para solicitar un alquiler hace falta la identidad acreditada. |

### US-01 Registrar mis propiedades

**Criterios que se agregan**

- Se debe tener la identidad acreditada (US-45). Si no lo está, se debe informar el motivo (sin cargar, en revisión o rechazada) con acceso a "Mi perfil".
- Se debe adjuntar, en un único campo, la documentación que acredite la titularidad de la propiedad. No se pide indicar de qué tipo de documento se trata: lo evalúa el administrador (US-48).
- Se pueden adjuntar de 1 a 5 archivos de titularidad, en formato PDF, JPG o PNG, de hasta 5 MB cada uno.
- La documentación de titularidad es privada: no se muestra en la publicación ni a otros usuarios.
- Al registrar la propiedad, se debe generar una solicitud de verificación y la propiedad debe quedar "En revisión", sin publicarse.
- El estado elegido en el alta (publicado o pausado) se debe guardar y aplicar cuando el administrador aprueba la propiedad.
- El rol de locador se asigna al registrar la propiedad, aunque todavía esté en revisión.

**Pruebas que se agregan**

- Probar registrar una propiedad sin haber cargado el DNI (falla).
- Probar registrar una propiedad con la identidad en revisión o rechazada (falla).
- Probar registrar una propiedad con la identidad acreditada y la documentación de titularidad (pasa).
- Probar registrar una propiedad sin adjuntar documentación de titularidad (falla).
- Probar adjuntar más de 5 archivos de titularidad, uno de más de 5 MB o uno en un formato distinto a PDF, JPG o PNG (falla).
- Probar registrar una propiedad con estado "publicado" y verificar que quede en revisión y no aparezca en la búsqueda (pasa).

### US-02 Consultar mis propiedades

**Criterio que cambia**

- Antes: Se debe mostrar el estado actual de la publicación: publicada, pausada, alquilada, alquilada/publicada.
- Ahora: Se debe mostrar el estado actual de la publicación: en revisión, rechazada, publicada, pausada, alquilada, alquilada/publicada.

**Criterios que se agregan**

- Una propiedad en revisión o rechazada se debe distinguir de una pausada por el locador.
- Una propiedad en revisión no debe ofrecer las opciones de publicar, modificar ni eliminar.
- Si la propiedad fue rechazada, se debe mostrar el motivo indicado por el administrador, con acceso a modificarla y reenviarla (US-03) o a eliminarla (US-04).
- Al filtrar por "pausada" no se deben incluir las propiedades en revisión ni las rechazadas.

**Pruebas que se agregan**

- Probar consultar una propiedad recién registrada y verificar que se muestre "En revisión" y no "Pausada" (pasa).
- Probar consultar una propiedad rechazada y verificar que se muestren el motivo y los accesos para modificarla, reenviarla y eliminarla (pasa).
- Probar filtrar por "pausada" y verificar que no aparezcan propiedades en revisión ni rechazadas (pasa).

### US-03 Modificar mis propiedades

**Criterios que se agregan**

- No se puede modificar ni publicar una propiedad en revisión. Se puede volver a modificar cuando el administrador la aprueba o la rechaza.
- Si la propiedad fue rechazada, se pueden modificar sus datos y reenviarla a revisión, manteniendo o reemplazando la documentación de titularidad. No se puede publicar hasta que sea aprobada.
- El reenvío no crea una solicitud nueva: reabre la misma y la propiedad vuelve a "En revisión". No hay límite de reenvíos.
- Si se modifica la dirección de una propiedad aprobada (provincia, ciudad, barrio, calle, altura o piso), se debe tener la identidad acreditada y volver a adjuntar la documentación de titularidad.
- Al guardar un cambio de dirección, la propiedad debe dejar de estar publicada y volver a "En revisión". Se debe avisar al locador y pedir su confirmación antes de guardar.
- Cuando el administrador aprueba el cambio de dirección, la propiedad debe recuperar el estado de publicación que tenía.
- Modificar cualquier otro dato de una propiedad aprobada no requiere una nueva aprobación.

**Pruebas que se agregan**

- Probar modificar una propiedad en revisión (falla).
- Probar modificar una propiedad después de que fue aprobada (pasa).
- Probar publicar una propiedad en revisión o rechazada (falla).
- Probar corregir y reenviar una propiedad rechazada y verificar que vuelva a "En revisión" con la misma solicitud (pasa).
- Probar modificar la altura de una propiedad publicada sin adjuntar la documentación de titularidad (falla).
- Probar modificar la altura de una propiedad publicada adjuntando la documentación y verificar que deje de aparecer en la búsqueda hasta su aprobación (pasa).
- Probar modificar la descripción o el precio de una propiedad publicada y verificar que siga publicada (pasa).

### US-04 Eliminar mis propiedades

**Criterios que se agregan**

- No se puede eliminar una propiedad en revisión. Se puede eliminar cuando el administrador la aprueba o la rechaza.

**Pruebas que se agregan**

- Probar eliminar una propiedad en revisión (falla).
- Probar eliminar una propiedad rechazada (pasa).

### US-19 Registrar usuario

**Criterios que se agregan**

- Después de crear la cuenta, se debe ofrecer cargar las fotos del DNI (US-45). Este paso es opcional y se puede completar más tarde desde "Mi perfil".
- Registrarse sin cargar las fotos del DNI no genera una solicitud de verificación.
- Se debe informar que, sin la identidad acreditada, no se puede publicar una propiedad ni solicitar un alquiler.

**Pruebas que se agregan**

- Probar registrar un usuario y omitir la carga de las fotos del DNI (pasa).
- Probar registrar un usuario sin cargar las fotos del DNI y verificar que el administrador no reciba una solicitud (pasa).
- Probar registrar un usuario, cargar las fotos del DNI y verificar que la identidad quede "En revisión" (pasa).

### US-20 Consultar usuario

**Criterio que cambia**

- Antes: El DNI solo se muestra en esta pantalla y en el detalle de una solicitud enviada (US-36). Nunca en listados.
- Ahora: El DNI solo se muestra en esta pantalla, en el detalle de una solicitud enviada (US-36) y en el detalle de una solicitud de verificación que revisa el administrador (US-46). Nunca en listados.

**Criterios que se agregan**

- Se debe mostrar el estado de la identidad: sin acreditar, en revisión, acreditada o rechazada.
- Si la identidad está sin acreditar o rechazada, se debe mostrar el acceso para cargar las fotos del DNI (US-45). Si fue rechazada, se debe mostrar también el motivo.

**Pruebas que se agregan**

- Probar consultar el perfil de un usuario que no cargó las fotos del DNI y verificar que se muestre "Sin acreditar" con el acceso para cargarlas (pasa).
- Probar consultar el perfil con la identidad rechazada y verificar que se muestren el motivo y el acceso para volver a cargar las fotos (pasa).

### US-21 Modificar usuario

**Criterios que se agregan**

- El nombre, el apellido, el DNI y la fecha de nacimiento no se pueden modificar mientras la identidad está en revisión. En ese caso se debe explicar el motivo.
- Si un usuario con la identidad acreditada modifica el nombre, el apellido, el DNI o la fecha de nacimiento, la identidad debe volver a "Sin acreditar". Se debe avisar y pedir confirmación antes de guardar.
- Hasta que cargue nuevamente las fotos del DNI (US-45) y un administrador las apruebe, el usuario no puede publicar propiedades ni solicitar alquileres. Las propiedades ya publicadas y las solicitudes ya enviadas no se modifican.
- Modificar el teléfono o el correo electrónico no afecta el estado de la identidad.

**Pruebas que se agregan**

- Probar modificar el DNI con la identidad acreditada y verificar que pase a "Sin acreditar" (pasa).
- Probar modificar el apellido con la identidad acreditada y después solicitar un alquiler (falla).
- Probar modificar el nombre, el apellido, el DNI o la fecha de nacimiento con la identidad en revisión (falla).
- Probar modificar el teléfono con la identidad acreditada y verificar que siga acreditada (pasa).

### US-22 Recibir notificación

**Criterios que se agregan**

- Al aprobarse o rechazarse la identidad de un usuario, se debe notificar a ese usuario. Si fue rechazada, se debe incluir el motivo.
- Al aprobarse o rechazarse el alta o el cambio de dirección de una propiedad, se debe notificar al locador. Si fue rechazada, se debe incluir el motivo.
- El administrador no recibe notificaciones por las solicitudes de verificación nuevas: las ve en el contador de pendientes (US-46).

**Pruebas que se agregan**

- Probar aprobar la identidad de un usuario y verificar que reciba la notificación (pasa).
- Probar rechazar la identidad de un usuario y verificar que la notificación incluya el motivo (pasa).
- Probar aprobar y rechazar una propiedad y verificar que el locador reciba la notificación correspondiente (pasa).

### US-23 Consultar notificación

**Criterios que se agregan**

- Las notificaciones de verificación de identidad y de propiedades se incluyen en el filtro Solicitudes.
- Al tocar una notificación de identidad se debe abrir "Mi perfil", sin cambiar el rol activo. Al tocar una de una propiedad se debe abrir esa propiedad.

**Pruebas que se agregan**

- Probar tocar una notificación de identidad rechazada y verificar que lleve a "Mi perfil" (pasa).
- Probar tocar una notificación de propiedad aprobada y verificar que lleve a esa propiedad (pasa).
- Probar filtrar por Solicitudes y verificar que incluya las notificaciones de verificación (pasa).

### US-35 Enviar solicitud de alquiler

**Criterios que se agregan**

- Se debe tener la identidad acreditada (US-45). Si no lo está, se debe informar el motivo (sin cargar, en revisión o rechazada) antes de mostrar el formulario, con acceso a "Mi perfil".

**Pruebas que se agregan**

- Probar enviar una solicitud de alquiler sin haber cargado el DNI (falla).
- Probar enviar una solicitud de alquiler con la identidad en revisión o rechazada (falla).
- Probar enviar una solicitud de alquiler con la identidad acreditada (pasa).

## 2. User Stories nuevas

| US | Nombre | Rol |
| --- | --- | --- |
| [US-45](../Documentación/md/US/US-45-Acreditar-identidad.md) | Acreditar identidad | Locador y locatario |
| [US-46](../Documentación/md/US/US-46-Consultar-solicitudes-de-verificacion.md) | Consultar solicitudes de verificación | Administrador |
| [US-47](../Documentación/md/US/US-47-Aprobar-o-rechazar-la-identidad-de-un-usuario.md) | Aprobar o rechazar la identidad de un usuario | Administrador |
| [US-48](../Documentación/md/US/US-48-Aprobar-o-rechazar-el-alta-de-una-propiedad.md) | Aprobar o rechazar el alta de una propiedad | Administrador |

### US-45 Acreditar identidad

Como locador o locatario, quiero cargar las fotos de mi DNI, para acreditar mi identidad y poder publicar una propiedad o solicitar un alquiler.

**Criterios de aceptación**

- Se debe haber iniciado sesión. Solo se puede acreditar la identidad propia.
- Se puede cargar el DNI al terminar el registro (US-19) o después, desde "Mi perfil" (US-20).
- Se deben cargar dos fotos: el frente y el dorso del DNI.
- Las fotos deben estar en formato JPG o PNG y no superar los 5 MB cada una.
- Se deben tener cargados el nombre, el apellido, el DNI y la fecha de nacimiento en el perfil.
- Al enviar las dos fotos se debe generar una solicitud de verificación para el administrador, y la identidad debe pasar a "En revisión".
- La solicitud se genera al cargar las fotos, no al registrarse.
- No se puede enviar otra solicitud mientras haya una en revisión ni cuando la identidad ya está acreditada.
- Si la solicitud es rechazada, se debe mostrar el motivo y permitir cargar nuevamente las dos fotos, que reemplazan a las anteriores. No hay límite de reintentos.
- Volver a cargar las fotos no crea una solicitud nueva: reabre la misma y la identidad vuelve a "En revisión".
- Los usuarios registrados antes de este cambio también deben acreditar su identidad para publicar una propiedad nueva o solicitar un alquiler. Sus publicaciones, solicitudes y contratos en curso no se modifican.
- Hasta que el administrador apruebe la solicitud, el usuario no puede publicar propiedades ni solicitar alquileres. Sí puede usar el resto de la plataforma.
- Las fotos del DNI son privadas: solo las pueden ver los administradores.
- Los garantes no tienen cuenta en la plataforma, por lo que no acreditan su identidad.

**Pruebas de usuario**

- Probar cargar las fotos del DNI sin haber iniciado sesión (falla).
- Probar cargar el frente y el dorso del DNI y verificar que la identidad quede "En revisión" (pasa).
- Probar enviar solo el frente del DNI (falla).
- Probar cargar las fotos del DNI sin tener cargada la fecha de nacimiento en el perfil (falla).
- Probar cargar un archivo en un formato distinto a JPG o PNG, o de más de 5 MB (falla).
- Probar cargar un archivo que no es una imagen con la extensión cambiada a .jpg (falla).
- Probar enviar otra solicitud con una en revisión (falla).
- Probar cargar nuevamente las fotos después de un rechazo y verificar que se reabra la misma solicitud (pasa).
- Probar publicar una propiedad nueva con una cuenta anterior a este cambio sin la identidad acreditada (falla).
- Probar publicar una propiedad o solicitar un alquiler con la identidad en revisión (falla).
- Probar acceder a las fotos del DNI de otro usuario (falla).

### US-46 Consultar solicitudes de verificación

Como administrador, quiero consultar las solicitudes de verificación de usuarios y propiedades, para revisar la documentación presentada.

**Criterios de aceptación**

- Se debe haber iniciado sesión con un usuario con el rol de administrador.
- Se deben listar en un mismo lugar las solicitudes de identidad y las de propiedades.
- De cada solicitud se deben mostrar el tipo, el nombre del solicitante, la dirección (si es de una propiedad), la fecha de envío y el estado.
- Se debe poder filtrar por tipo (identidad o propiedad) y por estado (pendiente, aprobada o rechazada). Por defecto se muestran las pendientes.
- Las pendientes se deben ordenar de la más antigua a la más reciente; las resueltas, de la más reciente a la más antigua.
- La lista se debe mostrar de a 20 solicitudes.
- Se debe mostrar la cantidad de solicitudes pendientes.
- El detalle de una solicitud de identidad debe mostrar el nombre, el apellido, el DNI, la fecha de nacimiento y las fotos del frente y del dorso.
- El detalle de una solicitud de propiedad debe mostrar la dirección completa, los datos y las fotos de la propiedad, el nombre, el apellido y el DNI del locador, y la documentación de titularidad.
- Si la solicitud fue reenviada, el detalle debe mostrar la cantidad de envíos y el motivo y la fecha del último rechazo.
- Una solicitud reenviada debe aparecer una sola vez en la lista, con la fecha del último envío.
- De una solicitud resuelta se deben mostrar quién la resolvió y cuándo.
- El DNI no se muestra en la lista, solo en el detalle.
- Los documentos se deben abrir con un enlace temporal.
- Si no hay solicitudes para el filtro elegido, se debe informar.

**Pruebas de usuario**

- Probar consultar las solicitudes sin haber iniciado sesión (falla).
- Probar consultar las solicitudes con un usuario locador o locatario (falla).
- Probar consultar las solicitudes y verificar que por defecto se muestren solo las pendientes, de la más antigua a la más reciente (pasa).
- Probar filtrar por tipo y por estado (pasa).
- Probar abrir una solicitud de identidad y verificar los datos y las dos fotos (pasa).
- Probar abrir una solicitud de propiedad y verificar los datos, las fotos y la documentación de titularidad (pasa).
- Probar abrir una solicitud reenviada y verificar que se muestren la cantidad de envíos y el motivo del último rechazo (pasa).
- Probar abrir el enlace de un documento después de vencido (falla).
- Probar consultar con más de 20 solicitudes y verificar que no se repita ninguna entre páginas (pasa).
- Probar registrar un usuario sin cargar el DNI y verificar que no aparezca en la lista (pasa).

### US-47 Aprobar o rechazar la identidad de un usuario

Como administrador, quiero aprobar o rechazar la identidad de un usuario, para habilitarlo a publicar propiedades y solicitar alquileres.

**Criterios de aceptación**

- Se debe haber iniciado sesión con un usuario con el rol de administrador.
- Solo se puede aprobar o rechazar una solicitud pendiente.
- Se debe pedir confirmación antes de aprobar o rechazar.
- Al aprobar, la identidad debe pasar a "Acreditada" y el usuario debe poder publicar propiedades y solicitar alquileres sin volver a iniciar sesión.
- Al rechazar, se debe indicar un motivo de hasta 500 caracteres, que se muestra al usuario.
- Al rechazar, la identidad debe pasar a "Rechazada" y el usuario debe poder cargar nuevamente las fotos (US-45).
- Se deben registrar el administrador que resolvió la solicitud y la fecha y hora.
- Si otro administrador ya resolvió la solicitud, se debe informar y no modificarla.
- El administrador no puede cambiar una decisión ya tomada. La solicitud solo se vuelve a revisar si el usuario la reenvía.
- Se debe notificar el resultado al usuario (US-22).

**Pruebas de usuario**

- Probar aprobar una identidad con un usuario que no es administrador (falla).
- Probar aprobar una solicitud pendiente y verificar que el usuario pueda publicar y solicitar (pasa).
- Probar rechazar una solicitud indicando el motivo y verificar que el usuario lo vea en su perfil (pasa).
- Probar rechazar una solicitud sin indicar un motivo, o con uno de más de 500 caracteres (falla).
- Probar aprobar o rechazar una solicitud ya resuelta (falla).
- Probar que dos administradores resuelvan la misma solicitud a la vez y verificar que solo se registre la primera decisión (pasa).

### US-48 Aprobar o rechazar el alta de una propiedad

Como administrador, quiero aprobar o rechazar el alta de una propiedad, para que solo se publiquen propiedades cuya titularidad fue acreditada.

**Criterios de aceptación**

- Se debe haber iniciado sesión con un usuario con el rol de administrador.
- Solo se puede aprobar o rechazar una solicitud pendiente.
- Las mismas reglas se aplican al alta de una propiedad, al reenvío después de un rechazo y al cambio de dirección (US-03).
- Se debe pedir confirmación antes de aprobar o rechazar.
- Al aprobar, la propiedad debe tomar el estado que el locador eligió en el alta: si eligió publicado, se publica automáticamente; si eligió pausado, queda pausada y el locador la puede publicar cuando quiera.
- No se puede aprobar una propiedad si el locador no tiene la identidad acreditada en ese momento.
- Al rechazar, se debe indicar un motivo de hasta 500 caracteres, que se muestra al locador.
- Al rechazar, la propiedad no se publica y el locador puede modificarla y reenviarla (US-03) o eliminarla (US-04).
- Una propiedad en revisión o rechazada no debe aparecer en la búsqueda, no se puede consultar por su enlace público y no puede recibir solicitudes de alquiler.
- Se deben registrar el administrador que resolvió la solicitud y la fecha y hora.
- Si otro administrador ya resolvió la solicitud, se debe informar y no modificarla.
- El administrador no puede cambiar una decisión ya tomada. La solicitud solo se vuelve a revisar si el usuario la reenvía.
- Se debe notificar el resultado al locador (US-22).
- Las propiedades registradas antes de este cambio se consideran aprobadas y no se les pide la documentación de titularidad, salvo que se modifique su dirección (US-03).

**Pruebas de usuario**

- Probar aprobar una propiedad con un usuario que no es administrador (falla).
- Probar aprobar una propiedad cargada como "publicado" y verificar que aparezca en la búsqueda (pasa).
- Probar aprobar una propiedad cargada como "pausado" y verificar que no aparezca en la búsqueda y que el locador la pueda publicar (pasa).
- Probar rechazar una propiedad indicando el motivo y verificar que el locador lo vea (pasa).
- Probar rechazar una propiedad sin indicar un motivo, o con uno de más de 500 caracteres (falla).
- Probar aprobar una propiedad de un locador cuya identidad dejó de estar acreditada (falla).
- Probar abrir el enlace público de una propiedad en revisión o rechazada (falla).
- Probar enviar una solicitud de alquiler a una propiedad en revisión (falla).
- Probar aprobar o rechazar una solicitud ya resuelta (falla).
- Probar verificar que una propiedad publicada antes de este cambio siga publicada (pasa).
