-- US-22 · Avisar el resultado de cada verificación
--
-- Criterios de US-22 (docs/modificacion_US.md):
-- - Al aprobarse o rechazarse la identidad de un usuario, se le avisa a ese usuario. Si fue rechazada, el
--   aviso incluye el motivo.
-- - Al aprobarse o rechazarse el alta o el cambio de dirección de una propiedad, se le avisa al locador. Si
--   fue rechazada, el aviso incluye el motivo.
-- - El administrador no recibe avisos por las solicitudes nuevas: las ve en el contador de pendientes (US-46).
--   Por eso esta migración no avisa nada al enviar el DNI, al dar de alta ni al modificar una propiedad.
--
-- Suma cuatro tipos de aviso (identidad_aprobada, identidad_rechazada, propiedad_aprobada y
-- propiedad_rechazada) y reemplaza los dos TODO(backend) de `resolver_verificacion` (20261222000001) por
-- una llamada a `notificar_resultado_verificacion`.
--
-- NOTA: el aviso sale de `resolver_verificacion` y no de un trigger sobre `verificacion`, por dos motivos:
-- - La baja de una propiedad en revisión también rechaza su solicitud (trigger de 20261222000001). Esa
--   la hizo el mismo locador, y la regla de US-22 es no avisarle a quien hizo la acción.
-- - El texto del aviso de una propiedad aprobada dice si quedó publicada o pausada. Ese estado se aplica
--   en la propiedad después de resolver la solicitud, en la misma función.
--
-- NOTA: el mismo aviso sirve para el alta y para el cambio de dirección (US-03). La solicitud es una sola
-- por propiedad y no guarda por qué se reabrió, así que el texto habla de "tu propiedad" en los dos casos.
--
-- Como el resto de los avisos (20261201000000), crearlo nunca hace fallar la resolución: si algo sale
-- mal, queda un WARNING en el log y la solicitud se resuelve igual.
--
-- Requiere 20261201000000, 20261209000006 y 20261222000001. Se puede correr más de una vez.

-- ─── 1. Nuevos tipos de aviso ───
-- Se busca el CHECK por lo que valida y no por su nombre, como en 20261209000006.
DO $$
DECLARE
    v_constraint TEXT;
BEGIN
    FOR v_constraint IN
        SELECT conname
        FROM pg_constraint
        WHERE conrelid = 'public.notificacion'::regclass
          AND contype = 'c'
          AND pg_get_constraintdef(oid) LIKE '%solicitud_recibida%'
    LOOP
        EXECUTE format('ALTER TABLE public.notificacion DROP CONSTRAINT %I', v_constraint);
    END LOOP;
END;
$$;

ALTER TABLE public.notificacion
    ADD CONSTRAINT notificacion_tipo_check CHECK (tipo IN (
        'solicitud_recibida', 'solicitud_aceptada', 'solicitud_rechazada', 'solicitud_cancelada',
        'reclamo_registrado', 'reclamo_en_proceso', 'reclamo_resuelto', 'reclamo_cancelado',
        'contrato_enviado_firma', 'contrato_firmado_parte', 'contrato_vigente',
        'contrato_rechazado', 'contrato_reabierto', 'contrato_descartado', 'contrato_finalizado',
        'pago_registrado', 'mensaje_nuevo', 'propiedad_pausada', 'propiedad_eliminada',
        'identidad_aprobada', 'identidad_rechazada', 'propiedad_aprobada', 'propiedad_rechazada'
    ));

