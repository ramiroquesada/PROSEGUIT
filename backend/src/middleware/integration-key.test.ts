import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Request, Response } from 'express';

const mockEnv = vi.hoisted(() => ({ integration: { apiKey: '' } }));
vi.mock('../config/env.js', () => ({ env: mockEnv }));

import { integrationKeyMiddleware, keysMatch } from './integration-key.js';

function run(headers: Record<string, string>) {
  const next = vi.fn();
  const req = { headers } as unknown as Request;
  integrationKeyMiddleware(req, {} as Response, next);
  return next;
}

describe('integrationKeyMiddleware', () => {
  beforeEach(() => { mockEnv.integration.apiKey = 'clave-de-prueba-larga-0123456789abcdef'; });

  it('deja pasar con la clave correcta en X-Api-Key', () => {
    expect(run({ 'x-api-key': 'clave-de-prueba-larga-0123456789abcdef' })).toHaveBeenCalled();
  });

  it('rechaza sin clave o con una clave distinta (401)', () => {
    expect(() => run({})).toThrow(expect.objectContaining({ statusCode: 401 }));
    expect(() => run({ 'x-api-key': 'otra' })).toThrow(expect.objectContaining({ statusCode: 401 }));
  });

  it('responde 503 si la integración no está configurada', () => {
    mockEnv.integration.apiKey = '';
    expect(() => run({ 'x-api-key': '' })).toThrow(expect.objectContaining({ statusCode: 503 }));
  });

  it('keysMatch compara claves de distinto largo sin fallar', () => {
    expect(keysMatch('a', 'abc')).toBe(false);
    expect(keysMatch('abc', 'abc')).toBe(true);
  });
});
