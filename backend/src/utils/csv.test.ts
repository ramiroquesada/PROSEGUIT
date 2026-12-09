import { describe, it, expect } from 'vitest';
import { toCsv, formatFechaUy, formatDiaUtc } from './csv.js';

describe('toCsv', () => {
  it('usa ";" y BOM, y escapa comillas, separadores y saltos de línea', () => {
    const csv = toCsv([{ a: 'Hola; "mundo"', b: 'dos\nlíneas', c: null }], [
      { header: 'A', value: (r) => r.a },
      { header: 'B', value: (r) => r.b },
      { header: 'C', value: (r) => r.c },
    ]);
    expect(csv.startsWith('﻿')).toBe(true);
    expect(csv).toBe('﻿A;B;C\r\n"Hola; ""mundo""";"dos\nlíneas";\r\n');
  });

  it('neutraliza fórmulas de Excel', () => {
    const csv = toCsv([{ x: '=HYPERLINK("http://x")' }], [{ header: 'X', value: (r) => r.x }]);
    expect(csv).toContain(`"'=HYPERLINK(""http://x"")"`);
  });

  it('formatea booleanos y fechas en hora de Uruguay', () => {
    const csv = toCsv([{ d: new Date('2026-12-08T13:05:00Z'), b: true }], [
      { header: 'D', value: (r) => r.d },
      { header: 'B', value: (r) => r.b },
    ]);
    expect(csv).toContain('08/12/2026 10:05;Sí');
  });
});

describe('fechas', () => {
  it('formatFechaUy corre 3 horas y puede cambiar de día', () => {
    expect(formatFechaUy(new Date('2026-12-08T01:00:00Z'))).toBe('07/12/2026 22:00');
    expect(formatFechaUy(new Date('2026-12-08T01:00:00Z'), false)).toBe('07/12/2026');
  });
  it('formatDiaUtc no corre las fechas de sólo día', () => {
    expect(formatDiaUtc(new Date('2026-12-08T00:00:00Z'))).toBe('08/12/2026');
  });
});
