/** Convierte las etiquetas de periodicidad del catálogo a meses, o null si son inválidas. */
export function mesesDeFrecuenciaAjuste(valor: unknown): number | null {
  if (typeof valor !== 'string') return null;

  const normalizado = valor.trim().toLocaleLowerCase('es');
  const mesesPorNombre: Record<string, number> = {
    mensual: 1,
    bimestral: 2,
    trimestral: 3,
    cuatrimestral: 4,
    semestral: 6,
    anual: 12
  };
  const porNombre = mesesPorNombre[normalizado];
  if (porNombre) return porNombre;

  const coincidencia = /^([1-9]|1[0-2])\s*mes(?:es)?$/.exec(normalizado);
  return coincidencia ? Number(coincidencia[1]) : null;
}
