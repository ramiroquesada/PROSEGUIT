import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../../utils/prisma.js', () => ({
  prisma: {
    $transaction: vi.fn(),
    $queryRaw: vi.fn(),
    equipo: {
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      aggregate: vi.fn(),
    },
    oficina: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
    },
    servicioExterno: {
      findUnique: vi.fn(),
    },
    envioServicio: {
      create: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
    },
    equipoImagen: {
      create: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
      count: vi.fn(),
    },
    historial: {
      create: vi.fn(),
      findFirst: vi.fn(),
    },
    modeloTemplate: {
      findUnique: vi.fn(),
      findMany: vi.fn().mockResolvedValue([]),
    },
    tipoEquipo: {
      findMany: vi.fn().mockResolvedValue([]),
    },
  },
}));

import { transferEquipment, sendToSupport, exitEquipment, createEquipment, setStockStage, sendToStock, sendToDeposit, markForDeposit, unmarkForDeposit, sendMarkedToDeposit, updateEquipment, getNextSerie, returnFromService, saveEquipmentImage, MAX_FOTOS_POR_EQUIPO, deleteEquipmentImage, updateImageDescription, sendToService, diffEquipo, setStockReservation } from './equipment.service.js';
import { prisma } from '../../utils/prisma.js';
import { AppError } from '../../middleware/error-handler.js';

const mockPrisma = prisma as unknown as {
  $transaction: ReturnType<typeof vi.fn>;
  $queryRaw: ReturnType<typeof vi.fn>;
  equipo: { findUnique: ReturnType<typeof vi.fn>; create: ReturnType<typeof vi.fn>; update: ReturnType<typeof vi.fn>; aggregate: ReturnType<typeof vi.fn> };
  oficina: { findUnique: ReturnType<typeof vi.fn>; findFirst: ReturnType<typeof vi.fn> };
  servicioExterno: { findUnique: ReturnType<typeof vi.fn> };
  envioServicio: { create: ReturnType<typeof vi.fn>; findFirst: ReturnType<typeof vi.fn>; update: ReturnType<typeof vi.fn> };
  equipoImagen: { create: ReturnType<typeof vi.fn>; findFirst: ReturnType<typeof vi.fn>; update: ReturnType<typeof vi.fn>; count: ReturnType<typeof vi.fn> };
  historial: { create: ReturnType<typeof vi.fn>; findFirst: ReturnType<typeof vi.fn> };
  modeloTemplate: { findUnique: ReturnType<typeof vi.fn> };
};

beforeEach(() => {
  vi.clearAllMocks();
  // La transacción corre el callback con el mismo mock como cliente
  mockPrisma.$transaction.mockImplementation(async (fn: (tx: unknown) => unknown) => fn(mockPrisma));
  mockPrisma.$queryRaw.mockResolvedValue([]);
  mockPrisma.historial.findFirst.mockResolvedValue(null);
  mockPrisma.oficina.findUnique.mockResolvedValue({ id: 10, nombre: 'Oficina asignada', tipo: 'OFICINA' });
  mockPrisma.oficina.findFirst.mockResolvedValue({ id: 99, nombre: 'Mantenimiento', tipo: 'MANTENIMIENTO' });
});

// ─── transferEquipment ───────────────────────────────────────────────────────

describe('transferEquipment — cambio de oficina asignada', () => {
  it('cambia sólo la oficina asignada cuando el equipo está en Mantenimiento', async () => {
    mockPrisma.equipo.findUnique.mockResolvedValue({
      id: 1, oficinaId: 99, oficinaAsignadaId: 5, estado: 'EN_REPARACION',
      oficina: { id: 99, tipo: 'MANTENIMIENTO' },
    });
    mockPrisma.oficina.findUnique.mockResolvedValue({ id: 6, nombre: 'Tesorería', tipo: 'OFICINA' });
    mockPrisma.equipo.update.mockResolvedValue({ id: 1 });

    await transferEquipment(1, { oficinaDestinoId: 6, motivo: 'Reasignación' }, 99);

    expect(mockPrisma.equipo.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        oficinaAsignadaId: 6,
        historial: { create: expect.objectContaining({ accion: 'TRANSFERENCIA', oficinaOrigenId: 5, oficinaDestinoId: 6 }) },
      }),
    }));
    expect(mockPrisma.equipo.update.mock.calls[0][0].data.oficinaId).toBeUndefined();
  });

  it('rechaza el cambio si el equipo no está en Mantenimiento', async () => {
    mockPrisma.equipo.findUnique.mockResolvedValue({
      id: 1, oficinaId: 5, oficinaAsignadaId: 5, estado: 'ACTIVO',
      oficina: { id: 5, tipo: 'OFICINA' },
    });

    await expect(transferEquipment(1, { oficinaDestinoId: 6, motivo: 'Cambio' }, 99))
      .rejects.toMatchObject({ statusCode: 400 });
  });

  it('lanza 404 si el equipo no existe', async () => {
    mockPrisma.equipo.findUnique.mockResolvedValue(null);

    await expect(transferEquipment(999, { oficinaDestinoId: 2, motivo: 'Test' }, 99))
      .rejects.toThrow(AppError);
    await expect(transferEquipment(999, { oficinaDestinoId: 2, motivo: 'Test' }, 99))
      .rejects.toMatchObject({ statusCode: 404 });
  });

  it('rechaza la misma oficina asignada', async () => {
    mockPrisma.equipo.findUnique.mockResolvedValue({
      id: 1, oficinaId: 99, oficinaAsignadaId: 5, estado: 'EN_REPARACION',
      oficina: { id: 99, tipo: 'MANTENIMIENTO' },
    });

    await expect(transferEquipment(1, { oficinaDestinoId: 5, motivo: 'Test' }, 99))
      .rejects.toMatchObject({ statusCode: 400 });
  });
});

// ─── sendToSupport ───────────────────────────────────────────────────────────

describe('sendToSupport', () => {
  it('mueve la ubicación actual a Mantenimiento sin cambiar la asignada', async () => {
    mockPrisma.equipo.findUnique.mockResolvedValue({
      id: 1, serie: 100, oficinaId: 5, oficinaAsignadaId: 5, estado: 'ACTIVO',
      oficina: { id: 5, tipo: 'OFICINA' },
    });
    mockPrisma.equipo.update.mockResolvedValue({ id: 1, tipoEquipo: {}, oficina: { seccion: { edificio: { ciudad: {} } } } });

    await sendToSupport(1, { motivo: 'No enciende' }, 99);

    expect(mockPrisma.equipo.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          oficinaId: 99,
          estado: 'EN_REPARACION',
          historial: { create: expect.objectContaining({ accion: 'ENVIO_SOPORTE', oficinaOrigenId: 5, oficinaDestinoId: 99 }) },
        }),
      }),
    );
    expect(mockPrisma.equipo.update.mock.calls[0][0].data.oficinaAsignadaId).toBeUndefined();
  });

  it('sin ticket declarado deja el registro pendiente para el sistema de tickets', async () => {
    mockPrisma.equipo.findUnique.mockResolvedValue({
      id: 1, serie: 100, oficinaId: 5, oficinaAsignadaId: 5, estado: 'ACTIVO',
      oficina: { id: 5, tipo: 'OFICINA' },
    });
    mockPrisma.equipo.update.mockResolvedValue({ id: 1 });

    await sendToSupport(1, { motivo: 'No enciende', sinTicket: true }, 99);
    expect(mockPrisma.equipo.update.mock.calls[0][0].data.historial.create).toMatchObject({ ticket: null, ticketPendiente: true });

    mockPrisma.equipo.update.mockClear();
    await sendToSupport(1, { motivo: 'No enciende', ticket: '4521' }, 99);
    expect(mockPrisma.equipo.update.mock.calls[0][0].data.historial.create).toMatchObject({ ticket: '4521', ticketPendiente: false });
  });

  it('lanza 404 si el equipo no existe', async () => {
    mockPrisma.equipo.findUnique.mockResolvedValue(null);

    await expect(sendToSupport(999, { motivo: 'Test' }, 99))
      .rejects.toMatchObject({ statusCode: 404 });
  });
});

