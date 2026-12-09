-- Finalizar un contrato vigente.
--
-- Hasta ahora un contrato vigente no tenía forma de terminar: solo pasaba a finalizado (estado 3)
-- cuando se eliminaba la propiedad. Esta función es la acción del locador "Finalizar contrato".
--
-- En UNA transacción:
--   · el contrato pasa a finalizado (estado 3). Sigue activo: queda de historial para las dos partes;
--   · la propiedad deja de figurar como alquilada. "Alquilado" es un estado derivado del contrato
--     (ver `validar_estado_inicial_inmueble`), así que al terminar vuelve a:
--       - `publicado`, si estaba `publicado/alquilado` (ya estaba publicada: sigue recibiendo solicitudes);
--       - `pausado`, si estaba `alquilado`: no reaparece en la búsqueda sola, el locador decide cuándo
--         volver a publicarla (`cambiar_estado_publicacion`).
--
-- Lo que NO toca: la solicitud aceptada que originó el contrato queda "aceptada" (es el historial de ese
-- alquiler; `aceptar_solicitud` ya ignora a las aceptadas con contrato finalizado), ni los períodos de cobro
-- ni los pagos ya registrados.
--
-- Reglas: solo el locador dueño de la propiedad y solo un contrato vigente.
-- Respuesta: JSONB { success, statusCode, message, codigo? }, como `reabrir_contrato`.

CREATE OR REPLACE FUNCTION public.finalizar_contrato(
    p_id_contrato INTEGER,
    p_id_locador INTEGER
)
RETURNS JSONB
LANGUAGE plpgsql
AS $$
DECLARE
    v_contrato public.contrato%ROWTYPE;
BEGIN
    -- Bloquear el contrato; la oferta (estado 1) nunca se finaliza por acá.
    SELECT c.*
    INTO v_contrato
    FROM public.contrato c
    JOIN public.inmueble i ON i.id = c.id_inmueble
    WHERE c.id = p_id_contrato
      AND c.estado <> 1
      AND c.activo = TRUE
      AND i.id_locador = p_id_locador
    FOR UPDATE OF c;

    -- Inexistente y ajeno se informan igual.
    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'success', false,
            'statusCode', 404,
            'message', 'No encontramos este contrato.'
        );
    END IF;

    IF v_contrato.estado = 3 THEN
        RETURN jsonb_build_object(
            'success', false,
            'statusCode', 409,
            'codigo', 'CONTRATO_FINALIZADO',
            'message', 'El contrato ya está finalizado.'
        );
    END IF;

    IF v_contrato.estado <> 2 THEN
        RETURN jsonb_build_object(
            'success', false,
            'statusCode', 409,
            'codigo', 'CONTRATO_NO_VIGENTE',
            'message', 'Solo se puede finalizar un contrato vigente.'
        );
    END IF;

    UPDATE public.contrato
    SET estado = 3
    WHERE id = v_contrato.id;

    UPDATE public.inmueble
    SET estado_alquiler = CASE
            WHEN estado_alquiler = 'publicado/alquilado' THEN 'publicado'
            ELSE 'pausado'
        END
    WHERE id = v_contrato.id_inmueble
      AND estado_alquiler IN ('alquilado', 'publicado/alquilado');

    RETURN jsonb_build_object(
        'success', true,
        'statusCode', 200,
        'message', 'El contrato quedó finalizado.'
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.finalizar_contrato(INTEGER, INTEGER) TO service_role;
REVOKE EXECUTE ON FUNCTION public.finalizar_contrato(INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
