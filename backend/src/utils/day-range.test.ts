import { describe, it, expect } from 'vitest';
import { parseDayBoundary, parseDayRange } from './day-range.js';

describe('parseDayBoundary', () => {
  it('"hasta" incluye el día completo en hora de Uruguay', () => {
    // 23:59:59.999 en UTC-3 = 02:59:59.999 UTC del día siguiente
    expect(parseDayBoundary('2026-12-08', 'end')?.toISOString()).toBe('2026-12-09T02:59:59.999Z');
  });

  it('"desde" arranca a las 00:00 de Uruguay', () => {
    expect(parseDayBoundary('2026-12-08', 'start')?.toISOString()).toBe('2026-12-08T03:00:00.000Z');
  });

  it('un movimiento de hoy a las 22:00 (hora UY) entra en "hasta hoy"', () => {
    const movimiento = new Date('2026-12-08T22:00:00-03:00');
    const { desde, hasta } = parseDayRange('2026-12-08', '2026-12-08');
    expect(movimiento >= desde! && movimiento <= hasta!).toBe(true);
  });

  it('acepta fecha y hora ISO completa tal cual', () => {
    expect(parseDayBoundary('2026-12-08T10:00:00Z', 'end')?.toISOString()).toBe('2026-12-08T10:00:00.000Z');
  });

  it('ignora valores vacíos, inválidos o días imposibles', () => {
    expect(parseDayBoundary(undefined, 'start')).toBeUndefined();
    expect(parseDayBoundary('', 'start')).toBeUndefined();
    expect(parseDayBoundary('ayer', 'start')).toBeUndefined();
    expect(parseDayBoundary('2026-02-31', 'end')).toBeUndefined();
    expect(parseDayBoundary(['2026-01-01'], 'start')).toBeUndefined();
  });
});
