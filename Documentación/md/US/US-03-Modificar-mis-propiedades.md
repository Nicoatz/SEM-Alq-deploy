| **Modificar mis propiedades** |
| - |
| Como locador, quiero modificar los datos de una propiedad, para mantener su información actualizada. |
| **Criterios de aceptación:** |
| - Se debe haber iniciado sesión con el usuario locador dueño de la propiedad. |
| - La propiedad a modificar no debe encontrarse actualmente alquilada. |
| - Se deben precargar los datos existentes de la propiedad. |
| - No se puede modificar ni publicar una propiedad en revisión. Se puede volver a modificar cuando el administrador la aprueba o la rechaza. |
| - Si la propiedad fue rechazada, se pueden modificar sus datos y reenviarla a revisión, manteniendo o reemplazando la documentación de titularidad. No se puede publicar hasta que sea aprobada. |
| - El reenvío no crea una solicitud nueva: reabre la misma y la propiedad vuelve a "En revisión". No hay límite de reenvíos. |
| - Si se modifica la dirección de una propiedad aprobada (provincia, ciudad, barrio, calle, altura o piso), se debe tener la identidad acreditada y volver a adjuntar la documentación de titularidad. |
| - Al guardar un cambio de dirección, la propiedad debe dejar de estar publicada y volver a "En revisión". Se debe avisar al locador y pedir su confirmación antes de guardar. |
| - Cuando el administrador aprueba el cambio de dirección, la propiedad debe recuperar el estado de publicación que tenía. |
| - Modificar cualquier otro dato de una propiedad aprobada no requiere una nueva aprobación. |
| **Pruebas de usuario:** |
| - Probar modificar una propiedad y los nuevos datos se reflejan en la publicación (pasa). |
| - Probar acceder a la url para modificar una propiedad desde un usuario que no es dueño de la propiedad (falla). |
| - Probar modificar una propiedad que ya se encuentra alquilada (falla). |
| - Probar modificar una propiedad que no se encuentra alquilada (pasa). |
| - Probar modificar una propiedad en revisión (falla). |
| - Probar modificar una propiedad después de que fue aprobada (pasa). |
| - Probar publicar una propiedad en revisión o rechazada (falla). |
| - Probar corregir y reenviar una propiedad rechazada y verificar que vuelva a "En revisión" con la misma solicitud (pasa). |
| - Probar modificar la altura de una propiedad publicada sin adjuntar la documentación de titularidad (falla). |
| - Probar modificar la altura de una propiedad publicada adjuntando la documentación y verificar que deje de aparecer en la búsqueda hasta su aprobación (pasa). |
| - Probar modificar la descripción o el precio de una propiedad publicada y verificar que siga publicada (pasa). |
