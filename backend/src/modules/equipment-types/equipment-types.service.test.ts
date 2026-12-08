import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../../utils/prisma.js', () => ({
  prisma: {
    tipoEquipo: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
  },
}));

import {
  createEquipmentType,
  updateEquipmentType,
  deleteEquipmentType,
} from './equipment-types.service.js';
import { prisma } from '../../utils/prisma.js';
import { AppError } from '../../middleware/error-handler.js';

type Mock = ReturnType<typeof vi.fn>;
const tipo = (prisma as unknown as { tipoEquipo: Record<string, Mock> }).tipoEquipo;

beforeEach(() => {
  vi.clearAllMocks();
});

describe('createEquipmentType', () => {
  it('normaliza el nombre y lo crea', async () => {
    tipo.findFirst.mockResolvedValue(null);
    tipo.create.mockImplementation(async ({ data }) => ({ id: 1, ...data }));

    const result = await createEquipmentType({ nombre: '  Proyector   Laser ' });

    expect(result.nombre).toBe('Proyector Laser');
    expect(tipo.create).toHaveBeenCalledWith(expect.objectContaining({
      data: { nombre: 'Proyector Laser', icono: null },
    }));
  });

  it('rechaza un nombre repetido sin importar mayúsculas', async () => {
    tipo.findFirst.mockResolvedValue({ id: 3, nombre: 'Monitor' });

    await expect(createEquipmentType({ nombre: 'monitor' }))
      .rejects.toMatchObject({ statusCode: 409 });
    expect(tipo.create).not.toHaveBeenCalled();
  });
});

describe('updateEquipmentType', () => {
  it('devuelve 404 si no existe', async () => {
    tipo.findUnique.mockResolvedValue(null);
    await expect(updateEquipmentType(9, { nombre: 'X' })).rejects.toBeInstanceOf(AppError);
  });

  it('permite cambiar solo mayúsculas sin chocar consigo mismo', async () => {
    tipo.findUnique.mockResolvedValue({ id: 2, nombre: 'router' });
    tipo.update.mockImplementation(async ({ data }) => ({ id: 2, ...data }));

    const result = await updateEquipmentType(2, { nombre: 'Router' });

    expect(tipo.findFirst).not.toHaveBeenCalled();
    expect(result.nombre).toBe('Router');
  });

  it('rechaza renombrar a un nombre que usa otro tipo', async () => {
    tipo.findUnique.mockResolvedValue({ id: 2, nombre: 'Router' });
    tipo.findFirst.mockResolvedValue({ id: 5, nombre: 'Switch' });

    await expect(updateEquipmentType(2, { nombre: 'switch' }))
      .rejects.toMatchObject({ statusCode: 409 });
  });
});

describe('deleteEquipmentType', () => {
  it('no deja borrar un tipo en uso', async () => {
    tipo.findUnique.mockResolvedValue({ id: 1, nombre: 'Monitor', _count: { equipos: 4, templates: 1 } });

    await expect(deleteEquipmentType(1)).rejects.toThrow(/4 equipos y 1 plantilla/);
    expect(tipo.delete).not.toHaveBeenCalled();
  });

  it('borra un tipo sin uso', async () => {
    tipo.findUnique.mockResolvedValue({ id: 1, nombre: 'Nuevo', _count: { equipos: 0, templates: 0 } });

    await deleteEquipmentType(1);

    expect(tipo.delete).toHaveBeenCalledWith({ where: { id: 1 } });
  });
});
