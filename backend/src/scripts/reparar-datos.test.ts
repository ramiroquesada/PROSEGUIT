import { describe, it, expect, vi } from 'vitest';

vi.mock('../utils/prisma.js', () => ({ prisma: {} }));

import { repararMojibake, planificarPrestamos } from './reparar-datos.js';
import type { PrismaClient } from '@prisma/client';

describe('repararMojibake', () => {
  it('corrige acentos y eñes con doble codificación', () => {
    expect(repararMojibake('GenÃ©rica')).toBe('Genérica');
    expect(repararMojibake('DiseÃ±o')).toBe('Diseño');
    expect(repararMojibake('InformÃ¡tica NÂº 2')).toBe('Informática Nº 2');
    expect(repararMojibake('PrÃ')).toBe(null); // byte suelto: no se puede decodificar
  });

  it('no toca texto correcto', () => {
    expect(repararMojibake('Genérica')).toBe(null);
    expect(repararMojibake('Oficina 3')).toBe(null);
  });

  it('no toca texto con caracteres fuera de Latin-1', () => {
    expect(repararMojibake('GenÃ©rica ’')).toBe(null);
  });
});

describe('planificarPrestamos', () => {
  const d = (s: string) => new Date(`${s}T12:00:00Z`);
  const db = (rows: unknown[]) => ({ prestamo: { findMany: vi.fn().mockResolvedValue(rows) } }) as unknown as PrismaClient;

  it('deja activo sólo el más nuevo por equipo y cierra los otros con la fecha del siguiente', async () => {
    const plan = await planificarPrestamos(db([
      { id: 3, equipoId: 1, fechaPrestamo: d('2024-03-01'), fechaDevolucion: null, equipo: { serie: 100 } },
      { id: 2, equipoId: 1, fechaPrestamo: d('2024-02-01'), fechaDevolucion: null, equipo: { serie: 100 } },
      { id: 1, equipoId: 1, fechaPrestamo: d('2024-01-01'), fechaDevolucion: null, equipo: { serie: 100 } },
      { id: 9, equipoId: 2, fechaPrestamo: d('2024-01-05'), fechaDevolucion: null, equipo: { serie: 200 } },
    ]));
    expect(plan.map((c) => [c.prestamoId, c.cierre.toISOString().slice(0, 10)])).toEqual([
      [2, '2024-03-01'],
      [1, '2024-02-01'],
    ]);
  });

  it('cierra los activos que ya tienen fecha de devolución sin contarlos como vigentes', async () => {
    const plan = await planificarPrestamos(db([
      { id: 5, equipoId: 1, fechaPrestamo: d('2024-05-01'), fechaDevolucion: d('2024-05-10'), equipo: { serie: 100 } },
      { id: 4, equipoId: 1, fechaPrestamo: d('2024-04-01'), fechaDevolucion: null, equipo: { serie: 100 } },
    ]));
    expect(plan).toHaveLength(1);
    expect(plan[0]).toMatchObject({ prestamoId: 5, motivo: 'YA_DEVUELTO' });
  });
});
