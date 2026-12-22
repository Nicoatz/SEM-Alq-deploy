-- US-03 Modificar mis propiedades: bloqueo en revisión, reenvío después de un rechazo y cambio de dirección
--
-- `actualizar_propiedad_con_revision` envuelve a `actualizar_propiedad_completa_con_garantias` (que no
-- cambia) y decide, con la propiedad bloqueada, si la modificación vuelve a pasar por el administrador:
--
-- - En revisión (`estado_validacion = 'pendiente'`): no se modifica. 409 PROPIEDAD_EN_REVISION.
-- - Rechazada: guardar la reenvía a revisión. La documentación de titularidad se puede reemplazar (1 a 5
--   archivos) o mantener (sin documentos). Sigue pausada y conserva el estado elegido en el alta.
-- - Aprobada con cambio de dirección (provincia, ciudad, barrio, calle, altura o piso): hay que adjuntar
--   la documentación otra vez (400 TITULARIDAD_REQUERIDA). Vuelve a revisión y deja de estar publicada;
--   el estado que tenía (publicada o pausada) va a `estado_al_aprobar` y lo recupera al aprobarla (US-48).
-- - Aprobada sin cambio de dirección: se guarda como siempre, sin revisión.
--
-- En los dos casos que van a revisión el locador tiene que tener la identidad acreditada (403
-- IDENTIDAD_NO_VERIFICADA), y se reabre la misma solicitud, como el reenvío del DNI (US-45): vuelve a
-- pendiente, suma un envío y toma la fecha del nuevo envío. Las propiedades anteriores a la verificación no
-- tienen solicitud: se crea al cambiar la dirección.
--
-- Los rechazos de negocio vuelven en { success: false, statusCode, codigo?, message } antes de modificar
-- nada. Los errores de los datos (fotos, oferta, garantías) siguen saliendo como excepciones de la función
-- de siempre, que la API traduce a 400/403/404/409 (error.middleware.ts).
--
-- Requiere 20261213000001. Se puede correr más de una vez.

