-- US-04 Eliminar mis propiedades: no se elimina una propiedad en revisión
--
-- Criterio agregado por la verificación de propiedades (docs/modificacion_US.md): mientras el administrador
-- no la aprueba ni la rechaza (US-48), la propiedad no se puede eliminar. Responde 409 con el código
-- PROPIEDAD_EN_REVISION. Una propiedad rechazada sí se puede eliminar, y su solicitud queda como estaba.
--
-- El rechazo automático de 20261222000001 (la baja rechaza la solicitud pendiente) queda como resguardo
-- para cualquier otra forma de dar de baja una propiedad.
--
-- Respecto de 20261207000000 solo se agrega ese control. Requiere 20261213000001. Se puede correr más de
-- una vez.

CREATE OR REPLACE FUNCTION public.eliminar_inmueble_logico(
    p_id_inmueble INTEGER,
    p_id_locador INTEGER
)
RETURNS JSONB
LANGUAGE plpgsql
AS $$
DECLARE
    v_inmueble public.inmueble%ROWTYPE;
BEGIN
    -- Buscar y bloquear el inmueble durante la operación.
    SELECT *
    INTO v_inmueble
    FROM public.inmueble
    WHERE id = p_id_inmueble
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'success', false,
            'statusCode', 404,
            'message', 'Inmueble no encontrado.'
        );
    END IF;

    -- Verificar que pertenezca al locador autenticado.
    IF v_inmueble.id_locador <> p_id_locador THEN
        RETURN jsonb_build_object(
            'success', false,
            'statusCode', 403,
            'message', 'No tenés permiso para eliminar este inmueble.'
        );
    END IF;

    -- Evitar eliminar un inmueble que ya está inactivo.
    IF NOT v_inmueble.activo THEN
        RETURN jsonb_build_object(
            'success', false,
            'statusCode', 404,
            'message', 'Inmueble no encontrado.'
        );
    END IF;

    -- US-04: una propiedad en revisión no se elimina; se puede cuando el administrador la aprueba o la
    -- rechaza (US-48). Mismo código que al publicarla o pausarla en revisión (20261213000001).
    -- NOTA: el inmueble ya está bloqueado: si un administrador la está resolviendo, se espera y se lee el
    -- estado que dejó (resolver_verificacion también bloquea la propiedad).
    IF v_inmueble.estado_validacion = 'pendiente' THEN
        RETURN jsonb_build_object(
            'success', false,
            'statusCode', 409,
            'codigo', 'PROPIEDAD_EN_REVISION',
            'message', 'La propiedad está en revisión. Vas a poder eliminarla cuando un administrador la apruebe o la rechace.'
        );
    END IF;

    -- Solo se permite eliminar propiedades publicadas o pausadas.
    IF v_inmueble.estado_alquiler IN ('alquilado', 'publicado/alquilado') THEN
        RETURN jsonb_build_object(
            'success', false,
            'statusCode', 409,
            'message', 'No se puede eliminar un inmueble que está alquilado.'
        );
    END IF;

    IF v_inmueble.estado_alquiler NOT IN ('publicado', 'pausado') THEN
        RETURN jsonb_build_object(
            'success', false,
            'statusCode', 409,
            'message', 'El estado del inmueble no permite eliminarlo.'
        );
    END IF;

    -- Un contrato pendiente de firma tiene firmas en curso: resolverlo antes de eliminar.
    IF EXISTS (
        SELECT 1
        FROM public.contrato
        WHERE id_inmueble = p_id_inmueble
          AND estado = 4
          AND activo = TRUE
    ) THEN
        RETURN jsonb_build_object(
            'success', false,
            'statusCode', 409,
            'message', 'No se puede eliminar un inmueble con un contrato pendiente de firma.'
        );
    END IF;

    -- Rechazar las solicitudes pendientes y las aceptadas sin contrato firmado.
    -- NOTA: va antes de finalizar los contratos (después, un borrador quedaría igual que un
    -- contrato terminado: 2 vigente, 3 finalizado) y antes de inactivar el inmueble, para que
    -- `trg_notificar_inmueble` no las vea pendientes y cada postulante reciba un solo aviso.
    UPDATE public.solicitud s
    SET id_estado_solicitud = 3,
        mensaje_rechazo = 'La propiedad fue dada de baja.',
        fecha_respuesta = now(),
        fecha_actualizacion = now()
    WHERE s.id_inmueble = p_id_inmueble
      AND (
          s.id_estado_solicitud = 1
          OR (s.id_estado_solicitud = 2 AND NOT EXISTS (
              SELECT 1 FROM public.contrato c
              WHERE c.id_solicitud = s.id AND c.estado IN (2, 3)
          ))
      );

    -- Finalizar e inactivar los contratos asociados (la oferta y un eventual borrador).
    UPDATE public.contrato
    SET estado = 3,
        activo = false
    WHERE id_inmueble = p_id_inmueble;

    -- Inactivar el inmueble sin eliminarlo físicamente.
    UPDATE public.inmueble
    SET activo = false
    WHERE id = p_id_inmueble;

    RETURN jsonb_build_object(
        'success', true,
        'statusCode', 200,
        'message', 'Inmueble eliminado correctamente.'
    );
END;
$$;

NOTIFY pgrst, 'reload schema';
