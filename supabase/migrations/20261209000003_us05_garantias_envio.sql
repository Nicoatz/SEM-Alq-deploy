-- US-05: exige garantes personales solo si la propiedad exige Garante con recibo de sueldo.
CREATE OR REPLACE FUNCTION public.enviar_contrato_con_garantias(p_id_contrato INTEGER, p_id_locador INTEGER)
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

  SELECT count(*) INTO v_cantidad_garantes
  FROM public.garante
  WHERE id_contrato = p_id_contrato;

  IF COALESCE(v_exige_garante_sueldo, FALSE) AND COALESCE(v_cantidad_garantes, 0) = 0 THEN
    RETURN jsonb_build_object(
      'success', false,
      'statusCode', 400,
      'codigo', 'FALTAN_GARANTES',
      'message', 'Debés indicar al menos un garante con recibo de sueldo.'
    );
  END IF;

  IF NOT COALESCE(v_exige_garante_sueldo, FALSE) AND COALESCE(v_cantidad_garantes, 0) > 0 THEN
    RETURN jsonb_build_object(
      'success', false,
      'statusCode', 400,
      'codigo', 'GARANTES_NO_EXIGIDOS',
      'message', 'Esta propiedad no exige garantes con recibo de sueldo.'
    );
  END IF;

  RETURN public.enviar_contrato(p_id_contrato, p_id_locador);
END;
$$;

GRANT EXECUTE ON FUNCTION public.enviar_contrato_con_garantias(INTEGER, INTEGER) TO service_role;
REVOKE EXECUTE ON FUNCTION public.enviar_contrato_con_garantias(INTEGER, INTEGER)
  FROM PUBLIC, anon, authenticated;

NOTIFY pgrst, 'reload schema';
