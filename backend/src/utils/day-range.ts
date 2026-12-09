/**
 * Los filtros "desde / hasta" de la UI mandan días (`YYYY-MM-DD`) pensados en hora de Uruguay.
 * Si se interpretan como medianoche UTC, "hasta hoy" corta a las 21:00 de ayer y se pierde
 * lo registrado hoy. Uruguay está fijo en UTC-3 (sin horario de verano desde 2015).
 */
export const APP_UTC_OFFSET = '-03:00';

const OFFSET_MS = 3 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** 00:00 de hoy en hora de Uruguay (el último corte de medianoche) */
export function startOfTodayUy(now: Date = new Date()): Date {
  const local = now.getTime() - OFFSET_MS;
  return new Date(Math.floor(local / DAY_MS) * DAY_MS + OFFSET_MS);
}

/** Próxima medianoche (00:00 de mañana) en hora de Uruguay */
export function nextMidnightUy(now: Date = new Date()): Date {
  return new Date(startOfTodayUy(now).getTime() + DAY_MS);
}

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Convierte un filtro de fecha en un instante:
 * - `YYYY-MM-DD` → inicio (00:00:00.000) o fin (23:59:59.999) de ese día en hora de Uruguay.
 * - Cualquier otra fecha ISO válida se usa tal cual.
 * Devuelve `undefined` si el valor está vacío o no es una fecha válida.
 */
export function parseDayBoundary(value: unknown, edge: 'start' | 'end'): Date | undefined {
  if (typeof value !== 'string' || !value.trim()) return undefined;
  const raw = value.trim();
  if (DAY_RE.test(raw)) {
    // Rechaza días imposibles como 2026-02-31, que Date "corre" al mes siguiente
    const check = new Date(`${raw}T00:00:00Z`);
    if (Number.isNaN(check.getTime()) || check.toISOString().slice(0, 10) !== raw) return undefined;
    return new Date(`${raw}T${edge === 'start' ? '00:00:00.000' : '23:59:59.999'}${APP_UTC_OFFSET}`);
  }
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

/** Atajo para los dos extremos de un rango de días */
export function parseDayRange(desde: unknown, hasta: unknown): { desde?: Date; hasta?: Date } {
  return { desde: parseDayBoundary(desde, 'start'), hasta: parseDayBoundary(hasta, 'end') };
}
