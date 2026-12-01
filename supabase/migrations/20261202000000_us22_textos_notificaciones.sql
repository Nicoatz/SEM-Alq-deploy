-- US-22 · Textos de las notificaciones: monto en el título y propiedad en el texto
--
-- Ajusta tres avisos de `20261201000000_us22_notificaciones` para que se entiendan sin abrirlos:
--   · pago registrado: el título dice el mes y el monto;
--   · reclamo en proceso y mensaje nuevo: el texto identifica la propiedad.
-- No cambia a quién ni cuándo se avisa. Los avisos ya creados quedan como están.
--
-- Requiere la migración anterior. Se puede correr más de una vez.

-- ─── 1. Funciones auxiliares ───

-- "$ 470.000" o "$ 470.000,50" (formato argentino, sin depender del idioma de la base).
CREATE OR REPLACE FUNCTION public.notif_monto(p_monto NUMERIC)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
    SELECT '$ ' || regexp_replace(translate(to_char(p_monto, 'FM999,999,999,990.00'), ',.', '.,'), ',00$', '');
$$;

-- "septiembre" a partir de un período "AAAA-MM".
CREATE OR REPLACE FUNCTION public.notif_mes(p_periodo TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
    SELECT (ARRAY['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto',
                  'septiembre', 'octubre', 'noviembre', 'diciembre'])[right(p_periodo, 2)::INTEGER];
$$;

REVOKE EXECUTE ON FUNCTION public.notif_monto(NUMERIC) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notif_mes(TEXT) FROM PUBLIC, anon, authenticated;

-- ─── 2. Triggers redefinidos ───

-- Pagos: título con el mes y el monto.
CREATE OR REPLACE FUNCTION public.trg_notificar_cobro()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_dato RECORD;
BEGIN
    FOR v_dato IN
        SELECT cxu.id_usuario, c.id AS id_contrato, c.id_inmueble, pc.periodo
        FROM public.periodo_cobro pc
        JOIN public.contrato c ON c.id = pc.id_contrato
        JOIN public.contrato_x_usuario cxu ON cxu.id_contrato = c.id AND cxu.tipo_firmante = 2
        WHERE pc.id = NEW.id_periodo
          AND cxu.id_usuario <> NEW.id_usuario_registro
    LOOP
        PERFORM public.crear_notificacion(
            v_dato.id_usuario, 'locatario', 'pago_registrado',
            format('Se registró tu pago de %s · %s',
                public.notif_mes(v_dato.periodo), public.notif_monto(NEW.monto)),
            format('Se registró tu pago del período %s/%s de %s. Ya podés ver el comprobante %s.',
                right(v_dato.periodo, 2), left(v_dato.periodo, 4),
                public.notif_direccion(v_dato.id_inmueble), NEW.numero_comprobante),
            p_id_inmueble => v_dato.id_inmueble, p_id_contrato => v_dato.id_contrato, p_id_cobro => NEW.id
        );
    END LOOP;

    RETURN NULL;
EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'No se pudo notificar el cobro %: %', NEW.id, SQLERRM;
    RETURN NULL;
END;
$$;

-- Reclamos: "en proceso" nombra la propiedad.
CREATE OR REPLACE FUNCTION public.trg_notificar_reclamo()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_id_locador INTEGER;
    v_direccion TEXT := public.notif_direccion(NEW.id_inmueble);
BEGIN
    SELECT id_locador INTO v_id_locador FROM public.inmueble WHERE id = NEW.id_inmueble;

    IF TG_OP = 'INSERT' THEN
        PERFORM public.crear_notificacion(
            v_id_locador, 'locador', 'reclamo_registrado', 'Nuevo reclamo',
            format('%s registró el reclamo "%s" sobre %s.',
                public.notif_nombre_usuario(NEW.id_locatario), NEW.titulo, v_direccion),
            p_id_inmueble => NEW.id_inmueble, p_id_reclamo => NEW.id, p_id_contrato => NEW.id_contrato
        );
    ELSIF NEW.id_estado_reclamo IS DISTINCT FROM OLD.id_estado_reclamo THEN
        IF NEW.id_estado_reclamo = 2 THEN
            PERFORM public.crear_notificacion(
                NEW.id_locatario, 'locatario', 'reclamo_en_proceso', 'Tu reclamo está en proceso',
                format('Tu reclamo "%s" sobre %s está en proceso: el locador respondió.', NEW.titulo, v_direccion),
                p_id_inmueble => NEW.id_inmueble, p_id_reclamo => NEW.id, p_id_contrato => NEW.id_contrato
            );
        ELSIF NEW.id_estado_reclamo = 3 THEN
            PERFORM public.crear_notificacion(
                v_id_locador, 'locador', 'reclamo_resuelto', 'Reclamo resuelto',
                format('%s marcó como resuelto el reclamo "%s" sobre %s.',
                    public.notif_nombre_usuario(NEW.id_locatario), NEW.titulo, v_direccion),
                p_id_inmueble => NEW.id_inmueble, p_id_reclamo => NEW.id, p_id_contrato => NEW.id_contrato
            );
        ELSIF NEW.id_estado_reclamo = 4 THEN
            PERFORM public.crear_notificacion(
                v_id_locador, 'locador', 'reclamo_cancelado', 'Reclamo cancelado',
                format('%s canceló el reclamo "%s" sobre %s.',
                    public.notif_nombre_usuario(NEW.id_locatario), NEW.titulo, v_direccion),
                p_id_inmueble => NEW.id_inmueble, p_id_reclamo => NEW.id, p_id_contrato => NEW.id_contrato
            );
        END IF;
    END IF;

    RETURN NULL;
EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'No se pudo notificar el reclamo %: %', NEW.id, SQLERRM;
    RETURN NULL;
END;
$$;

-- Mensajes: el texto nombra la propiedad.
CREATE OR REPLACE FUNCTION public.trg_notificar_mensaje()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_conversacion public.conversacion%ROWTYPE;
    v_destinatario INTEGER;
    v_rol VARCHAR(20);
    v_emisor TEXT;
    v_id_inmueble INTEGER;
    v_contexto TEXT;
BEGIN
    SELECT * INTO v_conversacion FROM public.conversacion WHERE id = NEW.id_conversacion;

    IF NEW.id_emisor = v_conversacion.id_locador THEN
        v_destinatario := v_conversacion.id_locatario;
        v_rol := 'locatario';
    ELSE
        v_destinatario := v_conversacion.id_locador;
        v_rol := 'locador';
    END IF;

    IF v_conversacion.id_reclamo IS NOT NULL AND EXISTS (
        SELECT 1 FROM public.notificacion
        WHERE id_usuario = v_destinatario
          AND id_reclamo = v_conversacion.id_reclamo
          AND tipo = 'reclamo_en_proceso'
          AND fecha_creacion = now()
    ) THEN
        RETURN NULL;
    END IF;

    v_emisor := public.notif_nombre_usuario(NEW.id_emisor);

    -- La propiedad sale de la conversación o, si no la tiene, de su reclamo o contrato.
    v_id_inmueble := COALESCE(
        v_conversacion.id_inmueble,
        (SELECT id_inmueble FROM public.reclamo WHERE id = v_conversacion.id_reclamo),
        (SELECT id_inmueble FROM public.contrato WHERE id = v_conversacion.id_contrato)
    );

    -- Cómo ubica el texto al mensaje. Sin propiedad (consulta general), queda el asunto.
    v_contexto := CASE
        WHEN v_id_inmueble IS NULL THEN format('en "%s"', v_conversacion.asunto)
        WHEN v_conversacion.id_reclamo IS NOT NULL THEN format('en el reclamo "%s" de %s',
            (SELECT titulo FROM public.reclamo WHERE id = v_conversacion.id_reclamo),
            public.notif_direccion(v_id_inmueble))
        ELSE 'sobre ' || public.notif_direccion(v_id_inmueble)
    END;

    INSERT INTO public.notificacion AS n (
        id_usuario, rol_destino, tipo, titulo, mensaje,
        id_inmueble, id_reclamo, id_contrato, id_conversacion
    )
    VALUES (
        v_destinatario, v_rol, 'mensaje_nuevo', 'Mensaje nuevo',
        format('%s te envió un mensaje %s.', v_emisor, v_contexto),
        v_id_inmueble, v_conversacion.id_reclamo, v_conversacion.id_contrato, v_conversacion.id
    )
    ON CONFLICT (id_usuario, id_conversacion) WHERE tipo = 'mensaje_nuevo' AND NOT leida
    DO UPDATE SET
        cantidad = n.cantidad + 1,
        titulo = 'Mensajes nuevos',
        mensaje = format('%s mensajes nuevos de %s %s.', n.cantidad + 1, v_emisor, v_contexto),
        fecha_actualizacion = now();

    RETURN NULL;
EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'No se pudo notificar el mensaje %: %', NEW.id, SQLERRM;
    RETURN NULL;
END;
$$;
