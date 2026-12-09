import { describe, it, expect, vi } from 'vitest';

vi.mock('../utils/prisma.js', () => ({ prisma: {} }));

import { planificarLimpieza } from './limpiar-fotos.js';

const AHORA = new Date('2026-12-08T12:00:00Z');
const haceDias = (d: number) => new Date(AHORA.getTime() - d * 86_400_000);
const archivo = (nombre: string, dias = 10, bytes = 1000) => ({ nombre, modificado: haceDias(dias), bytes });

describe('planificarLimpieza', () => {
  it('borra fotos eliminadas hace más de N días, con su archivo', () => {
    const plan = planificarLimpieza(
      [
        { id: 1, url: '/uploads/equipment/vieja.jpg', deletedAt: haceDias(40) },
        { id: 2, url: '/uploads/equipment/reciente.jpg', deletedAt: haceDias(5) },
        { id: 3, url: '/uploads/equipment/activa.jpg', deletedAt: null },
      ],
      [archivo('vieja.jpg'), archivo('reciente.jpg'), archivo('activa.jpg')],
      30, AHORA,
    );
    expect(plan.filas.map((f) => f.id)).toEqual([1]);
    expect(plan.archivos.map((a) => a.nombre)).toEqual(['vieja.jpg']);
    expect(plan.huerfanos).toBe(0);
  });

  it('borra huérfanos de más de un día, pero no una subida en curso', () => {
    const plan = planificarLimpieza(
      [{ id: 1, url: '/uploads/equipment/activa.jpg', deletedAt: null }],
      [archivo('activa.jpg'), archivo('huerfano.jpg', 3, 500), archivo('subiendo.jpg', 0)],
      30, AHORA,
    );
    expect(plan.archivos.map((a) => a.nombre)).toEqual(['huerfano.jpg']);
    expect(plan.huerfanos).toBe(1);
    expect(plan.bytes).toBe(500);
  });

  it('nunca borra un archivo que otra foto activa todavía usa', () => {
    const plan = planificarLimpieza(
      [
        { id: 1, url: '/uploads/equipment/compartida.jpg', deletedAt: haceDias(90) },
        { id: 2, url: '/uploads/equipment/compartida.jpg', deletedAt: null },
      ],
      [archivo('compartida.jpg')],
      30, AHORA,
    );
    expect(plan.filas.map((f) => f.id)).toEqual([1]);
    expect(plan.archivos).toEqual([]);
  });
});
