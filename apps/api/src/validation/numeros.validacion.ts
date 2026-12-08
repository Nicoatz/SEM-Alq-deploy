/**
 * numeros.validacion.ts — límites numéricos comunes de los endpoints públicos.
 * Qué es: valida que un valor sea finito, esté dentro del rango permitido y tenga
 * el formato entero esperado cuando corresponda.
 * Quién lo usa: controladores y servicios que reciben montos, superficies o conteos.
 */

export const MAX_NUMERO_ENDPOINT = 999_999_999;

export interface OpcionesNumeroEndpoint {
  entero?: boolean;
  minimo?: number;
}

/** Valida un número recibido por query o body y aplica el tope máximo común. */
export function validarNumeroEndpoint(
  valor: unknown,
  nombre: string,
  opciones: OpcionesNumeroEndpoint = {}
): number {
  const { entero = false, minimo = 0 } = opciones;
  const numero = typeof valor === 'number'
    ? valor
    : typeof valor === 'string' && valor.trim() !== ''
      ? Number(valor)
      : NaN;

  if (
    !Number.isFinite(numero)
    || (entero && !Number.isInteger(numero))
    || numero < minimo
    || numero > MAX_NUMERO_ENDPOINT
  ) {
    const tipo = entero ? 'entero' : 'numérico';
    const error = new Error(
      `${nombre} debe ser un valor ${tipo} entre ${minimo} y ${MAX_NUMERO_ENDPOINT}.`
    ) as Error & { statusCode: number };
    error.statusCode = 400;
    throw error;
  }

  return numero;
}
