import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';

const { queryRaw } = vi.hoisted(() => ({ queryRaw: vi.fn() }));
vi.mock('./utils/prisma.js', () => ({ prisma: { $queryRaw: queryRaw } }));

import app from './app.js';

describe('GET /api/v1/health', () => {
  beforeEach(() => { queryRaw.mockReset(); });

  it('responde 200 cuando la base contesta', async () => {
    queryRaw.mockResolvedValue([{ '?column?': 1 }]);
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'ok', db: 'connected' });
    expect(res.body).not.toHaveProperty('memory');
  });

  it('responde 503 cuando la base no contesta (antes decía "connected" igual)', async () => {
    queryRaw.mockImplementation(() => Promise.reject(new Error('ECONNREFUSED')));
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(503);
    expect(res.body).toMatchObject({ status: 'error', db: 'unreachable' });
  });
});
