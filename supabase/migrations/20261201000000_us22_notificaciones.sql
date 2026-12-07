-- US-22 y US-23 · Notificaciones dentro de la plataforma
--
-- Los avisos se crean en la base y no en la API: varios cambios de estado pasan dentro de funciones
-- SQL o llegan por el webhook de DocuSign, así que acá quedan cubiertos todos los caminos, en la
-- misma transacción que el cambio. No hay avisos por email y los garantes (sin sesión) no reciben.
--
-- Regla general: se avisa a la otra parte, nunca a quien hizo la acción. La excepción es "contrato
-- vigente", que informa un estado nuevo y llega a las dos partes.
--
-- NOTA: crear un aviso nunca puede hacer fallar la operación que lo originó (registrar un cobro,
-- una firma...). Cada función que inserta atrapa sus errores y solo deja un WARNING en el log.
--
-- Los avisos se generan desde que se aplica esta migración: no hay carga retroactiva.

-- ─── 1. Tabla ───
CREATE TABLE IF NOT EXISTS public.notificacion (
    id BIGSERIAL PRIMARY KEY,
    id_usuario INTEGER NOT NULL REFERENCES public.usuario(id) ON DELETE CASCADE,
    -- Con qué rol le llega: sirve para las cuentas que son locador y locatario.
    rol_destino VARCHAR(20) NOT NULL CHECK (rol_destino IN ('locador', 'locatario')),
    tipo VARCHAR(50) NOT NULL CHECK (tipo IN (
        'solicitud_recibida', 'solicitud_aceptada', 'solicitud_rechazada', 'solicitud_cancelada',
        'reclamo_registrado', 'reclamo_en_proceso', 'reclamo_resuelto', 'reclamo_cancelado',
        'contrato_enviado_firma', 'contrato_firmado_parte', 'contrato_vigente',
        'contrato_rechazado', 'contrato_reabierto', 'contrato_descartado',
        'pago_registrado', 'mensaje_nuevo', 'propiedad_pausada', 'propiedad_eliminada'
    )),
    titulo VARCHAR(120) NOT NULL,
    mensaje TEXT NOT NULL,
    -- Referencias para que el front arme el enlace. Si el registro se borra, quedan en NULL.
    id_inmueble INTEGER REFERENCES public.inmueble(id) ON DELETE SET NULL,
    id_solicitud INTEGER REFERENCES public.solicitud(id) ON DELETE SET NULL,
    id_reclamo INTEGER REFERENCES public.reclamo(id) ON DELETE SET NULL,
    id_contrato INTEGER REFERENCES public.contrato(id) ON DELETE SET NULL,
    id_cobro BIGINT REFERENCES public.cobro(id) ON DELETE SET NULL,
    id_conversacion INTEGER REFERENCES public.conversacion(id) ON DELETE SET NULL,
    -- Cuántos hechos agrupa el aviso (hoy solo los mensajes sin leer de una conversación).
    cantidad INTEGER NOT NULL DEFAULT 1 CHECK (cantidad > 0),
    leida BOOLEAN NOT NULL DEFAULT FALSE,
    fecha_lectura TIMESTAMPTZ,
    fecha_creacion TIMESTAMPTZ NOT NULL DEFAULT now(),
    fecha_actualizacion TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- La lista se consulta por usuario, de lo más nuevo a lo más viejo.
CREATE INDEX IF NOT EXISTS idx_notificacion_usuario_fecha
    ON public.notificacion (id_usuario, fecha_actualizacion DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_notificacion_no_leidas
    ON public.notificacion (id_usuario) WHERE NOT leida;
-- Un solo aviso de mensajes sin leer por usuario y conversación.
CREATE UNIQUE INDEX IF NOT EXISTS uq_notificacion_mensaje_sin_leer
    ON public.notificacion (id_usuario, id_conversacion)
    WHERE tipo = 'mensaje_nuevo' AND NOT leida;

-- RLS activo y sin políticas, igual que el resto: solo accede la API.
ALTER TABLE public.notificacion ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.notificacion FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.notificacion TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.notificacion_id_seq TO service_role;

-- ─── 2. Funciones auxiliares ───

-- Nombre y apellido para los textos.
CREATE OR REPLACE FUNCTION public.notif_nombre_usuario(p_id_usuario INTEGER)
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT COALESCE(
        (SELECT trim(concat_ws(' ', nombre, apellido)) FROM public.usuario WHERE id = p_id_usuario),
        'La otra parte'
    );
$$;

-- "Calle 123" para identificar la propiedad en los textos.
CREATE OR REPLACE FUNCTION public.notif_direccion(p_id_inmueble INTEGER)
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT COALESCE(
        (SELECT concat_ws(' ', direccion, numero) FROM public.inmueble WHERE id = p_id_inmueble),
        'la propiedad'
    );
$$;

-- Inserta un aviso. Sin destinatario no hace nada.
CREATE OR REPLACE FUNCTION public.crear_notificacion(
    p_id_usuario INTEGER,
    p_rol_destino VARCHAR,
    p_tipo VARCHAR,
    p_titulo VARCHAR,
    p_mensaje TEXT,
    p_id_inmueble INTEGER DEFAULT NULL,
    p_id_solicitud INTEGER DEFAULT NULL,
    p_id_reclamo INTEGER DEFAULT NULL,
    p_id_contrato INTEGER DEFAULT NULL,
    p_id_cobro BIGINT DEFAULT NULL,
    p_id_conversacion INTEGER DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
    IF p_id_usuario IS NULL THEN
        RETURN;
    END IF;

    INSERT INTO public.notificacion (
        id_usuario, rol_destino, tipo, titulo, mensaje,
        id_inmueble, id_solicitud, id_reclamo, id_contrato, id_cobro, id_conversacion
    )
    VALUES (
        p_id_usuario, p_rol_destino, p_tipo, p_titulo, p_mensaje,
        p_id_inmueble, p_id_solicitud, p_id_reclamo, p_id_contrato, p_id_cobro, p_id_conversacion
    );
EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'No se pudo crear la notificación % para el usuario %: %', p_tipo, p_id_usuario, SQLERRM;
END;
$$;

-- Avisa al locador y al locatario de un contrato, salvo a `p_excluir` (quien hizo la acción). Con
-- `p_excluir` en NULL (o un garante) llega a los dos.
CREATE OR REPLACE FUNCTION public.notificar_partes_contrato(
    p_id_contrato INTEGER,
    p_excluir INTEGER,
    p_tipo VARCHAR,
    p_titulo VARCHAR,
    p_mensaje TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_parte RECORD;
BEGIN
    FOR v_parte IN
        SELECT DISTINCT cxu.id_usuario, cxu.tipo_firmante, c.id_inmueble, c.id_solicitud
        FROM public.contrato_x_usuario cxu
        JOIN public.contrato c ON c.id = cxu.id_contrato
        WHERE cxu.id_contrato = p_id_contrato
          AND cxu.tipo_firmante IN (1, 2)
          AND cxu.id_usuario IS DISTINCT FROM p_excluir
    LOOP
        PERFORM public.crear_notificacion(
            v_parte.id_usuario,
            CASE v_parte.tipo_firmante WHEN 1 THEN 'locador' ELSE 'locatario' END,
            p_tipo,
            p_titulo,
            p_mensaje,
            p_id_inmueble => v_parte.id_inmueble,
            p_id_solicitud => v_parte.id_solicitud,
            p_id_contrato => p_id_contrato
        );
    END LOOP;
EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'No se pudo notificar % del contrato %: %', p_tipo, p_id_contrato, SQLERRM;
END;
$$;

-- ─── 3. Solicitudes ───
-- Alta: al locador. Aceptada o rechazada: al locatario. Cancelada: al locador.
-- Incluye los rechazos automáticos de `completar_contrato`. La vuelta a "pendiente" no avisa acá:
-- la informa `descartar_borrador_contrato`.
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
    ELSIF OLD.id_estado_solicitud = 1 AND NEW.id_estado_solicitud = 3 THEN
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

DROP TRIGGER IF EXISTS trg_notificar_solicitud ON public.solicitud;
CREATE TRIGGER trg_notificar_solicitud
AFTER INSERT OR UPDATE OF id_estado_solicitud ON public.solicitud
FOR EACH ROW
EXECUTE FUNCTION public.trg_notificar_solicitud();

-- ─── 4. Reclamos ───
-- Registrado, resuelto y cancelado (los hace el locatario): al locador.
-- En proceso (primera respuesta del locador): al locatario.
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
                format('Tu reclamo "%s" está en proceso: el locador respondió.', NEW.titulo),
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

DROP TRIGGER IF EXISTS trg_notificar_reclamo ON public.reclamo;
CREATE TRIGGER trg_notificar_reclamo
AFTER INSERT OR UPDATE OF id_estado_reclamo ON public.reclamo
FOR EACH ROW
EXECUTE FUNCTION public.trg_notificar_reclamo();

-- ─── 5. Contratos: envío, firmas y vigencia ───

-- Enviado a firma: al locatario. Se avisa al guardar el sobre de DocuSign y no al pasar a
-- "pendiente de firma": si DocuSign falla, el contrato vuelve a borrador y no hay nada que firmar.
CREATE OR REPLACE FUNCTION public.trg_notificar_contrato()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_direccion TEXT := public.notif_direccion(NEW.id_inmueble);
    v_id_locador INTEGER;
BEGIN
    IF NEW.estado = 4 AND OLD.docusign_envelope_id IS NULL AND NEW.docusign_envelope_id IS NOT NULL THEN
        SELECT id_locador INTO v_id_locador FROM public.inmueble WHERE id = NEW.id_inmueble;

        PERFORM public.notificar_partes_contrato(
            NEW.id, v_id_locador, 'contrato_enviado_firma', 'Tenés un contrato para firmar',
            format('El contrato de %s está listo para tu firma.', v_direccion)
        );
    ELSIF OLD.estado = 4 AND NEW.estado = 2 THEN
        PERFORM public.notificar_partes_contrato(
            NEW.id, NULL, 'contrato_vigente', 'Contrato vigente',
            format('Firmaron todas las partes: el contrato de %s ya está vigente.', v_direccion)
        );
    END IF;

    RETURN NULL;
EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'No se pudo notificar el contrato %: %', NEW.id, SQLERRM;
    RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_notificar_contrato ON public.contrato;
CREATE TRIGGER trg_notificar_contrato
AFTER UPDATE OF estado, docusign_envelope_id ON public.contrato
FOR EACH ROW
EXECUTE FUNCTION public.trg_notificar_contrato();

-- Una parte firmó y faltan otras: al locador y al locatario, menos a quien firmó. Si firma un
-- garante, a los dos. Con la última firma no se avisa acá: llega "contrato vigente".
CREATE OR REPLACE FUNCTION public.trg_notificar_firma()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_id_inmueble INTEGER;
    v_firmante TEXT;
    v_excluir INTEGER;
BEGIN
    SELECT id_inmueble INTO v_id_inmueble
    FROM public.contrato
    WHERE id = NEW.id_contrato AND estado = 4;

    IF NOT FOUND THEN
        RETURN NULL;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM public.contrato_x_usuario
        WHERE id_contrato = NEW.id_contrato AND tipo_firmante IN (1, 2) AND estado_firma <> 'firmado'
    ) AND NOT EXISTS (
        SELECT 1 FROM public.garante
        WHERE id_contrato = NEW.id_contrato AND estado_firma <> 'firmado'
    ) THEN
        RETURN NULL;
    END IF;

    IF TG_TABLE_NAME = 'garante' THEN
        v_firmante := trim(concat_ws(' ', to_jsonb(NEW)->>'nombre', to_jsonb(NEW)->>'apellido')) || ' (garante)';
    ELSE
        v_excluir := (to_jsonb(NEW)->>'id_usuario')::INTEGER;
        v_firmante := public.notif_nombre_usuario(v_excluir);
    END IF;

    PERFORM public.notificar_partes_contrato(
        NEW.id_contrato, v_excluir, 'contrato_firmado_parte', 'Nueva firma en el contrato',
        format('%s firmó el contrato de %s. Todavía faltan firmas.',
            v_firmante, public.notif_direccion(v_id_inmueble))
    );

    RETURN NULL;
EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'No se pudo notificar una firma del contrato %: %', NEW.id_contrato, SQLERRM;
    RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_notificar_firma_parte ON public.contrato_x_usuario;
CREATE TRIGGER trg_notificar_firma_parte
AFTER UPDATE OF estado_firma ON public.contrato_x_usuario
FOR EACH ROW
WHEN (NEW.estado_firma = 'firmado' AND OLD.estado_firma IS DISTINCT FROM 'firmado')
EXECUTE FUNCTION public.trg_notificar_firma();

DROP TRIGGER IF EXISTS trg_notificar_firma_garante ON public.garante;
CREATE TRIGGER trg_notificar_firma_garante
AFTER UPDATE OF estado_firma ON public.garante
FOR EACH ROW
WHEN (NEW.estado_firma = 'firmado' AND OLD.estado_firma IS DISTINCT FROM 'firmado')
EXECUTE FUNCTION public.trg_notificar_firma();

-- ─── 6. Pagos ───
-- Cobro registrado por el locador: al locatario, con acceso al comprobante (US-10).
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
            v_dato.id_usuario, 'locatario', 'pago_registrado', 'Pago registrado',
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

DROP TRIGGER IF EXISTS trg_notificar_cobro ON public.cobro;
CREATE TRIGGER trg_notificar_cobro
AFTER INSERT ON public.cobro
FOR EACH ROW
EXECUTE FUNCTION public.trg_notificar_cobro();

-- ─── 7. Mensajes ───
-- A la otra parte. Mientras el aviso de una conversación siga sin leer, los mensajes nuevos se
-- acumulan en él. La primera respuesta del locador a un reclamo no genera aviso de mensaje: en esa
-- misma transacción ya se creó "reclamo en proceso" (`now()` es la hora de la transacción).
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

    INSERT INTO public.notificacion AS n (
        id_usuario, rol_destino, tipo, titulo, mensaje,
        id_inmueble, id_reclamo, id_contrato, id_conversacion
    )
    VALUES (
        v_destinatario, v_rol, 'mensaje_nuevo', 'Mensaje nuevo',
        format('%s te envió un mensaje en "%s".', v_emisor, v_conversacion.asunto),
        v_conversacion.id_inmueble, v_conversacion.id_reclamo, v_conversacion.id_contrato, v_conversacion.id
    )
    ON CONFLICT (id_usuario, id_conversacion) WHERE tipo = 'mensaje_nuevo' AND NOT leida
    DO UPDATE SET
        cantidad = n.cantidad + 1,
        titulo = 'Mensajes nuevos',
        mensaje = format('%s mensajes nuevos de %s en "%s".', n.cantidad + 1, v_emisor, v_conversacion.asunto),
        fecha_actualizacion = now();

    RETURN NULL;
EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'No se pudo notificar el mensaje %: %', NEW.id, SQLERRM;
    RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_notificar_mensaje ON public.mensaje;
CREATE TRIGGER trg_notificar_mensaje
AFTER INSERT ON public.mensaje
FOR EACH ROW
EXECUTE FUNCTION public.trg_notificar_mensaje();

-- ─── 8. Propiedades ───
-- Pausada o eliminada con solicitudes pendientes: a cada postulante.
CREATE OR REPLACE FUNCTION public.trg_notificar_inmueble()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_solicitud RECORD;
    v_tipo VARCHAR(50);
    v_titulo VARCHAR(120);
    v_mensaje TEXT;
    v_direccion TEXT := concat_ws(' ', NEW.direccion, NEW.numero);
BEGIN
    IF OLD.activo AND NOT NEW.activo THEN
        v_tipo := 'propiedad_eliminada';
        v_titulo := 'Propiedad no disponible';
        v_mensaje := format('La propiedad %s, que solicitaste alquilar, fue dada de baja.', v_direccion);
    ELSIF NEW.activo AND NEW.estado_alquiler = 'pausado' AND OLD.estado_alquiler IS DISTINCT FROM 'pausado' THEN
        v_tipo := 'propiedad_pausada';
        v_titulo := 'Publicación pausada';
        v_mensaje := format('Se pausó la publicación de %s, que solicitaste alquilar.', v_direccion);
    ELSE
        RETURN NULL;
    END IF;

    FOR v_solicitud IN
        SELECT id, id_locatario
        FROM public.solicitud
        WHERE id_inmueble = NEW.id AND id_estado_solicitud = 1
    LOOP
        PERFORM public.crear_notificacion(
            v_solicitud.id_locatario, 'locatario', v_tipo, v_titulo, v_mensaje,
            p_id_inmueble => NEW.id, p_id_solicitud => v_solicitud.id
        );
    END LOOP;

    RETURN NULL;
EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'No se pudo notificar el cambio del inmueble %: %', NEW.id, SQLERRM;
    RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_notificar_inmueble ON public.inmueble;
CREATE TRIGGER trg_notificar_inmueble
AFTER UPDATE OF estado_alquiler, activo ON public.inmueble
FOR EACH ROW
EXECUTE FUNCTION public.trg_notificar_inmueble();

-- Las funciones auxiliares no se llaman desde el navegador.
REVOKE EXECUTE ON FUNCTION public.notif_nombre_usuario(INTEGER) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notif_direccion(INTEGER) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.crear_notificacion(
    INTEGER, VARCHAR, VARCHAR, VARCHAR, TEXT, INTEGER, INTEGER, INTEGER, INTEGER, BIGINT, INTEGER
) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notificar_partes_contrato(INTEGER, INTEGER, VARCHAR, VARCHAR, TEXT)
    FROM PUBLIC, anon, authenticated;

-- ─── 9. Funciones de contrato que ahora avisan ───
-- Se redefinen completas: solo se agrega el aviso (y, en el rechazo, quién rechazó).

-- La firma anterior (un solo parámetro) se elimina: dejar las dos haría ambigua la llamada.
DROP FUNCTION IF EXISTS public.registrar_rechazo_contrato(VARCHAR);

CREATE OR REPLACE FUNCTION public.registrar_rechazo_contrato(
    p_envelope_id VARCHAR,
    p_id_usuario INTEGER DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
AS $$
DECLARE
    v_contrato public.contrato%ROWTYPE;
BEGIN
    SELECT *
    INTO v_contrato
    FROM public.contrato
    WHERE docusign_envelope_id = p_envelope_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'success', false, 'statusCode', 404, 'codigo', 'SOBRE_DESCONOCIDO',
            'message', 'No hay un contrato con este sobre.'
        );
    END IF;

    -- Un rechazo sobre un contrato que ya no está pendiente (por ejemplo, ya se reabrió) no hace nada.
    IF v_contrato.estado <> 4 THEN
        RETURN jsonb_build_object(
            'success', false, 'statusCode', 409, 'codigo', 'CONTRATO_NO_PENDIENTE',
            'message', 'El contrato no está pendiente de firma.'
        );
    END IF;

    UPDATE public.contrato_x_usuario
    SET estado_firma = 'pendiente',
        fecha_firma = NULL,
        fecha_rechazo = NULL,
        hash_documento_firmado = NULL,
        ip_firma = NULL,
        motivo_rechazo = NULL,
        docusign_recipient_id = NULL,
        docusign_client_user_id = NULL
    WHERE id_contrato = v_contrato.id;

    -- Los enlaces de firma de los garantes dejan de servir.
    UPDATE public.garante
    SET estado_firma = 'pendiente',
        fecha_firma = NULL,
        fecha_rechazo = NULL,
        hash_documento_firmado = NULL,
        ip_firma = NULL,
        motivo_rechazo = NULL,
        token_firma_hash = NULL,
        token_vence_en = NULL,
        docusign_recipient_id = NULL,
        docusign_client_user_id = NULL
    WHERE id_contrato = v_contrato.id;

    UPDATE public.contrato
    SET estado = 5,
        ultimo_paso_borrador = 1,
        docusign_envelope_id = NULL,
        docusign_enviado_en = NULL
    WHERE id = v_contrato.id;

    -- US-22: se avisa a la otra parte. Si rechazó un garante o no se sabe quién fue
    -- (`p_id_usuario` en NULL), a las dos.
    PERFORM public.notificar_partes_contrato(
        v_contrato.id, p_id_usuario, 'contrato_rechazado', 'Firma rechazada',
        format('%s rechazó la firma del contrato de %s. El contrato volvió a borrador.',
            CASE WHEN p_id_usuario IS NULL THEN 'Un firmante'
                 ELSE public.notif_nombre_usuario(p_id_usuario) END,
            public.notif_direccion(v_contrato.id_inmueble))
    );

    RETURN jsonb_build_object(
        'success', true, 'statusCode', 200,
        'id_contrato', v_contrato.id, 'message', 'El contrato volvió a borrador.'
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.registrar_rechazo_contrato(VARCHAR, INTEGER) TO service_role;
REVOKE EXECUTE ON FUNCTION public.registrar_rechazo_contrato(VARCHAR, INTEGER) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.reabrir_contrato(
    p_id_contrato INTEGER,
    p_id_locador INTEGER
)
RETURNS JSONB
LANGUAGE plpgsql
AS $$
DECLARE
    v_contrato public.contrato%ROWTYPE;
BEGIN
    -- Bloquear el contrato; la oferta (estado 1) nunca se modifica por acá.
    SELECT c.*
    INTO v_contrato
    FROM public.contrato c
    JOIN public.inmueble i ON i.id = c.id_inmueble
    WHERE c.id = p_id_contrato
      AND c.estado <> 1
      AND c.activo = TRUE
      AND i.id_locador = p_id_locador
    FOR UPDATE OF c;

    -- US-06: inexistente y ajeno se informan igual.
    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'success', false,
            'statusCode', 404,
            'message', 'No encontramos este contrato.'
        );
    END IF;

    -- US-06: los contratos vigentes o finalizados no se modifican; se explica el motivo.
    IF v_contrato.estado = 2 THEN
        RETURN jsonb_build_object(
            'success', false,
            'statusCode', 409,
            'codigo', 'CONTRATO_VIGENTE',
            'message', 'No se puede modificar un contrato vigente: todas las partes ya lo firmaron.'
        );
    END IF;

    IF v_contrato.estado = 3 THEN
        RETURN jsonb_build_object(
            'success', false,
            'statusCode', 409,
            'codigo', 'CONTRATO_FINALIZADO',
            'message', 'No se puede modificar un contrato finalizado.'
        );
    END IF;

    -- Ya es un borrador: no hay nada que reabrir (se retoma con PATCH).
    IF v_contrato.estado = 5 THEN
        RETURN jsonb_build_object(
            'success', false,
            'statusCode', 409,
            'codigo', 'CONTRATO_YA_EN_BORRADOR',
            'message', 'El contrato ya está en borrador.'
        );
    END IF;

    -- US-06: con la firma del locatario no se puede modificar. La conformidad que ya dio el
    -- locatario tampoco se puede borrar (la base lo impide), así que cuenta como intervención.
    IF EXISTS (
        SELECT 1
        FROM public.contrato_x_usuario
        WHERE id_contrato = p_id_contrato
          AND tipo_firmante = 2
          AND (estado_firma = 'firmado' OR fecha_conformidad IS NOT NULL)
    ) THEN
        RETURN jsonb_build_object(
            'success', false,
            'statusCode', 409,
            'codigo', 'CONTRATO_FIRMADO_POR_LOCATARIO',
            'message', 'No se puede modificar un contrato que el locatario ya firmó.'
        );
    END IF;

    -- US-06: se borran las firmas registradas, de las partes y de los garantes. US-07: también los
    -- destinatarios del sobre de DocuSign, que deja de valer.
    UPDATE public.contrato_x_usuario
    SET estado_firma = 'pendiente',
        fecha_firma = NULL,
        fecha_rechazo = NULL,
        hash_documento_firmado = NULL,
        ip_firma = NULL,
        motivo_rechazo = NULL,
        docusign_recipient_id = NULL,
        docusign_client_user_id = NULL
    WHERE id_contrato = p_id_contrato;

    -- Los enlaces de firma emitidos a los garantes dejan de servir (se cancela el envío).
    UPDATE public.garante
    SET estado_firma = 'pendiente',
        fecha_firma = NULL,
        fecha_rechazo = NULL,
        hash_documento_firmado = NULL,
        ip_firma = NULL,
        motivo_rechazo = NULL,
        token_firma_hash = NULL,
        token_vence_en = NULL,
        docusign_recipient_id = NULL,
        docusign_client_user_id = NULL
    WHERE id_contrato = p_id_contrato;

    -- US-06: vuelve a borrador y conserva su código (no se toca `codigo`).
    UPDATE public.contrato
    SET estado = 5,
        ultimo_paso_borrador = 1,
        docusign_envelope_id = NULL,
        docusign_enviado_en = NULL
    WHERE id = p_id_contrato;

    -- US-22: solo si el locatario llegó a recibirlo (había un sobre para firmar).
    IF v_contrato.docusign_envelope_id IS NOT NULL THEN
        PERFORM public.notificar_partes_contrato(
            p_id_contrato, p_id_locador, 'contrato_reabierto', 'El contrato se está modificando',
            format('El locador reabrió el contrato de %s para modificarlo. Ya no está pendiente de firma.',
                public.notif_direccion(v_contrato.id_inmueble))
        );
    END IF;

    RETURN jsonb_build_object(
        'success', true,
        'statusCode', 200,
        'message', 'El contrato volvió a borrador.'
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.reabrir_contrato(INTEGER, INTEGER) TO service_role;
REVOKE EXECUTE ON FUNCTION public.reabrir_contrato(INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.descartar_borrador_contrato(
    p_id_contrato INTEGER,
    p_id_locador INTEGER
)
RETURNS JSONB
LANGUAGE plpgsql
AS $$
DECLARE
    v_contrato public.contrato%ROWTYPE;
    v_id_locatario INTEGER;
BEGIN
    SELECT c.*
    INTO v_contrato
    FROM public.contrato c
    JOIN public.inmueble i ON i.id = c.id_inmueble
    WHERE c.id = p_id_contrato
      AND c.estado <> 1
      AND c.activo = TRUE
      AND i.id_locador = p_id_locador
    FOR UPDATE OF c;

    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'success', false,
            'statusCode', 404,
            'message', 'No encontramos este contrato.'
        );
    END IF;

    -- US-06: solo se descarta un borrador.
    IF v_contrato.estado <> 5 THEN
        RETURN jsonb_build_object(
            'success', false,
            'statusCode', 409,
            'codigo', 'CONTRATO_NO_EDITABLE',
            'message', 'Solo se puede descartar un contrato en borrador.'
        );
    END IF;

    -- US-22: se lee antes de borrar, porque las partes se borran junto con el contrato.
    SELECT id_usuario INTO v_id_locatario
    FROM public.contrato_x_usuario
    WHERE id_contrato = p_id_contrato AND tipo_firmante = 2
    LIMIT 1;

    DELETE FROM public.contrato WHERE id = p_id_contrato;

    -- La solicitud que originó el borrador vuelve a pendiente.
    IF v_contrato.id_solicitud IS NOT NULL THEN
        UPDATE public.solicitud
        SET id_estado_solicitud = 1,
            fecha_respuesta = NULL,
            mensaje_rechazo = NULL,
            fecha_actualizacion = NOW()
        WHERE id = v_contrato.id_solicitud
          AND id_estado_solicitud = 2;
    END IF;

    -- US-22: solo si el locatario ya había visto el contrato. El código CT-AAAA-NNNN se asigna al
    -- enviarlo a firmar (y se quita si el envío falla).
    IF v_contrato.codigo IS NOT NULL THEN
        PERFORM public.crear_notificacion(
            v_id_locatario, 'locatario', 'contrato_descartado', 'Contrato descartado',
            format('El locador descartó el contrato de %s.', public.notif_direccion(v_contrato.id_inmueble))
                || CASE WHEN v_contrato.id_solicitud IS NULL THEN ''
                        ELSE ' Tu solicitud volvió a quedar pendiente.' END,
            p_id_inmueble => v_contrato.id_inmueble,
            p_id_solicitud => v_contrato.id_solicitud
        );
    END IF;

    RETURN jsonb_build_object(
        'success', true,
        'statusCode', 200,
        'message', 'Borrador descartado correctamente.',
        'pdf_anterior', v_contrato.pdf_storage_path
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.descartar_borrador_contrato(INTEGER, INTEGER) TO service_role;
REVOKE EXECUTE ON FUNCTION public.descartar_borrador_contrato(INTEGER, INTEGER)
    FROM PUBLIC, anon, authenticated;

NOTIFY pgrst, 'reload schema';
