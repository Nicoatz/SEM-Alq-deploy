-- US-34: índices para consultas públicas paginadas de propiedades disponibles.
CREATE INDEX IF NOT EXISTS idx_inmueble_busqueda_disponibles
  ON public.inmueble (estado_alquiler, tipo, barrio, dormitorios, ambientes, m2_totales, id DESC)
  WHERE activo = TRUE;

CREATE INDEX IF NOT EXISTS idx_contrato_oferta_precio
  ON public.contrato (monto_alquiler, indice_aumento, id_inmueble)
  WHERE activo = TRUE AND estado = 1;

CREATE INDEX IF NOT EXISTS idx_inmueble_x_tag_tag_inmueble
  ON public.inmueble_x_tag (id_tag, id_inmueble);

CREATE INDEX IF NOT EXISTS idx_foto_inmueble_listado
  ON public.foto_inmueble (id_inmueble, es_principal, orden);