-- ─── 2. Aviso del resultado ───
-- Lee la solicitud ya resuelta y, si es de una propiedad, el estado que le quedó.
-- - Identidad: llega con rol 'locatario', que tienen todas las cuentas (todos se registran como
--   locatarios). La lista no filtra por rol, así que lo recibe igual una cuenta que también es locadora.
-- - Propiedad: llega con rol 'locador' y con `id_inmueble`, para que el front lleve a esa propiedad (US-23).
CREATE OR REPLACE FUNCTION public.notificar_resultado_verificacion(p_id_verificacion BIGINT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_verificacion public.verificacion%ROWTYPE;
    v_estado_alquiler TEXT;
    v_direccion TEXT;
    v_motivo TEXT;
BEGIN
    SELECT * INTO v_verificacion FROM public.verificacion WHERE id = p_id_verificacion;
    IF NOT FOUND OR v_verificacion.estado NOT IN ('aprobada', 'rechazada') THEN
        RETURN;
    END IF;

    -- El motivo siempre termina en punto, para que la frase que sigue se lea bien.
    v_motivo := btrim(COALESCE(v_verificacion.motivo_rechazo, ''));
    IF v_motivo <> '' AND v_motivo !~ '[.!?]$' THEN
        v_motivo := v_motivo || '.';
    END IF;

    IF v_verificacion.tipo = 'identidad' THEN
        IF v_verificacion.estado = 'aprobada' THEN
            PERFORM public.crear_notificacion(
                v_verificacion.id_usuario, 'locatario', 'identidad_aprobada', 'Aprobaron tu identidad',
                'Revisaron tu DNI y acreditaron tu identidad. Ya podés publicar propiedades y solicitar alquileres.'
            );
        ELSE
            PERFORM public.crear_notificacion(
                v_verificacion.id_usuario, 'locatario', 'identidad_rechazada', 'Rechazaron tu identidad',
                'Revisaron tu DNI y no acreditaron tu identidad.'
                    || CASE WHEN v_motivo <> '' THEN ' Motivo: ' || v_motivo ELSE '' END
                    || ' Podés corregir tus datos y volver a enviarlos desde Mi perfil.'
            );
        END IF;
        RETURN;
    END IF;

    v_direccion := public.notif_direccion(v_verificacion.id_inmueble);

    IF v_verificacion.estado = 'aprobada' THEN
        SELECT estado_alquiler INTO v_estado_alquiler
        FROM public.inmueble WHERE id = v_verificacion.id_inmueble;

        PERFORM public.crear_notificacion(
            v_verificacion.id_usuario, 'locador', 'propiedad_aprobada', 'Aprobaron tu propiedad',
            format('Revisaron %s y la aprobaron.', v_direccion)
                || CASE WHEN v_estado_alquiler = 'publicado'
                    THEN ' Ya está publicada.'
                    ELSE ' Quedó pausada, como la cargaste: podés publicarla desde Mis propiedades.' END,
            p_id_inmueble => v_verificacion.id_inmueble
        );
    ELSE
        PERFORM public.crear_notificacion(
            v_verificacion.id_usuario, 'locador', 'propiedad_rechazada', 'Rechazaron tu propiedad',
            format('Revisaron %s y la rechazaron.', v_direccion)
                || CASE WHEN v_motivo <> '' THEN ' Motivo: ' || v_motivo ELSE '' END
                || ' Podés modificarla para volver a enviarla, o eliminarla, desde Mis propiedades.',
            p_id_inmueble => v_verificacion.id_inmueble
        );
    END IF;
EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'No se pudo avisar el resultado de la verificación %: %', p_id_verificacion, SQLERRM;
END;
$$;

REVOKE ALL ON FUNCTION public.notificar_resultado_verificacion(BIGINT) FROM PUBLIC, anon, authenticated;

-- ─── 3. Resolver una solicitud ───
-- Igual que en 20261222000001, con el aviso del resultado en lugar de los dos TODO(backend).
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
    v_id_inmueble INTEGER;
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

    -- El usuario y la propiedad de una solicitud no cambian: se leen sin bloquear para saber qué bloquear.
    SELECT id_usuario, id_inmueble INTO v_id_usuario, v_id_inmueble
    FROM public.verificacion WHERE id = p_id_verificacion;
    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'success', FALSE, 'statusCode', 404,
            'message', 'No se encontró la solicitud de verificación.'
        );
    END IF;

    -- Orden de bloqueo: usuario, propiedad y solicitud.
    -- - El usuario primero, como en el envío del DNI (US-45), el alta (US-01) y al modificar los datos
    --   (US-21). Además, la identidad que se lee para aprobar una propiedad no cambia hasta el final.
    -- - La propiedad antes que la solicitud, como en la baja (trigger de 20261222000001): si se da de baja
    --   a la vez, una espera a la otra en lugar de trabarse. Si la baja va primero, acá se encuentra la
    --   solicitud ya rechazada.
    SELECT * INTO v_usuario FROM public.usuario WHERE id = v_id_usuario FOR UPDATE;
    IF v_id_inmueble IS NOT NULL THEN
        SELECT * INTO v_inmueble FROM public.inmueble WHERE id = v_id_inmueble FOR UPDATE;
    END IF;
    SELECT * INTO v_verificacion FROM public.verificacion WHERE id = p_id_verificacion FOR UPDATE;

    -- Se borró en el medio (por ejemplo, junto con el usuario).
    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'success', FALSE, 'statusCode', 404,
            'message', 'No se encontró la solicitud de verificación.'
        );
    END IF;

    IF v_verificacion.estado <> 'pendiente' THEN
        RETURN jsonb_build_object(
            'success', FALSE, 'statusCode', 409, 'codigo', 'VERIFICACION_YA_RESUELTA',
            'message', 'Esta solicitud ya fue resuelta. Volvé a abrirla para ver la decisión.'
        );
    END IF;

    -- Criterio de US-48: no se aprueba si el locador no tiene la identidad acreditada en este momento
    -- (pudo cambiar sus datos después del alta, US-21). Rechazarla sí se puede.
    IF v_verificacion.tipo = 'propiedad' AND v_aprobar
       AND v_usuario.estado_verificacion IS DISTINCT FROM 'aprobada' THEN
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

        -- US-22: aviso al usuario, con el motivo si se rechazó.
        PERFORM public.notificar_resultado_verificacion(p_id_verificacion);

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
        WHERE id = v_id_inmueble
        RETURNING * INTO v_inmueble;
    ELSE
        UPDATE public.inmueble
        SET estado_validacion = 'rechazada'
        WHERE id = v_id_inmueble;
    END IF;

    -- US-22: aviso al locador, después de aplicar el estado para que el texto diga si quedó publicada.
    PERFORM public.notificar_resultado_verificacion(p_id_verificacion);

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
