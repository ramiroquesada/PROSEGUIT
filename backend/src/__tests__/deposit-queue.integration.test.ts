import { describe, it, expect, beforeAll } from 'vitest';
import { api, getAdminToken } from './helpers.js';

/** Marcar para depósito y llevar todos juntos: hasta el traslado nadie figura en Depósito. */
let token: string;
const auth = () => ({ Authorization: `Bearer ${token}` });
const post = (url: string, body: object = {}) => api.post(`/api/v1/equipment${url}`).set(auth()).send(body);
const get = (url: string) => api.get(`/api/v1/equipment${url}`).set(auth());
const ids: number[] = [];

beforeAll(async () => {
  token = await getAdminToken();
  const tipoEquipoId = (await get('/types')).body[0].id;
  const serie = (await get('/next-serie')).body.nextSerie + 20_000;
  for (let i = 0; i < 3; i++) {
    const res = await post('', { serie: serie + i, tipoEquipoId });
    expect(res.status).toBe(201);
    ids.push(res.body.id);
  }
}, 15000);

const enStock = async () => (await get('/stock')).body.map((e: { id: number }) => e.id);
const enCola = async () => (await get('/deposit-queue')).body.map((e: { id: number }) => e.id);

describe('Marcar para depósito', () => {
  it('marca sin mover: sale del stock disponible y entra a la lista', async () => {
    await post(`/${ids[0]}/send-to-support`, { motivo: 'Revisar', ticket: 'HD-77' });
    for (const id of ids) expect((await post(`/${id}/deposit-mark`, { motivo: 'Obsoleto' })).status).toBe(200);

    expect(await enCola()).toEqual(expect.arrayContaining(ids));
    const stock = await enStock();
    expect(stock).not.toContain(ids[1]);
    expect((await get(`/${ids[0]}`)).body.oficina.tipo).toBe('MANTENIMIENTO');
    expect((await get(`/${ids[1]}`)).body.oficina.tipo).toBe('STOCK');
  });

  it('marcado no se puede dar SALIDA ni prestar, y sin motivo no se marca', async () => {
    expect((await post(`/${ids[0]}/exit`, { motivo: 'x' })).status).toBe(400);
    expect((await post(`/${ids[0]}/deposit-mark`, { motivo: ' ' })).status).toBe(400);
  });

  it('quitar la marca lo devuelve al stock disponible', async () => {
    expect((await api.delete(`/api/v1/equipment/${ids[2]}/deposit-mark`).set(auth())).status).toBe(200);
    expect(await enStock()).toContain(ids[2]);
    expect(await enCola()).not.toContain(ids[2]);
  });

  it('el traslado mueve los marcados de una vez e informa los omitidos', async () => {
    expect((await post('/deposit-queue/send', { ids: [] })).status).toBe(400);
    const res = await post('/deposit-queue/send', { ids, comentario: 'Viaje' });
    expect(res.status).toBe(200);
    expect(res.body.enviados).toEqual([ids[0], ids[1]]);
    expect(res.body.omitidos).toMatchObject([{ id: ids[2] }]);

    for (const id of [ids[0], ids[1]]) {
      const { body } = await get(`/${id}`);
      expect(body).toMatchObject({ estado: 'EN_DEPOSITO', oficina: { tipo: 'DEPOSITO' }, oficinaAsignada: { tipo: 'DEPOSITO' }, paraDepositoDesde: null });
    }
    const hist = await api.get(`/api/v1/history/equipment/${ids[0]}`).set(auth());
    const traslado = hist.body.find((h: { metadata?: { paseADeposito?: boolean } }) => h.metadata?.paseADeposito);
    expect(traslado).toMatchObject({ motivo: 'Obsoleto', comentario: 'Viaje', ticket: 'HD-77' });
  });
});
