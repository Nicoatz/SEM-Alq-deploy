-- US-05: permite ajustar pago y mora al iniciar el borrador, sin modificar la oferta del inmueble.
CREATE OR REPLACE FUNCTION public.iniciar_contrato_con_garantias_y_condiciones(
  p_id_solicitud INTEGER,
  p_id_locador INTEGER,
  p_condiciones JSONB DEFAULT '{}'::JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
AS $$
DECLARE
  v_resultado JSONB;
  v_id_contrato INTEGER;
BEGIN
  IF p_condiciones IS NULL OR jsonb_typeof(p_condiciones) <> 'object' THEN
    RETURN jsonb_build_object('success', false, 'statusCode', 400, 'message', 'Las condiciones deben enviarse como un objeto.');
  END IF;

  IF p_condiciones ? 'interes_por_dia'
    AND jsonb_typeof(p_condiciones->'interes_por_dia') NOT IN ('number', 'null') THEN
    RETURN jsonb_build_object('success', false, 'statusCode', 400, 'message', 'El interés por mora no es válido.');
  END IF;

  IF p_condiciones ? 'interes_por_dia'
    AND jsonb_typeof(p_condiciones->'interes_por_dia') = 'number'
    AND (p_condiciones->>'interes_por_dia')::NUMERIC < 0 THEN
    RETURN jsonb_build_object('success', false, 'statusCode', 400, 'message', 'El interés por mora no puede ser negativo.');
  END IF;

  IF p_condiciones ? 'dias_gracia'
    AND jsonb_typeof(p_condiciones->'dias_gracia') NOT IN ('number', 'null') THEN
    RETURN jsonb_build_object('success', false, 'statusCode', 400, 'message', 'Los días de gracia no son válidos.');
  END IF;

  IF p_condiciones ? 'dias_gracia'
    AND jsonb_typeof(p_condiciones->'dias_gracia') = 'number'
    AND (
      (p_condiciones->>'dias_gracia')::NUMERIC < 0
      OR (p_condiciones->>'dias_gracia')::NUMERIC <> trunc((p_condiciones->>'dias_gracia')::NUMERIC)
      OR (p_condiciones->>'dias_gracia')::NUMERIC > 32767
    ) THEN
    RETURN jsonb_build_object('success', false, 'statusCode', 400, 'message', 'Los días de gracia deben ser un entero no negativo.');
  END IF;

  IF p_condiciones ? 'medios_pago'
    AND jsonb_typeof(p_condiciones->'medios_pago') IS DISTINCT FROM 'array' THEN
    RETURN jsonb_build_object('success', false, 'statusCode', 400, 'message', 'Los medios de pago deben enviarse como una lista.');
  END IF;

  IF p_condiciones ? 'medios_pago'
    AND jsonb_array_length(p_condiciones->'medios_pago') = 0 THEN
    RETURN jsonb_build_object('success', false, 'statusCode', 400, 'message', 'Se debe indicar al menos un medio de pago.');
  END IF;

  IF p_condiciones ? 'medios_pago' AND EXISTS (
    SELECT 1
    FROM jsonb_array_elements(p_condiciones->'medios_pago') AS medio(value)
    WHERE jsonb_typeof(medio.value) IS DISTINCT FROM 'number'
  ) THEN
    RETURN jsonb_build_object('success', false, 'statusCode', 400, 'message', 'Los medios de pago indicados no son válidos.');
  END IF;

  IF p_condiciones ? 'medios_pago' AND EXISTS (
    SELECT 1
    FROM jsonb_array_elements(p_condiciones->'medios_pago') AS medio(value)
    WHERE (medio.value::TEXT)::NUMERIC < 1
      OR (medio.value::TEXT)::NUMERIC <> trunc((medio.value::TEXT)::NUMERIC)
  ) THEN
    RETURN jsonb_build_object('success', false, 'statusCode', 400, 'message', 'Los medios de pago indicados no son válidos.');
  END IF;

  IF p_condiciones ? 'medios_pago' AND EXISTS (
    SELECT 1
    FROM jsonb_array_elements_text(p_condiciones->'medios_pago') AS medio(id)
    LEFT JOIN public.medio_pago AS catalogo ON catalogo.id = medio.id::INTEGER
    WHERE catalogo.id IS NULL
  ) THEN
    RETURN jsonb_build_object('success', false, 'statusCode', 400, 'message', 'Algún medio de pago indicado no existe.');
  END IF;

  BEGIN
    v_resultado := public.iniciar_contrato_con_garantias(p_id_solicitud, p_id_locador);
    IF COALESCE((v_resultado->>'success')::BOOLEAN, FALSE) <> TRUE THEN
      RETURN v_resultado;
    END IF;

    v_id_contrato := (v_resultado->>'contrato_id')::INTEGER;

    UPDATE public.contrato
    SET interes_por_dia = CASE
          WHEN p_condiciones ? 'interes_por_dia' THEN NULLIF(p_condiciones->>'interes_por_dia', '')::NUMERIC
          ELSE interes_por_dia
        END,
        dias_gracia = CASE
          WHEN p_condiciones ? 'dias_gracia' THEN NULLIF(p_condiciones->>'dias_gracia', '')::INTEGER
          ELSE dias_gracia
        END
    WHERE id = v_id_contrato AND estado = 5;

    IF p_condiciones ? 'medios_pago' THEN
      DELETE FROM public.medio_pago_x_contrato WHERE id_contrato = v_id_contrato;
      INSERT INTO public.medio_pago_x_contrato (id_contrato, id_medio_pago)
      SELECT v_id_contrato, DISTINCT_MEDIO.id_medio_pago
      FROM (
        SELECT DISTINCT (medio.value::TEXT)::INTEGER AS id_medio_pago
        FROM jsonb_array_elements(p_condiciones->'medios_pago') AS medio(value)
      ) AS DISTINCT_MEDIO;
    END IF;

    RETURN v_resultado;
  EXCEPTION
    WHEN foreign_key_violation THEN
      RETURN jsonb_build_object('success', false, 'statusCode', 400, 'message', 'Algún medio de pago indicado no existe.');
    WHEN check_violation THEN
      RETURN jsonb_build_object('success', false, 'statusCode', 400, 'message', 'Las condiciones de mora no cumplen las reglas.');
  END;
END;
$$;

GRANT EXECUTE ON FUNCTION public.iniciar_contrato_con_garantias_y_condiciones(INTEGER, INTEGER, JSONB) TO service_role;
REVOKE EXECUTE ON FUNCTION public.iniciar_contrato_con_garantias_y_condiciones(INTEGER, INTEGER, JSONB)
  FROM PUBLIC, anon, authenticated;

NOTIFY pgrst, 'reload schema';
