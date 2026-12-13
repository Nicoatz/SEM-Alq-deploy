| **Acreditar identidad** |
| - |
| Como locador o locatario, quiero cargar las fotos de mi DNI, para acreditar mi identidad y poder publicar una propiedad o solicitar un alquiler. |
| **Criterios de aceptación:** |
| - Se debe haber iniciado sesión. Solo se puede acreditar la identidad propia. |
| - Se puede cargar el DNI al terminar el registro (US-19) o después, desde "Mi perfil" (US-20). |
| - Se deben cargar dos fotos: el frente y el dorso del DNI. |
| - Las fotos deben estar en formato JPG o PNG y no superar los 5 MB cada una. |
| - Se deben tener cargados el nombre, el apellido, el DNI y la fecha de nacimiento en el perfil. |
| - Al enviar las dos fotos se debe generar una solicitud de verificación para el administrador, y la identidad debe pasar a "En revisión". |
| - La solicitud se genera al cargar las fotos, no al registrarse. |
| - No se puede enviar otra solicitud mientras haya una en revisión ni cuando la identidad ya está acreditada. |
| - Si la solicitud es rechazada, se debe mostrar el motivo y permitir cargar nuevamente las dos fotos, que reemplazan a las anteriores. No hay límite de reintentos. |
| - Volver a cargar las fotos no crea una solicitud nueva: reabre la misma y la identidad vuelve a "En revisión". |
| - Los usuarios registrados antes de este cambio también deben acreditar su identidad para publicar una propiedad nueva o solicitar un alquiler. Sus publicaciones, solicitudes y contratos en curso no se modifican. |
| - Hasta que el administrador apruebe la solicitud, el usuario no puede publicar propiedades ni solicitar alquileres. Sí puede usar el resto de la plataforma. |
| - Las fotos del DNI son privadas: solo las pueden ver los administradores. |
| - Los garantes no tienen cuenta en la plataforma, por lo que no acreditan su identidad. |
| **Pruebas de usuario:** |
| - Probar cargar las fotos del DNI sin haber iniciado sesión (falla). |
| - Probar cargar el frente y el dorso del DNI y verificar que la identidad quede "En revisión" (pasa). |
| - Probar enviar solo el frente del DNI (falla).
- Probar cargar las fotos del DNI sin tener cargada la fecha de nacimiento en el perfil (falla). |
| - Probar cargar un archivo en un formato distinto a JPG o PNG, o de más de 5 MB (falla). |
| - Probar cargar un archivo que no es una imagen con la extensión cambiada a .jpg (falla). |
| - Probar enviar otra solicitud con una en revisión (falla). |
| - Probar cargar nuevamente las fotos después de un rechazo y verificar que se reabra la misma solicitud (pasa). |
| - Probar publicar una propiedad nueva con una cuenta anterior a este cambio sin la identidad acreditada (falla). |
| - Probar publicar una propiedad o solicitar un alquiler con la identidad en revisión (falla). |
| - Probar acceder a las fotos del DNI de otro usuario (falla). |
