-- US-05/US-35: garantías exigidas por el locador, PDFs adjuntos por el locatario y asociación al contrato.

ALTER TABLE public.tipo_garantia
  ADD COLUMN IF NOT EXISTS codigo VARCHAR(50),
  ADD COLUMN IF NOT EXISTS activo BOOLEAN NOT NULL DEFAULT TRUE;

UPDATE public.tipo_garantia
SET codigo = CASE
  WHEN lower(nombre) LIKE '%propiet%' THEN 'propietaria'
  WHEN lower(nombre) LIKE '%cauc%' THEN 'caucion'
  WHEN lower(nombre) LIKE '%recibo%' THEN 'recibo_sueldo'
  ELSE 'otra'
END
WHERE codigo IS NULL;

-- Normaliza la fila histórica "otra" (id=3) sin duplicar el código antes del índice único.
UPDATE public.tipo_garantia
SET nombre = 'Otra',
    activo = FALSE
WHERE codigo = 'otra'
  AND NOT EXISTS (
    SELECT 1 FROM public.tipo_garantia t2 WHERE t2.nombre = 'Otra' AND t2.id <> tipo_garantia.id
  );

INSERT INTO public.tipo_garantia (id, nombre, codigo, activo)
VALUES
  (1, 'Garantía propietaria', 'propietaria', TRUE),
  (2, 'Seguro de caución', 'caucion', TRUE),
  (3, 'Otra', 'otra', FALSE),
  (4, 'Garante con recibo de sueldo', 'recibo_sueldo', TRUE)
ON CONFLICT (id) DO UPDATE SET
  nombre = EXCLUDED.nombre,
  codigo = EXCLUDED.codigo,
  activo = EXCLUDED.activo;

CREATE UNIQUE INDEX IF NOT EXISTS uq_tipo_garantia_codigo
  ON public.tipo_garantia (codigo);

-- Garantías exigidas por la propiedad/publicación.
CREATE TABLE IF NOT EXISTS public.inmueble_x_garantia (
  id SERIAL PRIMARY KEY,
  id_inmueble INTEGER NOT NULL REFERENCES public.inmueble(id) ON DELETE CASCADE,
  id_tipo_garantia INTEGER NOT NULL REFERENCES public.tipo_garantia(id) ON DELETE RESTRICT,
  UNIQUE (id_inmueble, id_tipo_garantia)
);

CREATE INDEX IF NOT EXISTS idx_inmueble_x_garantia_inmueble
  ON public.inmueble_x_garantia (id_inmueble);
CREATE INDEX IF NOT EXISTS idx_inmueble_x_garantia_tipo
  ON public.inmueble_x_garantia (id_tipo_garantia);

ALTER TABLE public.inmueble_x_garantia ENABLE ROW LEVEL SECURITY;

-- PDFs adjuntos por el locatario a una solicitud.
CREATE TABLE IF NOT EXISTS public.solicitud_garantia_pdf (
  id BIGSERIAL PRIMARY KEY,
  id_solicitud INTEGER NOT NULL REFERENCES public.solicitud(id) ON DELETE CASCADE,
  storage_path TEXT NOT NULL UNIQUE,
  nombre_original VARCHAR(255) NOT NULL,
  tamano_bytes INTEGER NOT NULL CHECK (tamano_bytes >= 1 AND tamano_bytes <= 5242880),
  formato VARCHAR(10) NOT NULL CHECK (lower(formato) = 'pdf'),
  sha256 CHARACTER(64) NOT NULL CHECK (sha256 ~ '^[0-9a-fA-F]{64}$'),
  subido_en TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_solicitud_garantia_pdf_solicitud
  ON public.solicitud_garantia_pdf (id_solicitud);

ALTER TABLE public.solicitud_garantia_pdf ENABLE ROW LEVEL SECURITY;

-- Asociación persistente de las garantías PDF al contrato originado por la solicitud.
CREATE TABLE IF NOT EXISTS public.contrato_garantia_pdf (
  id BIGSERIAL PRIMARY KEY,
  id_contrato INTEGER NOT NULL REFERENCES public.contrato(id) ON DELETE CASCADE,
  id_solicitud_pdf BIGINT NOT NULL REFERENCES public.solicitud_garantia_pdf(id) ON DELETE RESTRICT,
  storage_path TEXT NOT NULL,
  nombre_original VARCHAR(255) NOT NULL,
  tamano_bytes INTEGER NOT NULL,
  sha256 CHARACTER(64) NOT NULL,
  subido_en TIMESTAMPTZ NOT NULL,
  UNIQUE (id_contrato, id_solicitud_pdf)
);

CREATE INDEX IF NOT EXISTS idx_contrato_garantia_pdf_contrato
  ON public.contrato_garantia_pdf (id_contrato);

ALTER TABLE public.contrato_garantia_pdf ENABLE ROW LEVEL SECURITY;

-- Bucket privado para PDFs de garantías adjuntos por locatarios.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'garantias-solicitud',
  'garantias-solicitud',
  false,
  5242880,
  ARRAY['application/pdf']
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = ARRAY['application/pdf'];

DROP POLICY IF EXISTS "subir garantías propias" ON storage.objects;
CREATE POLICY "subir garantías propias"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'garantias-solicitud'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "ver garantías propias" ON storage.objects;
CREATE POLICY "ver garantías propias"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'garantias-solicitud'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "borrar garantías propias" ON storage.objects;
CREATE POLICY "borrar garantías propias"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'garantias-solicitud'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

SELECT setval(
  pg_get_serial_sequence('public.tipo_garantia', 'id'),
  GREATEST(COALESCE((SELECT MAX(id) FROM public.tipo_garantia), 1), 1),
  true
);

NOTIFY pgrst, 'reload schema';
