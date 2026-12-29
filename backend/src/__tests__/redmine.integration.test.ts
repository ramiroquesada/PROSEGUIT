import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { api, getAdminToken } from './helpers.js';
import { configureRedmineForTests } from '../modules/redmine/redmine.service.js';
import { RedmineError } from '../modules/redmine/redmine.client.js';

/**
 * ENTRADA sin ticket con Redmine simulado: el ticket se crea al confirmar,
 * y si Redmine falla la ENTRADA se registra igual y queda pendiente.
 */
let adminToken: string;
let equipoId: number;
let siguienteIssue = 90_000;

const redmine = {
  caido: false,
  findIssueBySubject: vi.fn(async () => null),
  listRecentIssues: vi.fn(async () => [
    { id: 22030, subject: 'No imprime', estado: 'Nueva', autor: 'Ana Pérez', creado: '2026-12-29T12:00:00Z' },
  ]),
  createIssue: vi.fn(async () => {
    if (redmine.caido) throw new RedmineError('Redmine no respondió (simulado)');
    return ++siguienteIssue;
  }),
  getIssue: vi.fn(async (issueId: number) => {
    if (issueId === 99999) throw new RedmineError('Redmine respondió 404', 404);
    // 77777 = ticket cerrado (estado 5, Cerrada)
    return { id: issueId, subject: 'Ticket existente', statusId: issueId === 77777 ? 5 : 1 };
  }),
  getClosedStatusIds: vi.fn(async () => new Set([5, 6])),
  updateIssue: vi.fn(async (_issueId: number, _cambios: { notes?: string; statusId?: number }) => {}),
};

let oficinaId: number;
let tipoId: number;

async function crearEquipo(modelo: string) {
  const seriesRes = await api.get('/api/v1/equipment/next-serie').set('Authorization', `Bearer ${adminToken}`);
  const res = await api
    .post('/api/v1/equipment')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ serie: seriesRes.body.nextSerie + 3000 + Math.floor(Math.random() * 5000), tipoEquipoId: tipoId, modelo });
  expect(res.status).toBe(201);
  return res.body as { id: number; serie: number };
}

function ultimaNota() {
  const llamada = redmine.updateIssue.mock.calls.filter((c) => c[1].notes).at(-1);
  return llamada ? { issueId: llamada[0], notes: llamada[1].notes } : null;
}

beforeAll(async () => {
  configureRedmineForTests(redmine, 'http://proseguit.test');
  adminToken = await getAdminToken();

  const typesRes = await api.get('/api/v1/equipment/types').set('Authorization', `Bearer ${adminToken}`);
  tipoId = typesRes.body[0].id;
  const tree = await api.get('/api/v1/locations/tree').set('Authorization', `Bearer ${adminToken}`);
  for (const ciudad of tree.body) {
    for (const seccion of ciudad.edificios.flatMap((e: { secciones: unknown[] }) => e.secciones)) {
      for (const oficina of (seccion as { oficinas: { id: number; tipo: string }[] }).oficinas) {
        if (oficina.tipo === 'OFICINA' && !oficinaId) oficinaId = oficina.id;
      }
    }
  }
  equipoId = (await crearEquipo('Equipo Test Redmine')).id;
}, 15000);

afterAll(() => configureRedmineForTests(null));

async function historialEntradas() {
  const res = await api.get(`/api/v1/history/equipment/${equipoId}`).set('Authorization', `Bearer ${adminToken}`);
  return (res.body as { id: number; accion: string; ticket: string | null; ticketPendiente: boolean }[])
    .filter((h) => h.accion === 'ENVIO_SOPORTE')
    .sort((a, b) => b.id - a.id);
}