describe('exitEquipment', () => {
  it('da SALIDA únicamente hacia la oficina asignada', async () => {
    mockPrisma.equipo.findUnique.mockResolvedValue({
      id: 1, oficinaId: 99, oficinaAsignadaId: 7, estado: 'EN_REPARACION',
      oficina: { id: 99, tipo: 'MANTENIMIENTO' },
      oficinaAsignada: { id: 7, tipo: 'OFICINA' },
    });
    mockPrisma.equipo.update.mockResolvedValue({ id: 1 });

    await exitEquipment(1, { motivo: 'Equipo reparado' }, 99);

    expect(mockPrisma.equipo.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        oficinaId: 7,
        estado: 'ACTIVO',
        historial: { create: expect.objectContaining({ accion: 'RETORNO_SOPORTE', oficinaDestinoId: 7 }) },
      }),
    }));
  });

  it('rechaza la SALIDA si el equipo no está en Mantenimiento', async () => {
    mockPrisma.equipo.findUnique.mockResolvedValue({
      id: 1, oficinaId: 7, oficinaAsignadaId: 7, estado: 'ACTIVO',
      oficina: { id: 7, tipo: 'OFICINA' },
      oficinaAsignada: { id: 7, tipo: 'OFICINA' },
    });

    await expect(exitEquipment(1, { motivo: 'Salida' }, 99))
      .rejects.toMatchObject({ statusCode: 400 });
  });
});

// ─── Stock ───────────────────────────────────────────────────────────────────

describe('transferEquipment — asignación desde Stock', () => {
  it('mueve el equipo físicamente a la oficina destino y lo activa', async () => {
    mockPrisma.equipo.findUnique.mockResolvedValue({
      id: 1, oficinaId: 50, oficinaAsignadaId: 50, estado: 'NUEVO',
      oficina: { id: 50, tipo: 'STOCK' },
    });
    mockPrisma.oficina.findUnique.mockResolvedValue({ id: 6, nombre: 'Tesorería', tipo: 'OFICINA' });
    mockPrisma.equipo.update.mockResolvedValue({ id: 1 });

    await transferEquipment(1, { oficinaDestinoId: 6, motivo: 'Entrega' }, 99);

    expect(mockPrisma.equipo.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        oficinaId: 6,
        oficinaAsignadaId: 6,
        estado: 'ACTIVO',
        stockEtapa: null,
        stockDesde: null,
        historial: { create: expect.objectContaining({ accion: 'ASIGNACION', oficinaOrigenId: 50, oficinaDestinoId: 6 }) },
      }),
    }));
  });

  it('rechaza asignar a Mantenimiento desde Stock', async () => {
    mockPrisma.equipo.findUnique.mockResolvedValue({
      id: 1, oficinaId: 50, oficinaAsignadaId: 50, estado: 'DISPONIBLE',
      oficina: { id: 50, tipo: 'STOCK' },
    });
    mockPrisma.oficina.findUnique.mockResolvedValue({ id: 99, tipo: 'MANTENIMIENTO' });

    await expect(transferEquipment(1, { oficinaDestinoId: 99, motivo: 'x' }, 99))
      .rejects.toMatchObject({ statusCode: 400 });
  });

  it('rechaza asignar un equipo prestado', async () => {
    mockPrisma.equipo.findUnique.mockResolvedValue({
      id: 1, oficinaId: 50, oficinaAsignadaId: 50, estado: 'PRESTADO',
      oficina: { id: 50, tipo: 'STOCK' },
    });

    await expect(transferEquipment(1, { oficinaDestinoId: 6, motivo: 'x' }, 99))
      .rejects.toMatchObject({ statusCode: 400 });
  });
});

describe('exitEquipment — hacia Stock', () => {
  it('un equipo usado queda DISPONIBLE y a revisar', async () => {
    mockPrisma.equipo.findUnique.mockResolvedValue({
      id: 1, oficinaId: 99, oficinaAsignadaId: 50, estado: 'EN_REPARACION',
      oficina: { id: 99, tipo: 'MANTENIMIENTO' },
      oficinaAsignada: { id: 50, tipo: 'STOCK' },
    });
    mockPrisma.equipo.update.mockResolvedValue({ id: 1 });

    await exitEquipment(1, { motivo: 'A stock' }, 99);

    expect(mockPrisma.equipo.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        oficinaId: 50,
        estado: 'DISPONIBLE',
        stockEtapa: 'A_REVISAR',
        stockDesde: expect.any(Date),
        historial: { create: expect.objectContaining({ accion: 'RETORNO_SOPORTE' }) },
      }),
    }));
  });

  it('un equipo NUEVO conserva su estado y queda listo', async () => {
    mockPrisma.equipo.findUnique.mockResolvedValue({
      id: 1, oficinaId: 99, oficinaAsignadaId: 50, estado: 'NUEVO',
      oficina: { id: 99, tipo: 'MANTENIMIENTO' },
      oficinaAsignada: { id: 50, tipo: 'STOCK' },
    });
    mockPrisma.equipo.update.mockResolvedValue({ id: 1 });

    await exitEquipment(1, { motivo: 'A stock' }, 99);

    expect(mockPrisma.equipo.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ estado: 'NUEVO', stockEtapa: 'LISTO' }),
    }));
  });
});

describe('exitEquipment — equipo nuevo que pasó por Mantenimiento', () => {
  it('vuelve a Stock como NUEVO y listo si estaba NUEVO al recibir la ENTRADA', async () => {
    mockPrisma.equipo.findUnique.mockResolvedValue({
      id: 1, oficinaId: 99, oficinaAsignadaId: 50, estado: 'EN_REPARACION',
      oficina: { id: 99, tipo: 'MANTENIMIENTO' },
      oficinaAsignada: { id: 50, tipo: 'STOCK' },
    });
    mockPrisma.historial.findFirst.mockResolvedValue({ metadata: { estadoAnterior: 'NUEVO' } });
    mockPrisma.equipo.update.mockResolvedValue({ id: 1 });

    await exitEquipment(1, { motivo: 'Reparado de fábrica' }, 99);

    expect(mockPrisma.equipo.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ estado: 'NUEVO', stockEtapa: 'LISTO' }),
    }));
  });

  it('su primera salida a una oficina se registra como ASIGNACION', async () => {
    mockPrisma.equipo.findUnique.mockResolvedValue({
      id: 1, oficinaId: 99, oficinaAsignadaId: 7, estado: 'EN_REPARACION',
      oficina: { id: 99, tipo: 'MANTENIMIENTO' },
      oficinaAsignada: { id: 7, tipo: 'OFICINA' },
    });
    mockPrisma.historial.findFirst.mockResolvedValue({ metadata: { estadoAnterior: 'NUEVO' } });
    mockPrisma.equipo.update.mockResolvedValue({ id: 1 });

    await exitEquipment(1, { motivo: 'Entrega' }, 99);

    expect(mockPrisma.equipo.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        estado: 'ACTIVO',
        historial: { create: expect.objectContaining({ accion: 'ASIGNACION' }) },
      }),
    }));
  });
});

