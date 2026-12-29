import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../../utils/prisma.js', () => ({
  prisma: {
    historial: { findMany: vi.fn(), findUnique: vi.fn(), findFirst: vi.fn(), updateMany: vi.fn() },
    equipo: { findUnique: vi.fn() },
    envioServicio: { findFirst: vi.fn() },
  },
}));

import { prisma } from '../../utils/prisma.js';
import { RedmineError, type RedmineClient } from './redmine.client.js';
import {
  assertTicketExists, buildIssue, buildNote, commentOnLatestMovement, configureRedmineForTests,
  createTicketForHistory, createTicketForLatestEntrada, ensureTicketForCurrentEntrada,
  listRecentTickets, marcaRegistro, retryPendingTickets, tryCreateTicketForHistory,
} from './redmine.service.js';

const mock = prisma as unknown as {
  historial: Record<'findMany' | 'findUnique' | 'findFirst' | 'updateMany', ReturnType<typeof vi.fn>>;
  equipo: { findUnique: ReturnType<typeof vi.fn> };
  envioServicio: { findFirst: ReturnType<typeof vi.fn> };
};

const oficina = (id: number, nombre: string) => ({
  id, nombre, tipo: 'OFICINA',
  seccion: { nombre: 'Hacienda', edificio: { nombre: 'Intendencia', ciudad: { nombre: 'Mercedes' } } },
});

const registro = (over: Record<string, unknown> = {}) => ({
  id: 10,
  fecha: new Date('2026-12-21T13:30:00Z'),
  accion: 'ENVIO_SOPORTE',
  motivo: 'No enciende',
  comentario: 'Hace ruido',
  ticket: null,
  ticketPendiente: true,
  metadata: { estadoAnterior: 'ACTIVO' },
  usuario: { nombre: 'Ramiro Quesada', ficha: 7844 },
  oficinaOrigen: oficina(5, 'Dirección'),
  equipo: {
    id: 3, serie: 1500, modelo: 'HP 400', matricula: 'M-1', ip: null,
    tipoEquipo: { nombre: 'PC - Torre' },
    oficinaAsignada: oficina(5, 'Dirección'),
  },
  ...over,
});

function fakeClient(over: Partial<RedmineClient> = {}) {
  return {
    findIssueBySubject: vi.fn().mockResolvedValue(null),
    listRecentIssues: vi.fn().mockResolvedValue([]),
    createIssue: vi.fn().mockResolvedValue(22021),
    getIssue: vi.fn().mockResolvedValue({ id: 22021, subject: 'x', statusId: 2 }),
    getClosedStatusIds: vi.fn().mockResolvedValue(new Set([5, 6])),
    updateIssue: vi.fn().mockResolvedValue(undefined),
    ...over,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mock.historial.updateMany.mockResolvedValue({ count: 1 });
  // Por defecto el equipo no salió todavía de Mantenimiento
  mock.historial.findFirst.mockResolvedValue(null);
});

describe('buildIssue', () => {
  it('arma asunto con la marca del registro y descripción con los datos del equipo', () => {
    const issue = buildIssue(registro() as never, 'http://10.20.10.91');

    expect(issue.subject).toBe('Entrada a Mantenimiento: PC - Torre serie 1500 (Dirección) - No enciende [PROSEGUIT E10]');
    expect(issue.description).toContain('Serie: 1500');
    expect(issue.description).toContain('Oficina: Mercedes › Intendencia › Hacienda › Dirección');
    expect(issue.description).toContain('Técnico: Ramiro Quesada (ficha 7844)');
    expect(issue.description).toContain('Fecha: 21/12/2026');
    expect(issue.description).toContain('10:30'); // hora de Uruguay
    expect(issue.description).toContain('Ficha en PROSEGUIT: http://10.20.10.91/equipos/3');
    expect(issue.description).not.toContain('IP:');
    expect(issue.description).not.toContain('Estaba en:');
  });

  it('recorta un motivo largo sin perder la marca y respeta los 255 caracteres', () => {
    const issue = buildIssue(registro({ motivo: 'x'.repeat(400) }) as never, '');
    expect(issue.subject.length).toBeLessThanOrEqual(255);
    expect(issue.subject.endsWith(marcaRegistro(10))).toBe(true);
    expect(issue.description).not.toContain('Ficha en PROSEGUIT');
  });
});

