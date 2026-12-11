-- US-45 a US-48 · Verificación de identidad y de propiedades: tablas, estado del usuario y bucket
--
-- El usuario carga las fotos del DNI y un administrador las aprueba o las rechaza. Con la misma
-- estructura se va a revisar la titularidad de las propiedades (US-48).
--
-- Esta migración solo agrega estructura: ninguna función ni pantalla actual cambia. Todavía no
-- bloquea publicar ni solicitar (va en una migración posterior, junto con el front).
--
-- Se llama "verificación" y no "solicitud" para no confundirla con la solicitud de alquiler (US-35).

-- ─── 1. Estado de la identidad del usuario ───
-- Los usuarios que ya existen quedan en 'sin_acreditar': también tienen que cargar el DNI para
-- publicar una propiedad nueva o enviar una solicitud nueva.
--   sin_acreditar: no cargó el DNI, o cambió nombre, apellido o DNI después de la aprobación.
--   pendiente:     lo cargó y falta que lo revise un administrador ("En revisión").
ALTER TABLE public.usuario
  ADD COLUMN IF NOT EXISTS estado_verificacion VARCHAR(20) NOT NULL DEFAULT 'sin_acreditar';

ALTER TABLE public.usuario
  DROP CONSTRAINT IF EXISTS usuario_estado_verificacion_check,
  ADD CONSTRAINT usuario_estado_verificacion_check
    CHECK (estado_verificacion IN ('sin_acreditar', 'pendiente', 'aprobada', 'rechazada'));

-- ─── 2. Verificaciones ───
-- Hay UNA por usuario y UNA por propiedad: después de un rechazo se reabre la misma fila (vuelve a
-- 'pendiente' y suma un envío), no se crea otra. Al reabrirla se conservan el motivo, el revisor y
-- la fecha del último rechazo, para que el administrador los vea.
CREATE TABLE IF NOT EXISTS public.verificacion (
  id BIGSERIAL PRIMARY KEY,
  tipo VARCHAR(20) NOT NULL CHECK (tipo IN ('identidad', 'propiedad')),
  -- Quién la envía: el dueño del DNI o el locador de la propiedad.
  id_usuario INTEGER NOT NULL REFERENCES public.usuario(id) ON DELETE CASCADE,
  id_inmueble INTEGER REFERENCES public.inmueble(id) ON DELETE CASCADE,
  estado VARCHAR(20) NOT NULL DEFAULT 'pendiente'
    CHECK (estado IN ('pendiente', 'aprobada', 'rechazada')),
  cantidad_envios INTEGER NOT NULL DEFAULT 1 CHECK (cantidad_envios > 0),
  fecha_creacion TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- Fecha del último envío: ordena la lista del administrador.
  fecha_envio TIMESTAMPTZ NOT NULL DEFAULT now(),
  motivo_rechazo VARCHAR(500),
  id_revisor INTEGER REFERENCES public.usuario(id) ON DELETE SET NULL,
  fecha_resolucion TIMESTAMPTZ,
  CONSTRAINT verificacion_inmueble_segun_tipo_check
    CHECK ((tipo = 'propiedad') = (id_inmueble IS NOT NULL)),
  CONSTRAINT verificacion_resuelta_con_fecha_check
    CHECK (estado = 'pendiente' OR fecha_resolucion IS NOT NULL),
  -- US-47 y US-48: no se puede rechazar sin motivo.
  CONSTRAINT verificacion_rechazo_con_motivo_check
    CHECK (estado <> 'rechazada' OR btrim(COALESCE(motivo_rechazo, '')) <> '')
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_verificacion_identidad_usuario
  ON public.verificacion (id_usuario) WHERE tipo = 'identidad';
CREATE UNIQUE INDEX IF NOT EXISTS uq_verificacion_inmueble
  ON public.verificacion (id_inmueble) WHERE id_inmueble IS NOT NULL;
-- Lista del administrador: filtra por estado y ordena por fecha de envío (US-46).
CREATE INDEX IF NOT EXISTS idx_verificacion_estado_envio
  ON public.verificacion (estado, fecha_envio, id);
CREATE INDEX IF NOT EXISTS idx_verificacion_usuario
  ON public.verificacion (id_usuario);

-- ─── 3. Documentos ───
-- Solo los del último envío: al reenviar, los nuevos reemplazan a los anteriores.
CREATE TABLE IF NOT EXISTS public.verificacion_documento (
  id BIGSERIAL PRIMARY KEY,
  id_verificacion BIGINT NOT NULL REFERENCES public.verificacion(id) ON DELETE CASCADE,
  tipo VARCHAR(20) NOT NULL CHECK (tipo IN ('dni_frente', 'dni_dorso', 'titularidad')),
  storage_path TEXT NOT NULL UNIQUE,
  nombre_original VARCHAR(255) NOT NULL,
  formato VARCHAR(10) NOT NULL CHECK (formato IN ('jpg', 'png', 'pdf')),
  -- Hasta 5 MB (5 * 1024 * 1024), igual que los contratos y las garantías.
  tamano_bytes INTEGER NOT NULL CHECK (tamano_bytes BETWEEN 1 AND 5242880),
  sha256 CHARACTER(64) NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  subido_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- US-45: el DNI se carga como foto; el PDF solo vale para la titularidad.
  CONSTRAINT verificacion_documento_dni_es_foto_check
    CHECK (tipo = 'titularidad' OR formato IN ('jpg', 'png'))
);

CREATE INDEX IF NOT EXISTS idx_verificacion_documento_verificacion
  ON public.verificacion_documento (id_verificacion);
-- Un solo frente y un solo dorso por verificación. De titularidad puede haber varios archivos.
CREATE UNIQUE INDEX IF NOT EXISTS uq_verificacion_documento_dni
  ON public.verificacion_documento (id_verificacion, tipo)
  WHERE tipo IN ('dni_frente', 'dni_dorso');

-- ─── 4. Permisos ───
-- RLS activo y sin políticas, igual que el resto: solo accede la API.
ALTER TABLE public.verificacion ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.verificacion_documento ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.verificacion, public.verificacion_documento FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.verificacion, public.verificacion_documento TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.verificacion_id_seq, public.verificacion_documento_id_seq TO service_role;

-- ─── 5. Bucket privado ───
-- El navegador sube directo a Storage con una URL firmada que entrega la API (Vercel no acepta
-- cuerpos de más de 4,5 MB). NOTA: no lleva políticas a propósito: son documentos de identidad, y sin
-- políticas nadie los lee ni los lista con su sesión. El administrador los ve con enlaces temporales.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'documentos-verificacion',
  'documentos-verificacion',
  false,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'application/pdf']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

NOTIFY pgrst, 'reload schema';
