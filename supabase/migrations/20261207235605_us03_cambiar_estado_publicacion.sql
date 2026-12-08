-- US-03: cambiar el estado de publicación sin modificar los datos del inmueble ni la oferta.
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
