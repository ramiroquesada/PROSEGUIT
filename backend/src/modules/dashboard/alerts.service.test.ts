import { describe, it, expect, vi, beforeEach } from 'vitest';

const db = vi.hoisted(() => ({
  equipo: { findMany: vi.fn(), count: vi.fn() },
  licencia: { findMany: vi.fn(), count: vi.fn() },
  prestamo: { findMany: vi.fn(), count: vi.fn() },
  insumo: { findMany: vi.fn() },
}));
vi.mock('../../utils/prisma.js', () => ({ prisma: db }));

import { getAlerts } from './alerts.service.js';

const AHORA = new Date('2026-12-08T15:00:00Z');
const dia = (s: string) => new Date(`${s}T00:00:00Z`);

beforeEach(() => {
  vi.clearAllMocks();
  for (const m of [db.equipo, db.licencia, db.prestamo]) { m.findMany.mockResolvedValue([]); m.count.mockResolvedValue(0); }
  db.insumo.findMany.mockResolvedValue([]);
});

describe('getAlerts', () => {
  it('sin datos no hay alertas', async () => {
    const a = await getAlerts(AHORA);
    expect(a.total).toBe(0);
    expect(a.diasAviso).toBe(30);
  });

  it('insumos: avisa los que están en el mínimo o por debajo, el más corto primero', async () => {
    db.insumo.findMany.mockResolvedValue([
      { id: 1, nombre: 'Pilas AA', stock: 5, stockMinimo: 4, unidad: 'unidad' },
      { id: 2, nombre: 'Cable HDMI', stock: 2, stockMinimo: 2, unidad: 'unidad' },
      { id: 3, nombre: 'Mouse', stock: 0, stockMinimo: 3, unidad: 'unidad' },
    ]);
    const a = await getAlerts(AHORA);
    expect(a.insumosBajoMinimo.items.map((i) => i.nombre)).toEqual(['Mouse', 'Cable HDMI']);
    expect(a.total).toBe(2);
  });

  it('préstamos vencidos y garantías calculan los días sobre la fecha (sin hora)', async () => {
    db.prestamo.findMany.mockResolvedValue([
      { id: 9, fechaDevolucionPrevista: dia('2026-12-05'), equipo: { id: 1, serie: 100 }, solicitante: { nombre: 'Ana' } },
    ]);
    db.prestamo.count.mockResolvedValue(1);
    db.equipo.findMany.mockResolvedValueOnce([
      { id: 2, serie: 200, modelo: 'X', garantiaHasta: dia('2026-12-18'), tipoEquipo: { nombre: 'PC' } },
    ]);
    db.equipo.count.mockResolvedValueOnce(1);

    const a = await getAlerts(AHORA);
    expect(a.prestamosVencidos.items[0]).toMatchObject({ serie: 100, funcionario: 'Ana', diasVencido: 3 });
    expect(a.garantias.items[0]).toMatchObject({ serie: 200, dias: 10 });
    expect(a.total).toBe(2);

    // El filtro de préstamos usa "antes de hoy" (hoy a medianoche UTC)
    expect(db.prestamo.count.mock.calls[0][0].where.fechaDevolucionPrevista.lt).toEqual(dia('2026-12-08'));
  });
});
