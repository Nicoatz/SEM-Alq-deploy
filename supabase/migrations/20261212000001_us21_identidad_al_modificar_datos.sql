-- US-21 Modificar usuario: los datos del DNI respecto de la identidad acreditada (US-45)
--
-- Las fotos del DNI que aprobó el administrador corresponden a un nombre, un apellido, un número de DNI y
-- una fecha de nacimiento (los compara en el detalle de US-46). Si cambia alguno:
--   - con la identidad en revisión: no se permite (el administrador está comparando las fotos con esos datos);
--   - con la identidad acreditada: vuelve a 'sin_acreditar' y el usuario tiene que cargar las fotos de nuevo;
--   - sin acreditar o rechazada: no cambia nada. Con un rechazo, corregir el dato suele ser justamente lo que
--     pidió el administrador; el usuario reenvía las fotos después.
-- El teléfono y el correo no afectan la identidad.
--
-- El bloqueo por contrato vigente (US-21, en la API) sigue siendo solo para nombre, apellido y DNI.
--
-- Va como trigger para que valga en cualquier actualización y en la misma operación: la API hace antes la
-- misma comprobación solo para responder un mensaje claro.
CREATE OR REPLACE FUNCTION public.identidad_al_modificar_datos()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF NEW.nombre IS NOT DISTINCT FROM OLD.nombre
       AND NEW.apellido IS NOT DISTINCT FROM OLD.apellido
       AND NEW.numero_documento IS NOT DISTINCT FROM OLD.numero_documento
       AND NEW.fecha_nacimiento IS NOT DISTINCT FROM OLD.fecha_nacimiento THEN
        RETURN NEW;
    END IF;

    IF OLD.estado_verificacion = 'pendiente' THEN
        -- La API lo traduce a 409 con este código (usuario.repository.ts).
        RAISE EXCEPTION 'No se puede modificar el nombre, el apellido, el DNI ni la fecha de nacimiento mientras la identidad está en revisión.'
            USING ERRCODE = 'P0001', HINT = 'IDENTIDAD_EN_REVISION';
    END IF;

    IF OLD.estado_verificacion = 'aprobada' THEN
        NEW.estado_verificacion := 'sin_acreditar';
        -- La solicitud queda como historial ('aprobada'). Se borra el motivo de un rechazo anterior a esa
        -- aprobación: cuando el usuario reenvíe, el administrador no debe verlo como el rechazo que motivó el
        -- reenvío (US-46).
        UPDATE public.verificacion
        SET motivo_rechazo = NULL
        WHERE id_usuario = NEW.id AND tipo = 'identidad';
    END IF;

    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.identidad_al_modificar_datos() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_identidad_al_modificar_datos ON public.usuario;
CREATE TRIGGER trg_identidad_al_modificar_datos
    BEFORE UPDATE OF nombre, apellido, numero_documento, fecha_nacimiento ON public.usuario
    FOR EACH ROW
    EXECUTE FUNCTION public.identidad_al_modificar_datos();
