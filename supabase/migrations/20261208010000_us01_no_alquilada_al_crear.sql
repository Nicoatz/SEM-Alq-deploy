-- US-01/BUG-02: impedir cargar una propiedad ya alquilada.
-- Los estados alquilado/publicado-alquilado son estados derivados de contratos,
-- no estados iniciales válidos en el alta de una propiedad.

CREATE OR REPLACE FUNCTION public.validar_estado_inicial_inmueble()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.estado_alquiler IN ('alquilado', 'publicado/alquilado') THEN
    RAISE EXCEPTION 'Una propiedad no se puede cargar como alquilada ni publicada/alquilada. Usá publicado o pausado.'
      USING ERRCODE = '23514';
  END IF;

  IF NEW.estado_alquiler IS NULL OR NEW.estado_alquiler NOT IN ('publicado', 'pausado') THEN
    RAISE EXCEPTION 'El estado inicial de una propiedad debe ser publicado o pausado.'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validar_estado_inicial_inmueble ON public.inmueble;
CREATE TRIGGER trg_validar_estado_inicial_inmueble
BEFORE INSERT ON public.inmueble
FOR EACH ROW
EXECUTE FUNCTION public.validar_estado_inicial_inmueble();
