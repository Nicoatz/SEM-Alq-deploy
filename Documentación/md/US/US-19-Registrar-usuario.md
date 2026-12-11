| **Registrar usuario** |
| - |
| Como usuario, quiero registrarme en la plataforma, para poder acceder a sus funcionalidades. |
| **Criterios de aceptación:** |
| - Se debe ingresar una dirección de mail en formato 'nombre@dominio'. |
| - Se debe ingresar un nombre y apellido. |
| - Los campos de nombre y apellido deben aceptar caracteres especiales, como lo son tildes y apóstrofes. |
| - Se debe ingresar una contraseña alfanumérica de al menos 8 caracteres con al menos una mayúscula y al menos una minúscula. |
| - Se debe confirmar la contraseña ingresada. |
| - Se debe ingresar la fecha de nacimiento del usuario. |
| - Se debe ingresar un número de teléfono. |
| - Se debe ingresar un número de documento. |
| - Se debe aceptar los términos y condiciones. |
| - Después de crear la cuenta, se debe ofrecer cargar las fotos del DNI (US-45). Este paso es opcional y se puede completar más tarde desde "Mi perfil". |
| - Registrarse sin cargar las fotos del DNI no genera una solicitud de verificación. |
| - Se debe informar que, sin la identidad acreditada, no se puede publicar una propiedad ni solicitar un alquiler. |
| **Pruebas de usuario:** |
| - Probar registrar un usuario sin ingresar una dirección de mail (falla). | 
| - Probar registrar un usuario sin ingresar un nombre (falla). | 
| - Probar registrar un usuario sin ingresar un apellido (falla). | 
| - Probar registrar un usuario con caracteres especiales en el nombre (pasa). | 
| - Probar registrar un usuario con caracteres especiales en el apellido (pasa). | 
| - Probar registrar un usuario con una contraseña no alfanumérica (falla). | 
| - Probar registrar un usuario con una contraseña sin mayúsculas (falla). | 
| - Probar registrar un usuario con una contraseña sin minúsculas (falla). | 
| - Probar registrar un usuario con una contraseña menor a 8 caracteres (falla). | 
| - Probar registrar un usuario con una dirección de correo en un formato inválido (falla). |
| - Probar registrar un usuario sin ingresar una fecha de nacimiento (falla). |
| - Probar registrar un usuario sin ingresar un número de teléfono (falla). |
| - Probar registrar un usuario sin ingresar un número de documento (falla). |
| - Probar registrar un usuario sin aceptar los términos y condiciones (falla). |
| - Probar registrar un usuario y omitir la carga de las fotos del DNI (pasa). |
| - Probar registrar un usuario sin cargar las fotos del DNI y verificar que el administrador no reciba una solicitud (pasa). |
| - Probar registrar un usuario, cargar las fotos del DNI y verificar que la identidad quede "En revisión" (pasa). |
