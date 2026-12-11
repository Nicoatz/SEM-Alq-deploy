| **Aprobar o rechazar la identidad de un usuario** |
| - |
| Como administrador, quiero aprobar o rechazar la identidad de un usuario, para habilitarlo a publicar propiedades y solicitar alquileres. |
| **Criterios de aceptación:** |
| - Se debe haber iniciado sesión con un usuario con el rol de administrador. |
| - Solo se puede aprobar o rechazar una solicitud pendiente. |
| - Se debe pedir confirmación antes de aprobar o rechazar. |
| - Al aprobar, la identidad debe pasar a "Acreditada" y el usuario debe poder publicar propiedades y solicitar alquileres sin volver a iniciar sesión. |
| - Al rechazar, se debe indicar un motivo de hasta 500 caracteres, que se muestra al usuario. |
| - Al rechazar, la identidad debe pasar a "Rechazada" y el usuario debe poder cargar nuevamente las fotos (US-45). |
| - Se deben registrar el administrador que resolvió la solicitud y la fecha y hora. |
| - Si otro administrador ya resolvió la solicitud, se debe informar y no modificarla. |
| - El administrador no puede cambiar una decisión ya tomada. La solicitud solo se vuelve a revisar si el usuario la reenvía. |
| - Se debe notificar el resultado al usuario (US-22). |
| **Pruebas de usuario:** |
| - Probar aprobar una identidad con un usuario que no es administrador (falla). |
| - Probar aprobar una solicitud pendiente y verificar que el usuario pueda publicar y solicitar (pasa). |
| - Probar rechazar una solicitud indicando el motivo y verificar que el usuario lo vea en su perfil (pasa). |
| - Probar rechazar una solicitud sin indicar un motivo, o con uno de más de 500 caracteres (falla). |
| - Probar aprobar o rechazar una solicitud ya resuelta (falla). |
| - Probar que dos administradores resuelvan la misma solicitud a la vez y verificar que solo se registre la primera decisión (pasa). |
