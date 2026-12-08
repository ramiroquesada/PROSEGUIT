import type { AccionTipo, Prisma } from '@prisma/client';
import { prisma } from '../../utils/prisma.js';
import { paginatedResult, type PaginationParams } from '../../utils/pagination.js';
import { positiveInt } from '../../utils/query-params.js';

interface HistoryFilters {
  equipoId?: number;
  accion?: AccionTipo;
  usuarioId?: number;
  desde?: Date;
  hasta?: Date;
  search?: string;
}

/** Arma el where del historial (exportado para poder testearlo sin base) */
export function buildHistoryWhere(filters: HistoryFilters): Prisma.HistorialWhereInput {
  const where: Prisma.HistorialWhereInput = {};

  if (filters.equipoId) where.equipoId = filters.equipoId;
  if (filters.accion) where.accion = filters.accion;
  if (filters.usuarioId) where.usuarioId = filters.usuarioId;

  if (filters.desde || filters.hasta) {
    where.fecha = {
      ...(filters.desde ? { gte: filters.desde } : {}),
      ...(filters.hasta ? { lte: filters.hasta } : {}),
    };
  }

  if (filters.search) {
    // El buscador dice "Serie, motivo…": un número busca también la serie exacta
    const serie = positiveInt(filters.search);
    where.OR = [
      { motivo: { contains: filters.search, mode: 'insensitive' } },
      { comentario: { contains: filters.search, mode: 'insensitive' } },
      { ticket: { contains: filters.search, mode: 'insensitive' } },
      ...(serie ? [{ equipo: { serie } }] : []),
    ];
  }

  return where;
}

export async function listHistory(pagination: PaginationParams, filters: HistoryFilters) {
  const where = buildHistoryWhere(filters);

  const [data, total] = await Promise.all([
    prisma.historial.findMany({
      where,
      include: {
        equipo: { select: { id: true, serie: true, modelo: true, tipoEquipo: { select: { nombre: true } } } },
        usuario: { select: { id: true, nombre: true, ficha: true } },
        oficinaOrigen: { select: { id: true, nombre: true } },
        oficinaDestino: { select: { id: true, nombre: true } },
      },
      orderBy: { fecha: 'desc' },
      skip: (pagination.page - 1) * pagination.limit,
      take: pagination.limit,
    }),
    prisma.historial.count({ where }),
  ]);

  return paginatedResult(data, total, pagination);
}

export async function getEquipmentHistory(equipoId: number) {
  return prisma.historial.findMany({
    where: { equipoId },
    include: {
      usuario: { select: { id: true, nombre: true, ficha: true } },
      oficinaOrigen: { select: { id: true, nombre: true } },
      oficinaDestino: { select: { id: true, nombre: true } },
    },
    orderBy: { fecha: 'desc' },
  });
}
