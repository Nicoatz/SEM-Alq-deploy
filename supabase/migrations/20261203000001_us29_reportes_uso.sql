-- US-29 · Datos mínimos y agregados para reportes administrativos de uso.
-- No se almacenan credenciales ni importes de cobro en la tabla analítica.

-- ─── Rol y aprovisionamiento local del administrador ───
INSERT INTO public.rol (id, descripcion)
VALUES (2, 'administrador')
ON CONFLICT (id) DO UPDATE
SET descripcion = EXCLUDED.descripcion;

CREATE OR REPLACE FUNCTION public.provisionar_administrador_inicial(
  p_auth_user_id UUID,
  p_email TEXT
)
RETURNS INTEGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_usuario_id INTEGER;
  v_auth_user_id UUID;
  v_rol_id INTEGER;
BEGIN
  IF lower(trim(p_email)) <> 'admin@rentar.com' OR p_auth_user_id IS NULL THEN
    RAISE EXCEPTION 'El aprovisionamiento inicial solo admite admin@rentar.com.'
      USING ERRCODE = '22023';
  END IF;

  SELECT id, auth_user_id
  INTO v_usuario_id, v_auth_user_id
  FROM public.usuario
  WHERE lower(email) = 'admin@rentar.com'
  FOR UPDATE;

  IF FOUND AND v_auth_user_id IS NOT NULL AND v_auth_user_id <> p_auth_user_id THEN
    RAISE EXCEPTION 'El perfil administrador ya está asociado a otra identidad.'
      USING ERRCODE = '23505';
  END IF;

  IF v_usuario_id IS NULL THEN
    INSERT INTO public.usuario (nombre, apellido, email, auth_user_id)
    VALUES ('Administrador', 'RentAR', 'admin@rentar.com', p_auth_user_id)
    RETURNING id INTO v_usuario_id;
  ELSE
    UPDATE public.usuario
    SET auth_user_id = p_auth_user_id
    WHERE id = v_usuario_id;
  END IF;

  SELECT id INTO v_rol_id
  FROM public.rol
  WHERE descripcion = 'administrador';

  INSERT INTO public.usuario_x_rol (id_usuario, id_rol)
  VALUES (v_usuario_id, v_rol_id)
  ON CONFLICT (id_usuario, id_rol) DO NOTHING;

  RETURN v_usuario_id;
END;
$$;

