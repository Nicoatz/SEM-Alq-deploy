-- US-28 · Correcciones de revisión aplicables también a bases donde la migración inicial ya corrió.

-- El histórico conserva cobros aun cuando el inmueble haya sido dado de baja.
CREATE OR REPLACE FUNCTION public.obtener_reportes_cobros_locador(
  p_id_locador INTEGER,
  p_desde CHAR(7),
  p_hasta CHAR(7),
  p_id_inmueble INTEGER DEFAULT NULL
)
RETURNS TABLE (
  id_periodo BIGINT,
  id_contrato INTEGER,
  periodo CHAR(7),
  fecha_vencimiento DATE,
  monto_base_alquiler NUMERIC,
  interes_diario_pct NUMERIC,
  dias_gracia SMALLINT,
  estado VARCHAR,
  inmueble JSONB,
  cobro JSONB
)
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT
    pc.id,
    pc.id_contrato,
    pc.periodo,
    pc.fecha_vencimiento,
    pc.monto_base_alquiler,
    pc.interes_diario_pct,
    pc.dias_gracia,
    pc.estado,
    jsonb_build_object(
      'id', i.id,
      'direccion', i.direccion,
      'numero', i.numero,
      'piso', i.piso,
      'barrio', i.barrio,
      'ciudad', i.ciudad
    ),
    (
      SELECT jsonb_build_object(
        'id', c.id,
        'monto', c.monto,
        'fecha_cobro', c.fecha_cobro
      )
      FROM public.cobro AS c
      WHERE c.id_periodo = pc.id
      LIMIT 1
    )
  FROM public.periodo_cobro AS pc
  JOIN public.contrato AS co ON co.id = pc.id_contrato
  JOIN public.inmueble AS i ON i.id = co.id_inmueble
  WHERE i.id_locador = p_id_locador
    AND pc.periodo >= p_desde
    AND pc.periodo <= p_hasta
    AND (p_id_inmueble IS NULL OR i.id = p_id_inmueble)
  ORDER BY pc.periodo ASC, i.id ASC, pc.id ASC;
$$;

REVOKE ALL ON FUNCTION public.obtener_reportes_cobros_locador(INTEGER, CHAR(7), CHAR(7), INTEGER)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.obtener_reportes_cobros_locador(INTEGER, CHAR(7), CHAR(7), INTEGER)
  TO service_role;

ALTER FUNCTION public.listar_mis_alquileres_locador(INTEGER, VARCHAR, INTEGER, VARCHAR, BOOLEAN)
  SET search_path = '';
REVOKE ALL ON FUNCTION public.listar_mis_alquileres_locador(INTEGER, VARCHAR, INTEGER, VARCHAR, BOOLEAN)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.listar_mis_alquileres_locador(INTEGER, VARCHAR, INTEGER, VARCHAR, BOOLEAN)
  TO service_role;

-- Conservar la consulta completa existente y corregir solo el indicador del payload.
ALTER FUNCTION public.listar_mis_alquileres_locador(INTEGER, VARCHAR, INTEGER, VARCHAR, BOOLEAN)
  RENAME TO listar_mis_alquileres_locador_pre_r7;
REVOKE ALL ON FUNCTION public.listar_mis_alquileres_locador_pre_r7(INTEGER, VARCHAR, INTEGER, VARCHAR, BOOLEAN)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.listar_mis_alquileres_locador_pre_r7(INTEGER, VARCHAR, INTEGER, VARCHAR, BOOLEAN)
  TO service_role;

CREATE FUNCTION public.listar_mis_alquileres_locador(
  p_id_locador INTEGER,
  p_barrio VARCHAR DEFAULT NULL,
  p_tipo INTEGER DEFAULT NULL,
  p_estado VARCHAR DEFAULT NULL,
  p_reclamos BOOLEAN DEFAULT NULL
)
RETURNS TABLE (id_inmueble INTEGER, payload JSONB)
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT
    listado.id_inmueble,
    jsonb_set(
      listado.payload,
      '{posee_reclamos_no_resueltos}',
      to_jsonb(EXISTS (
        SELECT 1
        FROM public.reclamo AS reclamo
        WHERE reclamo.id_inmueble = listado.id_inmueble
          AND reclamo.id_estado_reclamo NOT IN (3, 4)
      )),
      true
    ) AS payload
  FROM public.listar_mis_alquileres_locador_pre_r7(
    p_id_locador, p_barrio, p_tipo, p_estado, p_reclamos
  ) AS listado;
$$;

REVOKE ALL ON FUNCTION public.listar_mis_alquileres_locador(INTEGER, VARCHAR, INTEGER, VARCHAR, BOOLEAN)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.listar_mis_alquileres_locador(INTEGER, VARCHAR, INTEGER, VARCHAR, BOOLEAN)
  TO service_role;
