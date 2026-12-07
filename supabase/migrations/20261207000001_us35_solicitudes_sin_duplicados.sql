-- US-35 y US-37 · Solicitudes sin duplicados con envíos o aceptaciones simultáneas
--
-- Los controles "ya tenés una solicitud activa" y "una sola aceptada por propiedad" se hacían en
-- la API antes de escribir, así que dos pedidos a la vez pasaban los dos.
--
-- Hay que aplicarla ANTES de desplegar la API que la usa. Se puede correr más de una vez.
--
-- NOTA: si ya hay pendientes duplicadas, el índice no se crea y no se aplica nada. Se buscan con:
--   SELECT id_inmueble, id_locatario, array_agg(id ORDER BY id) AS solicitudes
--   FROM public.solicitud WHERE id_estado_solicitud = 1
--   GROUP BY id_inmueble, id_locatario HAVING count(*) > 1;

-- ─── 1. Una sola pendiente por persona y propiedad ───
-- Solo las pendientes: quien tiene una aceptada de un alquiler terminado debe poder volver a pedir.
CREATE UNIQUE INDEX IF NOT EXISTS uq_solicitud_pendiente
    ON public.solicitud (id_inmueble, id_locatario)
    WHERE id_estado_solicitud = 1;

-- ─── 2. Alta de la solicitud con sus garantías ───
-- En una sola transacción: antes, si fallaban las garantías quedaba la solicitud incompleta.
-- Las validaciones de los datos siguen en la API.
CREATE OR REPLACE FUNCTION public.crear_solicitud(
    p_data JSONB,
    p_garantias INTEGER[]
)
RETURNS JSONB
LANGUAGE plpgsql
AS $$
DECLARE
    v_id INTEGER;
BEGIN
    BEGIN
        INSERT INTO public.solicitud (
            id_inmueble, id_locador, id_locatario, id_estado_solicitud, id_situacion_ocupacional,
            mensaje, telefono, email, ingresos_aprox, cantidad_personas,
            posee_mascotas, detalles_mascotas, acepta_condiciones
        )
        SELECT
            id_inmueble, id_locador, id_locatario, id_estado_solicitud, id_situacion_ocupacional,
            mensaje, telefono, email, ingresos_aprox, cantidad_personas,
            posee_mascotas, detalles_mascotas, acepta_condiciones
        FROM jsonb_populate_record(NULL::public.solicitud, p_data)
        RETURNING id INTO v_id;
    EXCEPTION WHEN unique_violation THEN
        RETURN jsonb_build_object(
            'success', false,
            'statusCode', 409,
            'message', 'Ya tenés una solicitud activa para esta propiedad.'
        );
    END;

    INSERT INTO public.solicitud_x_garantia (id_solicitud, id_tipo_garantia)
    SELECT v_id, unnest(p_garantias);

    RETURN jsonb_build_object('success', true, 'statusCode', 201, 'id', v_id);
END;
$$;

-- ─── 3. Aceptar una solicitud ───
-- Bloquea la propiedad: la segunda aceptación espera y ya ve la primera.
CREATE OR REPLACE FUNCTION public.aceptar_solicitud(
    p_id_solicitud INTEGER,
    p_id_locador INTEGER
)
RETURNS JSONB
LANGUAGE plpgsql
AS $$
DECLARE
    v_id_inmueble INTEGER;
BEGIN
    SELECT id_inmueble INTO v_id_inmueble
    FROM public.solicitud
    WHERE id = p_id_solicitud AND id_locador = p_id_locador;

    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'success', false,
            'statusCode', 404,
            'message', 'La solicitud no existe o no pertenece al locador.'
        );
    END IF;

    PERFORM 1 FROM public.inmueble WHERE id = v_id_inmueble AND activo FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'success', false,
            'statusCode', 409,
            'message', 'La propiedad fue dada de baja.'
        );
    END IF;

    -- Regla del equipo: una sola aceptada en curso por propiedad. Es la que todavía no originó un
    -- contrato o la que originó uno vigente (2), pendiente de firma (4) o borrador (5).
    IF EXISTS (
        SELECT 1
        FROM public.solicitud s
        WHERE s.id_inmueble = v_id_inmueble
          AND s.id_estado_solicitud = 2
          AND s.id <> p_id_solicitud
          AND (
              NOT EXISTS (SELECT 1 FROM public.contrato c WHERE c.id_solicitud = s.id)
              OR EXISTS (SELECT 1 FROM public.contrato c WHERE c.id_solicitud = s.id AND c.estado IN (2, 4, 5))
          )
    ) THEN
        RETURN jsonb_build_object(
            'success', false,
            'statusCode', 409,
            'codigo', 'PROPIEDAD_CON_SOLICITUD_ACEPTADA',
            'message', 'La propiedad ya tiene una solicitud aceptada. Solo se puede aceptar una por propiedad.'
        );
    END IF;

    UPDATE public.solicitud
    SET id_estado_solicitud = 2,
        mensaje_rechazo = NULL,
        fecha_respuesta = now()
    WHERE id = p_id_solicitud AND id_estado_solicitud = 1;

    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'success', false,
            'statusCode', 409,
            'message', 'La solicitud dejó de estar pendiente.'
        );
    END IF;

    RETURN jsonb_build_object('success', true, 'statusCode', 200);
END;
$$;

-- Solo las usa la API.
REVOKE EXECUTE ON FUNCTION public.crear_solicitud(JSONB, INTEGER[]) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.aceptar_solicitud(INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.crear_solicitud(JSONB, INTEGER[]) TO service_role;
GRANT EXECUTE ON FUNCTION public.aceptar_solicitud(INTEGER, INTEGER) TO service_role;

NOTIFY pgrst, 'reload schema';