describe('sendToSupport — desde Stock', () => {
  it('guarda el estado anterior en el historial de la ENTRADA', async () => {
    mockPrisma.equipo.findUnique.mockResolvedValue({
      id: 1, oficinaId: 50, estado: 'NUEVO', oficina: { id: 50, tipo: 'STOCK' },
    });
    mockPrisma.equipo.update.mockResolvedValue({ id: 1 });

    await sendToSupport(1, { motivo: 'Falla de fábrica' }, 99);

    expect(mockPrisma.equipo.update.mock.calls[0][0].data.historial.create.metadata)
      .toEqual({ estadoAnterior: 'NUEVO' });
  });

  it('limpia la etapa y la fecha de stock', async () => {
    mockPrisma.equipo.findUnique.mockResolvedValue({
      id: 1, oficinaId: 50, estado: 'DISPONIBLE', oficina: { id: 50, tipo: 'STOCK' },
    });
    mockPrisma.equipo.update.mockResolvedValue({ id: 1 });

    await sendToSupport(1, { motivo: 'Revisión' }, 99);

    expect(mockPrisma.equipo.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ oficinaId: 99, stockEtapa: null, stockDesde: null }),
    }));
  });
});

describe('setStockStage', () => {
  it('marca como listo un equipo a revisar y conserva la fecha original', async () => {
    mockPrisma.equipo.findUnique.mockResolvedValue({
      id: 1, oficinaId: 50, stockEtapa: 'A_REVISAR', stockDesde: new Date('2026-01-01'),
      oficina: { id: 50, tipo: 'STOCK' },
    });
    mockPrisma.equipo.update.mockResolvedValue({ id: 1 });

    await setStockStage(1, { etapa: 'LISTO' }, 99);

    const data = mockPrisma.equipo.update.mock.calls[0][0].data;
    expect(data.stockEtapa).toBe('LISTO');
    expect(data.stockDesde).toBeUndefined();
    expect(data.historial.create).toMatchObject({ accion: 'CAMBIO_ESTADO' });
  });

  it('al marcar listo guarda la condición elegida', async () => {
    mockPrisma.equipo.findUnique.mockResolvedValue({
      id: 1, oficinaId: 50, stockEtapa: 'A_REVISAR', stockDesde: new Date(), oficina: { id: 50, tipo: 'STOCK' },
    });
    mockPrisma.equipo.update.mockResolvedValue({ id: 1 });

    await setStockStage(1, { etapa: 'LISTO', condicion: 'BUENO' }, 99);

    expect(mockPrisma.equipo.update.mock.calls[0][0].data.condicion).toBe('BUENO');
  });

  it('rechaza si el equipo no está en Stock', async () => {
    mockPrisma.equipo.findUnique.mockResolvedValue({
      id: 1, oficinaId: 7, stockEtapa: null, oficina: { id: 7, tipo: 'OFICINA' },
    });

    await expect(setStockStage(1, { etapa: 'LISTO' }, 99)).rejects.toMatchObject({ statusCode: 400 });
  });

  it('rechaza si ya está en esa etapa', async () => {
    mockPrisma.equipo.findUnique.mockResolvedValue({
      id: 1, oficinaId: 50, stockEtapa: 'LISTO', oficina: { id: 50, tipo: 'STOCK' },
    });

    await expect(setStockStage(1, { etapa: 'LISTO' }, 99)).rejects.toMatchObject({ statusCode: 400 });
  });
});

// ─── Marca para depósito ─────────────────────────────────────────────────────

describe('marcar para depósito', () => {
  const marcado = (over = {}) => ({
    id: 1, estado: 'EN_REPARACION', oficinaId: 99, oficinaAsignadaId: 7, oficina: { id: 99, tipo: 'MANTENIMIENTO' },
    paraDepositoDesde: new Date('2026-12-20T12:00:00Z'), paraDepositoMotivo: 'Muy viejo', ...over,
  });
  beforeEach(() => mockPrisma.equipo.update.mockResolvedValue({ id: 1 }));

  it('no mueve el equipo, hereda el ticket de la ENTRADA y no registra oficina destino', async () => {
    mockPrisma.equipo.findUnique.mockResolvedValue(marcado({ paraDepositoDesde: null }));
    mockPrisma.historial.findFirst.mockResolvedValue({ accion: 'ENVIO_SOPORTE', ticket: '22040' });
    await markForDeposit(1, { motivo: 'Muy viejo' }, 9);
    const data = mockPrisma.equipo.update.mock.calls[0][0].data;
    expect(data).toMatchObject({ paraDepositoMotivo: 'Muy viejo', paraDepositoDesde: expect.any(Date), reservadoParaId: null });
    expect(data).not.toHaveProperty('oficinaId');
    expect(data).not.toHaveProperty('estado');
    expect(data.historial.create).toMatchObject({ accion: 'CAMBIO_ESTADO', ticket: '22040', metadata: { paraDeposito: true } });
    expect(data.historial.create).not.toHaveProperty('oficinaDestinoId');
  });

  it('rechaza si ya está marcado, en Depósito, prestado o en servicio externo', async () => {
    for (const eq of [
      marcado(),
      marcado({ paraDepositoDesde: null, oficina: { tipo: 'DEPOSITO' } }),
      marcado({ paraDepositoDesde: null, estado: 'PRESTADO' }),
      marcado({ paraDepositoDesde: null, estado: 'EN_SERVICIO_EXTERNO' }),
    ]) {
      mockPrisma.equipo.findUnique.mockResolvedValue(eq);
      await expect(markForDeposit(1, { motivo: 'x' }, 9)).rejects.toMatchObject({ statusCode: 400 });
    }
  });

  it('marcado no puede salir, asignarse, ir a service, a stock ni reservarse', async () => {
    mockPrisma.equipo.findUnique.mockResolvedValue(marcado({ oficinaAsignada: { tipo: 'OFICINA' } }));
    const motivo = 'x';
    await expect(exitEquipment(1, { motivo }, 9)).rejects.toThrow('marcado para depósito');
    await expect(transferEquipment(1, { motivo, oficinaDestinoId: 10 }, 9)).rejects.toThrow('marcado para depósito');
    await expect(sendToService(1, { motivo, servicioId: 1 }, 9)).rejects.toThrow('marcado para depósito');
    await expect(sendToStock(1, { motivo }, 9)).rejects.toThrow('marcado para depósito');
    mockPrisma.equipo.findUnique.mockResolvedValue(marcado({ oficina: { tipo: 'STOCK' } }));
    await expect(setStockReservation(1, { oficinaId: 10 }, 9)).rejects.toThrow('marcado para depósito');
    await expect(setStockStage(1, { etapa: 'LISTO' }, 9)).rejects.toThrow('marcado para depósito');
    expect(mockPrisma.equipo.update).not.toHaveBeenCalled();
  });

  it('quitar la marca la borra y sólo vale si estaba marcado', async () => {
    mockPrisma.equipo.findUnique.mockResolvedValue(marcado());
    await unmarkForDeposit(1, 9);
    expect(mockPrisma.equipo.update.mock.calls[0][0].data).toMatchObject({ paraDepositoDesde: null, paraDepositoMotivo: null });
    mockPrisma.equipo.findUnique.mockResolvedValue(marcado({ paraDepositoDesde: null }));
    await expect(unmarkForDeposit(1, 9)).rejects.toMatchObject({ statusCode: 400 });
  });

  it('el traslado usa motivo y ticket de la marca, y omite los que ya no están marcados', async () => {
    mockPrisma.oficina.findFirst.mockResolvedValue({ id: 60, tipo: 'DEPOSITO' });
    mockPrisma.historial.findFirst.mockResolvedValue({ accion: 'CAMBIO_ESTADO', ticket: '22040' });
    mockPrisma.equipo.findUnique
      .mockResolvedValueOnce(marcado())
      .mockResolvedValueOnce(marcado({ id: 2, paraDepositoDesde: null, paraDepositoMotivo: null }));
    const res = await sendMarkedToDeposit([1, 2, 1], 'Viaje de fin de año', 9);
    expect(res).toEqual({ enviados: [1], omitidos: [{ id: 2, error: 'El equipo ya no está marcado para depósito' }] });
    expect(mockPrisma.equipo.update).toHaveBeenCalledTimes(1);
    const data = mockPrisma.equipo.update.mock.calls[0][0].data;
    expect(data).toMatchObject({ oficinaId: 60, oficinaAsignadaId: 60, estado: 'EN_DEPOSITO', paraDepositoDesde: null });
    expect(data.historial.create).toMatchObject({ motivo: 'Muy viejo', comentario: 'Viaje de fin de año', ticket: '22040' });
  });
});

