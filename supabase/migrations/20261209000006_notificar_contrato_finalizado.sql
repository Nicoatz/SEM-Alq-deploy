-- Aviso al finalizar un contrato.
--
-- Suma el tipo de aviso `contrato_finalizado` y hace que `finalizar_contrato`
-- (20261209000005) le avise al locatario, que es quien alquila. El locador no recibe nada: es quien
-- lo finalizó (regla general de US-22: se avisa a la otra parte, nunca a quien hizo la acción).
--
-- Como el resto de los avisos (US-22), crearlo nunca hace fallar la operación: si algo sale mal,
-- queda un WARNING en el log y el contrato se finaliza igual.

-- ─── 1. Nuevo tipo de aviso ───
-- Se busca el CHECK por lo que valida y no por su nombre, así no depende de cómo lo nombró Postgres.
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
        'pago_registrado', 'mensaje_nuevo', 'propiedad_pausada', 'propiedad_eliminada'
    ));

-- ─── 2. finalizar_contrato avisa al locatario ───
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

    -- US-22: solo al locatario; se excluye al locador, que es quien lo finalizó.
    PERFORM public.notificar_partes_contrato(
        p_id_contrato, p_id_locador, 'contrato_finalizado', 'Contrato finalizado',
        format('El locador finalizó el contrato de %s.', public.notif_direccion(v_contrato.id_inmueble))
    );

    RETURN jsonb_build_object(
        'success', true,
        'statusCode', 200,
        'message', 'El contrato quedó finalizado.'
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.finalizar_contrato(INTEGER, INTEGER) TO service_role;
REVOKE EXECUTE ON FUNCTION public.finalizar_contrato(INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