describe('createTicketForHistory', () => {
  it('503 si Redmine no está configurado', async () => {
    configureRedmineForTests(null);
    await expect(createTicketForHistory(10)).rejects.toMatchObject({ statusCode: 503 });
  });

  it('crea el issue y guarda el número en el registro', async () => {
    const client = fakeClient();
    configureRedmineForTests(client);
    mock.historial.findUnique.mockResolvedValue(registro());

    await expect(createTicketForHistory(10)).resolves.toBe('22021');

    expect(client.findIssueBySubject).toHaveBeenCalledWith('[PROSEGUIT E10]');
    expect(client.createIssue).toHaveBeenCalledTimes(1);
    expect(mock.historial.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 10, ticketPendiente: true },
      data: expect.objectContaining({
        ticket: '22021',
        ticketPendiente: false,
        metadata: expect.objectContaining({ estadoAnterior: 'ACTIVO', ticketPorRedmine: expect.any(Object) }),
      }),
    }));
  });

  it('si el issue ya existe en Redmine (respuesta perdida), lo reutiliza en vez de duplicarlo', async () => {
    const client = fakeClient({ findIssueBySubject: vi.fn().mockResolvedValue(22000) });
    configureRedmineForTests(client);
    mock.historial.findUnique.mockResolvedValue(registro());

    await expect(createTicketForHistory(10)).resolves.toBe('22000');
    expect(client.createIssue).not.toHaveBeenCalled();
  });

  it('dos pedidos simultáneos para el mismo registro crean un solo issue', async () => {
    const client = fakeClient();
    configureRedmineForTests(client);
    mock.historial.findUnique.mockResolvedValue(registro());

    const [a, b] = await Promise.all([createTicketForHistory(10), createTicketForHistory(10)]);
    expect(a).toBe('22021');
    expect(b).toBe('22021');
    expect(client.createIssue).toHaveBeenCalledTimes(1);
  });

  it('si el registro ya tiene ticket lo devuelve sin llamar a Redmine', async () => {
    const client = fakeClient();
    configureRedmineForTests(client);
    mock.historial.findUnique.mockResolvedValue(registro({ ticket: '555', ticketPendiente: false }));

    await expect(createTicketForHistory(10)).resolves.toBe('555');
    expect(client.findIssueBySubject).not.toHaveBeenCalled();
  });

  it('404 si no existe y 409 si no espera ticket', async () => {
    configureRedmineForTests(fakeClient());
    mock.historial.findUnique.mockResolvedValueOnce(null);
    await expect(createTicketForHistory(99)).rejects.toMatchObject({ statusCode: 404 });
    mock.historial.findUnique.mockResolvedValueOnce(registro({ ticketPendiente: false }));
    await expect(createTicketForHistory(10)).rejects.toMatchObject({ statusCode: 409 });
  });

  it('si el equipo ya salió de Mantenimiento, el ticket lo avisa', async () => {
    const client = fakeClient();
    configureRedmineForTests(client);
    mock.historial.findUnique.mockResolvedValue({ ...registro(), equipoId: 3, oficinaDestinoId: 7 });
    mock.historial.findFirst.mockResolvedValue({ fecha: new Date('2026-12-22T12:00:00Z') });

    await createTicketForHistory(10);
    expect(mock.historial.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ equipoId: 3, oficinaOrigenId: 7, id: { gt: 10 } }),
    }));
    expect(client.createIssue.mock.calls[0][0].description).toContain('el equipo ya salió de Mantenimiento el 22/12/2026');
  });

  it('un error de Redmine es 502 y el registro sigue pendiente', async () => {
    configureRedmineForTests(fakeClient({ createIssue: vi.fn().mockRejectedValue(new RedmineError('Redmine no respondió')) }));
    mock.historial.findUnique.mockResolvedValue(registro());

    await expect(createTicketForHistory(10)).rejects.toMatchObject({ statusCode: 502 });
    expect(mock.historial.updateMany).not.toHaveBeenCalled();
    await expect(tryCreateTicketForHistory(10)).resolves.toBeNull();
  });
});

describe('createTicketForLatestEntrada', () => {
  it('crea el ticket de la última ENTRADA pendiente del equipo', async () => {
    configureRedmineForTests(fakeClient());
    mock.historial.findFirst.mockResolvedValue({ id: 10 });
    mock.historial.findUnique.mockResolvedValue(registro());

    await expect(createTicketForLatestEntrada(3)).resolves.toBe('22021');
    expect(mock.historial.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { equipoId: 3, accion: 'ENVIO_SOPORTE', ticketPendiente: true },
    }));
  });

  it('sin Redmine configurado no hace nada', async () => {
    configureRedmineForTests(null);
    await expect(createTicketForLatestEntrada(3)).resolves.toBeNull();
    expect(mock.historial.findFirst).not.toHaveBeenCalled();
  });
});