// ─── sendToDeposit ───────────────────────────────────────────────────────────

describe('sendToDeposit — mandar a Depósito', () => {
  const DEPOSITO = { id: 60, nombre: 'Depósito', tipo: 'DEPOSITO' };
  beforeEach(() => {
    mockPrisma.oficina.findFirst.mockResolvedValue(DEPOSITO);
    mockPrisma.equipo.update.mockResolvedValue({ id: 1 });
  });

  it('desde una oficina: actual y asignada pasan a Depósito, EN_DEPOSITO, con historial', async () => {
    mockPrisma.equipo.findUnique.mockResolvedValue({
      id: 1, estado: 'ACTIVO', oficinaId: 7, oficinaAsignadaId: 7, oficina: { id: 7, tipo: 'OFICINA' },
    });

    await sendToDeposit(1, { motivo: 'Placa madre quemada', condicion: 'SOLO_REPUESTOS', ticket: '123' }, 99);

    const data = mockPrisma.equipo.update.mock.calls[0][0].data;
    expect(data).toMatchObject({
      oficinaId: 60, oficinaAsignadaId: 60, estado: 'EN_DEPOSITO', condicion: 'SOLO_REPUESTOS',
      stockEtapa: null, stockDesde: null, reservadoParaId: null,
    });
    expect(data.historial.create).toMatchObject({
      accion: 'TRANSFERENCIA', oficinaOrigenId: 7, oficinaDestinoId: 60, motivo: 'Placa madre quemada', ticket: '123',
      metadata: expect.objectContaining({ paseADeposito: true, estadoAnterior: 'ACTIVO', oficinaAsignadaAnteriorId: 7 }),
    });
  });

  it('un NUEVO en Stock deja de figurar como nuevo y sin condición no la pisa', async () => {
    mockPrisma.equipo.findUnique.mockResolvedValue({
      id: 1, estado: 'NUEVO', oficinaId: 50, oficinaAsignadaId: 50, oficina: { id: 50, tipo: 'STOCK' },
    });

    await sendToDeposit(1, { motivo: 'Llegó roto' }, 99);

    const data = mockPrisma.equipo.update.mock.calls[0][0].data;
    expect(data.estado).toBe('EN_DEPOSITO');
    expect(data).not.toHaveProperty('condicion');
  });

  it('rechaza si ya está en Depósito, prestado o en servicio externo', async () => {
    for (const [estado, tipo] of [['EN_DEPOSITO', 'DEPOSITO'], ['PRESTADO', 'OFICINA'], ['EN_SERVICIO_EXTERNO', 'OFICINA']]) {
      mockPrisma.equipo.findUnique.mockResolvedValue({
        id: 1, estado, oficinaId: 7, oficinaAsignadaId: 7, oficina: { id: 7, tipo },
      });
      await expect(sendToDeposit(1, { motivo: 'x' }, 99)).rejects.toMatchObject({ statusCode: 400 });
    }
    expect(mockPrisma.equipo.update).not.toHaveBeenCalled();
  });

  it('409 si no hay oficina de Depósito', async () => {
    mockPrisma.equipo.findUnique.mockResolvedValue({
      id: 1, estado: 'ACTIVO', oficinaId: 7, oficinaAsignadaId: 7, oficina: { id: 7, tipo: 'OFICINA' },
    });
    mockPrisma.oficina.findFirst.mockResolvedValue(null);

    await expect(sendToDeposit(1, { motivo: 'x' }, 99)).rejects.toMatchObject({ statusCode: 409 });
  });
});

// ─── sendToStock ─────────────────────────────────────────────────────────────

describe('sendToStock — pase directo a Stock', () => {
  const STOCK = { id: 50, nombre: 'Stock disponible', tipo: 'STOCK' };
  beforeEach(() => {
    mockPrisma.oficina.findFirst.mockResolvedValue(STOCK);
    mockPrisma.equipo.update.mockResolvedValue({ id: 1 });
  });

  it('desde una oficina: queda en Stock, DISPONIBLE y a revisar, con la condición elegida', async () => {
    mockPrisma.equipo.findUnique.mockResolvedValue({
      id: 1, estado: 'ACTIVO', oficinaId: 7, oficinaAsignadaId: 7, oficina: { id: 7, tipo: 'OFICINA' },
    });

    await sendToStock(1, { motivo: 'Se reemplazó', condicion: 'CON_DETALLES' }, 99);

    const data = mockPrisma.equipo.update.mock.calls[0][0].data;
    expect(data).toMatchObject({
      oficinaId: 50, oficinaAsignadaId: 50, estado: 'DISPONIBLE', stockEtapa: 'A_REVISAR', condicion: 'CON_DETALLES',
    });
    expect(data.stockDesde).toBeInstanceOf(Date);
    expect(data.historial.create).toMatchObject({
      accion: 'TRANSFERENCIA', oficinaOrigenId: 7, oficinaDestinoId: 50, motivo: 'Se reemplazó',
      metadata: expect.objectContaining({ paseAStock: true, estadoAnterior: 'ACTIVO', oficinaAsignadaAnteriorId: 7 }),
    });
  });

  it('sin condición no pisa la que ya tenía', async () => {
    mockPrisma.equipo.findUnique.mockResolvedValue({
      id: 1, estado: 'EN_DEPOSITO', oficinaId: 8, oficinaAsignadaId: 8, oficina: { id: 8, tipo: 'DEPOSITO' },
    });

    await sendToStock(1, { motivo: 'Se recuperó' }, 99);

    const data = mockPrisma.equipo.update.mock.calls[0][0].data;
    expect(data.estado).toBe('DISPONIBLE');
    expect(data).not.toHaveProperty('condicion');
  });

  it('un NUEVO en Mantenimiento sigue NUEVO y queda listo', async () => {
    mockPrisma.equipo.findUnique.mockResolvedValue({
      id: 1, estado: 'EN_REPARACION', oficinaId: 99, oficinaAsignadaId: 50, oficina: { id: 99, tipo: 'MANTENIMIENTO' },
    });
    mockPrisma.historial.findFirst.mockResolvedValue({ metadata: { estadoAnterior: 'NUEVO' } });

    await sendToStock(1, { motivo: 'Revisado' }, 99);

    expect(mockPrisma.equipo.update.mock.calls[0][0].data).toMatchObject({ estado: 'NUEVO', stockEtapa: 'LISTO' });
  });

  it('en una oficina no consulta el historial: un equipo asignado deja de ser nuevo', async () => {
    mockPrisma.equipo.findUnique.mockResolvedValue({
      id: 1, estado: 'ACTIVO', oficinaId: 7, oficinaAsignadaId: 7, oficina: { id: 7, tipo: 'OFICINA' },
    });
    mockPrisma.historial.findFirst.mockResolvedValue({ metadata: { estadoAnterior: 'NUEVO' } });

    await sendToStock(1, { motivo: 'x' }, 99);

    expect(mockPrisma.equipo.update.mock.calls[0][0].data.estado).toBe('DISPONIBLE');
  });

  it.each([
    ['ya está en Stock', { estado: 'DISPONIBLE', oficina: { tipo: 'STOCK' } }],
    ['está prestado', { estado: 'PRESTADO', oficina: { tipo: 'OFICINA' } }],
    ['está en servicio externo', { estado: 'EN_SERVICIO_EXTERNO', oficina: { tipo: 'MANTENIMIENTO' } }],
  ])('rechaza si %s', async (_caso, eq) => {
    mockPrisma.equipo.findUnique.mockResolvedValue({ id: 1, oficinaId: 7, oficinaAsignadaId: 7, ...eq });

    await expect(sendToStock(1, { motivo: 'x' }, 99)).rejects.toMatchObject({ statusCode: 400 });
    expect(mockPrisma.equipo.update).not.toHaveBeenCalled();
  });

  it('404 si no existe', async () => {
    mockPrisma.equipo.findUnique.mockResolvedValue(null);
    await expect(sendToStock(1, { motivo: 'x' }, 99)).rejects.toMatchObject({ statusCode: 404 });
  });
});

