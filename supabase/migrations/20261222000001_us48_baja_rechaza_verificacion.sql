-- US-48 · Dar de baja una propiedad rechaza su solicitud de verificación pendiente
--
-- Igual que con las solicitudes de alquiler (20261207000000): si el locador da de baja una propiedad en
-- revisión, su solicitud de verificación pasa a rechazada con el motivo "La propiedad fue dada de baja.",
-- sin revisor (`id_revisor` NULL: nadie la resolvió). Así no queda pendiente para siempre en la lista del
-- administrador y se conserva como historial. Las aprobadas y las rechazadas no se tocan.
--
-- Va como trigger sobre `inmueble.activo` para que valga con cualquier baja, no solo con
-- `eliminar_inmueble_logico`.
--
-- También reemplaza `resolver_verificacion` (20261222000000): cambia el orden de bloqueo (la propiedad antes
-- que la solicitud, como en la baja) y saca el 409 PROPIEDAD_ELIMINADA, que ya no puede pasar: una baja
-- deja la solicitud rechazada y el administrador recibe VERIFICACION_YA_RESUELTA.
--
-- Requiere 20261213000001 y 20261222000000. Se puede correr más de una vez.

-- ─── 1. Trigger de la baja ───
CREATE OR REPLACE FUNCTION public.rechazar_verificacion_al_dar_de_baja()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    UPDATE public.verificacion
    SET estado = 'rechazada',
        motivo_rechazo = 'La propiedad fue dada de baja.',
        id_revisor = NULL,
        fecha_resolucion = now()
    WHERE id_inmueble = NEW.id
      AND tipo = 'propiedad'
      AND estado = 'pendiente';

    -- La propiedad sigue como estaba ('pendiente' y pausada): dada de baja no se muestra en ningún lado.
    RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.rechazar_verificacion_al_dar_de_baja() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_rechazar_verificacion_al_dar_de_baja ON public.inmueble;
CREATE TRIGGER trg_rechazar_verificacion_al_dar_de_baja
    AFTER UPDATE OF activo ON public.inmueble
    FOR EACH ROW
    WHEN (OLD.activo IS TRUE AND NEW.activo IS NOT TRUE)
    EXECUTE FUNCTION public.rechazar_verificacion_al_dar_de_baja();

-- ─── 2. Solicitudes que ya habían quedado pendientes ───
-- De propiedades dadas de baja antes de este cambio.
UPDATE public.verificacion v
SET estado = 'rechazada',
    motivo_rechazo = 'La propiedad fue dada de baja.',
    id_revisor = NULL,
    fecha_resolucion = now()
FROM public.inmueble i
WHERE i.id = v.id_inmueble
  AND i.activo IS NOT TRUE
  AND v.tipo = 'propiedad'
  AND v.estado = 'pendiente';

-- ─── 3. Resolver una solicitud ───
-- Respecto de 20261222000000: orden de bloqueo usuario, propiedad y solicitud, y sin PROPIEDAD_ELIMINADA.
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
    -- - La propiedad antes que la solicitud, como en la baja (el trigger de arriba): si se da de baja a la
    --   vez, una espera a la otra en lugar de trabarse. Si la baja va primero, acá se encuentra la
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
        WHERE id = v_id_inmueble
        RETURNING * INTO v_inmueble;
    ELSE
        UPDATE public.inmueble
        SET estado_validacion = 'rechazada'
        WHERE id = v_id_inmueble;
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
