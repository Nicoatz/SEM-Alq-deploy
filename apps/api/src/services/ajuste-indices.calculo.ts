export interface IclHistorico {
  fecha: string;
  valor: number;
}

export interface IpcHistorico {
  mes: number;
  anio: number;
  valor: number;
}

export interface IndicesHistoricos {
  icl: IclHistorico[];
  ipc: IpcHistorico[];
}

export interface ResultadoAjusteIndice {
  montoNuevo: number;
  porcentajeAplicado: number;
}

export type IndiceAjuste = 'ICL' | 'IPC';

function parsearFechaIcl(fecha: string): string | null {
  const partes = fecha.split('/');
  if (partes.length !== 3) return null;

  const [dia, mes, anio] = partes.map(Number);
  const iso = `${String(anio).padStart(4, '0')}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
  const fechaParseada = new Date(`${iso}T00:00:00.000Z`);

  return Number.isNaN(fechaParseada.getTime()) || fechaParseada.toISOString().slice(0, 10) !== iso
    ? null
    : iso;
}

function mesOrdinal(fecha: string, desplazamiento = 0): number {
  const [anio, mes] = fecha.split('-').map(Number);
  return anio * 12 + mes - 1 + desplazamiento;
}

function claveMes(ordinal: number): string {
  const anio = Math.floor(ordinal / 12);
  const mes = ordinal % 12 + 1;
  return `${String(anio).padStart(4, '0')}-${String(mes).padStart(2, '0')}`;
}

function redondearMoneda(monto: number): number {
  return Math.round((monto + Number.EPSILON) * 100) / 100;
}

function resultado(montoAnterior: number, factor: number): ResultadoAjusteIndice | null {
  if (!Number.isFinite(factor) || factor <= 0 || !Number.isFinite(montoAnterior) || montoAnterior <= 0) {
    return null;
  }

  return {
    montoNuevo: redondearMoneda(montoAnterior * factor),
    porcentajeAplicado: Math.round((factor - 1) * 100 * 10000) / 10000
  };
}

/** Busca el último dato ICL publicado en o antes de la fecha de referencia. */
function valorIclAl(fecha: string, historico: IclHistorico[]): number | null {
  let fechaEncontrada = '';
  let valorEncontrado: number | null = null;

  for (const dato of historico) {
    const fechaDato = parsearFechaIcl(dato.fecha);
    if (
      fechaDato && fechaDato <= fecha && fechaDato > fechaEncontrada &&
      Number.isFinite(dato.valor) && dato.valor > 0
    ) {
      fechaEncontrada = fechaDato;
      valorEncontrado = dato.valor;
    }
  }

  return valorEncontrado;
}

export function restarDias(fecha: string, dias: number): string {
  const [anio, mes, dia] = fecha.split('-').map(Number);
  const date = new Date(Date.UTC(anio, mes - 1, dia));
  date.setUTCDate(date.getUTCDate() - dias);
  return date.toISOString().slice(0, 10);
}

/** Calcula ICL como cociente entre los niveles publicados diez días antes de ambas fechas contractuales. */
export function calcularAjusteIcl(
  montoAnterior: number,
  fechaBase: string,
  fechaEfectiva: string,
  historico: IclHistorico[]
): ResultadoAjusteIndice | null {
  const referenciaBase = restarDias(fechaBase, 10);
  const referenciaEfectiva = restarDias(fechaEfectiva, 10);
  const valorBase = valorIclAl(referenciaBase, historico);
  const valorEfectivo = valorIclAl(referenciaEfectiva, historico);
  if (valorBase === null || valorEfectivo === null) return null;

  return resultado(montoAnterior, valorEfectivo / valorBase);
}

/**
 * Capitaliza las variaciones IPC mensuales entre las referencias de diez días antes.
 * Mantiene el rezago de dos meses respecto del último dato publicado.
 */
export function calcularAjusteIpc(
  montoAnterior: number,
  fechaBase: string,
  fechaEfectiva: string,
  historico: IpcHistorico[]
): ResultadoAjusteIndice | null {
  const referenciaBase = restarDias(fechaBase, 10);
  const referenciaEfectiva = restarDias(fechaEfectiva, 10);
  const mesBase = mesOrdinal(referenciaBase, -2);
  const mesEfectivo = mesOrdinal(referenciaEfectiva, -2);
  if (mesEfectivo <= mesBase) return null;

  const variacionesPorMes = new Map(
    historico.map(dato => [
      `${String(dato.anio).padStart(4, '0')}-${String(dato.mes).padStart(2, '0')}`,
      dato.valor
    ])
  );

  let factor = 1;
  for (let mes = mesBase + 1; mes <= mesEfectivo; mes += 1) {
    const variacion = variacionesPorMes.get(claveMes(mes));
    if (variacion === undefined || !Number.isFinite(variacion) || variacion <= -100) return null;
    factor *= 1 + variacion / 100;
  }

  return resultado(montoAnterior, factor);
}