describe('retryPendingTickets', () => {
  it('crea los pendientes del más viejo al más nuevo', async () => {
    const client = fakeClient({ createIssue: vi.fn().mockResolvedValueOnce(1).mockResolvedValueOnce(2) });
    configureRedmineForTests(client);
    mock.historial.findMany.mockResolvedValue([{ id: 10 }, { id: 11 }]);
    mock.historial.findUnique.mockImplementation(({ where }: { where: { id: number } }) => Promise.resolve(registro({ id: where.id })));

    await expect(retryPendingTickets()).resolves.toBe(2);
    expect(mock.historial.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { ticketPendiente: true },
      orderBy: [{ fecha: 'asc' }, { id: 'asc' }],
    }));
  });

  it('si Redmine no responde corta en el primero', async () => {
    const client = fakeClient({ findIssueBySubject: vi.fn().mockRejectedValue(new RedmineError('Redmine no respondió')) });
    configureRedmineForTests(client);
    mock.historial.findMany.mockResolvedValue([{ id: 10 }, { id: 11 }, { id: 12 }]);
    mock.historial.findUnique.mockImplementation(({ where }: { where: { id: number } }) => Promise.resolve(registro({ id: where.id })));

    await expect(retryPendingTickets()).resolves.toBe(0);
    expect(client.findIssueBySubject).toHaveBeenCalledTimes(1);
  });
});

const movimiento = (over: Record<string, unknown> = {}) => ({
  id: 20,
  fecha: new Date('2026-12-22T15:00:00Z'),
  accion: 'RETORNO_SOPORTE',
  motivo: 'Fuente cambiada',
  comentario: null,
  ticket: '22021',
  metadata: null,
  usuario: { nombre: 'Ramiro Quesada', ficha: 7844 },
  oficinaDestino: oficina(5, 'Dirección'),
  equipo: { id: 3, serie: 1500, tipoEquipo: { nombre: 'PC - Torre' } },
  ...over,
});

describe('buildNote', () => {
  it('SALIDA a una oficina: listo para retirar, con la oficina', () => {
    const nota = buildNote('salida', movimiento() as never, {}, 'http://10.20.10.91');
    expect(nota).toContain('el PC - Torre serie 1500 está listo y puede retirarse');
    expect(nota).toContain('Oficina: Mercedes › Intendencia › Hacienda › Dirección');
    expect(nota).toContain('Ficha en PROSEGUIT: http://10.20.10.91/equipos/3');
  });

  it('SALIDA a Stock o Depósito lo dice', () => {
    expect(buildNote('salida', movimiento({ oficinaDestino: { ...oficina(9, 'Stock disponible'), tipo: 'STOCK' } }) as never)).toContain('quedó en Stock disponible');
    expect(buildNote('salida', movimiento({ oficinaDestino: { ...oficina(8, 'Depósito'), tipo: 'DEPOSITO' } }) as never)).toContain('pasó a Depósito');
  });

  it('retorno de service con servicio y diagnóstico', () => {
    const nota = buildNote('retornoService', movimiento() as never, { servicio: 'Tecno SA', diagnostico: 'Placa cambiada' });
    expect(nota).toContain('volvió del servicio externo Tecno SA y sigue en Mantenimiento');
    expect(nota).toContain('Diagnóstico: Placa cambiada');
  });

  it('entrega de reemplazo nombra al equipo reemplazado', () => {
    const nota = buildNote('asignacion', movimiento({ metadata: { reemplazaA: { id: 4, serie: 1400 } } }) as never);
    expect(nota).toContain('Se entregó el PC - Torre serie 1500 en Dirección como reemplazo del equipo serie 1400');
  });
});

