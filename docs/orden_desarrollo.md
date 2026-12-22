# Orden de desarrollo: verificación de identidad y de propiedades

Última actualización: 22/12/2026. Alcance: backend (`apps/api` y `supabase/`), ramas `feature/acreditar_identidad` (US-45), `feature/consultar_usuario_identidad` (US-20) ,
`feature/registrar_usuario_identidad` (US-19), `feature/consultar_solicitudes_verificacion` (US-46), `feature/aprobar_rechazar_identidad` (US-47), `feature/modificar_usuario_identidad` (US-21),
`feature/solicitud_identidad_acreditada` (US-35), `feature/registrar_propiedad_verificacion` (US-01) y `feature/aprobar_propiedad` (US-48, US-04 y US-03) y `feature/consultar_propiedades_verificacion` (US-02).

El trabajo se organiza por US. Cada una necesita solo las anteriores, y se termina una antes de empezar la
siguiente. Los criterios de cada US están en [`modificacion_US.md`](modificacion_US.md).

## Orden

| Orden | US | Necesita | Qué se hace en el backend | Estado |
| --- | --- | --- | --- | --- |
| **A** | **Identidad** | | | |
| 1 | US-45 Acreditar identidad | – | Tablas y bucket, subir las fotos del DNI, enviarlas a revisión y reenviarlas después de un rechazo | **Terminada** (12/12): migraciones aplicadas y probada en Supabase. El reenvío después de un rechazo se prueba en real con US-47 |
| 2 | US-20 Consultar usuario | 45 | Estado de la identidad y motivo de rechazo en `GET /usuarios/me` | **Terminada** (12/12): probada en Supabase. No lleva migración |
| 3 | US-19 Registrar usuario | 45 | Comprobar que una cuenta nueva queda sin acreditar y sin solicitud. El registro no cambia: la carga usa lo de US-45 | **Terminada** (12/12): sin código nuevo, solo Swagger. Comprobada en una base local |
| 4 | US-46 Consultar solicitudes de verificación | 45 | Lista, contador y detalle para el administrador, ya preparados para identidad y propiedades | **Terminada** (12/12): sin migración, en `develop`. Probada en Supabase con la cuenta admin. El detalle de propiedades se prueba en real con US-01 |
| 5 | US-47 Aprobar o rechazar la identidad | 46 | Aprobar y rechazar con motivo | **Terminada** (12/12): migración aplicada, probada en Supabase y en `develop`. El aviso al usuario queda para US-22 |
| 6 | US-21 Modificar usuario | 47 | Bloquear nombre, apellido, DNI y fecha de nacimiento en revisión; pedir una nueva acreditación si cambian. Además, US-45 exige la fecha de nacimiento para enviar las fotos | **Terminada** (13/12): migraciones `20261212000001` y `20261213000000` aplicadas y probada en Supabase |
| **B** | **Alquileres y propiedades** | | | |
| 7 | US-35 Enviar solicitud de alquiler | 47 | Exigir la identidad acreditada | **Terminada** (13/12): sin migración, probada en Supabase. 403 `IDENTIDAD_NO_VERIFICADA` en `preparar` y en el envío. Rompe 15 tests hasta que se actualicen (`modificaciones_test.md`). Sale junto con el front |
| 8 | US-01 Registrar mis propiedades | 47 | Exigir la identidad y la titularidad, dejar la propiedad en revisión e impedir que se publique sin aprobación. Eliminar `GET /inmuebles` | **Terminada** (22/12): migración `20261213000001` aplicada y probada en Supabase. Rompe 4 tests más (`modificaciones_test.md`). Bloquear publicar/pausar sin aprobar se adelantó acá (US-03 suma el resto) |
| 9 | US-48 Aprobar o rechazar el alta de una propiedad | 46 y 01 | Aprobar (aplica el estado elegido en el alta) y rechazar con motivo | **Terminada** (22/12): migraciones `20261222000000` y `20261222000001` aplicadas y probada en Supabase. La baja de una propiedad en revisión rechaza sola su solicitud (resguardo: US-04 la bloquea). No rompe tests. El aviso al locador queda para US-22 |
| 10 | US-02 Consultar mis propiedades | 01 y 48 | Estado de validación, motivo de rechazo y filtro | **Lista para probar** (22/12): migración `20261222000004` sin aplicar en Supabase. Probada en una base local. No rompe tests |
| 11 | US-03 Modificar mis propiedades | 48 | Bloqueo en revisión, reenvío y cambio de dirección | **Terminada** (22/12, en la rama de US-48): migración `20261222000003` aplicada y probada en Supabase. Guardar una rechazada la reenvía a revisión (confirmado). Los 2 tests de garantías que ya fallaban por US-01 necesitan un cambio más (`modificaciones_test.md`) |
| 12 | US-04 Eliminar mis propiedades | 48 | Bloqueo en revisión | **Terminada** (22/12, en la rama de US-48): migración `20261222000002` aplicada y probada en Supabase. No rompe tests. Se hizo antes que US-02 y US-03 (pedido de Camila) |
| **C** | **Avisos** | | | |
| 13 | US-22 Recibir notificación | 47 y 48 | Avisar el resultado de cada verificación | Pendiente |
| 14 | US-23 Consultar notificación | 22 | Incluir los avisos nuevos en el filtro Solicitudes | Pendiente |

## Cuándo se publica cada bloque

- **Bloque A:** se puede publicar sin esperar al front. No le impide nada a quien no cargó el DNI.
- **Bloque B:** tiene que salir junto con el front. US-35 y US-01 rechazan a quien no tiene la identidad
  acreditada: sin las pantallas para cargar el DNI y la titularidad, y para que el administrador apruebe,
  nadie podría publicar ni solicitar.
- **Bloque C:** después de US-47 y US-48, porque avisa sus resultados.

## Cuándo una US está terminada

1. Cumple los criterios de aceptación de [`modificacion_US.md`](modificacion_US.md).
2. Está probada. Si tiene una migración, también está aplicada en Supabase.
3. Sus endpoints están en Swagger y en [`api-endpoints.md`](api-endpoints.md).
4. Están escritas las indicaciones para el front en
   [`indicaciones_front_verificacion.md`](indicaciones_front_verificacion.md).
5. [`modificaciones_test.md`](modificaciones_test.md) refleja los nombres y códigos definitivos.
6. Su estado está actualizado en la tabla de este documento.
