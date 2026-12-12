-- US-47 Aprobar o rechazar la identidad de un usuario
--
-- El administrador resuelve una solicitud pendiente: la aprueba o la rechaza con un motivo. En la misma
-- transacción se actualiza la identidad del usuario ('aprobada' o 'rechazada') y se registran quién la
-- resolvió y cuándo.
--
-- Si dos administradores resuelven la misma solicitud a la vez, gana el primero: el segundo la encuentra
-- resuelta y recibe 409, sin modificar nada. Una decisión tomada no se cambia; la solicitud solo vuelve a
-- revisión si el usuario reenvía las fotos (US-45).
--
-- Las de propiedad (US-48) se suman a esta misma función con su propia migración.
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
    v_verificacion public.verificacion%ROWTYPE;
    v_motivo TEXT := NULLIF(btrim(COALESCE(p_motivo, '')), '');
BEGIN
    IF p_decision NOT IN ('aprobar', 'rechazar') THEN
        RETURN jsonb_build_object(
            'success', FALSE, 'statusCode', 400,
            'message', 'La decisión debe ser aprobar o rechazar.'
        );
    END IF;

    IF p_decision = 'rechazar' AND (v_motivo IS NULL OR char_length(v_motivo) > 500) THEN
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

    -- Primero el usuario y después la solicitud: el mismo orden que el envío (US-45), para que un envío y
    -- una resolución simultáneos no se bloqueen entre sí.
    PERFORM 1 FROM public.usuario WHERE id = v_id_usuario FOR UPDATE;
    SELECT * INTO v_verificacion FROM public.verificacion WHERE id = p_id_verificacion FOR UPDATE;

    IF v_verificacion.estado <> 'pendiente' THEN
        RETURN jsonb_build_object(
            'success', FALSE, 'statusCode', 409, 'codigo', 'VERIFICACION_YA_RESUELTA',
            'message', 'Esta solicitud ya fue resuelta. Volvé a abrirla para ver la decisión.'
        );
    END IF;

    IF v_verificacion.tipo <> 'identidad' THEN
        RETURN jsonb_build_object(
            'success', FALSE, 'statusCode', 409, 'codigo', 'TIPO_NO_DISPONIBLE',
            'message', 'Las solicitudes de propiedades todavía no se pueden resolver.'
        );
    END IF;

    -- Al aprobar se conserva el motivo del último rechazo, si lo hubo: queda como historial y nunca se le
    -- muestra al usuario con la identidad aprobada.
    UPDATE public.verificacion
    SET estado = CASE WHEN p_decision = 'aprobar' THEN 'aprobada' ELSE 'rechazada' END,
        motivo_rechazo = CASE WHEN p_decision = 'rechazar' THEN v_motivo ELSE motivo_rechazo END,
        id_revisor = p_id_revisor,
        fecha_resolucion = now()
    WHERE id = p_id_verificacion;

    UPDATE public.usuario
    SET estado_verificacion = CASE WHEN p_decision = 'aprobar' THEN 'aprobada' ELSE 'rechazada' END
    WHERE id = v_id_usuario;

    -- TODO(backend): avisar el resultado al usuario (US-22, bloque C de docs/orden_desarrollo.md).

    RETURN jsonb_build_object(
        'success', TRUE, 'statusCode', 200,
        'message', CASE WHEN p_decision = 'aprobar'
            THEN 'La identidad quedó acreditada.'
            ELSE 'La solicitud quedó rechazada.' END
    );
END;
$$;

REVOKE ALL ON FUNCTION public.resolver_verificacion(BIGINT, INTEGER, TEXT, TEXT)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resolver_verificacion(BIGINT, INTEGER, TEXT, TEXT) TO service_role;

NOTIFY pgrst, 'reload schema';