describe('Redmine — ENTRADA sin ticket', () => {
  it('informa que la creación de tickets está activa', async () => {
    const res = await api.get('/api/v1/history/redmine').set('Authorization', `Bearer ${adminToken}`);
    expect(res.body).toEqual({ enabled: true });
  });

  it('lista los últimos tickets, sólo con sesión', async () => {
    const res = await api.get('/api/v1/history/redmine/recent-tickets').set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject([{ id: 22030, subject: 'No imprime' }]);
    expect((await api.get('/api/v1/history/redmine/recent-tickets')).status).toBe(401);
  });

  it('crea el ticket al confirmar la ENTRADA y lo guarda en el historial', async () => {
    const res = await api
      .post(`/api/v1/equipment/${equipoId}/send-to-support`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ motivo: 'No enciende', sinTicket: true });

    expect(res.status).toBe(200);
    expect(res.body.redmineTicket).toBe(String(siguienteIssue));
    const [entrada] = await historialEntradas();
    expect(entrada).toMatchObject({ ticket: String(siguienteIssue), ticketPendiente: false });

    const [{ subject, description }] = redmine.createIssue.mock.calls[0] as unknown as [{ subject: string; description: string }];
    expect(subject).toContain(`[PROSEGUIT E${entrada.id}]`);
    expect(description).toContain(`http://proseguit.test/equipos/${equipoId}`);
  });

  it('si Redmine falla, la ENTRADA queda registrada como pendiente y se crea después a mano', async () => {
    const salida = await api
      .post(`/api/v1/equipment/${equipoId}/exit`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ motivo: 'Reparado' });
    expect(salida.status).toBe(200);

    redmine.caido = true;
    const res = await api
      .post(`/api/v1/equipment/${equipoId}/send-to-support`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ motivo: 'Volvió a fallar', sinTicket: true });
    expect(res.status).toBe(200);
    expect(res.body.estado).toBe('EN_REPARACION');
    expect(res.body.redmineTicket).toBeNull();

    const [pendiente] = await historialEntradas();
    expect(pendiente).toMatchObject({ ticket: null, ticketPendiente: true });

    const fallo = await api
      .post(`/api/v1/history/${pendiente.id}/redmine-ticket`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(fallo.status).toBe(502);

    redmine.caido = false;
    const ok = await api
      .post(`/api/v1/history/${pendiente.id}/redmine-ticket`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(ok.status).toBe(200);
    expect(ok.body).toEqual({ historialId: pendiente.id, ticket: String(siguienteIssue) });

    const [resuelto] = await historialEntradas();
    expect(resuelto).toMatchObject({ ticket: String(siguienteIssue), ticketPendiente: false });
  });

  it('con número de ticket no llama a Redmine', async () => {
    await api.post(`/api/v1/equipment/${equipoId}/exit`).set('Authorization', `Bearer ${adminToken}`).send({ motivo: 'Listo' });
    const antes = redmine.createIssue.mock.calls.length;

    const res = await api
      .post(`/api/v1/equipment/${equipoId}/send-to-support`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ motivo: 'Cambio de disco', ticket: '12345' });

    expect(res.status).toBe(200);
    expect(res.body.redmineTicket).toBeNull();
    expect(redmine.createIssue.mock.calls.length).toBe(antes);
  });

  it('rechaza un número de ticket que no existe en Redmine', async () => {
    await api.post(`/api/v1/equipment/${equipoId}/exit`).set('Authorization', `Bearer ${adminToken}`).send({ motivo: 'Listo' });
    const res = await api
      .post(`/api/v1/equipment/${equipoId}/send-to-support`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ motivo: 'Falla', ticket: '99999' });
    expect(res.status).toBe(400);
    expect(res.body.error).toContain('no existe en Redmine');
  });
});

