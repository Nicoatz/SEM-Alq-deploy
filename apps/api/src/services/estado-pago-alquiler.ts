/**
 * Estado del pago de una propiedad alquilada (US-02: "al día, con pago pendiente, retrasada").
 *
 * Qué es: lógica pura, no toca la base. Los períodos los trae `inmueble.repository.ts`.
 * Quién lo usa: `inmueble.service.ts`, para `GET /mis-alquileres`.
 */
import type { PagoAlquilerDTO, PeriodoPagoDTO } from '../dtos';

const MS_POR_DIA = 86_400_000;

/** Mes en que empieza el período y su vencimiento, que puede caer en el mes siguiente. */
function datosDelPeriodo(periodo: PeriodoPagoDTO): Pick<PagoAlquilerDTO, 'periodo' | 'fecha_vencimiento'> {
  return { periodo: periodo.fecha_inicio.slice(0, 7), fecha_vencimiento: periodo.fecha_vencimiento };
}

/**
 * Resume los períodos ya empezados de un contrato vigente:
 *
 * - `retrasada`: hay algún período vencido sin pagar, aunque no sea el último. Los días de atraso se
 *   cuentan desde el más viejo. Los días de gracia no influyen: solo frenan los intereses, y Cobros
 *   también muestra el período como vencido.
 * - `pago_pendiente`: el período en curso está sin pagar, pero todavía no venció.
 * - `al_dia`: todo lo que empezó está pago.
 *
 * NOTA: el vencimiento se compara con la fecha y no con la columna `estado`, porque la base no pasa
 * sola los períodos de "pendiente" a "vencido" (igual que en US-08 y US-09).
 *
 * @param periodos Períodos del contrato que ya empezaron, en cualquier orden.
 * @param hoy Fecha ISO (`AAAA-MM-DD`) de hoy en Córdoba.
 * @returns `null` si no hay períodos: no se sabe el estado y no se inventa.
 */
export function calcularPagoAlquiler(periodos: readonly PeriodoPagoDTO[], hoy: string): PagoAlquilerDTO | null {
  if (periodos.length === 0) return null;

  const ordenados = [...periodos].sort((a, b) => a.fecha_inicio.localeCompare(b.fecha_inicio));
  const impagos = ordenados.filter(periodo => periodo.estado !== 'pagado');

  const vencido = impagos.find(periodo => periodo.fecha_vencimiento < hoy);
  if (vencido) {
    return {
      estado: 'retrasada',
      ...datosDelPeriodo(vencido),
      dias_atraso: Math.round((Date.parse(hoy) - Date.parse(vencido.fecha_vencimiento)) / MS_POR_DIA)
    };
  }

  if (impagos.length > 0) {
    return { estado: 'pago_pendiente', ...datosDelPeriodo(impagos[0]), dias_atraso: null };
  }

  // Al día: se informa el último período cobrado.
  return { estado: 'al_dia', ...datosDelPeriodo(ordenados[ordenados.length - 1]), dias_atraso: null };
}
