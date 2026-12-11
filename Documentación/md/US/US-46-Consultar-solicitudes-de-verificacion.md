| **Consultar solicitudes de verificación** |
| - |
| Como administrador, quiero consultar las solicitudes de verificación de usuarios y propiedades, para revisar la documentación presentada. |
| **Criterios de aceptación:** |
| - Se debe haber iniciado sesión con un usuario con el rol de administrador. |
| - Se deben listar en un mismo lugar las solicitudes de identidad y las de propiedades. |
| - De cada solicitud se deben mostrar el tipo, el nombre del solicitante, la dirección (si es de una propiedad), la fecha de envío y el estado. |
| - Se debe poder filtrar por tipo (identidad o propiedad) y por estado (pendiente, aprobada o rechazada). Por defecto se muestran las pendientes. |
| - Las pendientes se deben ordenar de la más antigua a la más reciente; las resueltas, de la más reciente a la más antigua. |
| - La lista se debe mostrar de a 20 solicitudes. |
| - Se debe mostrar la cantidad de solicitudes pendientes. |
| - El detalle de una solicitud de identidad debe mostrar el nombre, el apellido, el DNI, la fecha de nacimiento y las fotos del frente y del dorso. |
| - El detalle de una solicitud de propiedad debe mostrar la dirección completa, los datos y las fotos de la propiedad, el nombre, el apellido y el DNI del locador, y la documentación de titularidad. |
| - Si la solicitud fue reenviada, el detalle debe mostrar la cantidad de envíos y el motivo y la fecha del último rechazo. |
| - Una solicitud reenviada debe aparecer una sola vez en la lista, con la fecha del último envío. |
| - De una solicitud resuelta se deben mostrar quién la resolvió y cuándo. |
| - El DNI no se muestra en la lista, solo en el detalle. |
| - Los documentos se deben abrir con un enlace temporal. |
| - Si no hay solicitudes para el filtro elegido, se debe informar. |
| **Pruebas de usuario:** |
| - Probar consultar las solicitudes sin haber iniciado sesión (falla). |
| - Probar consultar las solicitudes con un usuario locador o locatario (falla). |
| - Probar consultar las solicitudes y verificar que por defecto se muestren solo las pendientes, de la más antigua a la más reciente (pasa). |
| - Probar filtrar por tipo y por estado (pasa). |
| - Probar abrir una solicitud de identidad y verificar los datos y las dos fotos (pasa). |
| - Probar abrir una solicitud de propiedad y verificar los datos, las fotos y la documentación de titularidad (pasa). |
| - Probar abrir una solicitud reenviada y verificar que se muestren la cantidad de envíos y el motivo del último rechazo (pasa). |
| - Probar abrir el enlace de un documento después de vencido (falla). |
| - Probar consultar con más de 20 solicitudes y verificar que no se repita ninguna entre páginas (pasa). |
| - Probar registrar un usuario sin cargar el DNI y verificar que no aparezca en la lista (pasa). |