REVOKE ALL ON FUNCTION public.provisionar_administrador_inicial(UUID, TEXT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.provisionar_administrador_inicial(UUID, TEXT)
  TO service_role;

-- ─── Fechas confiables para actividad ───
ALTER TABLE public.usuario
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT now();

UPDATE public.usuario AS usuario
SET created_at = auth_user.created_at
FROM auth.users AS auth_user
WHERE usuario.created_at IS NULL
  AND usuario.auth_user_id = auth_user.id;

ALTER TABLE public.inmueble
  ADD COLUMN IF NOT EXISTS publicado_en TIMESTAMPTZ;

ALTER TABLE public.solicitud
  ADD COLUMN IF NOT EXISTS aceptada_en TIMESTAMPTZ;

UPDATE public.solicitud
SET aceptada_en = fecha_respuesta
WHERE id_estado_solicitud = 2
  AND aceptada_en IS NULL
  AND fecha_respuesta IS NOT NULL;

ALTER TABLE public.contrato
  ADD COLUMN IF NOT EXISTS firmado_completo_en TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS firmado_remotamente BOOLEAN NOT NULL DEFAULT false;

UPDATE public.contrato AS contrato
SET firmado_completo_en = (
      SELECT MAX(firmantes.fecha_firma)
      FROM (
        SELECT participante.fecha_firma
        FROM public.contrato_x_usuario AS participante
        WHERE participante.id_contrato = contrato.id
          AND participante.tipo_firmante IN (1, 2)
        UNION ALL
        SELECT garante.fecha_firma
        FROM public.garante AS garante
        WHERE garante.id_contrato = contrato.id
      ) AS firmantes
    ),
    firmado_remotamente = contrato.docusign_enviado_en IS NOT NULL
WHERE contrato.estado = 2
  AND contrato.firmado_completo_en IS NULL
  AND (
    SELECT COUNT(DISTINCT participante.tipo_firmante)
    FROM public.contrato_x_usuario AS participante
    WHERE participante.id_contrato = contrato.id
      AND participante.tipo_firmante IN (1, 2)
      AND participante.estado_firma = 'firmado'
  ) = 2
  AND NOT EXISTS (
    SELECT 1 FROM public.contrato_x_usuario AS participante
    WHERE participante.id_contrato = contrato.id
      AND participante.tipo_firmante IN (1, 2)
      AND participante.estado_firma <> 'firmado'
  )
  AND NOT EXISTS (
    SELECT 1 FROM public.garante AS garante
    WHERE garante.id_contrato = contrato.id
      AND garante.estado_firma <> 'firmado'
  );

-- ─── Eventos mínimos append-only ───
CREATE TABLE IF NOT EXISTS public.plataforma_uso_evento (
  id BIGSERIAL PRIMARY KEY,
  tipo VARCHAR(40) NOT NULL CHECK (tipo IN (
    'busqueda_exitosa', 'usuario_registrado', 'propiedad_publicada',
    'solicitud_enviada', 'solicitud_aceptada', 'contrato_firmado'
  )),
  ocurrido_en TIMESTAMPTZ NOT NULL,
  clave_evento VARCHAR(200) NOT NULL UNIQUE,
  visitante_hash CHAR(64),
  id_usuario INTEGER,
  id_inmueble INTEGER,
  id_solicitud INTEGER,
  id_contrato INTEGER,
  firma_remota BOOLEAN,
  tiene_garante BOOLEAN,
  CONSTRAINT plataforma_uso_evento_hash_check
    CHECK (visitante_hash IS NULL OR visitante_hash ~ '^[0-9a-f]{64}$'),
  CONSTRAINT plataforma_uso_evento_busqueda_check
    CHECK (tipo <> 'busqueda_exitosa' OR visitante_hash IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS idx_plataforma_uso_tipo_fecha
  ON public.plataforma_uso_evento (tipo, ocurrido_en DESC);
CREATE INDEX IF NOT EXISTS idx_plataforma_uso_fecha
  ON public.plataforma_uso_evento (ocurrido_en DESC);
CREATE INDEX IF NOT EXISTS idx_plataforma_uso_contrato
  ON public.plataforma_uso_evento (id_contrato)
  WHERE id_contrato IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_plataforma_uso_busqueda_visitante
  ON public.plataforma_uso_evento (visitante_hash, ocurrido_en DESC)
  WHERE tipo = 'busqueda_exitosa';

ALTER TABLE public.plataforma_uso_evento ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.plataforma_uso_evento FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON public.plataforma_uso_evento TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.plataforma_uso_evento_id_seq TO service_role;

CREATE OR REPLACE FUNCTION public.impedir_modificar_plataforma_uso_evento()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Los eventos de uso son inmutables.';
END;
$$;

DROP TRIGGER IF EXISTS trg_plataforma_uso_evento_inmutable ON public.plataforma_uso_evento;
CREATE TRIGGER trg_plataforma_uso_evento_inmutable
BEFORE UPDATE OR DELETE ON public.plataforma_uso_evento
FOR EACH ROW
EXECUTE FUNCTION public.impedir_modificar_plataforma_uso_evento();

CREATE TABLE IF NOT EXISTS public.plataforma_uso_fuente (
  fuente VARCHAR(40) PRIMARY KEY,
  instrumentada_desde TIMESTAMPTZ NOT NULL
);

ALTER TABLE public.plataforma_uso_fuente ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.plataforma_uso_fuente FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.plataforma_uso_fuente TO service_role;

INSERT INTO public.plataforma_uso_fuente (fuente, instrumentada_desde)
VALUES
  ('busqueda_exitosa', now()),
  ('usuario_registrado', now()),
  ('propiedad_publicada', now()),
  ('solicitud_enviada', now()),
  ('solicitud_aceptada', now()),
  ('contrato_firmado', now())
ON CONFLICT (fuente) DO NOTHING;

-- Backfill solo cuando la fecha histórica ya existe y es semánticamente válida.
INSERT INTO public.plataforma_uso_evento (tipo, ocurrido_en, clave_evento, id_usuario)
SELECT 'usuario_registrado', usuario.created_at,
       'usuario_registrado:' || usuario.id::TEXT, usuario.id
FROM public.usuario AS usuario
WHERE usuario.created_at IS NOT NULL
ON CONFLICT (clave_evento) DO NOTHING;

INSERT INTO public.plataforma_uso_evento (tipo, ocurrido_en, clave_evento, id_inmueble)
SELECT 'propiedad_publicada', inmueble.publicado_en,
       'propiedad_publicada:' || inmueble.id::TEXT, inmueble.id
FROM public.inmueble AS inmueble
WHERE inmueble.publicado_en IS NOT NULL
ON CONFLICT (clave_evento) DO NOTHING;

INSERT INTO public.plataforma_uso_evento (tipo, ocurrido_en, clave_evento, id_usuario, id_solicitud)
SELECT 'solicitud_enviada', solicitud.fecha_creacion,
       'solicitud_enviada:' || solicitud.id::TEXT,
       solicitud.id_locatario, solicitud.id
FROM public.solicitud AS solicitud
ON CONFLICT (clave_evento) DO NOTHING;

INSERT INTO public.plataforma_uso_evento (tipo, ocurrido_en, clave_evento, id_usuario, id_solicitud)
SELECT 'solicitud_aceptada', solicitud.aceptada_en,
       'solicitud_aceptada:' || solicitud.id::TEXT,
       solicitud.id_locatario, solicitud.id
FROM public.solicitud AS solicitud
WHERE solicitud.id_estado_solicitud = 2
  AND solicitud.aceptada_en IS NOT NULL
ON CONFLICT (clave_evento) DO NOTHING;

INSERT INTO public.plataforma_uso_evento (
  tipo, ocurrido_en, clave_evento, id_usuario, id_solicitud, id_contrato,
  firma_remota, tiene_garante
)
SELECT
  'contrato_firmado', contrato.firmado_completo_en,
  'contrato_firmado:' || contrato.id::TEXT,
  NULL, contrato.id_solicitud, contrato.id,
  contrato.firmado_remotamente,
  EXISTS (SELECT 1 FROM public.garante AS garante WHERE garante.id_contrato = contrato.id)
FROM public.contrato AS contrato
WHERE contrato.estado = 2
  AND contrato.firmado_completo_en IS NOT NULL
ON CONFLICT (clave_evento) DO NOTHING;

-- ─── Trigger functions de eventos nuevos ───
CREATE OR REPLACE FUNCTION public.registrar_evento_usuario_uso()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  INSERT INTO public.plataforma_uso_evento (tipo, ocurrido_en, clave_evento, id_usuario)
  VALUES ('usuario_registrado', NEW.created_at, 'usuario_registrado:' || NEW.id::TEXT, NEW.id)
  ON CONFLICT (clave_evento) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_usuario_registro_uso ON public.usuario;
CREATE TRIGGER trg_usuario_registro_uso
AFTER INSERT ON public.usuario
FOR EACH ROW
WHEN (NEW.created_at IS NOT NULL)
EXECUTE FUNCTION public.registrar_evento_usuario_uso();

CREATE OR REPLACE FUNCTION public.marcar_publicacion_inmueble_uso()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.estado_alquiler IN ('publicado', 'publicado/alquilado') THEN
      NEW.publicado_en := COALESCE(NEW.publicado_en, now());
    END IF;
  ELSIF NEW.estado_alquiler IN ('publicado', 'publicado/alquilado')
     AND OLD.estado_alquiler NOT IN ('publicado', 'publicado/alquilado') THEN
    NEW.publicado_en := now();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_inmueble_publicado_en_uso ON public.inmueble;
CREATE TRIGGER trg_inmueble_publicado_en_uso
BEFORE INSERT OR UPDATE OF estado_alquiler ON public.inmueble
FOR EACH ROW
EXECUTE FUNCTION public.marcar_publicacion_inmueble_uso();

CREATE OR REPLACE FUNCTION public.registrar_evento_publicacion_uso()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_nueva_publicacion BOOLEAN;
  v_clave VARCHAR(200);
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_nueva_publicacion := NEW.estado_alquiler IN ('publicado', 'publicado/alquilado');
  ELSE
    v_nueva_publicacion := NEW.estado_alquiler IN ('publicado', 'publicado/alquilado')
      AND OLD.estado_alquiler NOT IN ('publicado', 'publicado/alquilado');
  END IF;

  IF v_nueva_publicacion THEN
    v_clave := 'propiedad_publicada:' || NEW.id::TEXT || ':' ||
      to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYYMMDDHH24MISSMS');
    INSERT INTO public.plataforma_uso_evento (tipo, ocurrido_en, clave_evento, id_usuario, id_inmueble)
    VALUES ('propiedad_publicada', COALESCE(NEW.publicado_en, now()), v_clave, NEW.id_locador, NEW.id)
    ON CONFLICT (clave_evento) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_inmueble_evento_publicado_uso ON public.inmueble;
CREATE TRIGGER trg_inmueble_evento_publicado_uso
AFTER INSERT OR UPDATE OF estado_alquiler ON public.inmueble
FOR EACH ROW
EXECUTE FUNCTION public.registrar_evento_publicacion_uso();

CREATE OR REPLACE FUNCTION public.registrar_eventos_solicitud_uso()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_clave VARCHAR(200);
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.plataforma_uso_evento (
      tipo, ocurrido_en, clave_evento, id_usuario, id_inmueble, id_solicitud
    )
    VALUES (
      'solicitud_enviada', NEW.fecha_creacion, 'solicitud_enviada:' || NEW.id::TEXT,
      NEW.id_locatario, NEW.id_inmueble, NEW.id
    )
    ON CONFLICT (clave_evento) DO NOTHING;
  ELSIF NEW.id_estado_solicitud = 2 AND OLD.id_estado_solicitud IS DISTINCT FROM 2 THEN
    NEW.aceptada_en := COALESCE(NEW.aceptada_en, now());
    v_clave := 'solicitud_aceptada:' || NEW.id::TEXT || ':' ||
      to_char(NEW.aceptada_en AT TIME ZONE 'UTC', 'YYYYMMDDHH24MISSMS');
    INSERT INTO public.plataforma_uso_evento (
      tipo, ocurrido_en, clave_evento, id_usuario, id_inmueble, id_solicitud
    )
    VALUES (
      'solicitud_aceptada', NEW.aceptada_en, v_clave,
      NEW.id_locatario, NEW.id_inmueble, NEW.id
    )
    ON CONFLICT (clave_evento) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_solicitud_evento_uso ON public.solicitud;
CREATE TRIGGER trg_solicitud_evento_uso
BEFORE INSERT OR UPDATE OF id_estado_solicitud ON public.solicitud
FOR EACH ROW
EXECUTE FUNCTION public.registrar_eventos_solicitud_uso();

CREATE OR REPLACE FUNCTION public.preparar_contrato_firmado_uso()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_fecha_firma TIMESTAMPTZ;
BEGIN
  IF NEW.estado = 2 AND OLD.estado IS DISTINCT FROM 2 THEN
    SELECT MAX(firmante.fecha_firma)
    INTO v_fecha_firma
    FROM (
      SELECT participante.fecha_firma
      FROM public.contrato_x_usuario AS participante
      WHERE participante.id_contrato = NEW.id
        AND participante.tipo_firmante IN (1, 2)
      UNION ALL
      SELECT garante.fecha_firma
      FROM public.garante AS garante
      WHERE garante.id_contrato = NEW.id
    ) AS firmante;

    NEW.firmado_completo_en := COALESCE(NEW.firmado_completo_en, v_fecha_firma, now());
    NEW.firmado_remotamente := NEW.docusign_envelope_id IS NOT NULL
      AND NEW.docusign_enviado_en IS NOT NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_contrato_firmado_uso_before ON public.contrato;
CREATE TRIGGER trg_contrato_firmado_uso_before
BEFORE UPDATE OF estado ON public.contrato
FOR EACH ROW
EXECUTE FUNCTION public.preparar_contrato_firmado_uso();

CREATE OR REPLACE FUNCTION public.registrar_evento_contrato_firmado_uso()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_tiene_garante BOOLEAN;
  v_clave VARCHAR(200);
BEGIN
  IF NEW.estado = 2 AND OLD.estado IS DISTINCT FROM 2 THEN
    SELECT EXISTS (
      SELECT 1 FROM public.garante AS garante WHERE garante.id_contrato = NEW.id
    ) INTO v_tiene_garante;

    v_clave := 'contrato_firmado:' || NEW.id::TEXT || ':' ||
      to_char(NEW.firmado_completo_en AT TIME ZONE 'UTC', 'YYYYMMDDHH24MISSMS');
    INSERT INTO public.plataforma_uso_evento (
      tipo, ocurrido_en, clave_evento, id_solicitud, id_contrato,
      firma_remota, tiene_garante
    )
    VALUES (
      'contrato_firmado', NEW.firmado_completo_en, v_clave, NEW.id_solicitud,
      NEW.id, NEW.firmado_remotamente, v_tiene_garante
    )
    ON CONFLICT (clave_evento) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_contrato_evento_firmado_uso ON public.contrato;
CREATE TRIGGER trg_contrato_evento_firmado_uso
AFTER UPDATE OF estado ON public.contrato
FOR EACH ROW
EXECUTE FUNCTION public.registrar_evento_contrato_firmado_uso();

-- Una búsqueda del mismo visitante se registra una sola vez cada 30 minutos.
CREATE OR REPLACE FUNCTION public.registrar_busqueda_plataforma(
  p_visitante_hash CHAR(64),
  p_clave_evento VARCHAR(200)
)
RETURNS BOOLEAN
LANGUAGE plpgsql
AS $$
BEGIN
  IF p_visitante_hash !~ '^[0-9a-f]{64}$' OR p_clave_evento IS NULL OR length(p_clave_evento) > 200 THEN
    RAISE EXCEPTION 'Evento de búsqueda inválido.' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(p_visitante_hash::TEXT));

  IF EXISTS (
    SELECT 1 FROM public.plataforma_uso_evento
    WHERE tipo = 'busqueda_exitosa'
      AND visitante_hash = p_visitante_hash
      AND ocurrido_en >= now() - INTERVAL '30 minutes'
  ) THEN
    RETURN FALSE;
  END IF;

  INSERT INTO public.plataforma_uso_evento (
    tipo, ocurrido_en, clave_evento, visitante_hash
  )
  VALUES ('busqueda_exitosa', now(), p_clave_evento, p_visitante_hash)
  ON CONFLICT (clave_evento) DO NOTHING;

  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.registrar_busqueda_plataforma(CHAR(64), VARCHAR)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.registrar_busqueda_plataforma(CHAR(64), VARCHAR)
  TO service_role;

-- ─── Agregado de solo lectura ───
CREATE OR REPLACE FUNCTION public.obtener_reporte_uso_plataforma(
  p_desde CHAR(7),
  p_hasta CHAR(7)
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  v_desde DATE;
  v_hasta DATE;
  v_inicio_visible DATE;
  v_mes_actual DATE;
  v_resultado JSONB;
BEGIN
  IF p_desde !~ '^[0-9]{4}-(0[1-9]|1[0-2])$'
     OR p_hasta !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' THEN
    RAISE EXCEPTION 'El período debe tener formato YYYY-MM.' USING ERRCODE = '22023';
  END IF;

  v_desde := to_date(p_desde || '-01', 'YYYY-MM-DD');
  v_hasta := to_date(p_hasta || '-01', 'YYYY-MM-DD');
  v_inicio_visible := (v_hasta - INTERVAL '5 months')::DATE;
  v_mes_actual := date_trunc('month', now() AT TIME ZONE 'America/Argentina/Cordoba')::DATE;

    IF v_hasta < v_desde
      OR (EXTRACT(YEAR FROM v_hasta)::INTEGER - EXTRACT(YEAR FROM v_desde)::INTEGER) * 12
        + EXTRACT(MONTH FROM v_hasta)::INTEGER - EXTRACT(MONTH FROM v_desde)::INTEGER > 8 THEN
    RAISE EXCEPTION 'El rango del reporte no es válido.' USING ERRCODE = '22023';
  END IF;

  WITH meses AS (
    SELECT generate_series(v_desde, v_hasta, INTERVAL '1 month')::DATE AS inicio_mes
  ), eventos AS (
    SELECT
      date_trunc('month', evento.ocurrido_en AT TIME ZONE 'America/Argentina/Cordoba')::DATE AS inicio_mes,
      COUNT(DISTINCT evento.id_usuario) FILTER (WHERE evento.tipo = 'usuario_registrado') AS altas,
      COUNT(DISTINCT evento.id_inmueble) FILTER (WHERE evento.tipo = 'propiedad_publicada') AS publicaciones,
      COUNT(DISTINCT evento.id_contrato) FILTER (WHERE evento.tipo = 'contrato_firmado') AS contratos_firmados
    FROM public.plataforma_uso_evento AS evento
    WHERE evento.ocurrido_en >= (v_desde::TIMESTAMP AT TIME ZONE 'America/Argentina/Cordoba')
      AND evento.ocurrido_en < ((v_hasta + INTERVAL '1 month')::TIMESTAMP AT TIME ZONE 'America/Argentina/Cordoba')
    GROUP BY 1
  ), meses_json AS (
    SELECT jsonb_agg(jsonb_build_object(
      'mes', to_char(meses.inicio_mes, 'YYYY-MM'),
      'altas', COALESCE(eventos.altas, 0),
      'publicaciones', COALESCE(eventos.publicaciones, 0),
      'contratos_firmados', COALESCE(eventos.contratos_firmados, 0)
    ) ORDER BY meses.inicio_mes) AS items
    FROM meses
    LEFT JOIN eventos USING (inicio_mes)
  ), funnel AS (
    SELECT
      COUNT(DISTINCT evento.visitante_hash) FILTER (WHERE evento.tipo = 'busqueda_exitosa') AS visitantes_buscaron,
      COUNT(DISTINCT evento.id_usuario) FILTER (WHERE evento.tipo = 'usuario_registrado') AS usuarios_registrados,
      COUNT(DISTINCT evento.id_usuario) FILTER (WHERE evento.tipo = 'solicitud_enviada') AS usuarios_con_solicitud,
      COUNT(DISTINCT evento.id_solicitud) FILTER (WHERE evento.tipo = 'solicitud_aceptada') AS solicitudes_aceptadas,
      COUNT(DISTINCT evento.id_contrato) FILTER (WHERE evento.tipo = 'contrato_firmado') AS contratos_firmados,
      COUNT(DISTINCT evento.id_contrato) FILTER (WHERE evento.tipo = 'contrato_firmado' AND evento.tiene_garante) AS contratos_con_garante
    FROM public.plataforma_uso_evento AS evento
    WHERE evento.ocurrido_en >= (v_inicio_visible::TIMESTAMP AT TIME ZONE 'America/Argentina/Cordoba')
      AND evento.ocurrido_en < ((v_hasta + INTERVAL '1 month')::TIMESTAMP AT TIME ZONE 'America/Argentina/Cordoba')
  ), benefits AS (
    SELECT
      AVG(EXTRACT(EPOCH FROM (evento.ocurrido_en - solicitud.aceptada_en)) / 86400.0)
        FILTER (WHERE solicitud.aceptada_en IS NOT NULL AND evento.ocurrido_en >= solicitud.aceptada_en) AS avg_days,
      COUNT(DISTINCT evento.id_contrato)
        FILTER (WHERE solicitud.aceptada_en IS NOT NULL AND evento.ocurrido_en >= solicitud.aceptada_en) AS valid_cases,
      COUNT(DISTINCT evento.id_contrato) FILTER (WHERE evento.firma_remota IS TRUE) AS remote_contracts,
      COUNT(DISTINCT evento.id_contrato) AS signed_contracts
    FROM public.plataforma_uso_evento AS evento
    LEFT JOIN public.solicitud AS solicitud ON solicitud.id = evento.id_solicitud
    WHERE evento.tipo = 'contrato_firmado'
      AND evento.ocurrido_en >= (v_inicio_visible::TIMESTAMP AT TIME ZONE 'America/Argentina/Cordoba')
      AND evento.ocurrido_en < ((v_hasta + INTERVAL '1 month')::TIMESTAMP AT TIME ZONE 'America/Argentina/Cordoba')
  ), uncovered AS (
    SELECT COALESCE(array_agg(fuente ORDER BY fuente), ARRAY[]::VARCHAR[]) AS sources
    FROM public.plataforma_uso_fuente
    WHERE instrumentada_desde > (v_inicio_visible::TIMESTAMP AT TIME ZONE 'America/Argentina/Cordoba')
  )
  SELECT jsonb_build_object(
    'totales', jsonb_build_object(
      'usuarios_registrados', (SELECT COUNT(*) FROM public.usuario),
      'propiedades_publicadas', (
        SELECT COUNT(*) FROM public.inmueble
        WHERE activo = TRUE AND estado_alquiler IN ('publicado', 'publicado/alquilado')
      ),
      'contratos_vigentes', (
        SELECT COUNT(*) FROM public.contrato
        WHERE activo = TRUE AND estado = 2
      ),
      'pagos_procesados_mes', (
        SELECT COUNT(*) FROM public.cobro
        WHERE fecha_cobro >= v_mes_actual
          AND fecha_cobro < (v_mes_actual + INTERVAL '1 month')::DATE
      )
    ),
    'meses', (SELECT items FROM meses_json),
    'beneficios', jsonb_build_object(
      'dias_promedio_aceptacion_a_firma', (SELECT avg_days FROM benefits),
      'casos_con_fechas_validas', COALESCE((SELECT valid_cases FROM benefits), 0),
      'contratos_firma_remota', COALESCE((SELECT remote_contracts FROM benefits), 0),
      'contratos_firmados', COALESCE((SELECT signed_contracts FROM benefits), 0),
      'porcentaje_firma_remota', CASE
        WHEN COALESCE((SELECT signed_contracts FROM benefits), 0) = 0 THEN 0
        ELSE round(
          100.0 * (SELECT remote_contracts FROM benefits) / (SELECT signed_contracts FROM benefits),
          2
        )
      END
    ),
    'embudo', (SELECT to_jsonb(funnel) FROM funnel),
    'datos_historicos_incompletos', cardinality((SELECT sources FROM uncovered)) > 0,
    'fuentes_no_instrumentadas', (SELECT sources FROM uncovered)
  ) INTO v_resultado;

  RETURN v_resultado;
END;
$$;

REVOKE ALL ON FUNCTION public.obtener_reporte_uso_plataforma(CHAR(7), CHAR(7))
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.obtener_reporte_uso_plataforma(CHAR(7), CHAR(7))
  TO service_role;