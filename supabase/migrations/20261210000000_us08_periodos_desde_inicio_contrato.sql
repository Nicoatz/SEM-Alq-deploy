-- US-08 · Los períodos de cobro se cuentan desde la fecha de inicio del contrato.
--
-- Antes cada período era un mes calendario (del 1 al último día) y vencía el día N del mes. Con un
-- contrato que no empieza el día 1 eso traía tres problemas:
--   · el primer pago podía nacer vencido (inicio 20/12, vencimiento 10/12);
--   · se generaba un pago de más (24 meses desde el 10/12/2026 tocan 25 meses calendario);
--   · el vencimiento no coincidía con el de Mis alquileres (US-27).
--
-- Ahora, con inicio el día D y un plazo de N días (`dias_para_vencimiento`):
--   · el "mes de alquiler" va del día D al día anterior a D del mes siguiente (del 26 al 25);
--   · hay exactamente `duracion_meses` períodos y cada uno se cobra completo;
--   · cada pago vence N días después de que empieza su período.
--   · si D no existe en un mes, se toma el último día (31/01, 28/02, 31/03, 30/04).
--
-- `periodo` (`AAAA-MM`) sigue siendo la clave: es el mes en que EMPIEZA el período. No se repite,
-- porque dos períodos del mismo contrato nunca empiezan en el mismo mes.
--
-- NOTA: solo afecta a los contratos que pasen a vigentes desde ahora. Los períodos ya generados no
-- se modifican, y por eso las restricciones nuevas también aceptan los de mes calendario.

-- ─── 1. Restricciones de fechas ───
-- Las dos anteriores no tienen nombre propio (lo puso Postgres): se buscan por su contenido.
DO $$
DECLARE
  v_restriccion RECORD;
BEGIN
  FOR v_restriccion IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.periodo_cobro'::REGCLASS
      AND contype = 'c'
      AND (
        pg_get_constraintdef(oid) LIKE '%make_date%'
        OR pg_get_constraintdef(oid) LIKE '%date_trunc%'
      )
  LOOP
    EXECUTE format('ALTER TABLE public.periodo_cobro DROP CONSTRAINT %I', v_restriccion.conname);
  END LOOP;
END;
$$;

ALTER TABLE public.periodo_cobro
  ADD CONSTRAINT periodo_cobro_mes_de_inicio_check
    CHECK (
      date_trunc('month', fecha_inicio::TIMESTAMP)::DATE
        = make_date(left(periodo, 4)::INTEGER, right(periodo, 2)::INTEGER, 1)
    ),
  ADD CONSTRAINT periodo_cobro_rango_check
    CHECK (fecha_fin >= fecha_inicio);

COMMENT ON COLUMN public.periodo_cobro.periodo IS
  'Mes (AAAA-MM) en que empieza el período. El del 26/12 al 25/01 es el de diciembre.';

-- ─── 2. Generación de períodos ───
-- Sigue siendo idempotente. La llama el trigger `trg_generar_periodos_al_activar_contrato`.
CREATE OR REPLACE FUNCTION public.generar_periodos_contrato(p_id_contrato INTEGER)
RETURNS INTEGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_contrato public.contrato%ROWTYPE;
  -- Hoy en Córdoba: el servidor corre en UTC y de noche ya sería "mañana".
  v_hoy DATE := (now() AT TIME ZONE 'America/Argentina/Cordoba')::DATE;
  v_inicio DATE;
  v_fin DATE;
  v_insertados INTEGER := 0;
BEGIN
  SELECT * INTO v_contrato
  FROM public.contrato
  WHERE id = p_id_contrato
  FOR UPDATE;

  IF NOT FOUND OR v_contrato.estado <> 2 OR NOT v_contrato.activo THEN
    RAISE EXCEPTION 'Solo se pueden generar períodos de un contrato vigente.';
  END IF;

  -- La fecha de fin se calcula con la duración, así que un contrato con fin siempre la tiene.
  IF v_contrato.fecha_inicio_contrato IS NULL
     OR v_contrato.fecha_fin_contrato IS NULL
     OR v_contrato.duracion_meses IS NULL THEN
    RAISE EXCEPTION 'El contrato vigente debe tener fechas de inicio y fin.';
  END IF;

  FOR v_mes IN 0..(v_contrato.duracion_meses - 1) LOOP
    -- Siempre se suma desde el inicio original, no desde el período anterior: así un contrato que
    -- empieza el 31 pasa por el 28/02 y vuelve al 31/03.
    v_inicio := (v_contrato.fecha_inicio_contrato + make_interval(months => v_mes))::DATE;

    -- El último termina con el contrato.
    v_fin := CASE
      WHEN v_mes = v_contrato.duracion_meses - 1 THEN v_contrato.fecha_fin_contrato
      ELSE (v_contrato.fecha_inicio_contrato + make_interval(months => v_mes + 1))::DATE - 1
    END;

    INSERT INTO public.periodo_cobro (
      id_contrato,
      periodo,
      fecha_inicio,
      fecha_fin,
      fecha_disponible_monto,
      fecha_vencimiento,
      monto_base_alquiler,
      expensas_snapshot,
      interes_diario_pct,
      dias_gracia
    )
    VALUES (
      p_id_contrato,
      to_char(v_inicio, 'YYYY-MM'),
      v_inicio,
      v_fin,
      v_inicio,
      -- Si la última firma llega con el período ya empezado, el plazo corre desde que el contrato
      -- queda vigente (hoy): ningún pago nace vencido. US-05: el plazo por defecto es de 10 días.
      GREATEST(v_inicio, v_hoy) + COALESCE(v_contrato.dias_para_vencimiento, 10)::INTEGER,
      v_contrato.monto_alquiler,
      v_contrato.expensas,
      COALESCE(v_contrato.interes_por_dia, 0),
      COALESCE(v_contrato.dias_gracia, 0)
    )
    ON CONFLICT (id_contrato, periodo) DO NOTHING;

    IF FOUND THEN
      v_insertados := v_insertados + 1;
    END IF;
  END LOOP;

  RETURN v_insertados;
END;
$$;

GRANT EXECUTE ON FUNCTION public.generar_periodos_contrato(INTEGER) TO service_role;
REVOKE EXECUTE ON FUNCTION public.generar_periodos_contrato(INTEGER) FROM PUBLIC, anon, authenticated;
