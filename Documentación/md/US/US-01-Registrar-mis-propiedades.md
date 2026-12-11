| **Registrar mis propiedades** |
| - |
| Como locador, quiero registrar una propiedad, para incorporarla a la plataforma y poder gestionarla. |
| **Criterios de aceptación:** |
| - Se debe haber iniciado sesión. |
| - Se puede ingresar una descripción para la propiedad a publicar. |
| - Se debe indicar el estado del alquiler: publicado, pausado o alquilado. |
| - Si la propiedad se encuentra alquilada, se puede ingresar desde qué fecha estará disponible para alquilar. |
| - Se debe indicar la provincia en la que se encuentra la propiedad. |
| - Se debe indicar la ciudad en la que se encuentra la propiedad. |
| - Se debe indicar el barrio en el que se encuentra la propiedad. |
| - Se debe indicar la calle en la que se encuentra la propiedad. |
| - Se debe indicar a qué altura de la calle se encuentra la propiedad. |
| - Se debe indicar los metros cuadrados de la superficie total. |
| - Se debe indicar los metros cuadrados de la superficie cubierta. |
| - Se debe indicar el tipo de propiedad (casa, departamento, monoambiente). |
| - Se debe indicar la cantidad de dormitorios de la propiedad si no es un monoambiente. |
| - Se debe indicar la cantidad de ambientes de la propiedad si no es un monoambiente. |
| - Se debe indicar la cantidad de baños de la propiedad. |
| - Se pueden indicar tags de la propiedad, que son características adicionales. |
| - Se deben cargar al menos tres fotos de la propiedad. |
| - Las fotos deberán estar en formato JPG o PNG y no superar los 350kb. |
| - Se pueden cargar hasta 50 fotos por propiedad. |
| - Se puede indicar la antigüedad de la propiedad. |
| - Se debe escoger la primer foto cargada como la imagen principal de la propiedad. |
| - Se puede cambiar la foto principal de la propiedad. |
| - Se debe indicar el monto de alquiler de la propiedad. |
| - Se debe indicar el monto de las expensas de la propiedad. |
| - Se puede indicar el índice de actualización de la propiedad. |
| - Se debe indicar los métodos de pago preferidos. |
| - Se puede indicar el interés por día de atraso. |
| - Si se indicó el interés por día, se deben indicar los días de gracia. |
| - Se puede indicar la frecuencia de ajuste. |
| - Se puede indicar la duración del contrato. |
| - Se puede indicar el depósito solicitado al locatario. |
| - Se debe verificar el rol del usuario y, tras registrar la propiedad, asignarle automáticamente el rol de locador si aún no lo tiene. |
| - Se debe tener la identidad acreditada (US-45). Si no lo está, se debe informar el motivo (sin cargar, en revisión o rechazada) con acceso a "Mi perfil". |
| - Se debe adjuntar, en un único campo, la documentación que acredite la titularidad de la propiedad. No se pide indicar de qué tipo de documento se trata: lo evalúa el administrador (US-48). |
| - Se pueden adjuntar de 1 a 5 archivos de titularidad, en formato PDF, JPG o PNG, de hasta 5 MB cada uno. |
| - La documentación de titularidad es privada: no se muestra en la publicación ni a otros usuarios. |
| - Al registrar la propiedad, se debe generar una solicitud de verificación y la propiedad debe quedar "En revisión", sin publicarse. |
| - El estado elegido en el alta (publicado o pausado) se debe guardar y aplicar cuando el administrador aprueba la propiedad. |
| - El rol de locador se asigna al registrar la propiedad, aunque todavía esté en revisión. |
| **Pruebas de usuario:** |
| - Probar registrar una propiedad sin contar con una sesión iniciada (falla). |
| - Probar registrar una propiedad y no haber adjuntado ninguna foto (falla). |
| - Probar registrar una propiedad sin haber ingresado una descripción (pasa). |
| - Probar registrar una propiedad sin haber ingresado una calle (falla). |
| - Probar registrar una propiedad sin haber ingresado una altura de calle (falla). |
| - Probar registrar una propiedad sin haber ingresado los metros cuadrados (falla). |
| - Probar registrar una propiedad sin haber seleccionado el tipo de propiedad (falla). |
| - Probar registrar una propiedad que no es monoambiente sin haber ingresado la cantidad de dormitorios (falla). |
| - Probar registrar una propiedad que no es monoambiente sin haber ingresado la cantidad de ambientes (falla). |
| - Probar registrar una propiedad monoambiente con más de un ambiente (falla). |
| - Probar registrar una propiedad monoambiente con más de un dormitorio (falla). |
| - Probar registrar una propiedad y cargar más de 50 fotos (falla). |
| - Probar registrar una propiedad y cargar una foto en un formato diferente a JPG o PNG (falla). |
| - Probar registrar una propiedad y cargar una foto con peso mayor a 350kb (falla). |
| - Probar registrar una propiedad sin haber ingresado la antigüedad de la propiedad (pasa). |
| - Probar registrar una propiedad sin haber indicado el estado del alquiler (falla).  |
| - Probar registrar una propiedad sin haber indicado la ciudad, provincia y barrio en los que se encuentra (falla). |
| - Probar registrar una propiedad con menos de 0 habitaciones (falla). |
| - Probar registrar una propiedad que no es monoambiente con menos de 1 habitación (falla). |
| - Probar registrar una propiedad que no es monoambiente con menos de 2 ambientes (falla). |
| - Probar registrar una propiedad con 0 o menos metros cuadrados (falla). |
| - Probar registrar una propiedad con 0 o menos baños (falla). |
| - Probar registrar una propiedad sin haber seleccionado tags (pasa). |
| - Probar registrar una propiedad y seleccionar uno o más tags (pasa). |
| - Probar registrar una propiedad sin ingresar un monto de alquiler (falla). |
| - Probar registrar una propiedad sin ingresar un monto de expensas (falla). |
| - Probar registrar una propiedad sin seleccionar un índice de actualización (pasa). |
| - Probar registrar una propiedad sin indicar los métodos de pago preferidos (pasa). |
| - Probar registrar una propiedad indicando el interés por día pero no los días de gracia (falla). |
| - Probar registrar una propiedad indicando el interés por día pero no los días de gracia (falla). |
| - Probar registrar una propiedad sin haber cargado el DNI (falla). |
| - Probar registrar una propiedad con la identidad en revisión o rechazada (falla). |
| - Probar registrar una propiedad con la identidad acreditada y la documentación de titularidad (pasa). |
| - Probar registrar una propiedad sin adjuntar documentación de titularidad (falla). |
| - Probar adjuntar más de 5 archivos de titularidad, uno de más de 5 MB o uno en un formato distinto a PDF, JPG o PNG (falla). |
| - Probar registrar una propiedad con estado "publicado" y verificar que quede en revisión y no aparezca en la búsqueda (pasa). |
