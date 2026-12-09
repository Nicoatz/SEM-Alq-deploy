-- Wrappers transaccionales para garantías en propiedades, solicitudes y contratos.

CREATE OR REPLACE FUNCTION public.registrar_propiedad_completa_con_garantias(p_id_locador INTEGER, p_data JSONB)
RETURNS SETOF inmueble
LANGUAGE plpgsql
AS $$
DECLARE
  v_inmueble public.inmueble%ROWTYPE;
  v_ids INTEGER[];
BEGIN
  SELECT * INTO v_inmueble
  FROM public.registrar_propiedad_completa(p_id_locador, p_data)
  LIMIT 1;

  IF p_data ? 'garantias_exigidas' THEN
    IF jsonb_typeof(p_data->'garantias_exigidas') <> 'array' THEN
      RAISE EXCEPTION 'Las garantías exigidas deben enviarse como una lista.';
    END IF;

    IF EXISTS (
      SELECT 1
      FROM jsonb_array_elements(p_data->'garantias_exigidas') AS elem
      WHERE jsonb_typeof(elem) <> 'number'
         OR (elem::TEXT) !~ '^[1-9][0-9]*$'
    ) THEN
      RAISE EXCEPTION 'Cada garantía exigida debe ser un identificador numérico entero positivo.';
    END IF;

    SELECT array_agg(DISTINCT valor::INTEGER)
    INTO v_ids
    FROM jsonb_array_elements_text(p_data->'garantias_exigidas') AS valor;

    IF EXISTS (
      SELECT 1 FROM unnest(COALESCE(v_ids, ARRAY[]::INTEGER[])) AS id
      WHERE NOT EXISTS (
        SELECT 1 FROM public.tipo_garantia AS tg
        WHERE tg.id = id AND tg.activo = TRUE
      )
    ) THEN
      RAISE EXCEPTION 'Alguna garantía exigida no existe.';
    END IF;

    IF v_ids IS NOT NULL THEN
      INSERT INTO public.inmueble_x_garantia (id_inmueble, id_tipo_garantia)
      SELECT v_inmueble.id, id FROM unnest(v_ids) AS id
      ON CONFLICT (id_inmueble, id_tipo_garantia) DO NOTHING;
    END IF;
  END IF;

  RETURN NEXT v_inmueble;
END;
$$;

GRANT EXECUTE ON FUNCTION public.registrar_propiedad_completa_con_garantias(INTEGER, JSONB) TO service_role;
REVOKE EXECUTE ON FUNCTION public.registrar_propiedad_completa_con_garantias(INTEGER, JSONB)
  FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.actualizar_propiedad_completa_con_garantias(p_id_inmueble INTEGER, p_id_locador INTEGER, p_data JSONB)
RETURNS SETOF inmueble
LANGUAGE plpgsql
AS $$
DECLARE
  v_ids INTEGER[];
BEGIN
  PERFORM * FROM public.actualizar_propiedad_completa(p_id_inmueble, p_id_locador, p_data);

  IF p_data ? 'garantias_exigidas' THEN
    IF jsonb_typeof(p_data->'garantias_exigidas') <> 'array' THEN
      RAISE EXCEPTION 'Las garantías exigidas deben enviarse como una lista.';
    END IF;

    IF EXISTS (
      SELECT 1
      FROM jsonb_array_elements(p_data->'garantias_exigidas') AS elem
      WHERE jsonb_typeof(elem) <> 'number'
         OR (elem::TEXT) !~ '^[1-9][0-9]*$'
    ) THEN
      RAISE EXCEPTION 'Cada garantía exigida debe ser un identificador numérico entero positivo.';
    END IF;

    SELECT array_agg(DISTINCT valor::INTEGER)
    INTO v_ids
    FROM jsonb_array_elements_text(p_data->'garantias_exigidas') AS valor;

    IF EXISTS (
      SELECT 1 FROM unnest(COALESCE(v_ids, ARRAY[]::INTEGER[])) AS id
      WHERE NOT EXISTS (
        SELECT 1 FROM public.tipo_garantia AS tg
        WHERE tg.id = id AND tg.activo = TRUE
      )
    ) THEN
      RAISE EXCEPTION 'Alguna garantía exigida no existe.';
    END IF;

    DELETE FROM public.inmueble_x_garantia WHERE id_inmueble = p_id_inmueble;

    IF v_ids IS NOT NULL THEN
      INSERT INTO public.inmueble_x_garantia (id_inmueble, id_tipo_garantia)
      SELECT p_id_inmueble, id FROM unnest(v_ids) AS id;
    END IF;
  END IF;

  RETURN QUERY SELECT * FROM public.inmueble WHERE id = p_id_inmueble;