describe('Redmine — comentarios en el ticket de la ENTRADA', () => {
  it('service externo y SALIDA heredan el ticket de la ENTRADA y comentan en él', async () => {
    const { id } = await crearEquipo('Equipo Test Redmine Service');
    const providers = await api.get('/api/v1/service-providers').set('Authorization', `Bearer ${adminToken}`);
    let servicioId = providers.body.data?.[0]?.id;
    if (!servicioId) {
      const nuevo = await api.post('/api/v1/service-providers').set('Authorization', `Bearer ${adminToken}`).send({ nombre: 'Service Redmine Test' });
      servicioId = nuevo.body.id;
    }

    const entrada = await api.post(`/api/v1/equipment/${id}/send-to-support`).set('Authorization', `Bearer ${adminToken}`)
      .send({ motivo: 'No imprime', sinTicket: true });
    const ticket = entrada.body.redmineTicket as string;
    expect(ticket).toBeTruthy();

    const envio = await api.post(`/api/v1/equipment/${id}/send-to-service`).set('Authorization', `Bearer ${adminToken}`)
      .send({ servicioId, motivo: 'Cambio de fusor', comentarRedmine: true });
    expect(envio.status).toBe(200);
    expect(envio.body.redmineComentario).toEqual({ ticket, ok: true });
    expect(ultimaNota()).toMatchObject({ issueId: Number(ticket), notes: expect.stringContaining('se envió al servicio externo') });

    // Mientras está en el service, una ENTRADA nueva no corresponde (sigue en Mantenimiento)
    const otraEntrada = await api.post(`/api/v1/equipment/${id}/send-to-support`).set('Authorization', `Bearer ${adminToken}`)
      .send({ motivo: 'Volvió', sinTicket: true });
    expect(otraEntrada.status).toBe(400);

    const retorno = await api.post(`/api/v1/equipment/${id}/return-from-service`).set('Authorization', `Bearer ${adminToken}`)
      .send({ motivo: 'Volvió del service', diagnostico: 'Fusor cambiado', comentarRedmine: true });
    expect(retorno.body.redmineComentario).toEqual({ ticket, ok: true });
    expect(ultimaNota()!.notes).toContain('Diagnóstico: Fusor cambiado');

    const salida = await api.post(`/api/v1/equipment/${id}/exit`).set('Authorization', `Bearer ${adminToken}`)
      .send({ motivo: 'Reparado', comentarRedmine: true });
    expect(salida.body.redmineComentario).toEqual({ ticket, ok: true });
    expect(ultimaNota()!.notes).toContain('SALIDA');

    const historial = await api.get(`/api/v1/history/equipment/${id}`).set('Authorization', `Bearer ${adminToken}`);
    const conTicket = (historial.body as { accion: string; ticket: string | null }[])
      .filter((h) => ['ENVIO_SOPORTE', 'ENVIO_SERVICIO_EXTERNO', 'RETORNO_SERVICIO_EXTERNO', 'TRANSFERENCIA', 'RETORNO_SOPORTE'].includes(h.accion));
    expect(conTicket.length).toBeGreaterThanOrEqual(4);
    expect(conTicket.every((h) => h.ticket === ticket)).toBe(true);
  });

  it('SALIDA de una ENTRADA con ticket pendiente lo crea antes y comenta en él', async () => {
    const { id } = await crearEquipo('Equipo Test Redmine Pendiente');
    redmine.caido = true;
    await api.post(`/api/v1/equipment/${id}/send-to-support`).set('Authorization', `Bearer ${adminToken}`)
      .send({ motivo: 'No anda', sinTicket: true });
    redmine.caido = false;

    const salida = await api.post(`/api/v1/equipment/${id}/exit`).set('Authorization', `Bearer ${adminToken}`)
      .send({ motivo: 'Listo', comentarRedmine: true });
    expect(salida.status).toBe(200);
    expect(salida.body.redmineComentario).toEqual({ ticket: String(siguienteIssue), ok: true });
  });

  it('el equipo de reemplazo desde Stock usa el ticket del que está en Mantenimiento', async () => {
    const roto = await crearEquipo('Equipo Test Redmine Roto');
    await api.post(`/api/v1/equipment/${roto.id}/transfer`).set('Authorization', `Bearer ${adminToken}`)
      .send({ oficinaDestinoId: oficinaId, motivo: 'Entrega' });
    const entrada = await api.post(`/api/v1/equipment/${roto.id}/send-to-support`).set('Authorization', `Bearer ${adminToken}`)
      .send({ motivo: 'Se quemó', sinTicket: true });
    const ticket = entrada.body.redmineTicket as string;

    const candidatos = await api.get('/api/v1/equipment/maintenance-tickets').query({ oficinaId }).set('Authorization', `Bearer ${adminToken}`);
    expect(candidatos.status).toBe(200);
    expect(candidatos.body).toContainEqual(expect.objectContaining({ equipoId: roto.id, ticket, motivo: 'Se quemó' }));

    const nuevo = await crearEquipo('Equipo Test Redmine Reemplazo');
    const entrega = await api.post(`/api/v1/equipment/${nuevo.id}/transfer`).set('Authorization', `Bearer ${adminToken}`)
      .send({ oficinaDestinoId: oficinaId, motivo: 'Reemplazo', ticket, reemplazaEquipoId: roto.id, comentarRedmine: true });
    expect(entrega.status).toBe(200);
    expect(entrega.body.redmineComentario).toEqual({ ticket, ok: true });
    expect(ultimaNota()!.notes).toContain(`como reemplazo del equipo serie ${roto.serie}`);

    const otraOficina = await api.post(`/api/v1/equipment/${(await crearEquipo('Equipo Test Redmine Otro')).id}/transfer`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ oficinaDestinoId: oficinaId, motivo: 'Mal', reemplazaEquipoId: nuevo.id });
    expect(otraOficina.status).toBe(400);
  });

  it('ticket cerrado: la ENTRADA lo reabre y la SALIDA comenta y lo deja en Resuelta', async () => {
    const { id } = await crearEquipo('Equipo Test Redmine Cerrado');
    const entrada = await api.post(`/api/v1/equipment/${id}/send-to-support`).set('Authorization', `Bearer ${adminToken}`)
      .send({ motivo: 'Volvió a fallar', ticket: '77777', comentarRedmine: true });
    expect(entrada.status).toBe(200);
    expect(entrada.body.redmineComentario).toEqual({ ticket: '77777', ok: true, ticketCerrado: 'reabierto' });
    expect(redmine.updateIssue).toHaveBeenLastCalledWith(77777, expect.objectContaining({ statusId: 2 }));

    const salida = await api.post(`/api/v1/equipment/${id}/exit`).set('Authorization', `Bearer ${adminToken}`)
      .send({ motivo: 'Listo', comentarRedmine: true });
    expect(salida.body.redmineComentario).toEqual({ ticket: '77777', ok: true, ticketCerrado: 'resuelto' });
    expect(redmine.updateIssue).toHaveBeenLastCalledWith(77777, expect.objectContaining({ statusId: 3 }));
  });
});

