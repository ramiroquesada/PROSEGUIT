import { describe, it, expect, vi } from 'vitest';
import { createRedmineClient, RedmineError } from './redmine.client.js';

const config = {
  url: 'http://redmine.test',
  apiKey: 'clave-redmine',
  project: 'soporte-informatico',
  trackerId: 3,
  statusId: 1,
  priorityId: 2,
};

function respuesta(status: number, body: unknown) {
  return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
}

describe('createRedmineClient', () => {
  it('crea el issue en el proyecto con tipo, estado y prioridad configurados', async () => {
    const fetchMock = vi.fn().mockResolvedValue(respuesta(201, { issue: { id: 22021 } }));
    const client = createRedmineClient(config, fetchMock);

    await expect(client.createIssue({ subject: 'Asunto', description: 'Detalle' })).resolves.toBe(22021);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('http://redmine.test/issues.json');
    expect(init.method).toBe('POST');
    expect(init.headers['X-Redmine-API-Key']).toBe('clave-redmine');
    expect(JSON.parse(init.body)).toEqual({
      issue: { project_id: 'soporte-informatico', tracker_id: 3, status_id: 1, priority_id: 2, subject: 'Asunto', description: 'Detalle' },
    });
  });

  it('busca por texto del asunto en todos los estados y se queda con la coincidencia real', async () => {
    const fetchMock = vi.fn().mockResolvedValue(respuesta(200, {
      issues: [{ id: 1, subject: 'Otra entrada [PROSEGUIT E100]' }, { id: 2, subject: 'Entrada [PROSEGUIT E10]' }],
    }));
    const client = createRedmineClient(config, fetchMock);

    await expect(client.findIssueBySubject('[PROSEGUIT E10]')).resolves.toBe(2);
    const url = new URL(fetchMock.mock.calls[0][0]);
    expect(url.pathname).toBe('/issues.json');
    expect(url.searchParams.get('status_id')).toBe('*');
    expect(url.searchParams.get('subject')).toBe('~[PROSEGUIT E10]');
    expect(url.searchParams.get('project_id')).toBe('soporte-informatico');
  });

  it('lista los últimos issues del proyecto, del más nuevo al más viejo', async () => {
    const fetchMock = vi.fn().mockResolvedValue(respuesta(200, {
      issues: [
        { id: 22030, subject: 'No imprime', status: { id: 1, name: 'Nueva' }, author: { id: 4, name: 'Ana Pérez' }, created_on: '2026-12-29T12:00:00Z' },
        { id: 22029, subject: 'Sin red', status: { id: 5, name: 'Cerrada' }, created_on: '2026-12-29T11:00:00Z' },
      ],
    }));

    await expect(createRedmineClient(config, fetchMock).listRecentIssues(10)).resolves.toEqual([
      { id: 22030, subject: 'No imprime', estado: 'Nueva', autor: 'Ana Pérez', creado: '2026-12-29T12:00:00Z' },
      { id: 22029, subject: 'Sin red', estado: 'Cerrada', autor: null, creado: '2026-12-29T11:00:00Z' },
    ]);
    const { searchParams } = new URL(fetchMock.mock.calls[0][0]);
    expect(Object.fromEntries(searchParams)).toEqual({
      project_id: 'soporte-informatico', status_id: '*', sort: 'id:desc', limit: '10',
    });
  });

  it('devuelve null si no hay issue con ese texto', async () => {
    const client = createRedmineClient(config, vi.fn().mockResolvedValue(respuesta(200, { issues: [] })));
    await expect(client.findIssueBySubject('[PROSEGUIT E10]')).resolves.toBeNull();
  });

  it('explica una clave inválida y los errores de validación de Redmine', async () => {
    const c401 = createRedmineClient(config, vi.fn().mockResolvedValue(respuesta(401, '')));
    await expect(c401.createIssue({ subject: 'a', description: 'b' })).rejects.toThrow('API key de Redmine no es válida');

    const c422 = createRedmineClient(config, vi.fn().mockResolvedValue(respuesta(422, { errors: ['Tipo no es válido'] })));
    await expect(c422.createIssue({ subject: 'a', description: 'b' })).rejects.toMatchObject({
      name: 'RedmineError', status: 422, message: 'Redmine respondió 422: Tipo no es válido',
    });
  });

  it('convierte un corte de red en RedmineError', async () => {
    const client = createRedmineClient(config, vi.fn().mockRejectedValue(new TypeError('fetch failed')));
    const error = await client.createIssue({ subject: 'a', description: 'b' }).catch((e) => e);
    expect(error).toBeInstanceOf(RedmineError);
    expect(error.message).toContain('Redmine no respondió');
  });

  it('agrega un comentario con PUT y acepta la respuesta vacía (204)', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    const client = createRedmineClient(config, fetchMock);

    await expect(client.updateIssue(22021, { notes: 'Hola' })).resolves.toBeUndefined();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('http://redmine.test/issues/22021.json');
    expect(init.method).toBe('PUT');
    expect(JSON.parse(init.body)).toEqual({ issue: { notes: 'Hola' } });
  });

  it('cambia el estado junto con el comentario', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    await createRedmineClient(config, fetchMock).updateIssue(22021, { notes: 'Hola', statusId: 2 });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ issue: { notes: 'Hola', status_id: 2 } });
  });

  it('lee los estados cerrados una sola vez', async () => {
    const fetchMock = vi.fn().mockResolvedValue(respuesta(200, {
      issue_statuses: [{ id: 1, name: 'Nueva', is_closed: false }, { id: 5, name: 'Cerrada', is_closed: true }, { id: 6, name: 'Rechazada', is_closed: true }],
    }));
    const client = createRedmineClient(config, fetchMock);
    await expect(client.getClosedStatusIds()).resolves.toEqual(new Set([5, 6]));
    await client.getClosedStatusIds();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('getIssue devuelve el estado', async () => {
    const client = createRedmineClient(config, vi.fn().mockResolvedValue(respuesta(200, { issue: { id: 7, subject: 'a', status: { id: 5, name: 'Cerrada' } } })));
    await expect(client.getIssue(7)).resolves.toEqual({ id: 7, subject: 'a', statusId: 5 });
  });

  it('getIssue da 404 como RedmineError con status', async () => {
    const client = createRedmineClient(config, vi.fn().mockResolvedValue(respuesta(404, '')));
    await expect(client.getIssue(1)).rejects.toMatchObject({ status: 404 });
  });
});
