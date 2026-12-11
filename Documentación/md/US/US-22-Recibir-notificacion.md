| **Recibir notificación** |
| - |
| Como locador o locatario, quiero recibir notificaciones, para estar informado sobre eventos relevantes de la plataforma. |
| **Criterios de aceptación:** |
| - Se debe haber iniciado sesión para ver las notificaciones recibidas. |
| - Cada usuario recibe únicamente las notificaciones que le corresponden. |
| - Las notificaciones se reciben solo dentro de la plataforma: no se envían correos electrónicos ni mensajes de texto. |
| - Los garantes no reciben notificaciones. |
| - Las notificaciones se generan automáticamente cuando ocurre el evento. |
| - No se notifica al usuario que realizó la acción, salvo cuando un contrato pasa a vigente, que se notifica a ambas partes. |
| - Al enviarse una solicitud de alquiler o cancelarse una pendiente, se debe notificar al locador. |
| - Al aceptarse o rechazarse una solicitud de alquiler, se debe notificar al locatario, incluso si el rechazo es automático porque la propiedad ya tiene un contrato vigente. |
| - Al registrarse, resolverse o cancelarse un reclamo, se debe notificar al locador. |
| - Cuando un reclamo pasa a "en proceso" por la primera respuesta del locador, se debe notificar al locatario una sola vez, sin generar además una notificación de mensaje. |
| - Al enviarse un contrato para su firma, se debe notificar al locatario; si el envío falla, no se genera la notificación. |
| - Cuando un firmante firma y todavía faltan firmas, se debe notificar al locador y al locatario, excepto a quien firmó; si firma un garante, se notifica a ambos. |
| - Cuando firman todas las partes y el contrato pasa a vigente, se debe notificar al locador y al locatario. |
| - Al rechazarse la firma de un contrato, se debe notificar a la otra parte; si rechaza un garante o no se puede identificar quién rechazó, se notifica al locador y al locatario. |
| - Si el locador reabre un contrato pendiente de firma, o descarta un borrador que ya había sido enviado, se debe notificar al locatario. |
| - Al registrarse un pago, se debe notificar al locatario, indicando en el título el mes y el monto pagado. |
| - Al enviarse un mensaje, se debe notificar al otro participante de la conversación. |
| - Mientras la notificación de una conversación siga sin leer, los mensajes nuevos de esa conversación se agrupan en ella, indicando la cantidad; no se genera una notificación por cada mensaje. |
| - Al pausarse o eliminarse una propiedad con solicitudes pendientes, se debe notificar a cada postulante con una solicitud pendiente. |
| - Al aprobarse o rechazarse la identidad de un usuario, se debe notificar a ese usuario. Si fue rechazada, se debe incluir el motivo. |
| - Al aprobarse o rechazarse el alta o el cambio de dirección de una propiedad, se debe notificar al locador. Si fue rechazada, se debe incluir el motivo. |
| - El administrador no recibe notificaciones por las solicitudes de verificación nuevas: las ve en el contador de pendientes (US-46). |
| - Cada notificación debe mostrar un título, una descripción que identifique la propiedad, el reclamo o la conversación a la que se refiere, y la fecha y hora. |
| - Toda notificación nueva se recibe como no leída. |
| - La campana de la barra superior debe mostrar la cantidad de notificaciones no leídas y ocultar el contador cuando no haya ninguna. |
| - El contador de la campana y el del menú de usuario deben mostrar el mismo número. |
| - Las notificaciones nuevas deben reflejarse en el contador sin volver a iniciar sesión: al cambiar de pantalla |
| - Un usuario con los roles de locador y locatario recibe las notificaciones de ambos, cualquiera sea el rol que esté viendo. |
| - Si no se puede generar una notificación, la acción que la originó se debe completar igualmente. |
| **Pruebas de usuario:** |
| - Probar ver las notificaciones recibidas sin haber iniciado sesión (falla). |
| - Probar enviar una solicitud de alquiler y verificar que el locador reciba la notificación (pasa). |
| - Probar cancelar una solicitud pendiente y verificar que el locador reciba la notificación (pasa). |
| - Probar aceptar una solicitud y verificar que el locatario reciba la notificación (pasa). |
| - Probar rechazar una solicitud y verificar que el locatario reciba la notificación (pasa). |
| - Probar registrar un reclamo y verificar que el locador reciba la notificación (pasa). |
| - Probar que el locador responda por primera vez un reclamo y verificar que el locatario reciba solo la notificación de reclamo en proceso (pasa). |
| - Probar resolver un reclamo y cancelar otro, y verificar que el locador reciba ambas notificaciones (pasa). |
| - Probar enviar un contrato para firmar y verificar que el locatario reciba la notificación (pasa). |
| - Probar enviar un contrato para firmar con el servicio de firma caído y verificar que el locatario reciba la notificación (falla). |
| - Probar firmar un contrato con firmas pendientes y verificar que se notifique a la otra parte (pasa). |
| - Probar completar todas las firmas y verificar que el locador y el locatario reciban la notificación de contrato vigente (pasa). |
| - Probar rechazar la firma como locatario y verificar que el locador reciba la notificación (pasa). |
| - Probar reabrir un contrato pendiente de firma y verificar que el locatario reciba la notificación (pasa). |
| - Probar descartar un borrador que nunca se envió y verificar que el locatario reciba una notificación (falla). |
| - Probar registrar un pago y verificar que el locatario reciba la notificación con el mes y el monto en el título (pasa). |
| - Probar enviar un mensaje y verificar que el otro participante reciba la notificación (pasa). |
| - Probar enviar tres mensajes seguidos en una conversación y verificar que el destinatario reciba una sola notificación que indique tres mensajes (pasa). |
| - Probar enviar un mensaje después de que el destinatario leyó la notificación anterior y verificar que reciba una nueva (pasa). |
| - Probar pausar una propiedad con solicitudes pendientes y verificar que cada postulante reciba la notificación (pasa). |
| - Probar eliminar una propiedad con solicitudes pendientes y verificar que cada postulante reciba la notificación (pasa). |
| - Probar que quien realiza una acción, distinta de la firma que deja vigente el contrato, reciba una notificación por ella (falla). |
| - Probar que un usuario ajeno a la operación reciba la notificación (falla). |
| - Probar que un garante reciba una notificación (falla). |
| - Probar recibir una notificación por correo electrónico (falla). |
| - Probar recibir una notificación y verificar que aumente el contador de la campana y del menú de usuario (pasa). |
| - Probar sin notificaciones no leídas y verificar que la campana no muestre contador (pasa). |
| - Probar con una cuenta con los dos roles que reciba notificaciones del rol que no está viendo (pasa). |
| - Probar aprobar la identidad de un usuario y verificar que reciba la notificación (pasa). |
| - Probar rechazar la identidad de un usuario y verificar que la notificación incluya el motivo (pasa). |
| - Probar aprobar y rechazar una propiedad y verificar que el locador reciba la notificación correspondiente (pasa). |