describe('Cambiar el ticket de una ENTRADA', () => {
  const auth = () => ({ Authorization: `Bearer ${adminToken}` });
  const post = (id: number, accion: string, body: object) => api.post(`/api/v1/equipment/${id}/${accion}`).set(auth()).send(body);
  const cambiar = (historialId: number, body: object) => api.patch(`/api/v1/history/${historialId}/ticket`).set(auth()).send(body);
  type Registro = { id: number; accion: string; motivo: string; ticket: string | null; ticketPendiente: boolean };
  const historial = async (id: number) => (await api.get(`/api/v1/history/equipment/${id}`).set(auth())).body as Registro[];
  const entradaDe = async (id: number) => (await historial(id)).filter((h) => h.accion === 'ENVIO_SOPORTE').sort((a, b) => b.id - a.id)[0];

  it('pasa la ENTRADA, lo heredado y el reemplazo al ticket nuevo, sin tocar el viejo', async () => {
    const roto = await crearEquipo('Equipo Test Cambio Ticket');
    await post(roto.id, 'transfer', { oficinaDestinoId: oficinaId, motivo: 'Entrega' });
    await post(roto.id, 'send-to-support', { motivo: 'No anda', comentario: 'Hace ruido', ticket: '5001' });
    await post(roto.id, 'deposit-mark', { motivo: 'Viejo' });
    const nuevo = await crearEquipo('Equipo Test Cambio Ticket Reemplazo');
    await post(nuevo.id, 'transfer', { oficinaDestinoId: oficinaId, motivo: 'Reemplazo', ticket: '5001', reemplazaEquipoId: roto.id });

    redmine.updateIssue.mockClear();
    const entrada = await entradaDe(roto.id);
    const res = await cambiar(entrada.id, { ticket: '5002', comentario: 'El 5001 era duplicado', comentarRedmine: true });
    expect(res.status).toBe(200);
    expect(res.body.redmineComentario).toEqual({ ticket: '5002', ok: true });
    expect(redmine.updateIssue.mock.calls.map((c) => c[0])).toEqual([5002]);
    // Repite en el ticket nuevo lo que se había comentado en el anterior
    const { notes } = ultimaNota()!;
    expect(notes).toMatch(/ENTRADA a Mantenimiento: No anda[^]*Comentario: Hace ruido[^]*Marcado para depósito: Viejo/);

    for (const id of [roto.id, nuevo.id]) {
      const registros = await historial(id);
      expect(registros.some((h) => h.ticket === '5001')).toBe(false);
      expect(registros).toContainEqual(expect.objectContaining({ accion: 'EDICION', motivo: 'Ticket cambiado: 5001 → 5002' }));
    }

    // Lo que viene después hereda el nuevo
    const deposito = await post(roto.id, 'send-to-deposit', { motivo: 'Descarte', comentarRedmine: true });
    expect(deposito.body.redmineComentario).toMatchObject({ ticket: '5002' });
  });

  it('la SALIDA hereda el nuevo, y una ENTRADA anterior se corrige sin afectar la siguiente ni comentar', async () => {
    const { id } = await crearEquipo('Equipo Test Cambio Ticket Vieja');
    await post(id, 'send-to-support', { motivo: 'Uno', ticket: '6001' });
    const vieja = await entradaDe(id);
    await cambiar(vieja.id, { ticket: '6002' });
    expect((await post(id, 'exit', { motivo: 'Listo' })).status).toBe(200);
    expect((await historial(id)).find((h) => h.motivo === 'Listo')?.ticket).toBe('6002');

    await post(id, 'send-to-support', { motivo: 'Dos', ticket: '6002' });
    const res = await cambiar(vieja.id, { ticket: '6003', comentarRedmine: true });
    expect(res.body.redmineComentario).toBeNull();
    expect((await entradaDe(id)).ticket).toBe('6002');
    expect((await historial(id)).find((h) => h.motivo === 'Listo')?.ticket).toBe('6003');
  });

  it('una ENTRADA pendiente se puede vincular a un ticket existente y deja de esperar', async () => {
    const { id } = await crearEquipo('Equipo Test Cambio Ticket Pendiente');
    redmine.caido = true;
    await post(id, 'send-to-support', { motivo: 'X', sinTicket: true });
    redmine.caido = false;
    const entrada = await entradaDe(id);
    expect((await cambiar(entrada.id, { ticket: '7001' })).status).toBe(200);
    expect(await entradaDe(id)).toMatchObject({ ticket: '7001', ticketPendiente: false });
  });

  it('rechaza un ticket inexistente, vacío, el mismo, u otra acción que no sea ENTRADA', async () => {
    const { id } = await crearEquipo('Equipo Test Cambio Ticket Errores');
    await post(id, 'send-to-support', { motivo: 'X', ticket: '8001' });
    const entrada = await entradaDe(id);
    for (const ticket of ['99999', ' ', '8001']) expect((await cambiar(entrada.id, { ticket })).status).toBe(400);
    const alta = (await historial(id)).find((h) => h.accion === 'CREACION')!;
    expect((await cambiar(alta.id, { ticket: '8002' })).status).toBe(400);
    expect((await cambiar(99_999_999, { ticket: '8002' })).status).toBe(404);
  });
});

