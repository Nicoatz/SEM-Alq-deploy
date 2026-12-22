-- US-48 Aprobar o rechazar el alta de una propiedad
--
-- Suma las solicitudes de propiedad (US-01) a `resolver_verificacion` (US-47). Lo de identidad no cambia.
--
-- Al aprobar una propiedad:
-- - El locador tiene que tener la identidad acreditada en ese momento. Si no la tiene, 409
--   IDENTIDAD_LOCADOR_NO_ACREDITADA y no se modifica nada: el administrador la puede rechazar o esperar.
-- - La propiedad pasa a aprobada y toma el estado que el locador eligió en el alta (`estado_al_aprobar`):
--   publicada o pausada. Si faltara, queda pausada (ver la NOTA de 20261213000001). Al publicarse, los
--   triggers de US-29 completan `publicado_en` y registran el evento de publicación.
--
-- Al rechazar una propiedad, queda rechazada y pausada, con el motivo en la solicitud. Se conserva
-- `estado_al_aprobar` por si el locador la reenvía (US-03).
--
-- Una propiedad eliminada por el locador mientras estaba en revisión no se resuelve: 409
-- PROPIEDAD_ELIMINADA. US-04 va a impedir eliminarla en revisión; esto cubre lo que quedó de antes.
--
--   p_decision: 'aprobar' o 'rechazar'.
--   p_motivo:   obligatorio para rechazar (hasta 500 caracteres). Se ignora al aprobar.
--
-- Devuelve { success, statusCode, codigo?, message }.
CREATE OR REPLACE FUNCTION public.resolver_verificacion(
    p_id_verificacion BIGINT,
    p_id_revisor INTEGER,
    p_decision TEXT,
    p_motivo TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_id_usuario INTEGER;
    v_usuario public.usuario%ROWTYPE;
    v_verificacion public.verificacion%ROWTYPE;
    v_inmueble public.inmueble%ROWTYPE;
    v_motivo TEXT := NULLIF(btrim(COALESCE(p_motivo, '')), '');
    v_aprobar BOOLEAN := p_decision = 'aprobar';
BEGIN
    IF p_decision IS NULL OR p_decision NOT IN ('aprobar', 'rechazar') THEN
        RETURN jsonb_build_object(
            'success', FALSE, 'statusCode', 400,
            'message', 'La decisión debe ser aprobar o rechazar.'
        );
    END IF;

    IF NOT v_aprobar AND (v_motivo IS NULL OR char_length(v_motivo) > 500) THEN
        RETURN jsonb_build_object(
            'success', FALSE, 'statusCode', 400,
            'message', 'Para rechazar, indicá un motivo de hasta 500 caracteres.'
        );
    END IF;

    SELECT id_usuario INTO v_id_usuario FROM public.verificacion WHERE id = p_id_verificacion;
    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'success', FALSE, 'statusCode', 404,
            'message', 'No se encontró la solicitud de verificación.'
        );
    END IF;

    -- Orden de bloqueo: usuario, solicitud y propiedad. El usuario primero, como en el envío del DNI (US-45),
    -- en el alta (US-01) y al modificar los datos (US-21): así no se bloquean entre sí, y la identidad que
    -- se lee para aprobar una propiedad no puede cambiar hasta que termine esta transacción.
    SELECT * INTO v_usuario FROM public.usuario WHERE id = v_id_usuario FOR UPDATE;
    SELECT * INTO v_verificacion FROM public.verificacion WHERE id = p_id_verificacion FOR UPDATE;

    IF v_verificacion.estado <> 'pendiente' THEN
        RETURN jsonb_build_object(
            'success', FALSE, 'statusCode', 409, 'codigo', 'VERIFICACION_YA_RESUELTA',
            'message', 'Esta solicitud ya fue resuelta. Volvé a abrirla para ver la decisión.'
        );
    END IF;

    IF v_verificacion.tipo = 'propiedad' THEN
        SELECT * INTO v_inmueble FROM public.inmueble WHERE id = v_verificacion.id_inmueble FOR UPDATE;

        IF NOT FOUND OR v_inmueble.activo IS NOT TRUE THEN
            RETURN jsonb_build_object(
                'success', FALSE, 'statusCode', 409, 'codigo', 'PROPIEDAD_ELIMINADA',
                'message', 'El locador eliminó esta propiedad. No hace falta revisarla.'
            );
        END IF;

        -- Criterio de US-48: no se aprueba si el locador no tiene la identidad acreditada en este momento
        -- (pudo cambiar sus datos después del alta, US-21). Rechazarla sí se puede.
        IF v_aprobar AND v_usuario.estado_verificacion IS DISTINCT FROM 'aprobada' THEN
            RETURN jsonb_build_object(
                'success', FALSE, 'statusCode', 409, 'codigo', 'IDENTIDAD_LOCADOR_NO_ACREDITADA',
                'message', CASE v_usuario.estado_verificacion
                    WHEN 'pendiente' THEN
                        'La identidad del locador está en revisión. Resolvela antes de aprobar la propiedad.'
                    WHEN 'rechazada' THEN
                        'La identidad del locador fue rechazada. No se puede aprobar la propiedad hasta que la acredite.'
                    ELSE
                        'El locador no tiene la identidad acreditada. No se puede aprobar la propiedad hasta que la acredite.'
                END
            );
        END IF;
    END IF;

    -- Al aprobar se conserva el motivo del último rechazo, si lo hubo: queda como historial y nunca se le
    -- muestra al usuario con la solicitud aprobada.
    UPDATE public.verificacion
    SET estado = CASE WHEN v_aprobar THEN 'aprobada' ELSE 'rechazada' END,
        motivo_rechazo = CASE WHEN v_aprobar THEN motivo_rechazo ELSE v_motivo END,
        id_revisor = p_id_revisor,
        fecha_resolucion = now()
    WHERE id = p_id_verificacion;

    IF v_verificacion.tipo = 'identidad' THEN
        UPDATE public.usuario
        SET estado_verificacion = CASE WHEN v_aprobar THEN 'aprobada' ELSE 'rechazada' END
        WHERE id = v_id_usuario;

        -- TODO(backend): avisar el resultado al usuario (US-22, bloque C de docs/orden_desarrollo.md).

        RETURN jsonb_build_object(
            'success', TRUE, 'statusCode', 200,
            'message', CASE WHEN v_aprobar
                THEN 'La identidad quedó acreditada.'
                ELSE 'La solicitud quedó rechazada.' END
        );
    END IF;

    -- Propiedad. Sin aprobar siempre está pausada (inmueble_sin_aprobar_pausada_check): al aprobarla toma el
    -- estado elegido en el alta; al rechazarla sigue pausada.
    IF v_aprobar THEN
        UPDATE public.inmueble
        SET estado_validacion = 'aprobada',
            estado_alquiler = COALESCE(estado_al_aprobar, 'pausado'),
            estado_al_aprobar = NULL
        WHERE id = v_inmueble.id
        RETURNING * INTO v_inmueble;
    ELSE
        UPDATE public.inmueble
        SET estado_validacion = 'rechazada'
        WHERE id = v_inmueble.id;
    END IF;

    -- TODO(backend): avisar el resultado al locador (US-22, bloque C de docs/orden_desarrollo.md).

    RETURN jsonb_build_object(
        'success', TRUE, 'statusCode', 200,
        'message', CASE
            WHEN NOT v_aprobar THEN 'La solicitud quedó rechazada.'
            WHEN v_inmueble.estado_alquiler = 'publicado' THEN 'La propiedad quedó aprobada y publicada.'
            ELSE 'La propiedad quedó aprobada. Queda pausada, como la cargó el locador.'
        END
    );
END;
$$;

REVOKE ALL ON FUNCTION public.resolver_verificacion(BIGINT, INTEGER, TEXT, TEXT)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resolver_verificacion(BIGINT, INTEGER, TEXT, TEXT) TO service_role;

NOTIFY pgrst, 'reload schema';
