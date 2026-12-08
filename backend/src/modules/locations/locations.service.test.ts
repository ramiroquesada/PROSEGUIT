import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../../utils/prisma.js', () => ({
  prisma: {
    oficina: {
      findUnique: vi.fn(),
      delete: vi.fn(),
    },
  },
}));

import { deleteOffice } from './locations.service.js';
import { prisma } from '../../utils/prisma.js';

type Mock = ReturnType<typeof vi.fn>;
const oficina = (prisma as unknown as { oficina: Record<string, Mock> }).oficina;

const sinUso = {
  equipos: 0, equiposAsignados: 0, historialOrigen: 0, historialDestino: 0, prestamos: 0, movimientosInsumo: 0,
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe('deleteOffice', () => {
  it('no deja borrar la oficina de Stock aunque esté vacía', async () => {
    oficina.findUnique.mockResolvedValue({ id: 1, tipo: 'STOCK', _count: sinUso });
    await expect(deleteOffice(1)).rejects.toThrow(/oficina del sistema/);
    expect(oficina.delete).not.toHaveBeenCalled();
  });

  it('no deja borrar una oficina que figura en el historial', async () => {
    oficina.findUnique.mockResolvedValue({ id: 2, tipo: 'OFICINA', _count: { ...sinUso, historialDestino: 3 } });
    await expect(deleteOffice(2)).rejects.toThrow(/renombrala o movela/);
  });

  it('no deja borrar una oficina con préstamos', async () => {
    oficina.findUnique.mockResolvedValue({ id: 2, tipo: 'OFICINA', _count: { ...sinUso, prestamos: 1 } });
    await expect(deleteOffice(2)).rejects.toMatchObject({ statusCode: 409 });
  });

  it('borra una oficina común sin uso', async () => {
    oficina.findUnique.mockResolvedValue({ id: 3, tipo: 'OFICINA', _count: sinUso });
    oficina.delete.mockResolvedValue({ id: 3 });
    await deleteOffice(3);
    expect(oficina.delete).toHaveBeenCalledWith({ where: { id: 3 } });
  });
});
