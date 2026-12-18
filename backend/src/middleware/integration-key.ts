import { createHash, timingSafeEqual } from 'crypto';
import type { Request, Response, NextFunction } from 'express';
import { env } from '../config/env.js';
import { AppError } from './error-handler.js';

/** Compara en tiempo constante (los hash igualan el largo). */
export function keysMatch(received: string, expected: string): boolean {
  const a = createHash('sha256').update(received).digest();
  const b = createHash('sha256').update(expected).digest();
  return timingSafeEqual(a, b);
}

/**
 * Autenticación del sistema externo de tickets (Redmine): manda la clave en el
 * encabezado `X-Api-Key`. Sin INTEGRATION_API_KEY configurada la integración
 * está apagada y responde 503.
 */
export function integrationKeyMiddleware(req: Request, _res: Response, next: NextFunction): void {
  const expected = env.integration.apiKey;
  if (!expected) {
    throw new AppError(503, 'La integración no está habilitada en este servidor');
  }

  const received = req.headers['x-api-key'];
  if (typeof received !== 'string' || !received || !keysMatch(received, expected)) {
    throw new AppError(401, 'Clave de integración inválida');
  }

  next();
}
