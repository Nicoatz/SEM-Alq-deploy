| **Consultar notificación** |
| - |
| Como locador o locatario, quiero consultar mis notificaciones, para conocer los avisos recibidos en la plataforma. |
| **Criterios de aceptación:** |
| - Se debe haber iniciado sesión. |
| - Cada usuario consulta únicamente sus propias notificaciones; no puede ver ni modificar las de otro usuario. |
| - Un usuario con los roles de locador y locatario consulta las notificaciones de ambos, e identifica a qué rol corresponde cada una. |
| - La campana de la barra superior muestra un resumen con las 5 notificaciones más recientes, leídas y no leídas mezcladas y ordenadas por fecha, sin desplazamiento interno. |
| - El resumen incluye el acceso "Ver todas las notificaciones" y la opción "Marcar todo como leído". |
| - Sin notificaciones, el resumen indica que el usuario está al día. |
| - Abrir el resumen o la lista no marca ninguna notificación como leída. |
| - En pantallas de celular, la campana lleva directamente a la lista completa, sin mostrar el resumen. |
| - La lista completa muestra la cantidad de notificaciones sin leer y el total recibido. |
| - La lista completa se ordena de la más reciente a la más antigua y se agrupa por día ("Hoy", "Ayer", "Esta semana" y fechas anteriores). |
| - La lista se muestra de a 20 notificaciones; si hay más, se indica cuántas quedan y se pueden ver a pedido. |
| - Cada notificación muestra un ícono según su tipo, el título, la descripción y la fecha y hora. |
| - Una notificación no leída se distingue de una leída por tres señales: fondo, título en negrita y un punto. |
| - La lista se puede filtrar por "Todas" y "No leídas"; el filtro "No leídas" muestra la cantidad. |
| - La lista se puede filtrar por tipo de notificación: Cobros, Reclamos, Contratos, Mensajes y Solicitudes. Las notificaciones de una propiedad pausada o eliminada se incluyen en Solicitudes. |
| - Las notificaciones de verificación de identidad y de propiedades se incluyen en el filtro Solicitudes. |
| - Al tocar una notificación de identidad se debe abrir "Mi perfil", sin cambiar el rol activo. Al tocar una de una propiedad se debe abrir esa propiedad. |
| - El filtro por tipo se puede combinar con "No leídas", y la lista se sigue paginando de a 20 sin repetir notificaciones. |
| - Los filtros por tipo no muestran cantidades. |
| - Al tocar una notificación, se marca como leída y se navega a la pantalla relacionada, en la misma pestaña. |
| - Si el usuario tiene los dos roles y la notificación corresponde al otro rol, se cambia al rol correspondiente antes de navegar. |
| - Si el elemento relacionado ya no existe, se muestra la pantalla general de ese tema, sin errores. |
| - Una notificación leída no puede volver a marcarse como no leída. |
| - Se puede marcar como leídas todas las notificaciones; si hay más de 20 sin leer, se solicita confirmación antes. |
| - Al abrir una conversación, o el chat de un reclamo, se marca como leída su notificación de mensajes nuevos. |
| - Las notificaciones de un mismo reclamo o contrato no se marcan como leídas por entrar a esa pantalla; solo al tocarlas, o al marcar todas. |
| - Los contadores de la campana y del menú de usuario muestran el mismo número, ocultan el valor cuando es cero y se actualizan al marcar notificaciones como leídas. |
| - Mientras se cargan las notificaciones se muestra un indicador de carga. |
| - Si no se pueden obtener las notificaciones, se informa el error con la opción de reintentar; el resto del panel sigue funcionando. |
| - Si no hay notificaciones, se informa que el usuario está al día. |
| **Pruebas de usuario:** |
| - Probar consultar las notificaciones sin haber iniciado sesión (falla). |
| - Probar abrir la campana con notificaciones y verificar que se muestren las 5 más recientes (pasa). |
| - Probar abrir la campana con más de 5 notificaciones y verificar que no haya desplazamiento interno y exista el acceso "Ver todas las notificaciones" (pasa). |
| - Probar abrir la campana sin notificaciones y verificar que indique que el usuario está al día (pasa). |
| - Probar abrir la campana y la lista completa y verificar que ninguna notificación cambie a leída (pasa). |
| - Probar tocar la campana desde un celular y verificar que lleve directamente a la lista completa (pasa). |
| - Probar ingresar a la lista y verificar que muestre la cantidad de no leídas y el total (pasa). |
| - Probar verificar que la lista esté ordenada de la más reciente a la más antigua y agrupada por día (pasa). |
| - Probar con más de 20 notificaciones y verificar que se muestren 20 y la opción de ver las restantes (pasa). |
| - Probar ver las notificaciones restantes y verificar que no se repita ninguna (pasa). |
| - Probar filtrar por "No leídas" y verificar que solo se muestren las no leídas y que el filtro indique la cantidad (pasa). |
| - Probar filtrar por Cobros y verificar que solo se muestren notificaciones de pagos (pasa). |
| - Probar filtrar por Solicitudes y verificar que incluya las de propiedad pausada o eliminada (pasa). |
| - Probar combinar un filtro por tipo con "No leídas" y verificar que solo se muestren las no leídas de ese tipo (pasa). |
| - Probar filtrar por un tipo que no existe (falla). |
| - Probar verificar que una notificación no leída se distinga de una leída por fondo, título en negrita y punto (pasa). |
| - Probar tocar una notificación no leída y verificar que se marque como leída y se abra la pantalla relacionada (pasa). |
| - Probar tocar una notificación de un contrato como locador y verificar que lleve al detalle del contrato (pasa). |
| - Probar tocar una notificación de un contrato como locatario y verificar que lleve a Mi alquiler (pasa). |
| - Probar tocar una notificación de una solicitud recibida y verificar que lleve a las solicitudes de esa propiedad (pasa). |
| - Probar tocar una notificación de una propiedad pausada o eliminada y verificar que lleve a Mis solicitudes (pasa). |
| - Probar tocar una notificación de mensaje de una conversación y verificar que abra esa conversación (pasa). |
| - Probar tocar una notificación de mensaje de un reclamo y verificar que abra el detalle del reclamo (pasa). |
| - Probar tocar la notificación de un contrato que fue descartado y verificar que lleve a Mis solicitudes, sin errores (pasa). |
| - Probar con una cuenta con los dos roles tocar una notificación del rol que no está viendo y verificar que cambie de rol y abra la pantalla relacionada (pasa). |
| - Probar volver a marcar como no leída una notificación leída (falla). |
| - Probar marcar todas como leídas con 5 sin leer y verificar que quede en cero, sin confirmación (pasa). |
| - Probar marcar todas como leídas con más de 20 sin leer y verificar que pida confirmación antes (pasa). |
| - Probar abrir una conversación con mensajes nuevos y verificar que su notificación quede leída y baje el contador (pasa). |
| - Probar abrir un reclamo con una notificación de reclamo en proceso y verificar que esa notificación siga sin leer (pasa). |
| - Probar verificar que el contador de la campana y el del menú de usuario muestren el mismo número y desaparezcan en cero (pasa). |
| - Probar consultar o marcar como leída una notificación de otro usuario (falla). |
| - Probar consultar las notificaciones sin conexión con el servidor y verificar que se informe el error con la opción de reintentar y que el resto del panel funcione (pasa). |
| - Probar tocar una notificación de identidad rechazada y verificar que lleve a "Mi perfil" (pasa). |
| - Probar tocar una notificación de propiedad aprobada y verificar que lleve a esa propiedad (pasa). |
| - Probar filtrar por Solicitudes y verificar que incluya las notificaciones de verificación (pasa). |