END;
$$;

GRANT EXECUTE ON FUNCTION public.actualizar_propiedad_completa_con_garantias(INTEGER, INTEGER, JSONB) TO service_role;
REVOKE EXECUTE ON FUNCTION public.actualizar_propiedad_completa_con_garantias(INTEGER, INTEGER, JSONB)
  FROM PUBLIC, anon, authenticated;

-- Alta atómica de solicitud con PDFs de garantía (US-35 actualizada).
CREATE OR REPLACE FUNCTION public.crear_solicitud_con_garantias_pdf(
  p_data JSONB,
  p_garantias INTEGER[] DEFAULT ARRAY[]::INTEGER[],
  p_garantias_pdf JSONB DEFAULT '[]'::JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
AS $$
DECLARE
  v_id_inmueble INTEGER;
  v_exige_garantias BOOLEAN;
  v_cantidad_pdfs INTEGER;
  v_resultado JSONB;
  v_solicitud_id INTEGER;
BEGIN
  IF COALESCE(array_length(p_garantias, 1), 0) > 0 THEN
    RETURN jsonb_build_object(
      'success', false,
      'statusCode', 400,
      'message', 'El locatario no debe marcar garantías ofrecidas; adjuntá los comprobantes en PDF.'
    );
  END IF;

  IF p_garantias_pdf IS NULL OR jsonb_typeof(p_garantias_pdf) <> 'array' THEN
    RETURN jsonb_build_object(
      'success', false,
      'statusCode', 400,
      'message', 'Los PDFs de garantía deben enviarse como una lista.'
    );
  END IF;

  v_id_inmueble := (p_data->>'id_inmueble')::INTEGER;
  v_cantidad_pdfs := jsonb_array_length(p_garantias_pdf);

  SELECT EXISTS (
    SELECT 1 FROM public.inmueble_x_garantia WHERE id_inmueble = v_id_inmueble
  ) INTO v_exige_garantias;

  IF COALESCE(v_exige_garantias, FALSE) AND v_cantidad_pdfs = 0 THEN
    RETURN jsonb_build_object(
      'success', false,
      'statusCode', 400,
      'codigo', 'FALTA_GARANTIA_PDF',
      'message', 'Debés adjuntar al menos un PDF con la o las garantías solicitadas.'
    );
  END IF;

  v_resultado := public.crear_solicitud(p_data, ARRAY[]::INTEGER[]);

  IF COALESCE((v_resultado->>'success')::BOOLEAN, FALSE) <> TRUE THEN
    RETURN v_resultado;
  END IF;

  v_solicitud_id := (v_resultado->>'id')::INTEGER;

  IF v_cantidad_pdfs > 0 THEN
    INSERT INTO public.solicitud_garantia_pdf (
      id_solicitud, storage_path, nombre_original, tamano_bytes, formato, sha256
    )
    SELECT
      v_solicitud_id,
      pdf.value->>'storage_path',
      pdf.value->>'nombre_original',
      (pdf.value->>'tamano_bytes')::INTEGER,
      COALESCE(NULLIF(pdf.value->>'formato', ''), 'pdf'),
      pdf.value->>'sha256'
    FROM jsonb_array_elements(p_garantias_pdf) AS pdf(value);
  END IF;

  RETURN v_resultado;
END;
$$;

GRANT EXECUTE ON FUNCTION public.crear_solicitud_con_garantias_pdf(JSONB, INTEGER[], JSONB) TO service_role;
REVOKE EXECUTE ON FUNCTION public.crear_solicitud_con_garantias_pdf(JSONB, INTEGER[], JSONB)
  FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.iniciar_contrato_con_garantias(p_id_solicitud INTEGER, p_id_locador INTEGER)
RETURNS JSONB
LANGUAGE plpgsql
AS $$
DECLARE
  v_resultado JSONB;
  v_contrato_id INTEGER;
BEGIN
  v_resultado := public.iniciar_contrato(p_id_solicitud, p_id_locador);

  IF COALESCE((v_resultado->>'success')::BOOLEAN, FALSE) <> TRUE THEN
    RETURN v_resultado;
  END IF;

  v_contrato_id := (v_resultado->>'contrato_id')::INTEGER;

  INSERT INTO public.contrato_garantia_pdf (
    id_contrato, id_solicitud_pdf, storage_path, nombre_original,
    tamano_bytes, sha256, subido_en
  )
  SELECT v_contrato_id, pdf.id, pdf.storage_path, pdf.nombre_original,
         pdf.tamano_bytes, pdf.sha256, pdf.subido_en
  FROM public.solicitud_garantia_pdf AS pdf
  JOIN public.solicitud AS solicitud ON solicitud.id = pdf.id_solicitud
  WHERE solicitud.id = p_id_solicitud
  ON CONFLICT (id_contrato, id_solicitud_pdf) DO NOTHING;

  RETURN v_resultado;
END;
$$;

GRANT EXECUTE ON FUNCTION public.iniciar_contrato_con_garantias(INTEGER, INTEGER) TO service_role;
REVOKE EXECUTE ON FUNCTION public.iniciar_contrato_con_garantias(INTEGER, INTEGER)
  FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.guardar_borrador_contrato_con_garantias(p_id_contrato INTEGER, p_id_locador INTEGER, p_data JSONB)
RETURNS JSONB
LANGUAGE plpgsql
AS $$
DECLARE
  v_id_inmueble INTEGER;
  v_exige_garante_sueldo BOOLEAN;
  v_cantidad_garantes INTEGER;
BEGIN
  SELECT c.id_inmueble
  INTO v_id_inmueble
  FROM public.contrato AS c
  JOIN public.inmueble AS i ON i.id = c.id_inmueble
  WHERE c.id = p_id_contrato
    AND c.estado <> 1
    AND c.activo = TRUE
    AND i.id_locador = p_id_locador;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'success', false,
      'statusCode', 404,
      'message', 'No encontramos este contrato.'
    );
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.inmueble_x_garantia AS exigida
    JOIN public.tipo_garantia AS tipo ON tipo.id = exigida.id_tipo_garantia
    WHERE exigida.id_inmueble = v_id_inmueble AND tipo.codigo = 'recibo_sueldo'
  ) INTO v_exige_garante_sueldo;

  IF NOT COALESCE(v_exige_garante_sueldo, FALSE)
     AND p_data ? 'garantes'
     AND jsonb_typeof(p_data->'garantes') = 'array' THEN
    v_cantidad_garantes := jsonb_array_length(p_data->'garantes');
    IF v_cantidad_garantes > 0 THEN
      RETURN jsonb_build_object(
        'success', false,
        'statusCode', 400,
        'codigo', 'GARANTES_NO_EXIGIDOS',
        'message', 'Esta propiedad no exige garantes con recibo de sueldo.'
      );
    END IF;
  END IF;

  RETURN public.guardar_borrador_contrato(p_id_contrato, p_id_locador, p_data);
END;
$$;

GRANT EXECUTE ON FUNCTION public.guardar_borrador_contrato_con_garantias(INTEGER, INTEGER, JSONB) TO service_role;
REVOKE EXECUTE ON FUNCTION public.guardar_borrador_contrato_con_garantias(INTEGER, INTEGER, JSONB)
  FROM PUBLIC, anon, authenticated;

NOTIFY pgrst, 'reload schema';