// ─── createEquipment ─────────────────────────────────────────────────────────

describe('createEquipment', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it('crea el equipo en Stock, NUEVO y listo para entregar', async () => {
    mockPrisma.oficina.findFirst.mockResolvedValue({ id: 50, nombre: 'Stock disponible', tipo: 'STOCK' });
    mockPrisma.equipo.findUnique.mockResolvedValue(null); // no existe aún
    mockPrisma.equipo.create.mockResolvedValue({ id: 1, serie: 42, estado: 'NUEVO', tipoEquipo: {}, oficina: {} });

    await createEquipment({ serie: 42, tipoEquipoId: 1 }, 99);

    expect(mockPrisma.oficina.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { tipo: 'STOCK' } }));
    expect(mockPrisma.equipo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          oficinaId: 50,
          oficinaAsignadaId: 50,
          estado: 'NUEVO',
          stockEtapa: 'LISTO',
          stockDesde: expect.any(Date),
          condicion: 'BUENO',
          historial: { create: expect.objectContaining({ accion: 'CREACION', oficinaDestinoId: 50 }) },
        }),
      }),
    );
  });

  it('lanza 409 si no hay oficina de Stock configurada', async () => {
    mockPrisma.oficina.findFirst.mockResolvedValue(null);
    mockPrisma.equipo.findUnique.mockResolvedValue(null);

    await expect(createEquipment({ serie: 43, tipoEquipoId: 1 }, 99))
      .rejects.toMatchObject({ statusCode: 409 });
  });

  it('lanza 409 si la serie ya existe', async () => {
    mockPrisma.equipo.findUnique.mockResolvedValue({ id: 5, serie: 42 });

    await expect(createEquipment({ serie: 42, tipoEquipoId: 1 }, 99))
      .rejects.toMatchObject({ statusCode: 409 });
  });

  it('should create equipment with valid templateId', async () => {
    const tipoId = 1;
    const templateId = 1;

    mockPrisma.equipo.findUnique.mockResolvedValueOnce(null); // no existing serie
    mockPrisma.modeloTemplate.findUnique.mockResolvedValueOnce({
      id: templateId,
      nombre: 'HP EliteDesk 800',
      tipoEquipoId: tipoId,
      marca: 'HP',
      especificaciones: {},
      createdAt: new Date(),
    } as any);

    mockPrisma.equipo.create.mockResolvedValueOnce({
      id: 1,
      serie: 9999,
      templateId: templateId,
      tipoEquipoId: tipoId,
      modelo: 'Test Model',
      tipoEquipo: { id: tipoId, nombre: 'PC' },
      oficina: { id: 1, nombre: 'Informatica - Soporte' },
    } as any);

    const result = await createEquipment({
      serie: 9999,
      templateId: templateId,
      tipoEquipoId: tipoId,
    }, 1);

    expect(result.templateId).toBe(templateId);
    expect(mockPrisma.modeloTemplate.findUnique).toHaveBeenCalledWith({
      where: { id: templateId },
    });
  });

  it('should reject templateId that does not match tipoEquipoId', async () => {
    const tipoId = 1;
    const templateId = 2;
    const wrongTipoId = 3;

    mockPrisma.equipo.findUnique.mockResolvedValueOnce(null);
    mockPrisma.modeloTemplate.findUnique.mockResolvedValueOnce({
      id: templateId,
      nombre: 'Dell OptiPlex',
      tipoEquipoId: wrongTipoId,
      marca: 'Dell',
      especificaciones: {},
      createdAt: new Date(),
    } as any);

    await expect(
      createEquipment({
        serie: 9999,
        templateId: templateId,
        tipoEquipoId: tipoId,
      }, 1)
    ).rejects.toThrow('La plantilla no corresponde al tipo de equipo seleccionado');
  });

  it('should throw 404 if templateId does not exist', async () => {
    mockPrisma.equipo.findUnique.mockResolvedValueOnce(null);
    mockPrisma.modeloTemplate.findUnique.mockResolvedValueOnce(null);

    await expect(
      createEquipment({
        serie: 9999,
        templateId: 999,
        tipoEquipoId: 1,
      }, 1)
    ).rejects.toThrow('Plantilla no encontrada');
  });
});

// ─── returnFromService ───────────────────────────────────────────────────────

describe('returnFromService', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it('lanza 400 si el equipo no está EN_SERVICIO_EXTERNO', async () => {
    mockPrisma.equipo.findUnique.mockResolvedValue({ id: 1, serie: 100, estado: 'ACTIVO' });

    await expect(returnFromService(1, { motivo: 'Test' }, 99))
      .rejects.toMatchObject({ statusCode: 400 });
  });

  it('deriva estado de la oficina actual (oficina estándar → ACTIVO)', async () => {
    mockPrisma.equipo.findUnique.mockResolvedValue({ id: 1, serie: 100, estado: 'EN_SERVICIO_EXTERNO', oficinaId: 3 });
    mockPrisma.envioServicio.findFirst.mockResolvedValue(null);
    mockPrisma.oficina.findUnique.mockResolvedValue({ id: 3, nombre: 'Oficina General', tipo: 'OFICINA' });
    mockPrisma.equipo.update.mockResolvedValue({ id: 1, estado: 'ACTIVO' });

    await returnFromService(1, { motivo: 'Reparado' }, 99);

    expect(mockPrisma.oficina.findUnique).toHaveBeenCalledWith({ where: { id: 3 } });
    expect(mockPrisma.equipo.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          estado: 'ACTIVO',
          historial: { create: expect.objectContaining({ accion: 'RETORNO_SERVICIO_EXTERNO' }) },
        }),
      }),
    );
  });

  it('deriva EN_DEPOSITO si el equipo está en oficina tipo depósito', async () => {
    mockPrisma.equipo.findUnique.mockResolvedValue({ id: 2, serie: 200, estado: 'EN_SERVICIO_EXTERNO', oficinaId: 7 });
    mockPrisma.envioServicio.findFirst.mockResolvedValue(null);
    mockPrisma.oficina.findUnique.mockResolvedValue({ id: 7, nombre: 'Depósito', tipo: 'DEPOSITO' });
    mockPrisma.equipo.update.mockResolvedValue({ id: 2, estado: 'EN_DEPOSITO' });

    await returnFromService(2, { motivo: 'Vuelve de service' }, 99);

    expect(mockPrisma.equipo.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          estado: 'EN_DEPOSITO',
        }),
      }),
    );
  });
});