describe('commentOnLatestMovement', () => {
  it('comenta en el ticket del último movimiento', async () => {
    const client = fakeClient();
    configureRedmineForTests(client);
    mock.historial.findFirst.mockResolvedValue(movimiento());

    await expect(commentOnLatestMovement(3, 'salida')).resolves.toEqual({ ticket: '22021', ok: true });
    expect(client.updateIssue).toHaveBeenCalledWith(22021, { notes: expect.stringContaining('SALIDA') });
  });

  it('no comenta tickets que no son de Redmine ni movimientos sin ticket', async () => {
    const client = fakeClient();
    configureRedmineForTests(client);
    mock.historial.findFirst.mockResolvedValueOnce(movimiento({ ticket: 'HD-R3-999' }));
    await expect(commentOnLatestMovement(3, 'salida')).resolves.toBeNull();
    mock.historial.findFirst.mockResolvedValueOnce(movimiento({ ticket: null }));
    await expect(commentOnLatestMovement(3, 'salida')).resolves.toBeNull();
    expect(client.updateIssue).not.toHaveBeenCalled();
  });

  it('si Redmine falla no rompe la acción: devuelve ok false', async () => {
    configureRedmineForTests(fakeClient({ updateIssue: vi.fn().mockRejectedValue(new RedmineError('caído')) }));
    mock.historial.findFirst.mockResolvedValue(movimiento());
    await expect(commentOnLatestMovement(3, 'salida')).resolves.toEqual({ ticket: '22021', ok: false });
  });

  it('en el service busca el nombre del servicio externo', async () => {
    const client = fakeClient();
    configureRedmineForTests(client);
    mock.historial.findFirst.mockResolvedValue(movimiento({ accion: 'ENVIO_SERVICIO_EXTERNO' }));
    mock.envioServicio.findFirst.mockResolvedValue({ diagnostico: null, servicio: { nombre: 'Tecno SA' } });

    await commentOnLatestMovement(3, 'envioService');
    expect(client.updateIssue).toHaveBeenCalledWith(22021, { notes: expect.stringContaining('servicio externo Tecno SA') });
  });
});

describe('commentOnLatestMovement con el ticket cerrado', () => {
  const cerrado = (over: Partial<RedmineClient> = {}) => fakeClient({
    getIssue: vi.fn().mockResolvedValue({ id: 22021, subject: 'x', statusId: 5 }),
    ...over,
  });

  it('con el equipo en Mantenimiento lo reabre en En curso y lo deja abierto', async () => {
    const client = cerrado();
    configureRedmineForTests(client, '', 2);
    mock.historial.findFirst.mockResolvedValue(movimiento({ accion: 'ENVIO_SOPORTE' }));

    await expect(commentOnLatestMovement(3, 'entrada')).resolves.toEqual({ ticket: '22021', ok: true, ticketCerrado: 'reabierto' });
    expect(client.updateIssue).toHaveBeenCalledTimes(1);
    expect(client.updateIssue).toHaveBeenCalledWith(22021, { notes: expect.stringContaining('PROSEGUIT reabrió el ticket'), statusId: 2 });
  });

  it('con el trabajo terminado comenta y lo deja en Resuelta, sin volver a cerrarlo', async () => {
    const client = cerrado({ getIssue: vi.fn().mockResolvedValue({ id: 22021, subject: 'x', statusId: 6 }) });
    configureRedmineForTests(client, '', 2, 3);
    mock.historial.findFirst.mockResolvedValue(movimiento());

    await expect(commentOnLatestMovement(3, 'salida')).resolves.toEqual({ ticket: '22021', ok: true, ticketCerrado: 'resuelto' });
    expect(client.updateIssue).toHaveBeenCalledTimes(1);
    expect(client.updateIssue).toHaveBeenCalledWith(22021, { notes: expect.stringContaining('SALIDA'), statusId: 3 });
  });

  it('si Redmine no deja pasar directo de cerrado a Resuelta, lo reabre y después lo resuelve', async () => {
    const client = cerrado({
      updateIssue: vi.fn()
        .mockRejectedValueOnce(new RedmineError('Redmine respondió 422', 422))
        .mockResolvedValue(undefined),
    });
    configureRedmineForTests(client, '', 2, 3);
    mock.historial.findFirst.mockResolvedValue(movimiento());

    await expect(commentOnLatestMovement(3, 'salida')).resolves.toEqual({ ticket: '22021', ok: true, ticketCerrado: 'resuelto' });
    expect(client.updateIssue).toHaveBeenNthCalledWith(2, 22021, { notes: expect.stringContaining('SALIDA'), statusId: 2 });
    expect(client.updateIssue).toHaveBeenNthCalledWith(3, 22021, { statusId: 3 });
  });

  it('si comentó pero no pudo pasarlo a Resuelta, lo avisa', async () => {
    const client = cerrado({
      updateIssue: vi.fn()
        .mockRejectedValueOnce(new RedmineError('Redmine respondió 422', 422))
        .mockResolvedValueOnce(undefined)
        .mockRejectedValueOnce(new RedmineError('Redmine respondió 422', 422)),
    });
    configureRedmineForTests(client);
    mock.historial.findFirst.mockResolvedValue(movimiento());
    await expect(commentOnLatestMovement(3, 'paseAStock')).resolves.toEqual({ ticket: '22021', ok: true, ticketCerrado: 'quedoAbierto' });
  });

  it('si Redmine no deja reabrirlo, no rompe la acción', async () => {
    configureRedmineForTests(cerrado({ updateIssue: vi.fn().mockRejectedValue(new RedmineError('sin permiso', 403)) }));
    mock.historial.findFirst.mockResolvedValue(movimiento());
    await expect(commentOnLatestMovement(3, 'salida')).resolves.toEqual({ ticket: '22021', ok: false, ticketCerrado: 'sinPermiso' });
  });

  it('si no puede leer el estado, comenta igual sin cambiarlo', async () => {
    const client = fakeClient({ getIssue: vi.fn().mockRejectedValue(new RedmineError('Redmine no respondió')) });
    configureRedmineForTests(client);
    mock.historial.findFirst.mockResolvedValue(movimiento());
    await expect(commentOnLatestMovement(3, 'salida')).resolves.toEqual({ ticket: '22021', ok: true });
    expect(client.updateIssue).toHaveBeenCalledWith(22021, { notes: expect.any(String) });
  });
});

