import { describe, expect, it, vi } from 'vitest';
import multer from 'multer';
import type { Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import { AppError, errorHandler } from './error-handler.js';

function run(err: Error) {
  const res = { status: vi.fn(), json: vi.fn() };
  res.status.mockReturnValue(res);
  errorHandler(err, { requestId: 'test' } as Request, res as unknown as Response, vi.fn());
  return { status: res.status.mock.calls[0][0], body: res.json.mock.calls[0][0] };
}

describe('errorHandler', () => {
  // Antes una foto de más del límite devolvía 500 "Error interno del servidor"
  it('answers 413 with a clear message when the upload is too large', () => {
    const { status, body } = run(new multer.MulterError('LIMIT_FILE_SIZE', 'image'));
    expect(status).toBe(413);
    expect(body.error).toMatch(/demasiado grande/);
  });

  it('answers 400 for other upload errors', () => {
    const { status } = run(new multer.MulterError('LIMIT_UNEXPECTED_FILE', 'otro'));
    expect(status).toBe(400);
  });

  it('keeps the status of an AppError, as the image fileFilter uses', () => {
    const { status, body } = run(new AppError(400, 'Formato no soportado'));
    expect(status).toBe(400);
    expect(body.error).toBe('Formato no soportado');
  });

  const prismaError = (code: string, meta?: Record<string, unknown>) =>
    new Prisma.PrismaClientKnownRequestError('boom', { code, clientVersion: 'test', meta });

  it('un valor repetido (P2002) responde 409 nombrando el campo', () => {
    const { status, body } = run(prismaError('P2002', { target: ['matricula'] }));
    expect(status).toBe(409);
    expect(body.error).toMatch(/matrícula/);
  });

  it('una restricción de clave foránea (P2003) responde 409', () => {
    expect(run(prismaError('P2003')).status).toBe(409);
  });

  it('un registro inexistente (P2025) responde 404', () => {
    expect(run(prismaError('P2025')).status).toBe(404);
  });

  it('un error de validación de Prisma (p. ej. id NaN) responde 400', () => {
    const err = new Prisma.PrismaClientValidationError('Argument id: Got invalid value NaN', { clientVersion: 'test' });
    expect(run(err).status).toBe(400);
  });

  it('un JSON mal formado responde 400', () => {
    const err = Object.assign(new SyntaxError('Unexpected token'), { type: 'entity.parse.failed' });
    expect(run(err).status).toBe(400);
  });
});
