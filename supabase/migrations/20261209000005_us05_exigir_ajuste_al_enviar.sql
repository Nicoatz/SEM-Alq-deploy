-- US-05: el borrador puede iniciar sin ajuste, pero debe tener índice y frecuencia al enviarse a firma.
CREATE OR REPLACE FUNCTION public.exigir_indice_y_frecuencia_al_enviar_contrato()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF OLD.estado = 5
    AND NEW.estado = 4
    AND (
      NEW.indice_aumento IS NULL
      OR NULLIF(pg_catalog.btrim(NEW.frecuencia_ajuste), '') IS NULL
    )
  THEN
    RAISE EXCEPTION 'FALTAN_CONDICIONES'
      USING ERRCODE = 'P0001',
            DETAIL = 'Antes de enviar a firma se debe indicar el índice ICL o IPC y la frecuencia de actualización.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_exigir_ajuste_al_enviar_contrato ON public.contrato;
CREATE TRIGGER trg_exigir_ajuste_al_enviar_contrato
BEFORE UPDATE OF estado ON public.contrato
FOR EACH ROW
EXECUTE FUNCTION public.exigir_indice_y_frecuencia_al_enviar_contrato();

COMMENT ON FUNCTION public.exigir_indice_y_frecuencia_al_enviar_contrato() IS
  'Impide pasar un borrador de contrato a pendiente de firma sin índice y frecuencia de actualización.';