describe('ensureTicketForCurrentEntrada', () => {
  it('crea el ticket pendiente de la ENTRADA que trajo al equipo a Mantenimiento', async () => {
    const client = fakeClient();
    configureRedmineForTests(client);
    mock.equipo.findUnique.mockResolvedValue({ oficinaId: 7, oficina: { tipo: 'MANTENIMIENTO' } });
    mock.historial.findFirst
      .mockResolvedValueOnce({ id: 10, accion: 'ENVIO_SOPORTE', ticketPendiente: true })
      .mockResolvedValue(null);
    mock.historial.findUnique.mockResolvedValue(registro());

    await ensureTicketForCurrentEntrada(3);
    expect(client.createIssue).toHaveBeenCalledTimes(1);
  });

  it('no hace nada si el equipo no está en Mantenimiento o la ENTRADA ya tiene ticket', async () => {
    const client = fakeClient();
    configureRedmineForTests(client);
    mock.equipo.findUnique.mockResolvedValueOnce({ oficinaId: 5, oficina: { tipo: 'OFICINA' } });
    await ensureTicketForCurrentEntrada(3);
    mock.equipo.findUnique.mockResolvedValueOnce({ oficinaId: 7, oficina: { tipo: 'MANTENIMIENTO' } });
    mock.historial.findFirst.mockResolvedValueOnce({ id: 10, accion: 'ENVIO_SOPORTE', ticketPendiente: false });
    await ensureTicketForCurrentEntrada(3);
    expect(client.createIssue).not.toHaveBeenCalled();
  });
});

describe('assertTicketExists', () => {
  it('rechaza un número que no existe en Redmine', async () => {
    configureRedmineForTests(fakeClient({ getIssue: vi.fn().mockRejectedValue(new RedmineError('no', 404)) }));
    await expect(assertTicketExists('99999')).rejects.toMatchObject({ statusCode: 400, message: 'El ticket 99999 no existe en Redmine' });
  });

  it('acepta si existe, si no es un número de Redmine o si Redmine no responde', async () => {
    configureRedmineForTests(fakeClient());
    await expect(assertTicketExists('22021')).resolves.toBeUndefined();
    await expect(assertTicketExists('HD-12')).resolves.toBeUndefined();
    configureRedmineForTests(fakeClient({ getIssue: vi.fn().mockRejectedValue(new RedmineError('Redmine no respondió')) }));
    await expect(assertTicketExists('22021')).resolves.toBeUndefined();
  });
});

describe('listRecentTickets', () => {
  it('pide los últimos 10', async () => {
    const client = fakeClient();
    configureRedmineForTests(client);
    await expect(listRecentTickets()).resolves.toEqual([]);
    expect(client.listRecentIssues).toHaveBeenCalledWith(10);
  });

  it('da 503 sin Redmine configurado y 502 si Redmine falla', async () => {
    configureRedmineForTests(null);
    await expect(listRecentTickets()).rejects.toMatchObject({ statusCode: 503 });
    configureRedmineForTests(fakeClient({ listRecentIssues: vi.fn().mockRejectedValue(new RedmineError('caído')) }));
    await expect(listRecentTickets()).rejects.toMatchObject({ statusCode: 502 });
  });
});
