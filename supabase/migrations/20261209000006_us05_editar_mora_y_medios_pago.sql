-- US-05: el borrador permite ajustar medios de pago, interés por mora y días de gracia.
-- La oferta sigue siendo opcional; al enviar a firmar se exige consistencia si hay interés.
CREATE OR REPLACE FUNCTION public.guardar_borrador_con_garantias_y_pagos(
  p_id_contrato INTEGER,
  p_id_locador INTEGER,
  p_data JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
AS $$
DECLARE
  v_resultado JSONB;
  v_condiciones JSONB := COALESCE(p_data->'condiciones', '{}'::JSONB);
  v_exige_garante_sueldo BOOLEAN;
BEGIN
  SELECT EXISTS (
    SELECT 1
    FROM public.contrato AS contrato
    JOIN public.inmueble_x_garantia AS exigida ON exigida.id_inmueble = contrato.id_inmueble
    JOIN public.tipo_garantia AS tipo ON tipo.id = exigida.id_tipo_garantia
    WHERE contrato.id = p_id_contrato AND tipo.codigo = 'recibo_sueldo'
  ) INTO v_exige_garante_sueldo;

  IF NOT COALESCE(v_exige_garante_sueldo, FALSE)
    AND p_data ? 'garantes'
    AND jsonb_typeof(p_data->'garantes') = 'array'
    AND jsonb_array_length(p_data->'garantes') > 0 THEN
    RETURN jsonb_build_object(
      'success', false,
      'statusCode', 400,
      'codigo', 'GARANTES_NO_EXIGIDOS',
      'message', 'Esta propiedad no exige garantes con recibo de sueldo.'
    );
  END IF;

  IF p_data ? 'condiciones' AND jsonb_typeof(p_data->'condiciones') <> 'object' THEN
    RETURN jsonb_build_object('success', false, 'statusCode', 400, 'message', 'Las condiciones deben enviarse como un objeto.');
  END IF;

  IF v_condiciones ? 'interes_por_dia'
    AND jsonb_typeof(v_condiciones->'interes_por_dia') NOT IN ('number', 'null') THEN
    RETURN jsonb_build_object('success', false, 'statusCode', 400, 'message', 'El interés por mora no es válido.');
  END IF;

  IF v_condiciones ? 'interes_por_dia'
    AND jsonb_typeof(v_condiciones->'interes_por_dia') = 'number'
    AND (v_condiciones->>'interes_por_dia')::NUMERIC < 0 THEN
    RETURN jsonb_build_object('success', false, 'statusCode', 400, 'message', 'El interés por mora no puede ser negativo.');
  END IF;

  IF v_condiciones ? 'dias_gracia'
    AND jsonb_typeof(v_condiciones->'dias_gracia') NOT IN ('number', 'null') THEN
    RETURN jsonb_build_object('success', false, 'statusCode', 400, 'message', 'Los días de gracia no son válidos.');
  END IF;

  IF v_condiciones ? 'dias_gracia'
    AND jsonb_typeof(v_condiciones->'dias_gracia') = 'number'
    AND (
      (v_condiciones->>'dias_gracia')::NUMERIC < 0
      OR (v_condiciones->>'dias_gracia')::NUMERIC <> trunc((v_condiciones->>'dias_gracia')::NUMERIC)
      OR (v_condiciones->>'dias_gracia')::NUMERIC > 32767
    ) THEN
    RETURN jsonb_build_object('success', false, 'statusCode', 400, 'message', 'Los días de gracia deben ser un entero no negativo.');
  END IF;

  IF v_condiciones ? 'medios_pago'
    AND jsonb_typeof(v_condiciones->'medios_pago') IS DISTINCT FROM 'array' THEN
    RETURN jsonb_build_object('success', false, 'statusCode', 400, 'message', 'Los medios de pago deben enviarse como una lista.');
  END IF;

  IF v_condiciones ? 'medios_pago'
    AND jsonb_array_length(v_condiciones->'medios_pago') = 0 THEN
    RETURN jsonb_build_object('success', false, 'statusCode', 400, 'message', 'Se debe indicar al menos un medio de pago.');
  END IF;

  IF v_condiciones ? 'medios_pago' AND EXISTS (
    SELECT 1
    FROM jsonb_array_elements(v_condiciones->'medios_pago') AS medio(value)
    WHERE jsonb_typeof(medio.value) IS DISTINCT FROM 'number'
  ) THEN
    RETURN jsonb_build_object('success', false, 'statusCode', 400, 'message', 'Los medios de pago indicados no son válidos.');
  END IF;

  IF v_condiciones ? 'medios_pago' AND EXISTS (
    SELECT 1
    FROM jsonb_array_elements(v_condiciones->'medios_pago') AS medio(value)
    WHERE (medio.value::TEXT)::NUMERIC < 1
      OR (medio.value::TEXT)::NUMERIC <> trunc((medio.value::TEXT)::NUMERIC)
  ) THEN
    RETURN jsonb_build_object('success', false, 'statusCode', 400, 'message', 'Los medios de pago indicados no son válidos.');
  END IF;

  BEGIN
    v_resultado := public.guardar_borrador_contrato(p_id_contrato, p_id_locador, p_data);
    IF COALESCE((v_resultado->>'success')::BOOLEAN, FALSE) <> TRUE THEN
      RETURN v_resultado;
    END IF;

    UPDATE public.contrato AS contrato
    SET interes_por_dia = CASE
          WHEN v_condiciones ? 'interes_por_dia' THEN NULLIF(v_condiciones->>'interes_por_dia', '')::NUMERIC
          ELSE contrato.interes_por_dia
        END,
        dias_gracia = CASE
          WHEN v_condiciones ? 'dias_gracia' THEN NULLIF(v_condiciones->>'dias_gracia', '')::INTEGER
          ELSE contrato.dias_gracia
        END
    WHERE contrato.id = p_id_contrato
      AND contrato.estado = 5
      AND contrato.activo
      AND EXISTS (
        SELECT 1 FROM public.inmueble AS inmueble
        WHERE inmueble.id = contrato.id_inmueble AND inmueble.id_locador = p_id_locador
      );

    IF v_condiciones ? 'medios_pago' THEN
      DELETE FROM public.medio_pago_x_contrato WHERE id_contrato = p_id_contrato;
      INSERT INTO public.medio_pago_x_contrato (id_contrato, id_medio_pago)
      SELECT p_id_contrato, DISTINCT_MEDIO.id_medio_pago
      FROM (
        SELECT DISTINCT (medio.value::TEXT)::INTEGER AS id_medio_pago
        FROM jsonb_array_elements(v_condiciones->'medios_pago') AS medio(value)
      ) AS DISTINCT_MEDIO;
    END IF;

    RETURN v_resultado;
  EXCEPTION
    WHEN foreign_key_violation THEN
      RETURN jsonb_build_object('success', false, 'statusCode', 400, 'message', 'Algún medio de pago indicado no existe.');
    WHEN check_violation THEN
      RETURN jsonb_build_object('success', false, 'statusCode', 400, 'message', 'Las condiciones del contrato no cumplen las reglas.');
  END;
END;
$$;

GRANT EXECUTE ON FUNCTION public.guardar_borrador_con_garantias_y_pagos(INTEGER, INTEGER, JSONB) TO service_role;
REVOKE EXECUTE ON FUNCTION public.guardar_borrador_con_garantias_y_pagos(INTEGER, INTEGER, JSONB)
  FROM PUBLIC, anon, authenticated;

-- El interés se aplica después de los días de gracia; no se envía un contrato incoherente.
CREATE OR REPLACE FUNCTION public.enviar_contrato_con_garantias(p_id_contrato INTEGER, p_id_locador INTEGER)
RETURNS JSONB
LANGUAGE plpgsql
AS $$
DECLARE
  v_id_inmueble INTEGER;
  v_exige_garante_sueldo BOOLEAN;
  v_cantidad_garantes INTEGER;
  v_interes NUMERIC;
  v_dias_gracia INTEGER;
BEGIN
  SELECT c.id_inmueble, c.interes_por_dia, c.dias_gracia
  INTO v_id_inmueble, v_interes, v_dias_gracia
  FROM public.contrato AS c
  JOIN public.inmueble AS i ON i.id = c.id_inmueble
  WHERE c.id = p_id_contrato
    AND c.estado = 5
    AND c.activo
    AND i.id_locador = p_id_locador;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'statusCode', 404, 'message', 'No encontramos este contrato.');
  END IF;

  IF COALESCE(v_interes, 0) > 0 AND v_dias_gracia IS NULL THEN
    RETURN jsonb_build_object(
      'success', false,
      'statusCode', 400,
      'codigo', 'FALTAN_CONDICIONES',
      'message', 'Indicá los días de gracia para aplicar interés por mora.'
    );
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.inmueble_x_garantia AS exigida
    JOIN public.tipo_garantia AS tipo ON tipo.id = exigida.id_tipo_garantia
    WHERE exigida.id_inmueble = v_id_inmueble AND tipo.codigo = 'recibo_sueldo'
  ) INTO v_exige_garante_sueldo;

  SELECT count(*) INTO v_cantidad_garantes
  FROM public.garante
  WHERE id_contrato = p_id_contrato;

  IF COALESCE(v_exige_garante_sueldo, FALSE) AND COALESCE(v_cantidad_garantes, 0) = 0 THEN
    RETURN jsonb_build_object('success', false, 'statusCode', 400, 'codigo', 'FALTAN_GARANTES', 'message', 'Debés indicar al menos un garante con recibo de sueldo.');
  END IF;

  IF NOT COALESCE(v_exige_garante_sueldo, FALSE) AND COALESCE(v_cantidad_garantes, 0) > 0 THEN
    RETURN jsonb_build_object('success', false, 'statusCode', 400, 'codigo', 'GARANTES_NO_EXIGIDOS', 'message', 'Esta propiedad no exige garantes con recibo de sueldo.');
  END IF;

  RETURN public.enviar_contrato(p_id_contrato, p_id_locador);
END;
$$;

GRANT EXECUTE ON FUNCTION public.enviar_contrato_con_garantias(INTEGER, INTEGER) TO service_role;
REVOKE EXECUTE ON FUNCTION public.enviar_contrato_con_garantias(INTEGER, INTEGER)
  FROM PUBLIC, anon, authenticated;

NOTIFY pgrst, 'reload schema';
