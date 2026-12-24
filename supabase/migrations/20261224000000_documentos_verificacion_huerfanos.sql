-- US-45, US-01 y US-03 · Documentos de verificación que quedaron sin registro
--
-- El navegador sube el DNI o la titularidad al bucket privado `documentos-verificacion` con una URL firmada,
-- y después manda el envío (`POST /verificaciones/identidad`, `POST /inmuebles` o `PUT /inmuebles/:id`).
-- Si ese envío falla y el usuario no reintenta, o reintenta con archivos nuevos (otro nombre), el archivo
-- queda en el bucket sin ninguna fila de `verificacion_documento` que lo apunte. Son DNI y escrituras: datos
-- personales sin dueño. El usuario no los puede borrar (el bucket no tiene política de borrado).
--
-- También quedan sueltos si falla el borrado de los documentos reemplazados en un reenvío, o cuando se borra
-- un usuario (sus verificaciones se borran en cascada, pero los archivos no).
--
-- Esta función lista esos archivos. Los borra la tarea diaria `GET /api/v1/tareas/limpiar-documentos-verificacion`
-- con la Storage API: borrar filas de `storage.objects` desde SQL no borra el archivo.
--
-- NOTA: solo se listan los que tienen más de un día. Un archivo recién subido todavía puede estar esperando
-- su envío (la URL firmada para subir dura 2 horas).
--
-- Requiere 20261211000000 (tabla `verificacion_documento` y bucket). Se puede correr más de una vez.

CREATE OR REPLACE FUNCTION public.listar_documentos_verificacion_huerfanos(
    p_antiguedad INTERVAL DEFAULT INTERVAL '1 day',
    p_limite INTEGER DEFAULT 500
)
RETURNS TABLE (storage_path TEXT, fecha_subida TIMESTAMPTZ)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT o.name, o.created_at
    FROM storage.objects o
    WHERE o.bucket_id = 'documentos-verificacion'
      AND o.created_at < now() - GREATEST(p_antiguedad, INTERVAL '1 hour')
      AND NOT EXISTS (
          SELECT 1 FROM public.verificacion_documento d WHERE d.storage_path = o.name
      )
    ORDER BY o.created_at, o.name
    LIMIT LEAST(GREATEST(COALESCE(p_limite, 500), 1), 1000);
$$;

COMMENT ON FUNCTION public.listar_documentos_verificacion_huerfanos(INTERVAL, INTEGER) IS
    'Archivos de documentos-verificacion sin fila en verificacion_documento y con más antigüedad que la indicada (mínimo 1 hora). Los borra la tarea diaria de la API.';

REVOKE ALL ON FUNCTION public.listar_documentos_verificacion_huerfanos(INTERVAL, INTEGER)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.listar_documentos_verificacion_huerfanos(INTERVAL, INTEGER) TO service_role;

NOTIFY pgrst, 'reload schema';