describe('Alta de un equipo que vino a reparar', () => {
  async function alta(reparacion: Record<string, unknown>) {
    const seriesRes = await api.get('/api/v1/equipment/next-serie').set('Authorization', `Bearer ${adminToken}`);
    return api
      .post('/api/v1/equipment')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        serie: seriesRes.body.nextSerie + 9000 + Math.floor(Math.random() * 5000),
        tipoEquipoId: tipoId,
        modelo: 'Equipo Test Vino a Reparar',
        reparacion,
      });
  }

  it('sin ticket: queda en Mantenimiento asignado a su oficina, con su ENTRADA y el ticket creado', async () => {
    const res = await alta({ oficinaId, motivo: 'No enciende', sinTicket: true });
    expect(res.status).toBe(201);
    expect(res.body.estado).toBe('EN_REPARACION');
    expect(res.body.oficina.tipo).toBe('MANTENIMIENTO');
    expect(res.body.oficinaAsignada.id).toBe(oficinaId);
    expect(res.body.redmineTicket).toBe(String(siguienteIssue));

    const hist = await api.get(`/api/v1/history/equipment/${res.body.id}`).set('Authorization', `Bearer ${adminToken}`);
    const acciones = (hist.body as { accion: string; ticket: string | null; oficinaDestinoId: number }[]).map((h) => h.accion);
    expect(acciones).toContain('CREACION');
    const entrada = (hist.body as { accion: string; ticket: string | null }[]).find((h) => h.accion === 'ENVIO_SOPORTE');
    expect(entrada?.ticket).toBe(String(siguienteIssue));

    // Cuando está pronto, la SALIDA lo devuelve a su oficina como retorno y hereda el ticket
    const salida = await api.post(`/api/v1/equipment/${res.body.id}/exit`).set('Authorization', `Bearer ${adminToken}`)
      .send({ motivo: 'Reparado', comentarRedmine: true });
    expect(salida.status).toBe(200);
    expect(salida.body.oficina.id).toBe(oficinaId);
    expect(salida.body.estado).toBe('ACTIVO');
    expect(salida.body.redmineComentario).toMatchObject({ ticket: String(siguienteIssue), ok: true });
    const hist2 = await api.get(`/api/v1/history/equipment/${res.body.id}`).set('Authorization', `Bearer ${adminToken}`);
    expect((hist2.body as { accion: string }[]).some((h) => h.accion === 'RETORNO_SOPORTE')).toBe(true);
  });

  it('con ticket: lo verifica en Redmine y no crea otro', async () => {
    const creados = redmine.createIssue.mock.calls.length;
    const malo = await alta({ oficinaId, motivo: 'Pantalla rota', ticket: '99999' });
    expect(malo.status).toBe(400);

    const res = await alta({ oficinaId, motivo: 'Pantalla rota', ticket: '4321', comentarRedmine: true });
    expect(res.status).toBe(201);
    expect(res.body.redmineTicket).toBeNull();
    expect(res.body.redmineComentario).toMatchObject({ ticket: '4321', ok: true });
    expect(redmine.createIssue.mock.calls.length).toBe(creados);
  });

  it('exige la respuesta del ticket y una oficina normal', async () => {
    expect((await alta({ oficinaId, motivo: 'X' })).status).toBe(400);
    const tree = await api.get('/api/v1/locations/tree').set('Authorization', `Bearer ${adminToken}`);
    const stock = tree.body
      .flatMap((c: { edificios: { secciones: { oficinas: { id: number; tipo: string }[] }[] }[] }) =>
        c.edificios.flatMap((e) => e.secciones.flatMap((s) => s.oficinas)))
      .find((o: { tipo: string }) => o.tipo === 'STOCK');
    expect((await alta({ oficinaId: stock.id, motivo: 'X', sinTicket: true })).status).toBe(400);
  });
});