// ─── getNextSerie ─────────────────────────────────────────────────────────────

describe('getNextSerie', () => {
  it('devuelve max + 1', async () => {
    mockPrisma.equipo.aggregate.mockResolvedValue({ _max: { serie: 150 } });
    const next = await getNextSerie();
    expect(next).toBe(151);
  });

  it('devuelve 1 si no hay equipos', async () => {
    mockPrisma.equipo.aggregate.mockResolvedValue({ _max: { serie: null } });
    const next = await getNextSerie();
    expect(next).toBe(1);
  });
});

// ─── createEquipment — campos de ciclo de vida ──────────────────────────────

describe('createEquipment — campos de ciclo de vida', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it('persiste fechaFinVida y precioCompra cuando se proveen', async () => {
    mockPrisma.equipo.findUnique.mockResolvedValue(null);
    mockPrisma.equipo.create.mockResolvedValue({
      id: 1,
      tipoEquipo: { id: 1, nombre: 'PC' },
      oficina: { id: 1, nombre: 'Soporte', seccion: { edificio: { ciudad: {} } } },
    });

    await createEquipment(
      {
        serie: 999,
        tipoEquipoId: 1,
        fechaFinVida: new Date('2030-01-01'),
        precioCompra: 25000,
      },
      1,
    );

    expect(mockPrisma.equipo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          fechaFinVida: new Date('2030-01-01'),
          precioCompra: 25000,
        }),
      }),
    );
  });

  it('acepta fechaFinVida y precioCompra como undefined cuando no se proveen', async () => {
    mockPrisma.equipo.findUnique.mockResolvedValue(null);
    mockPrisma.equipo.create.mockResolvedValue({
      id: 2,
      tipoEquipo: { id: 1, nombre: 'PC' },
      oficina: { id: 1, nombre: 'Soporte', seccion: { edificio: { ciudad: {} } } },
    });

    await createEquipment({ serie: 1000, tipoEquipoId: 1 }, 1);

    expect(mockPrisma.equipo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          fechaFinVida: undefined,
          precioCompra: undefined,
        }),
      }),
    );
  });
});

// ─── saveEquipmentImage ──────────────────────────────────────────────────────

describe('saveEquipmentImage', () => {
  beforeEach(() => { vi.clearAllMocks(); mockPrisma.equipoImagen.count.mockResolvedValue(0); });

  it('rechaza la foto si el equipo ya llegó al límite', async () => {
    mockPrisma.equipo.findUnique.mockResolvedValue({ id: 1, oficinaId: 5 });
    mockPrisma.equipoImagen.count.mockResolvedValue(MAX_FOTOS_POR_EQUIPO);

    await expect(saveEquipmentImage(1, '/tmp/no-existe.jpg', 99)).rejects.toMatchObject({ statusCode: 400 });
    expect(mockPrisma.equipoImagen.create).not.toHaveBeenCalled();
  });

  it('crea la imagen y registra FOTO_AGREGADA en historial', async () => {
    mockPrisma.equipo.findUnique.mockResolvedValue({ id: 1, oficinaId: 5 });
    mockPrisma.equipoImagen.create.mockResolvedValue({ id: 10, url: '/uploads/equipment/test.jpg', descripcion: null });
    mockPrisma.historial.create.mockResolvedValue({});

    const result = await saveEquipmentImage(1, '/tmp/uploads/equipment/test.jpg', 99);

    expect(mockPrisma.equipoImagen.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ equipoId: 1, descripcion: undefined }) })
    );
    expect(mockPrisma.historial.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ accion: 'FOTO_AGREGADA', usuarioId: 99, equipoId: 1 }),
      })
    );
    expect(result.id).toBe(10);
  });

  it('pasa la descripcion al crear la imagen', async () => {
    mockPrisma.equipo.findUnique.mockResolvedValue({ id: 1, oficinaId: 5 });
    mockPrisma.equipoImagen.create.mockResolvedValue({ id: 11, url: '/uploads/equipment/x.jpg', descripcion: 'Vista frontal' });
    mockPrisma.historial.create.mockResolvedValue({});

    await saveEquipmentImage(1, '/tmp/uploads/equipment/x.jpg', 99, 'Vista frontal');

    expect(mockPrisma.equipoImagen.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ descripcion: 'Vista frontal' }) })
    );
  });
});

// ─── deleteEquipmentImage ────────────────────────────────────────────────────

describe('deleteEquipmentImage', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it('hace soft-delete y registra FOTO_ELIMINADA en historial', async () => {
    mockPrisma.equipo.findUnique.mockResolvedValue({ id: 1, oficinaId: 5 });
    mockPrisma.equipoImagen.findFirst.mockResolvedValue({ id: 10, equipoId: 1, url: '/uploads/equipment/test.jpg', deletedAt: null });
    mockPrisma.equipoImagen.update.mockResolvedValue({});
    mockPrisma.historial.create.mockResolvedValue({});

    await deleteEquipmentImage(1, 10, 99);

    expect(mockPrisma.equipoImagen.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 10 },
        data: expect.objectContaining({ deletedAt: expect.any(Date) }),
      })
    );
    expect(mockPrisma.historial.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ accion: 'FOTO_ELIMINADA', usuarioId: 99, equipoId: 1 }),
      })
    );
  });

  it('lanza 404 si la imagen no existe', async () => {
    mockPrisma.equipoImagen.findFirst.mockResolvedValue(null);

    await expect(deleteEquipmentImage(1, 99, 1)).rejects.toThrow('Imagen no encontrada');
  });
});

// ─── updateImageDescription ──────────────────────────────────────────────────

describe('updateImageDescription', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it('actualiza la descripcion y registra EDICION en historial', async () => {
    mockPrisma.equipoImagen.findFirst.mockResolvedValue({ id: 10, equipoId: 1, url: '/uploads/equipment/test.jpg', deletedAt: null });
    mockPrisma.equipoImagen.update.mockResolvedValue({ id: 10, descripcion: 'Nueva desc' });
    mockPrisma.historial.create.mockResolvedValue({});
    mockPrisma.equipo.findUnique.mockResolvedValue({ id: 1, oficinaId: 5 });

    await updateImageDescription(1, 10, 'Nueva desc', 99);

    expect(mockPrisma.equipoImagen.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 10 }, data: { descripcion: 'Nueva desc' } })
    );
    expect(mockPrisma.historial.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ accion: 'EDICION', usuarioId: 99, equipoId: 1 }),
      })
    );
  });

  it('lanza 404 si la imagen no existe o está eliminada', async () => {
    mockPrisma.equipoImagen.findFirst.mockResolvedValue(null);

    await expect(updateImageDescription(1, 99, 'desc', 1)).rejects.toThrow('Imagen no encontrada');
  });
});

