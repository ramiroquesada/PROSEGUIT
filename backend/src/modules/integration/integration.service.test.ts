import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../../utils/prisma.js', () => ({
  prisma: {
    historial: { findMany: vi.fn(), findUnique: vi.fn(), updateMany: vi.fn() },
    equipo: { findUnique: vi.fn() },
  },
}));

import { prisma } from '../../utils/prisma.js';
import { listPendingTickets, setTicket, getEquipmentBySerie, findByTicket } from './integration.service.js';

const mock = prisma as unknown as {
  historial: { findMany: ReturnType<typeof vi.fn>; findUnique: ReturnType<typeof vi.fn>; updateMany: ReturnType<typeof vi.fn> };
  equipo: { findUnique: ReturnType<typeof vi.fn> };
};

const oficina = (id: number, nombre: string, tipo = 'OFICINA') => ({
  id, nombre, tipo,
  seccion: { nombre: 'Hacienda', edificio: { nombre: 'Intendencia', ciudad: { nombre: 'Mercedes' } } },
});

beforeEach(() => vi.clearAllMocks());

describe('listPendingTickets', () => {
  it('lista las ENTRADAS sin ticket con equipo, técnico y rutas de oficina', async () => {
    mock.historial.findMany.mockResolvedValue([{
      id: 10, fecha: new Date('2026-12-18T12:00:00Z'), accion: 'ENVIO_SOPORTE', motivo: 'No enciende', comentario: null,
      usuario: { nombre: 'Ramiro', ficha: 7844 },
      oficinaOrigen: oficina(5, 'Dirección'),
      equipo: { id: 3, serie: 1500, modelo: 'HP 400', matricula: null, ip: null, tipoEquipo: { nombre: 'PC - Torre' }, oficinaAsignada: oficina(5, 'Dirección') },
    }]);

    const { data } = await listPendingTickets();

    expect(mock.historial.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { ticketPendiente: true } }));
    expect(data[0]).toMatchObject({
      historialId: 10,
      motivo: 'No enciende',
      tecnico: { nombre: 'Ramiro', ficha: 7844 },
      equipo: { id: 3, serie: 1500, tipo: 'PC - Torre' },
      oficinaOrigen: { id: 5, ruta: 'Mercedes › Intendencia › Hacienda › Dirección' },
    });
  });
});

describe('setTicket', () => {
  it('guarda el ticket y saca el registro de pendientes', async () => {
    mock.historial.findUnique.mockResolvedValue({ id: 10, ticket: null, ticketPendiente: true, metadata: { estadoAnterior: 'ACTIVO' } });
    mock.historial.updateMany.mockResolvedValue({ count: 1 });

    await expect(setTicket(10, '4521')).resolves.toEqual({ historialId: 10, ticket: '4521', ticketPendiente: false });
    expect(mock.historial.updateMany).toHaveBeenCalledWith({
      where: { id: 10, ticketPendiente: true },
      data: expect.objectContaining({
        ticket: '4521',
        ticketPendiente: false,
        metadata: expect.objectContaining({ estadoAnterior: 'ACTIVO', ticketPorIntegracion: expect.any(Object) }),
      }),
    });
  });

  it('repetir el mismo ticket no falla', async () => {
    mock.historial.findUnique.mockResolvedValue({ id: 10, ticket: '4521', ticketPendiente: false, metadata: {} });
    await expect(setTicket(10, '4521')).resolves.toMatchObject({ ticket: '4521' });
    expect(mock.historial.updateMany).not.toHaveBeenCalled();
  });

  it('409 si ya tiene otro ticket o no espera ticket', async () => {
    mock.historial.findUnique.mockResolvedValue({ id: 10, ticket: '1', ticketPendiente: false, metadata: {} });
    await expect(setTicket(10, '2')).rejects.toMatchObject({ statusCode: 409 });
    mock.historial.findUnique.mockResolvedValue({ id: 10, ticket: null, ticketPendiente: false, metadata: {} });
    await expect(setTicket(10, '2')).rejects.toMatchObject({ statusCode: 409 });
  });

  it('404 si el registro no existe', async () => {
    mock.historial.findUnique.mockResolvedValue(null);
    await expect(setTicket(99, '1')).rejects.toMatchObject({ statusCode: 404 });
  });

  it('si otro pedido lo resolvió al mismo tiempo, vuelve a leer en lugar de pisarlo', async () => {
    mock.historial.findUnique
      .mockResolvedValueOnce({ id: 10, ticket: null, ticketPendiente: true, metadata: {} })
      .mockResolvedValueOnce({ id: 10, ticket: '777', ticketPendiente: false, metadata: {} });
    mock.historial.updateMany.mockResolvedValue({ count: 0 });
    await expect(setTicket(10, '4521')).rejects.toMatchObject({ statusCode: 409 });
  });
});

describe('getEquipmentBySerie', () => {
  it('deriva el estado del tipo de oficina', async () => {
    mock.equipo.findUnique.mockResolvedValue({
      id: 3, serie: 1500, modelo: null, matricula: null, ip: null, mac: null, estado: 'ACTIVO',
      tipoEquipo: { nombre: 'PC' }, oficina: oficina(1, 'Mantenimiento', 'MANTENIMIENTO'), oficinaAsignada: oficina(5, 'Dirección'), historial: [],
    });
    await expect(getEquipmentBySerie(1500)).resolves.toMatchObject({ estado: 'EN_REPARACION', oficinaAsignada: { id: 5 } });
  });

  it('404 si no existe la serie', async () => {
    mock.equipo.findUnique.mockResolvedValue(null);
    await expect(getEquipmentBySerie(1)).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe('findByTicket', () => {
  it('busca el número exacto', async () => {
    mock.historial.findMany.mockResolvedValue([]);
    await findByTicket('123');
    expect(mock.historial.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { ticket: '123' } }));
  });
});
