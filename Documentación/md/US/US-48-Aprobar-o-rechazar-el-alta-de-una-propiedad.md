| **Aprobar o rechazar el alta de una propiedad** |
| - |
| Como administrador, quiero aprobar o rechazar el alta de una propiedad, para que solo se publiquen propiedades cuya titularidad fue acreditada. |
| **Criterios de aceptación:** |
| - Se debe haber iniciado sesión con un usuario con el rol de administrador. |
| - Solo se puede aprobar o rechazar una solicitud pendiente. |
| - Las mismas reglas se aplican al alta de una propiedad, al reenvío después de un rechazo y al cambio de dirección (US-03). |
| - Se debe pedir confirmación antes de aprobar o rechazar. |
| - Al aprobar, la propiedad debe tomar el estado que el locador eligió en el alta: si eligió publicado, se publica automáticamente; si eligió pausado, queda pausada y el locador la puede publicar cuando quiera. |
| - No se puede aprobar una propiedad si el locador no tiene la identidad acreditada en ese momento. |
| - Al rechazar, se debe indicar un motivo de hasta 500 caracteres, que se muestra al locador. |
| - Al rechazar, la propiedad no se publica y el locador puede modificarla y reenviarla (US-03) o eliminarla (US-04). |
| - Una propiedad en revisión o rechazada no debe aparecer en la búsqueda, no se puede consultar por su enlace público y no puede recibir solicitudes de alquiler. |
| - Se deben registrar el administrador que resolvió la solicitud y la fecha y hora. |
| - Si otro administrador ya resolvió la solicitud, se debe informar y no modificarla. |
| - El administrador no puede cambiar una decisión ya tomada. La solicitud solo se vuelve a revisar si el usuario la reenvía. |
| - Se debe notificar el resultado al locador (US-22). |
| - Las propiedades registradas antes de este cambio se consideran aprobadas y no se les pide la documentación de titularidad, salvo que se modifique su dirección (US-03). |
| **Pruebas de usuario:** |
| - Probar aprobar una propiedad con un usuario que no es administrador (falla). |
| - Probar aprobar una propiedad cargada como "publicado" y verificar que aparezca en la búsqueda (pasa). |
| - Probar aprobar una propiedad cargada como "pausado" y verificar que no aparezca en la búsqueda y que el locador la pueda publicar (pasa). |
| - Probar rechazar una propiedad indicando el motivo y verificar que el locador lo vea (pasa). |
| - Probar rechazar una propiedad sin indicar un motivo, o con uno de más de 500 caracteres (falla). |
| - Probar aprobar una propiedad de un locador cuya identidad dejó de estar acreditada (falla). |
| - Probar abrir el enlace público de una propiedad en revisión o rechazada (falla). |
| - Probar enviar una solicitud de alquiler a una propiedad en revisión (falla). |
| - Probar aprobar o rechazar una solicitud ya resuelta (falla). |
| - Probar verificar que una propiedad publicada antes de este cambio siga publicada (pasa). |