// ─── updateEquipment — templateId validation ─────────────────────────────────

describe('updateEquipment — templateId validation', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it('should update equipment with valid templateId', async () => {
    const equipoId = 1;
    const tipoId = 1;
    const templateId = 1;

    mockPrisma.equipo.findUnique.mockResolvedValueOnce({
      id: equipoId,
      tipoEquipoId: tipoId,
      templateId: null,
      serie: 100,
      modelo: 'Old Model',
      ip: null,
      mac: null,
      matricula: null,
      asignadoA: null,
      proveedor: null,
      fechaAdquisicion: null,
      nroInventario: null,
      garantiaHasta: null,
      fechaFinVida: null,
      precioCompra: null,
      observacion: null,
      especificaciones: null,
      oficina: { id: 1, nombre: 'Soporte', seccion: { edificio: { ciudad: {} } } },
    } as any);

    mockPrisma.modeloTemplate.findUnique.mockResolvedValueOnce({
      id: templateId,
      nombre: 'HP EliteDesk 800',
      tipoEquipoId: tipoId,
      marca: 'HP',
      especificaciones: {},
      createdAt: new Date(),
    } as any);

    mockPrisma.equipo.update.mockResolvedValueOnce({
      id: equipoId,
      tipoEquipoId: tipoId,
      templateId: templateId,
      tipoEquipo: { id: tipoId, nombre: 'PC' },
      oficina: { id: 1, nombre: 'Soporte' },
    } as any);

    const result = await updateEquipment(
      equipoId,
      { templateId: templateId, motivo: 'Update template' },
      1
    );

    expect(result.templateId).toBe(templateId);
    expect(mockPrisma.modeloTemplate.findUnique).toHaveBeenCalledWith({
      where: { id: templateId },
    });
  });

  it('should update equipment with templateId when tipoEquipoId is also updated', async () => {
    const equipoId = 1;
    const oldTipoId = 1;
    const newTipoId = 2;
    const templateId = 5;

    mockPrisma.equipo.findUnique.mockResolvedValueOnce({
      id: equipoId,
      tipoEquipoId: oldTipoId,
      templateId: null,
      serie: 100,
      modelo: 'Old Model',
      ip: null,
      mac: null,
      matricula: null,
      asignadoA: null,
      proveedor: null,
      fechaAdquisicion: null,
      nroInventario: null,
      garantiaHasta: null,
      fechaFinVida: null,
      precioCompra: null,
      observacion: null,
      especificaciones: null,
      oficina: { id: 1, nombre: 'Soporte' },
    } as any);

    mockPrisma.modeloTemplate.findUnique.mockResolvedValueOnce({
      id: templateId,
      nombre: 'Dell OptiPlex',
      tipoEquipoId: newTipoId,
      marca: 'Dell',
      especificaciones: {},
      createdAt: new Date(),
    } as any);

    mockPrisma.equipo.update.mockResolvedValueOnce({
      id: equipoId,
      tipoEquipoId: newTipoId,
      templateId: templateId,
      tipoEquipo: { id: newTipoId, nombre: 'Laptop' },
      oficina: { id: 1, nombre: 'Soporte' },
    } as any);

    const result = await updateEquipment(
      equipoId,
      { tipoEquipoId: newTipoId, templateId: templateId, motivo: 'Update both' },
      1
    );

    expect(result.templateId).toBe(templateId);
    expect(result.tipoEquipoId).toBe(newTipoId);
  });

  it('should reject templateId that does not match current tipoEquipoId', async () => {
    const equipoId = 1;
    const tipoId = 1;
    const templateId = 2;
    const wrongTipoId = 3;

    mockPrisma.equipo.findUnique.mockResolvedValueOnce({
      id: equipoId,
      tipoEquipoId: tipoId,
      templateId: null,
      serie: 100,
      modelo: 'Model',
      oficina: { id: 1, nombre: 'Soporte' },
    } as any);

    mockPrisma.modeloTemplate.findUnique.mockResolvedValueOnce({
      id: templateId,
      nombre: 'Dell OptiPlex',
      tipoEquipoId: wrongTipoId,
      marca: 'Dell',
      especificaciones: {},
      createdAt: new Date(),
    } as any);

    await expect(
      updateEquipment(
        equipoId,
        { templateId: templateId, motivo: 'Update template' },
        1
      )
    ).rejects.toThrow('La plantilla no corresponde al tipo de equipo seleccionado');
  });

  it('should reject templateId that does not match new tipoEquipoId', async () => {
    const equipoId = 1;
    const oldTipoId = 1;
    const newTipoId = 2;
    const templateId = 5;
    const wrongTipoId = 3;

    mockPrisma.equipo.findUnique.mockResolvedValueOnce({
      id: equipoId,
      tipoEquipoId: oldTipoId,
      templateId: null,
      serie: 100,
      modelo: 'Old Model',
      oficina: { id: 1, nombre: 'Soporte' },
    } as any);

    mockPrisma.modeloTemplate.findUnique.mockResolvedValueOnce({
      id: templateId,
      nombre: 'Some Template',
      tipoEquipoId: wrongTipoId,
      marca: 'Brand',
      especificaciones: {},
      createdAt: new Date(),
    } as any);

    await expect(
      updateEquipment(
        equipoId,
        { tipoEquipoId: newTipoId, templateId: templateId, motivo: 'Update both' },
        1
      )
    ).rejects.toThrow('La plantilla no corresponde al tipo de equipo seleccionado');
  });

  it('should allow clearing templateId by setting it to null', async () => {
    const equipoId = 1;

    mockPrisma.equipo.findUnique.mockResolvedValueOnce({
      id: equipoId,
      tipoEquipoId: 1,
      templateId: 2,
      serie: 100,
      modelo: 'Model',
      ip: null,
      mac: null,
      matricula: null,
      asignadoA: null,
      proveedor: null,
      fechaAdquisicion: null,
      nroInventario: null,
      garantiaHasta: null,
      fechaFinVida: null,
      precioCompra: null,
      observacion: null,
      especificaciones: null,
      oficina: { id: 1, nombre: 'Soporte' },
    } as any);

    mockPrisma.equipo.update.mockResolvedValueOnce({
      id: equipoId,
      templateId: null,
      tipoEquipo: { id: 1, nombre: 'PC' },
      oficina: { id: 1, nombre: 'Soporte' },
    } as any);

    const result = await updateEquipment(
      equipoId,
      { templateId: null, motivo: 'Clear template' },
      1
    );

    expect(result.templateId).toBeNull();
    // modeloTemplate.findUnique should not be called when templateId is null
    expect(mockPrisma.modeloTemplate.findUnique).not.toHaveBeenCalled();
  });

  it('should throw 404 if templateId does not exist', async () => {
    const equipoId = 1;

    mockPrisma.equipo.findUnique.mockResolvedValueOnce({
      id: equipoId,
      tipoEquipoId: 1,
      templateId: null,
      serie: 100,
      modelo: 'Model',
      oficina: { id: 1, nombre: 'Soporte' },
    } as any);

    mockPrisma.modeloTemplate.findUnique.mockResolvedValueOnce(null);

    await expect(
      updateEquipment(
        equipoId,
        { templateId: 999, motivo: 'Update template' },
        1
      )
    ).rejects.toThrow('Plantilla no encontrada');
  });
});

// ─── Ronda 2: integridad ─────────────────────────────────────────────────────

