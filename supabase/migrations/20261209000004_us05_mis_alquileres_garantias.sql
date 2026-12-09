-- US-01/US-03/US-05: incluye las garantías exigidas de cada propiedad en listar_mis_alquileres_locador.
CREATE OR REPLACE FUNCTION public.listar_mis_alquileres_locador(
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
    i.id,
    jsonb_build_object(
      'id_inmueble', i.id,
      'titulo_direccion', i.direccion || ' ' || i.numero::TEXT
        || CASE WHEN i.piso IS NULL THEN '' ELSE ' Piso ' || i.piso END
        || ', ' || i.barrio || ', ' || i.ciudad,
      'provincia', i.provincia,
      'ciudad', i.ciudad,
      'barrio', i.barrio,
      'direccion', i.direccion,
      'numero', i.numero,
      'piso', i.piso,
      'm2_totales', i.m2_totales,
      'm2_cubiertos', i.m2_cubiertos,
      'ambientes', i.ambientes,
      'dormitorios', i.dormitorios,
      'banos', i.banos,
      'antiguedad', i.antiguedad,
      'descripcion', i.descripcion,
      'tipo_inmueble', COALESCE(ti.descripcion, 'Inmueble'),
      'precio_publicado', i.precio_publicado,
      'estado_alquiler', i.estado_alquiler,
      'fecha_disponible', i.fecha_disponible,
      'servicio', CASE
        WHEN s.id IS NULL THEN NULL
        ELSE s.nombre || ' (' || COALESCE(s.descripcion, '') || ')'
      END,
      'tags', COALESCE((
        SELECT jsonb_agg(ti_tag.descripcion ORDER BY ti_tag.id)
        FROM public.inmueble_x_tag ix_tag
        JOIN public.tags_inmueble ti_tag ON ti_tag.id = ix_tag.id_tag
        WHERE ix_tag.id_inmueble = i.id
      ), '[]'::JSONB),
      'garantias_exigidas', COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'id', tg.id,
          'codigo', tg.codigo,
          'nombre', tg.nombre
        ) ORDER BY tg.id ASC)
        FROM public.inmueble_x_garantia ixg
        JOIN public.tipo_garantia tg ON tg.id = ixg.id_tipo_garantia
        WHERE ixg.id_inmueble = i.id
      ), '[]'::JSONB),
      'foto_principal', (
        SELECT fi.url
        FROM public.foto_inmueble fi
        WHERE fi.id_inmueble = i.id
        ORDER BY fi.es_principal DESC, fi.orden ASC
        LIMIT 1
      ),
      'fotos', COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'id', fi.id,
          'id_inmueble', fi.id_inmueble,
          'url', fi.url,
          'es_principal', fi.es_principal,
          'peso_kb', fi.peso_kb,
          'formato', fi.formato,
          'orden', fi.orden
        ) ORDER BY fi.orden ASC)
        FROM public.foto_inmueble fi
        WHERE fi.id_inmueble = i.id
      ), '[]'::JSONB),
      'posee_reclamos_no_resueltos', EXISTS (
        SELECT 1
        FROM public.reclamo r
        WHERE r.id_inmueble = i.id
          AND r.id_estado_reclamo NOT IN (3, 4)
      ),
      'contrato', jsonb_build_object(
        'id', COALESCE(sc.id, 0),
        'locatario', CASE WHEN lu.id IS NULL THEN NULL ELSE jsonb_build_object(
          'id', lu.id,
          'nombre', lu.nombre,
          'apellido', lu.apellido
        ) END,
        'monto_alquiler', COALESCE(sc.monto_alquiler, i.precio_publicado),
        'expensas', COALESCE(sc.expensas, 0),
        'indice_aumento', idx.descripcion,
        'fecha_proximo_ajuste', CASE
          WHEN sc.id IS NULL OR sc.frecuencia_ajuste IS NULL OR sc.fecha_inicio_contrato IS NULL THEN NULL
          ELSE sc.fecha_inicio_contrato::TEXT
        END,
        'fecha_inicio_contrato', sc.fecha_inicio_contrato,
        'frecuencia_ajuste', sc.frecuencia_ajuste,
        'duracion_meses', sc.duracion_meses,
        'deposito', sc.deposito,
        'interes_por_dia', sc.interes_por_dia,
        'dias_gracia', sc.dias_gracia,
        'medios_pago', COALESCE((
          SELECT jsonb_agg(mp.nombre ORDER BY mp.nombre)
          FROM public.medio_pago_x_contrato mx
          JOIN public.medio_pago mp ON mp.id = mx.id_medio_pago
          WHERE mx.id_contrato = sc.id
        ), '[]'::JSONB)
      )
    )
  FROM public.inmueble i
  LEFT JOIN public.tipo_inmueble ti ON ti.id = i.tipo
  LEFT JOIN public.servicio s ON s.id = i.servicios
  LEFT JOIN LATERAL (
    SELECT c.*
    FROM public.contrato c
    WHERE c.id_inmueble = i.id
      AND c.activo = true
      AND c.estado = 2
    ORDER BY c.id DESC
    LIMIT 1
  ) sc_vigente ON true
  LEFT JOIN LATERAL (
    SELECT c.*
    FROM public.contrato c
    WHERE c.id_inmueble = i.id
      AND c.activo = true
      AND c.estado = 1
    ORDER BY c.id DESC
    LIMIT 1
  ) sc_oferta ON sc_vigente.id IS NULL
  LEFT JOIN LATERAL (
    SELECT * FROM public.contrato c
    WHERE c.id = COALESCE(sc_vigente.id, sc_oferta.id)
  ) sc ON true
  LEFT JOIN public.tipo_indice idx ON idx.id = sc.indice_aumento
  LEFT JOIN LATERAL (
    SELECT u.*
    FROM public.contrato_x_usuario cxu
    JOIN public.usuario u ON u.id = cxu.id_usuario
    WHERE cxu.id_contrato = sc.id
      AND cxu.tipo_firmante = 2
    ORDER BY cxu.id ASC
    LIMIT 1
  ) lu ON true
  WHERE i.id_locador = p_id_locador
    AND i.activo = true
    AND (p_barrio IS NULL OR i.barrio = p_barrio)
    AND (p_tipo IS NULL OR i.tipo = p_tipo)
    AND (p_estado IS NULL OR i.estado_alquiler = p_estado)
    AND (
      p_reclamos IS NULL
      OR (p_reclamos = true AND EXISTS (
        SELECT 1 FROM public.reclamo r
        WHERE r.id_inmueble = i.id AND r.id_estado_reclamo NOT IN (3, 4)
      ))
      OR (p_reclamos = false AND NOT EXISTS (
        SELECT 1 FROM public.reclamo r
        WHERE r.id_inmueble = i.id AND r.id_estado_reclamo NOT IN (3, 4)
      ))
    )
  ORDER BY i.id ASC;
$$;

REVOKE ALL ON FUNCTION public.listar_mis_alquileres_locador(INTEGER, VARCHAR, INTEGER, VARCHAR, BOOLEAN)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.listar_mis_alquileres_locador(INTEGER, VARCHAR, INTEGER, VARCHAR, BOOLEAN) TO service_role;

NOTIFY pgrst, 'reload schema';
