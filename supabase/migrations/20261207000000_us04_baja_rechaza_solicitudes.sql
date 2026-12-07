-- US-04 y US-22 · Dar de baja una propiedad rechaza sus solicitudes pendientes y aceptadas
--
-- Antes las pendientes se podían seguir aceptando y las aceptadas quedaban así para siempre. Las
-- aceptadas con contrato firmado no se tocan: son el historial de un alquiler. El aviso al
-- postulante lo crea el trigger `trg_notificar_solicitud` ("Rechazaron tu solicitud", con el motivo).
--
-- Requiere `20261102000000_us05_gestion_contrato` y `20261201000000_us22_notificaciones`.
-- Se puede correr más de una vez.

-- ─── 1. Aviso de solicitud rechazada ───
-- Respecto de 20261201000000 el rechazo también avisa si la solicitud estaba aceptada.
CREATE OR REPLACE FUNCTION public.trg_notificar_solicitud()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_direccion TEXT := public.notif_direccion(NEW.id_inmueble);
BEGIN
    IF TG_OP = 'INSERT' THEN
        IF NEW.id_estado_solicitud = 1 THEN
            PERFORM public.crear_notificacion(
                NEW.id_locador, 'locador', 'solicitud_recibida', 'Nueva solicitud de alquiler',
                format('%s quiere alquilar %s.', public.notif_nombre_usuario(NEW.id_locatario), v_direccion),
                p_id_inmueble => NEW.id_inmueble, p_id_solicitud => NEW.id
            );
        END IF;
    ELSIF OLD.id_estado_solicitud = 1 AND NEW.id_estado_solicitud = 2 THEN
        PERFORM public.crear_notificacion(
            NEW.id_locatario, 'locatario', 'solicitud_aceptada', 'Aceptaron tu solicitud',
            format('Tu solicitud de alquiler para %s fue aceptada.', v_direccion),
            p_id_inmueble => NEW.id_inmueble, p_id_solicitud => NEW.id
        );
    ELSIF OLD.id_estado_solicitud IN (1, 2) AND NEW.id_estado_solicitud = 3 THEN
        PERFORM public.crear_notificacion(
            NEW.id_locatario, 'locatario', 'solicitud_rechazada', 'Rechazaron tu solicitud',
            format('Tu solicitud de alquiler para %s fue rechazada.', v_direccion)
                || COALESCE(' Motivo: ' || NULLIF(trim(NEW.mensaje_rechazo), ''), ''),
            p_id_inmueble => NEW.id_inmueble, p_id_solicitud => NEW.id
        );
    ELSIF OLD.id_estado_solicitud = 1 AND NEW.id_estado_solicitud = 4 THEN
        PERFORM public.crear_notificacion(
            NEW.id_locador, 'locador', 'solicitud_cancelada', 'Cancelaron una solicitud',
            format('%s canceló su solicitud de alquiler para %s.',
                public.notif_nombre_usuario(NEW.id_locatario), v_direccion),
            p_id_inmueble => NEW.id_inmueble, p_id_solicitud => NEW.id
        );
    END IF;

    RETURN NULL;
EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'No se pudo notificar la solicitud %: %', NEW.id, SQLERRM;
    RETURN NULL;
END;
$$;

-- ─── 2. Baja lógica de inmueble ───
-- Respecto de 20261102000000 solo se agrega el rechazo de las solicitudes.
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

-- ─── 3. Solicitudes que ya habían quedado abiertas ───
-- De propiedades dadas de baja antes de este cambio. También avisa a cada postulante.
-- NOTA: en esas bajas los borradores ya quedaron finalizados, así que acá el contrato firmado se
-- reconoce por la firma del locatario y no por el estado.
UPDATE public.solicitud s
SET id_estado_solicitud = 3,
    mensaje_rechazo = 'La propiedad fue dada de baja.',
    fecha_respuesta = now(),
    fecha_actualizacion = now()
FROM public.inmueble i
WHERE i.id = s.id_inmueble
  AND i.activo = FALSE
  AND (
      s.id_estado_solicitud = 1
      OR (s.id_estado_solicitud = 2 AND NOT EXISTS (
          SELECT 1
          FROM public.contrato c
          JOIN public.contrato_x_usuario cxu ON cxu.id_contrato = c.id
          WHERE c.id_solicitud = s.id
            AND cxu.tipo_firmante = 2
            AND cxu.estado_firma = 'firmado'
      ))
  );

NOTIFY pgrst, 'reload schema';
