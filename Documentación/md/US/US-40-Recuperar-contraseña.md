| **Recuperar contraseña** |
| - |
| Como usuario registrado, quiero recuperar mi contraseña mediante un enlace enviado a mi correo electrónico, para restablecer el acceso a mi cuenta en caso de haberla olvidado. |
| **Criterios de aceptación:** |
| - No se debe haber iniciado sesión para acceder a la funcionalidad de recuperación de contraseña. |
| - Se debe poder acceder desde la pantalla de inicio de sesión mediante una opción visible (por ejemplo, "¿Olvidaste tu contraseña?"). |
| - Se debe solicitar el ingreso de una dirección de correo electrónico en formato válido ("nombre@dominio.extension"). |
| - Al enviar la solicitud, por motivos de seguridad, se debe mostrar siempre un mensaje genérico informando que, si el correo electrónico se encuentra registrado, se enviarán las instrucciones para restablecer la contraseña (sin revelar si el correo existe o no en el sistema). |
| - Si el correo corresponde a un usuario registrado, el sistema debe enviar un correo electrónico con un enlace único y temporal de restablecimiento de contraseña. |
| - El enlace de restablecimiento debe tener un tiempo de expiración de 24hs e invalidarse automáticamente una vez utilizado. |
| - Al ingresar a un enlace válido y vigente, se debe permitir ingresar una nueva contraseña y su confirmación. |
| - La nueva contraseña debe cumplir con las reglas de seguridad de la plataforma: ser alfanumérica, tener al menos 8 caracteres, al menos una letra mayúscula y al menos una letra minúscula. |
| - Ambos campos de contraseña ("Nueva contraseña" y "Confirmar contraseña") deben coincidir exactamente. |
| - Una vez restablecida la contraseña, se debe confirmar el cambio al usuario y permitirle iniciar sesión con sus nuevas credenciales. |
| **Pruebas de usuario:** |
| - Probar solicitar la recuperación de contraseña ingresando un correo electrónico registrado en formato válido y verificar que se envíe el correo con el enlace de restablecimiento (pasa). |
| - Probar solicitar la recuperación de contraseña ingresando un correo electrónico no registrado y verificar que se muestre el mismo mensaje informativo genérico sin revelar la inexistencia de la cuenta (pasa). |
| - Probar solicitar la recuperación de contraseña dejando el campo de correo electrónico vacío (falla). |
| - Probar solicitar la recuperación de contraseña ingresando un correo electrónico con formato inválido (falla). |
| - Probar acceder al enlace de restablecimiento expirado o ya utilizado anteriormente (falla). |
| - Probar restablecer la contraseña ingresando una contraseña menor a 8 caracteres (falla). |
| - Probar restablecer la contraseña ingresando una contraseña sin letras mayúsculas (falla). |
| - Probar restablecer la contraseña ingresando una contraseña sin letras minúsculas (falla). |
| - Probar restablecer la contraseña ingresando una contraseña no alfanumérica (falla). |
| - Probar restablecer la contraseña ingresando valores distintos en los campos de nueva contraseña y confirmación (falla). |
| - Probar restablecer la contraseña con una clave válida coincidente y verificar que permita iniciar sesión con la nueva contraseña (pasa).. |