-- NOTA: search_path = public (y no ''), porque llama a actualizar_propiedad_completa_con_garantias, que usa
-- nombres sin esquema y hereda el search_path de quien la llama (igual que registrar_propiedad_en_revision).
CREATE OR REPLACE FUNCTION public.actualizar_propiedad_con_revision(
    p_id_inmueble INTEGER,
    p_id_locador INTEGER,
    p_data JSONB,
    p_documentos JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
    v_usuario public.usuario%ROWTYPE;
    v_inmueble public.inmueble%ROWTYPE;
    v_id_verificacion BIGINT;
    v_estado_verificacion TEXT;
    v_con_documentos BOOLEAN;
    v_cambia_direccion BOOLEAN := FALSE;
    v_reenvio BOOLEAN;
    v_revision BOOLEAN;
    v_rutas_anteriores TEXT[];
    v_campo TEXT;
BEGIN
    IF p_documentos IS NOT NULL AND jsonb_typeof(p_documentos) <> 'array' THEN
        RETURN jsonb_build_object(
            'success', FALSE, 'statusCode', 400,
            'message', 'La documentación de titularidad debe enviarse como una lista.'
        );
    END IF;
    v_con_documentos := COALESCE(jsonb_array_length(p_documentos), 0) > 0;

    IF v_con_documentos AND jsonb_array_length(p_documentos) > 5 THEN
        RETURN jsonb_build_object(
            'success', FALSE, 'statusCode', 400,
            'message', 'Podés adjuntar hasta 5 documentos de titularidad.'
        );
    END IF;

    -- Orden de bloqueo: usuario, propiedad y solicitud, el mismo que resolver_verificacion (US-48) y la baja
    -- (US-04). La identidad que se lee no cambia hasta el final.
    SELECT * INTO v_usuario FROM public.usuario WHERE id = p_id_locador FOR UPDATE;

    SELECT * INTO v_inmueble
    FROM public.inmueble
    WHERE id = p_id_inmueble AND activo = TRUE
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'success', FALSE, 'statusCode', 404,
            'message', 'Inmueble no encontrado o inactivo.'
        );
    END IF;

    IF v_inmueble.id_locador IS DISTINCT FROM p_id_locador THEN
        RETURN jsonb_build_object(
            'success', FALSE, 'statusCode', 403,
            'message', 'El inmueble no pertenece a este locador.'
        );
    END IF;

    IF v_inmueble.estado_validacion = 'pendiente' THEN
        RETURN jsonb_build_object(
            'success', FALSE, 'statusCode', 409, 'codigo', 'PROPIEDAD_EN_REVISION',
            'message', 'La propiedad está en revisión. Vas a poder modificarla cuando un administrador la apruebe o la rechace.'
        );
    END IF;

    IF v_inmueble.estado_alquiler IN ('alquilado', 'publicado/alquilado') THEN
        RETURN jsonb_build_object(
            'success', FALSE, 'statusCode', 409,
            'message', 'No se puede modificar una propiedad que está alquilada.'
        );
    END IF;

    -- Cambio de dirección: alguno de los seis campos llega con otro valor. Se comparan sin espacios
    -- alrededor ni mayúsculas, para que reenviar el mismo texto no cuente como cambio.
    IF p_data IS NOT NULL AND jsonb_typeof(p_data) = 'object' THEN
        FOREACH v_campo IN ARRAY ARRAY['provincia', 'ciudad', 'barrio', 'direccion', 'numero', 'piso'] LOOP
            IF p_data ? v_campo
               AND lower(NULLIF(btrim(p_data->>v_campo), ''))
                   IS DISTINCT FROM lower(NULLIF(btrim(to_jsonb(v_inmueble)->>v_campo), '')) THEN
                v_cambia_direccion := TRUE;
            END IF;
        END LOOP;
    END IF;

    v_reenvio := v_inmueble.estado_validacion = 'rechazada';
    v_revision := v_reenvio OR v_cambia_direccion;

    IF v_con_documentos AND NOT v_revision THEN
        RETURN jsonb_build_object(
            'success', FALSE, 'statusCode', 400,
            'message', 'La documentación de titularidad solo se adjunta al cambiar la dirección o al reenviar una propiedad rechazada.'
        );
    END IF;

    IF v_revision THEN
        -- Mismos textos que `identidad-acreditada.ts` (la API los da antes; este control es el que vale).
        IF v_usuario.estado_verificacion IS DISTINCT FROM 'aprobada' THEN
            RETURN jsonb_build_object(
                'success', FALSE, 'statusCode', 403, 'codigo', 'IDENTIDAD_NO_VERIFICADA',
                'message', CASE v_usuario.estado_verificacion
                    WHEN 'pendiente' THEN
                        'Tu identidad está en revisión. Vas a poder publicar una propiedad cuando un administrador la apruebe.'
                    WHEN 'rechazada' THEN
                        'Tu identidad fue rechazada. Para publicar una propiedad, revisá el motivo en Mi perfil y volvé a cargar las fotos de tu DNI.'
                    ELSE
                        'Para publicar una propiedad tenés que acreditar tu identidad. Cargá las fotos de tu DNI en Mi perfil.'
                END
            );
        END IF;

        SELECT id, estado INTO v_id_verificacion, v_estado_verificacion
        FROM public.verificacion
        WHERE id_inmueble = p_id_inmueble AND tipo = 'propiedad'
        FOR UPDATE;

        -- Al cambiar la dirección de una aprobada, la documentación anterior es de la dirección anterior.
        IF NOT v_reenvio AND NOT v_con_documentos THEN
            RETURN jsonb_build_object(
                'success', FALSE, 'statusCode', 400, 'codigo', 'TITULARIDAD_REQUERIDA',
                'message', 'Cambiaste la dirección: adjuntá de 1 a 5 documentos que acrediten la titularidad de la propiedad.'
            );
        END IF;

        -- Reenvío sin documentos nuevos: se mantienen los que había (US-01 siempre los deja).
        IF v_reenvio AND NOT v_con_documentos AND NOT EXISTS (
            SELECT 1 FROM public.verificacion_documento
            WHERE id_verificacion = v_id_verificacion AND tipo = 'titularidad'
        ) THEN
            RETURN jsonb_build_object(
                'success', FALSE, 'statusCode', 400, 'codigo', 'TITULARIDAD_REQUERIDA',
                'message', 'Adjuntá de 1 a 5 documentos que acrediten la titularidad de la propiedad.'
            );
        END IF;
    END IF;

    -- Los datos de siempre (propiedad, oferta, fotos, tags y garantías). Sus errores son excepciones y
    -- deshacen todo.
    PERFORM * FROM public.actualizar_propiedad_completa_con_garantias(p_id_inmueble, p_id_locador, p_data);

    IF v_revision THEN
        -- Sin aprobar queda pausada (inmueble_sin_aprobar_pausada_check). Si estaba aprobada, guarda el
        -- estado que tenía para recuperarlo al aprobarla; si estaba rechazada, conserva el del alta.
        UPDATE public.inmueble
        SET estado_validacion = 'pendiente',
            estado_al_aprobar = CASE WHEN v_reenvio THEN estado_al_aprobar ELSE estado_alquiler END,
            estado_alquiler = 'pausado'
        WHERE id = p_id_inmueble;

        IF v_id_verificacion IS NULL THEN
            INSERT INTO public.verificacion (tipo, id_usuario, id_inmueble)
            VALUES ('propiedad', p_id_locador, p_id_inmueble)
            RETURNING id INTO v_id_verificacion;
        ELSE
            -- Se reabre la misma. Después de un rechazo, el motivo y la fecha se conservan para que el
            -- administrador los vea (US-46). Si estaba aprobada, se borra el motivo de un rechazo anterior a
            -- esa aprobación: no es el que motivó este envío (igual que US-21 con la identidad).
            UPDATE public.verificacion
            SET estado = 'pendiente',
                cantidad_envios = cantidad_envios + 1,
                fecha_envio = now(),
                motivo_rechazo = CASE WHEN v_estado_verificacion = 'aprobada' THEN NULL ELSE motivo_rechazo END
            WHERE id = v_id_verificacion;
        END IF;

        IF v_con_documentos THEN
            WITH borrados AS (
                DELETE FROM public.verificacion_documento
                WHERE id_verificacion = v_id_verificacion AND tipo = 'titularidad'
                RETURNING storage_path
            )
            SELECT array_agg(storage_path) INTO v_rutas_anteriores FROM borrados;

            -- Una ruta repetida choca con el índice único de storage_path y se deshace todo.
            INSERT INTO public.verificacion_documento (
                id_verificacion, tipo, storage_path, nombre_original, formato, tamano_bytes, sha256
            )
            SELECT v_id_verificacion, 'titularidad', d.storage_path, d.nombre_original, d.formato, d.tamano_bytes, d.sha256
            FROM jsonb_to_recordset(p_documentos) AS d(
                storage_path TEXT, nombre_original TEXT, formato TEXT, tamano_bytes INTEGER, sha256 TEXT
            );
        END IF;
    END IF;

    SELECT * INTO v_inmueble FROM public.inmueble WHERE id = p_id_inmueble;

    RETURN jsonb_build_object(
        'success', TRUE, 'statusCode', 200,
        'message', CASE
            WHEN v_reenvio THEN
                'Reenviamos la propiedad a revisión. Un administrador va a revisar la documentación antes de publicarla.'
            WHEN v_revision THEN
                'Guardamos los cambios. Como cambiaste la dirección, la propiedad queda en revisión y no se publica hasta que un administrador apruebe la documentación.'
            ELSE 'Inmueble actualizado exitosamente.'
        END,
        'inmueble', to_jsonb(v_inmueble),
        -- Documentos que se reemplazaron: la API borra sus archivos. Un archivo que se vuelve a enviar no se borra.
        'rutas_reemplazadas', COALESCE((
            SELECT jsonb_agg(r.ruta)
            FROM unnest(v_rutas_anteriores) AS r(ruta)
            WHERE NOT EXISTS (
                SELECT 1 FROM public.verificacion_documento vd WHERE vd.storage_path = r.ruta
            )
        ), '[]'::JSONB)
    );
END;
$$;

REVOKE ALL ON FUNCTION public.actualizar_propiedad_con_revision(INTEGER, INTEGER, JSONB, JSONB)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.actualizar_propiedad_con_revision(INTEGER, INTEGER, JSONB, JSONB) TO service_role;

NOTIFY pgrst, 'reload schema';
