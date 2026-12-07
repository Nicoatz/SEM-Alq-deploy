-- Resumen ligero para el inicio del panel del locador.
-- No carga relaciones, fotos ni detalles de contratos.

CREATE INDEX IF NOT EXISTS idx_inmueble_locador_activo_estado
  ON public.inmueble (id_locador, estado_alquiler)
  WHERE activo = TRUE;

CREATE OR REPLACE FUNCTION public.resumir_mis_alquileres_locador(p_id_locador INTEGER)
RETURNS TABLE (
  total BIGINT,
  alquiladas BIGINT,
  publicadas BIGINT
)
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT
    COUNT(*)::BIGINT AS total,
    COUNT(*) FILTER (
      WHERE i.estado_alquiler IN ('alquilado', 'publicado/alquilado')
    )::BIGINT AS alquiladas,
    COUNT(*) FILTER (
      WHERE i.estado_alquiler = 'publicado'
    )::BIGINT AS publicadas
  FROM public.inmueble AS i
  WHERE i.id_locador = p_id_locador
    AND i.activo = TRUE;
$$;

REVOKE ALL ON FUNCTION public.resumir_mis_alquileres_locador(INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resumir_mis_alquileres_locador(INTEGER) TO service_role;