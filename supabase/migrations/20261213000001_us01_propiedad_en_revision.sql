-- US-01 Registrar mis propiedades: identidad acreditada, documentación de titularidad y alta en revisión
--
-- Qué cambia:
-- 1. `inmueble.estado_validacion` (pendiente, aprobada, rechazada). Las propiedades que ya existen quedan
--    aprobadas (decisión del equipo: no se les pide la titularidad). Las nuevas nacen pendientes.
-- 2. `inmueble.estado_al_aprobar`: el estado que el locador eligió en el alta (publicado o pausado). Se
--    aplica cuando el administrador aprueba la propiedad (US-48).
-- 3. La base impide que una propiedad sin aprobar esté publicada: mientras no está aprobada, queda pausada.
--    Lo garantiza un CHECK, así que ninguna función (ni un UPDATE a mano) la puede publicar.
-- 4. `registrar_propiedad_en_revision`: el alta completa en una sola transacción. Exige la identidad
--    acreditada con el usuario bloqueado, crea la propiedad pausada y genera la solicitud de verificación
--    con los documentos de titularidad (1 a 5).
-- 5. `cambiar_estado_publicacion` responde 409 con un código si la propiedad está en revisión o rechazada,
--    en lugar de chocar con el CHECK.
--
-- La API ya no llama a `registrar_propiedad_completa_con_garantias` directamente: la usa esta función.
-- Si alguien la llamara con "publicado", el CHECK la rechaza.

-- ─── 1 a 3. Columnas y reglas de la propiedad ───

-- El DEFAULT 'aprobada' completa las filas que ya existen; enseguida pasa a 'pendiente' para las nuevas.
ALTER TABLE public.inmueble
  ADD COLUMN IF NOT EXISTS estado_validacion VARCHAR(20) NOT NULL DEFAULT 'aprobada',
  ADD COLUMN IF NOT EXISTS estado_al_aprobar VARCHAR(20);

ALTER TABLE public.inmueble
  ALTER COLUMN estado_validacion SET DEFAULT 'pendiente';

ALTER TABLE public.inmueble
  DROP CONSTRAINT IF EXISTS inmueble_estado_validacion_check,
  ADD CONSTRAINT inmueble_estado_validacion_check
    CHECK (estado_validacion IN ('pendiente', 'aprobada', 'rechazada')),
  DROP CONSTRAINT IF EXISTS inmueble_estado_al_aprobar_check,
  ADD CONSTRAINT inmueble_estado_al_aprobar_check
    CHECK (estado_al_aprobar IS NULL OR estado_al_aprobar IN ('publicado', 'pausado')),
  -- Sin aprobar no se publica (US-01 y US-48): ni en el alta, ni al reactivar, ni con un UPDATE a mano.
  DROP CONSTRAINT IF EXISTS inmueble_sin_aprobar_pausada_check,
  ADD CONSTRAINT inmueble_sin_aprobar_pausada_check
    CHECK (estado_validacion = 'aprobada' OR estado_alquiler = 'pausado');

-- NOTA: no hay un CHECK que obligue a tener `estado_al_aprobar` sin aprobar: el INSERT de
-- registrar_propiedad_completa no lo carga y la función de abajo lo completa enseguida, en la misma
-- transacción (un CHECK se controla fila por fila y no se puede postergar). Si faltara, US-48 aplica
-- "pausado".

COMMENT ON COLUMN public.inmueble.estado_validacion IS
  'US-01/US-48: pendiente (en revisión), aprobada o rechazada. Sin aprobar, la propiedad queda pausada.';
COMMENT ON COLUMN public.inmueble.estado_al_aprobar IS
  'US-01/US-48: estado elegido en el alta (publicado o pausado) que se aplica al aprobar la propiedad.';

-- ─── 4. Alta en revisión ───

