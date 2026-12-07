// Fecha calendario de negocio para vencimientos y períodos de alquiler.

const TIME_ZONE_NEGOCIO = 'America/Argentina/Cordoba';

/** Devuelve una fecha a medianoche UTC que representa el día actual en la zona del producto. */
export function fechaActualCalendario(now: Date): Date {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE_NEGOCIO,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(now);
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find(part => part.type === type)?.value;
  const year = Number(value('year'));
  const month = Number(value('month'));
  const day = Number(value('day'));
  if (!year || !month || !day) throw new Error('No se pudo determinar la fecha calendario del alquiler.');
  return new Date(Date.UTC(year, month - 1, day));
}