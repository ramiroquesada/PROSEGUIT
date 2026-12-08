import type { Request, Response, NextFunction } from 'express';
import multer from 'multer';
import { Prisma } from '@prisma/client';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';

export class AppError extends Error {
  constructor(
    public statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

/** Nombres legibles de los campos únicos más comunes, para el mensaje de duplicado */
const FIELD_LABEL: Record<string, string> = {
  serie: 'número de serie',
  matricula: 'matrícula',
  ficha: 'ficha',
  nombre: 'nombre',
  email: 'email',
};

/**
 * Traduce los errores conocidos de Prisma a respuestas de cliente en lugar de 500:
 * - P2002 unicidad → 409, P2003 clave foránea → 409, P2025 no encontrado → 404
 * - Errores de validación (p. ej. un id NaN en la URL) → 400
 */
export function mapPrismaError(err: unknown): { status: number; message: string; code: string } | null {
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    switch (err.code) {
      case 'P2002': {
        const target = err.meta?.target;
        const fields = (Array.isArray(target) ? target : typeof target === 'string' ? [target] : [])
          .map((f) => FIELD_LABEL[String(f)] ?? String(f));
        const detalle = fields.length ? ` (${fields.join(', ')})` : '';
        return { status: 409, code: err.code, message: `Ya existe un registro con ese valor${detalle}` };
      }
      case 'P2003':
        return { status: 409, code: err.code, message: 'No se puede completar: hay registros relacionados que lo impiden' };
      case 'P2025':
        return { status: 404, code: err.code, message: 'Registro no encontrado' };
    }
    return null;
  }
  if (err instanceof Prisma.PrismaClientValidationError) {
    return { status: 400, code: 'VALIDATION', message: 'Datos inválidos en el pedido' };
  }
  return null;
}

export function errorHandler(
  err: Error,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({ error: err.message });
    return;
  }

  // Errores de subida (archivo muy grande, campo inesperado): son del cliente, no del servidor
  if (err instanceof multer.MulterError) {
    const tooLarge = err.code === 'LIMIT_FILE_SIZE';
    res.status(tooLarge ? 413 : 400).json({
      error: tooLarge ? 'La imagen es demasiado grande (máximo 10 MB)' : `Error al subir el archivo: ${err.message}`,
    });
    return;
  }

  const prismaError = mapPrismaError(err);
  if (prismaError) {
    logger.warn({ err, requestId: req.requestId }, `Prisma ${prismaError.code}: ${err.message}`);
    res.status(prismaError.status).json({ error: prismaError.message });
    return;
  }

  // JSON mal formado en el body: es un error del cliente
  if ((err as { type?: string }).type === 'entity.parse.failed') {
    res.status(400).json({ error: 'El cuerpo del pedido no es JSON válido' });
    return;
  }

  logger.error({ err, requestId: req.requestId }, err.message);

  res.status(500).json({
    error: env.nodeEnv === 'production'
      ? 'Error interno del servidor'
      : err.message,
    ...(env.nodeEnv !== 'production' && { requestId: req.requestId }),
  });
}
