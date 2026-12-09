-- US-05: el borrador del contrato hereda la frecuencia guardada en la oferta.
-- La oferta puede representar cualquier intervalo de 1 a 12 meses.
CREATE OR REPLACE FUNCTION public.copiar_frecuencia_ajuste_de_oferta()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_frecuencia_ajuste TEXT;
BEGIN
  IF NEW.estado = 5 AND NEW.id_solicitud IS NOT NULL THEN
    SELECT oferta.frecuencia_ajuste
    INTO v_frecuencia_ajuste
    FROM public.contrato AS oferta
    WHERE oferta.id_inmueble = NEW.id_inmueble
      AND oferta.estado = 1
      AND oferta.activo = TRUE
    ORDER BY oferta.id DESC
    LIMIT 1;

    IF FOUND THEN
      NEW.frecuencia_ajuste := CASE
        WHEN NEW.indice_aumento IS NULL THEN NULL
        ELSE v_frecuencia_ajuste
      END;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_copiar_frecuencia_ajuste_de_oferta ON public.contrato;
CREATE TRIGGER trg_copiar_frecuencia_ajuste_de_oferta
BEFORE INSERT ON public.contrato
FOR EACH ROW
EXECUTE FUNCTION public.copiar_frecuencia_ajuste_de_oferta();

COMMENT ON FUNCTION public.copiar_frecuencia_ajuste_de_oferta() IS
  'Al crear un borrador desde una solicitud, conserva la frecuencia de actualización de 1 a 12 meses guardada en la oferta.';
