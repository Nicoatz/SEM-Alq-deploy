import type { IclHistorico, IndicesHistoricos, IpcHistorico } from './ajuste-indices.calculo';

const ARGly_API = 'https://api.argly.com.ar/v1';
const ARGly_TIMEOUT_MS = 10_000;

interface RespuestaHistorica<T> {
  data: T[];
}

function esObjeto(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function numeroFinito(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value !== 'string' || !/^-?\d+(?:\.\d+)?$/.test(value.trim())) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

async function consultarHistorico<T>(
  path: 'icl' | 'ipc',
  normalizarFila: (value: unknown) => T | null
): Promise<T[]> {
  const response = await fetch(`${ARGly_API}/${path}?historico=true`, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(ARGly_TIMEOUT_MS)
  });

  if (!response.ok) {
    throw new Error(`Argly respondió HTTP ${response.status} al consultar ${path.toUpperCase()}.`);
  }

  const body: unknown = await response.json();
  if (!esObjeto(body) || !Array.isArray(body.data)) {
    throw new Error(`Argly devolvió un histórico ${path.toUpperCase()} inválido.`);
  }

  const datos = (body as RespuestaHistorica<unknown>).data;
  const historico = datos
    .map(normalizarFila)
    .filter((dato): dato is T => dato !== null);
  if (historico.length !== datos.length || historico.length === 0) {
    throw new Error(`Argly devolvió datos incompletos para ${path.toUpperCase()}.`);
  }

  return historico;
}

function normalizarIclHistorico(value: unknown): IclHistorico | null {
  if (!esObjeto(value) || typeof value.fecha !== 'string') return null;
  const valor = numeroFinito(value.valor);
  return valor !== null && valor > 0 ? { fecha: value.fecha, valor } : null;
}

function normalizarIpcHistorico(value: unknown): IpcHistorico | null {
  if (!esObjeto(value)) return null;
  const mes = numeroFinito(value.mes);
  const anio = numeroFinito(value.anio);
  const valor = numeroFinito(value.valor);
  if (
    mes === null || !Number.isInteger(mes) || mes < 1 || mes > 12
    || anio === null || !Number.isInteger(anio) || anio < 1900
    || valor === null || valor <= -100
  ) return null;

  return { mes, anio, valor };
}

/** Descarga una vez por ejecución diaria las series históricas públicas de Argly. */
export async function obtenerIndicesHistoricosArgly(): Promise<IndicesHistoricos> {
  const [icl, ipc] = await Promise.all([
    consultarHistorico('icl', normalizarIclHistorico),
    consultarHistorico('ipc', normalizarIpcHistorico)
  ]);

  return { icl, ipc };
}