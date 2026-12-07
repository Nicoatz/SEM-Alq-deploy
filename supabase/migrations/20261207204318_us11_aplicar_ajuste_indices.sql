-- US-11/US-12: registra cada ajuste y actualiza los períodos pendientes desde su fecha efectiva.
-- El contrato firmado conserva sus condiciones originales; el monto actual se obtiene del último ajuste.
CREATE OR REPLACE FUNCTION public.aplicar_ajuste_contrato(
	p_id_contrato INTEGER,
	p_fecha_efectiva DATE,
	p_monto_anterior NUMERIC,
	p_monto_nuevo NUMERIC,
	p_indice_aplicado INTEGER,
	p_porcentaje_aplicado NUMERIC
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
	v_contrato public.contrato%ROWTYPE;
	v_monto_actual NUMERIC(12, 2);
BEGIN
	SELECT * INTO v_contrato
	FROM public.contrato
	WHERE id = p_id_contrato
		AND estado = 2
		AND activo = TRUE
	FOR UPDATE;

	IF NOT FOUND THEN
		RETURN FALSE;
	END IF;

	IF p_fecha_efectiva IS NULL OR p_monto_anterior <= 0 OR p_monto_nuevo <= 0
		 OR p_indice_aplicado IS DISTINCT FROM v_contrato.indice_aumento
		 OR p_porcentaje_aplicado IS NULL THEN
		RAISE EXCEPTION 'Los datos del ajuste no son válidos.' USING ERRCODE = '22023';
	END IF;

	IF EXISTS (
		SELECT 1 FROM public.ajuste_contrato
		WHERE id_contrato = p_id_contrato AND fecha_efectiva = p_fecha_efectiva
	) THEN
		RETURN FALSE;
	END IF;

	SELECT monto_nuevo INTO v_monto_actual
	FROM public.ajuste_contrato
	WHERE id_contrato = p_id_contrato
		AND fecha_efectiva < p_fecha_efectiva
	ORDER BY fecha_efectiva DESC, id DESC
	LIMIT 1;

	IF NOT FOUND THEN
		v_monto_actual := v_contrato.monto_alquiler;
	END IF;

	IF round(v_monto_actual, 2) IS DISTINCT FROM round(p_monto_anterior, 2) THEN
		RAISE EXCEPTION 'El monto base del ajuste cambió; debe recalcularse.' USING ERRCODE = '40001';
	END IF;

	INSERT INTO public.ajuste_contrato (
		id_contrato,
		fecha_efectiva,
		monto_anterior,
		monto_nuevo,
		indice_aplicado,
		porcentaje_aplicado
	)
	VALUES (
		p_id_contrato,
		p_fecha_efectiva,
		round(p_monto_anterior, 2),
		round(p_monto_nuevo, 2),
		p_indice_aplicado,
		round(p_porcentaje_aplicado, 4)
	);

	UPDATE public.periodo_cobro
	SET monto_base_alquiler = round(p_monto_nuevo, 2)
	WHERE id_contrato = p_id_contrato
		AND fecha_disponible_monto >= p_fecha_efectiva
		AND estado IN ('pendiente', 'vencido');

	RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION public.aplicar_ajuste_contrato(
	INTEGER, DATE, NUMERIC, NUMERIC, INTEGER, NUMERIC
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.aplicar_ajuste_contrato(
	INTEGER, DATE, NUMERIC, NUMERIC, INTEGER, NUMERIC
) TO service_role;