describe('acciones con bloqueo por equipo', () => {
  it('toman el lock (1, equipoId) dentro de una transacción', async () => {
    mockPrisma.equipo.findUnique.mockResolvedValue(null);
    await expect(sendToSupport(7, { motivo: 'x' }, 1)).rejects.toMatchObject({ statusCode: 404 });
    expect(mockPrisma.$transaction).toHaveBeenCalledOnce();
    expect(mockPrisma.$queryRaw).toHaveBeenCalledOnce();
    // Los valores interpolados del template llegan después del array de strings
    expect(mockPrisma.$queryRaw.mock.calls[0].slice(1)).toEqual([7]);
  });
});

describe('sendToService', () => {
  it('rechaza enviar dos veces un equipo que ya está en servicio externo', async () => {
    mockPrisma.equipo.findUnique.mockResolvedValue({
      id: 1, oficinaId: 99, estado: 'EN_SERVICIO_EXTERNO', oficina: { tipo: 'MANTENIMIENTO' },
    });
    await expect(sendToService(1, { servicioId: 3, motivo: 'Fuente' }, 1)).rejects.toThrow(/ya está en servicio externo/);
    expect(mockPrisma.envioServicio.create).not.toHaveBeenCalled();
  });
});

describe('transferEquipment — desde Stock al Depósito', () => {
  it('lo registra como traslado y no como asignación', async () => {
    mockPrisma.equipo.findUnique.mockResolvedValue({
      id: 1, oficinaId: 50, oficinaAsignadaId: 50, estado: 'DISPONIBLE', oficina: { id: 50, tipo: 'STOCK' },
    });
    mockPrisma.oficina.findUnique.mockResolvedValue({ id: 70, nombre: 'Depósito', tipo: 'DEPOSITO' });
    mockPrisma.equipo.update.mockResolvedValue({ id: 1 });

    await transferEquipment(1, { oficinaDestinoId: 70, motivo: 'Descarte' }, 1);

    const data = mockPrisma.equipo.update.mock.calls[0][0].data;
    expect(data.estado).toBe('EN_DEPOSITO');
    expect(data.historial.create.accion).toBe('TRANSFERENCIA');
  });
});

describe('updateEquipment — vaciar campos y registrar cambios', () => {
  const actual = {
    id: 1, serie: 100, oficinaId: 5, tipoEquipoId: 2, templateId: null,
    ip: '10.0.0.5', mac: null, observacion: 'vieja', modelo: 'HP 800',
  };

  it('guarda null cuando se vacía un campo y registra antes/después', async () => {
    mockPrisma.equipo.findUnique.mockResolvedValue(actual);
    mockPrisma.equipo.update.mockResolvedValue({ id: 1 });

    await updateEquipment(1, { ip: null, observacion: 'nueva', modelo: 'HP 800', motivo: 'Corrección' }, 1);

    const data = mockPrisma.equipo.update.mock.calls[0][0].data;
    expect(data.ip).toBeNull();
    expect(data.historial.create.metadata).toEqual({
      cambios: {
        ip: { antes: '10.0.0.5', despues: null },
        observacion: { antes: 'vieja', despues: 'nueva' },
      },
    });
  });

  it('sin cambios reales no agrega metadata', async () => {
    mockPrisma.equipo.findUnique.mockResolvedValue(actual);
    mockPrisma.equipo.update.mockResolvedValue({ id: 1 });

    await updateEquipment(1, { modelo: 'HP 800', motivo: 'Revisión' }, 1);

    expect(mockPrisma.equipo.update.mock.calls[0][0].data.historial.create.metadata).toBeUndefined();
  });
});

describe('diffEquipo', () => {
  it('compara fechas por día e ignora los campos que no vienen', () => {
    const cambios = diffEquipo(
      { garantiaHasta: new Date('2027-01-01T00:00:00Z'), ip: '1.1.1.1' },
      { garantiaHasta: new Date('2027-01-01T00:00:00Z') },
    );
    expect(cambios).toEqual({});
  });

  it('trata "" y null como vacío', () => {
    expect(diffEquipo({ mac: null }, { mac: '' })).toEqual({});
  });
});

describe('setStockReservation', () => {
  const enStock = { id: 1, oficinaId: 50, reservadoParaId: null, reservadoDesde: null, oficina: { id: 50, tipo: 'STOCK' }, reservadoPara: null };

  it('reserva para una oficina común y lo deja en el historial', async () => {
    mockPrisma.equipo.findUnique.mockResolvedValue(enStock);
    mockPrisma.oficina.findUnique.mockResolvedValue({ id: 7, nombre: 'Tesorería', tipo: 'OFICINA' });
    mockPrisma.equipo.update.mockResolvedValue({ id: 1 });

    await setStockReservation(1, { oficinaId: 7, nota: '  puesto nuevo ' }, 99);

    const data = mockPrisma.equipo.update.mock.calls[0][0].data;
    expect(data.reservadoParaId).toBe(7);
    expect(data.reservadoNota).toBe('puesto nuevo');
    expect(data.reservadoDesde).toBeInstanceOf(Date);
    expect(data.historial.create).toMatchObject({ accion: 'CAMBIO_ESTADO', motivo: 'Reservado para Tesorería' });
  });

  it('rechaza equipos que no están en Stock', async () => {
    mockPrisma.equipo.findUnique.mockResolvedValue({ ...enStock, oficina: { id: 3, tipo: 'OFICINA' } });
    await expect(setStockReservation(1, { oficinaId: 7 }, 99)).rejects.toMatchObject({ statusCode: 400 });
  });

  it('rechaza reservar para Depósito o Mantenimiento', async () => {
    mockPrisma.equipo.findUnique.mockResolvedValue(enStock);
    mockPrisma.oficina.findUnique.mockResolvedValue({ id: 8, nombre: 'Depósito', tipo: 'DEPOSITO' });
    await expect(setStockReservation(1, { oficinaId: 8 }, 99)).rejects.toMatchObject({ statusCode: 400 });
    expect(mockPrisma.equipo.update).not.toHaveBeenCalled();
  });

  it('libera la reserva', async () => {
    mockPrisma.equipo.findUnique.mockResolvedValue({ ...enStock, reservadoParaId: 7, reservadoPara: { nombre: 'Tesorería' } });
    mockPrisma.equipo.update.mockResolvedValue({ id: 1 });

    await setStockReservation(1, { oficinaId: null }, 99);

    const data = mockPrisma.equipo.update.mock.calls[0][0].data;
    expect(data).toMatchObject({ reservadoParaId: null, reservadoNota: null, reservadoDesde: null });
    expect(data.historial.create.motivo).toContain('Tesorería');
  });

  it('al asignar desde Stock se borra la reserva', async () => {
    mockPrisma.equipo.findUnique.mockResolvedValue({
      id: 1, estado: 'NUEVO', oficinaId: 50, oficinaAsignadaId: 50, reservadoParaId: 7,
      oficina: { id: 50, tipo: 'STOCK' },
    });
    mockPrisma.oficina.findUnique.mockResolvedValue({ id: 7, nombre: 'Tesorería', tipo: 'OFICINA' });
    mockPrisma.equipo.update.mockResolvedValue({ id: 1 });

    await transferEquipment(1, { oficinaDestinoId: 7, motivo: 'Entrega', ticket: 'HD-123' }, 99);

    const data = mockPrisma.equipo.update.mock.calls[0][0].data;
    expect(data.reservadoParaId).toBeNull();
    expect(data.historial.create.ticket).toBe('HD-123');
  });
});