-- NOTA: search_path = public (y no ''), porque llama a registrar_propiedad_completa_con_garantias y a
-- registrar_propiedad_completa, que usan nombres de tabla sin esquema y heredan el search_path de quien
-- las llama.
CREATE OR REPLACE FUNCTION public.registrar_propiedad_en_revision(
    p_id_locador INTEGER,
    p_data JSONB,
    p_documentos JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
    v_usuario public.usuario%ROWTYPE;
    v_estado_elegido TEXT;
    v_inmueble public.inmueble%ROWTYPE;
    v_id_verificacion BIGINT;
BEGIN
    -- Se bloquea el usuario: si a la vez cambia su DNI (US-21) o un administrador resuelve su identidad,
    -- se espera a que termine y se lee el estado que quedó.
    SELECT * INTO v_usuario
    FROM public.usuario
    WHERE id = p_id_locador
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'success', FALSE, 'statusCode', 404,
            'message', 'No se encontró el perfil del usuario autenticado.'
        );
    END IF;

    -- Mismos textos que `identidad-acreditada.ts` (la API los da antes; este control es el que vale).
    IF v_usuario.estado_verificacion IS DISTINCT FROM 'aprobada' THEN
        RETURN jsonb_build_object(
            'success', FALSE, 'statusCode', 403, 'codigo', 'IDENTIDAD_NO_VERIFICADA',
            'message', CASE v_usuario.estado_verificacion
                WHEN 'pendiente' THEN
                    'Tu identidad está en revisión. Vas a poder publicar una propiedad cuando un administrador la apruebe.'
                WHEN 'rechazada' THEN
                    'Tu identidad fue rechazada. Para publicar una propiedad, revisá el motivo en Mi perfil y volvé a cargar las fotos de tu DNI.'
                ELSE
                    'Para publicar una propiedad tenés que acreditar tu identidad. Cargá las fotos de tu DNI en Mi perfil.'
            END
        );
    END IF;

    IF p_documentos IS NULL OR jsonb_typeof(p_documentos) <> 'array'
       OR jsonb_array_length(p_documentos) NOT BETWEEN 1 AND 5 THEN
        RETURN jsonb_build_object(
            'success', FALSE, 'statusCode', 400,
            'message', 'Adjuntá de 1 a 5 documentos que acrediten la titularidad de la propiedad.'
        );
    END IF;

    v_estado_elegido := p_data->>'estado_alquiler';
    IF v_estado_elegido IS NULL OR v_estado_elegido NOT IN ('publicado', 'pausado') THEN
        RETURN jsonb_build_object(
            'success', FALSE, 'statusCode', 400,
            'message', 'Se debe indicar un estado inicial válido: publicado o pausado.'
        );
    END IF;

    -- La propiedad se crea pausada y pendiente (DEFAULT de estado_validacion). También asigna el rol
    -- locador, aunque la propiedad esté en revisión (criterio de US-01).
    SELECT * INTO v_inmueble
    FROM public.registrar_propiedad_completa_con_garantias(
        p_id_locador,
        p_data || jsonb_build_object('estado_alquiler', 'pausado')
    )
    LIMIT 1;

    UPDATE public.inmueble
    SET estado_al_aprobar = v_estado_elegido
    WHERE id = v_inmueble.id
    RETURNING * INTO v_inmueble;

    INSERT INTO public.verificacion (tipo, id_usuario, id_inmueble)
    VALUES ('propiedad', p_id_locador, v_inmueble.id)
    RETURNING id INTO v_id_verificacion;

    -- Una ruta repetida choca con el índice único de storage_path y se deshace todo el alta.
    INSERT INTO public.verificacion_documento (
        id_verificacion, tipo, storage_path, nombre_original, formato, tamano_bytes, sha256
    )
    SELECT v_id_verificacion, 'titularidad', d.storage_path, d.nombre_original, d.formato, d.tamano_bytes, d.sha256
    FROM jsonb_to_recordset(p_documentos) AS d(
        storage_path TEXT, nombre_original TEXT, formato TEXT, tamano_bytes INTEGER, sha256 TEXT
    );

    RETURN jsonb_build_object(
        'success', TRUE, 'statusCode', 201,
        'message', 'Registramos tu propiedad. Un administrador va a revisar la documentación antes de publicarla.',
        'inmueble', to_jsonb(v_inmueble)
    );
END;
$$;

REVOKE ALL ON FUNCTION public.registrar_propiedad_en_revision(INTEGER, JSONB, JSONB)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.registrar_propiedad_en_revision(INTEGER, JSONB, JSONB) TO service_role;

-- ─── 5. Publicar o pausar una propiedad sin aprobar ───

-- Reemplaza cambiar_estado_publicacion (20261207235605). Lo único nuevo es el control de
-- estado_validacion, antes de los controles por estado de alquiler.
CREATE OR REPLACE FUNCTION public.cambiar_estado_publicacion(
	p_id_inmueble INTEGER,
	p_id_locador INTEGER,
	p_activa BOOLEAN
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
	v_inmueble public.inmueble%ROWTYPE;
BEGIN
	IF p_activa IS NULL THEN
		RETURN jsonb_build_object(
			'success', FALSE,
			'statusCode', 400,
			'message', 'El estado de publicación debe ser activo o pausado.'
		);
	END IF;

	SELECT * INTO v_inmueble
	FROM public.inmueble
	WHERE id = p_id_inmueble
		AND activo = TRUE
	FOR UPDATE;

	IF NOT FOUND OR v_inmueble.id_locador IS DISTINCT FROM p_id_locador THEN
		RETURN jsonb_build_object(
			'success', FALSE,
			'statusCode', 404,
			'message', 'No encontramos esta propiedad.'
		);
	END IF;

	-- US-01: sin aprobar, la propiedad no se publica ni se pausa. Al aprobarla toma el estado elegido.
	IF v_inmueble.estado_validacion = 'pendiente' THEN
		RETURN jsonb_build_object(
			'success', FALSE,
			'statusCode', 409,
			'codigo', 'PROPIEDAD_EN_REVISION',
			'message', 'La propiedad está en revisión. Vas a poder publicarla cuando un administrador la apruebe.'
		);
	END IF;

	IF v_inmueble.estado_validacion = 'rechazada' THEN
		RETURN jsonb_build_object(
			'success', FALSE,
			'statusCode', 409,
			'codigo', 'PROPIEDAD_RECHAZADA',
			'message', 'La propiedad fue rechazada. Corregila y reenviala a revisión para poder publicarla.'
		);
	END IF;

	IF v_inmueble.estado_alquiler IN ('alquilado', 'publicado/alquilado') THEN
		RETURN jsonb_build_object(
			'success', FALSE,
			'statusCode', 409,
			'message', 'No podés cambiar el estado de publicación de una propiedad alquilada.'
		);
	END IF;

	IF v_inmueble.estado_alquiler NOT IN ('publicado', 'pausado') THEN
		RETURN jsonb_build_object(
			'success', FALSE,
			'statusCode', 409,
			'message', 'La propiedad no se encuentra en un estado publicable.'
		);
	END IF;

	UPDATE public.inmueble
	SET estado_alquiler = CASE WHEN p_activa THEN 'publicado' ELSE 'pausado' END
	WHERE id = p_id_inmueble;

	RETURN jsonb_build_object(
		'success', TRUE,
		'statusCode', 200,
		'message', 'Estado de publicación actualizado.'
	);
END;
$$;

REVOKE ALL ON FUNCTION public.cambiar_estado_publicacion(INTEGER, INTEGER, BOOLEAN)
	FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cambiar_estado_publicacion(INTEGER, INTEGER, BOOLEAN)
	TO service_role;

NOTIFY pgrst, 'reload schema';
