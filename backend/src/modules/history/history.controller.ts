import type { Request, Response } from 'express';
import { AccionTipo } from '@prisma/client';
import * as historyService from './history.service.js';
import { parsePagination } from '../../utils/pagination.js';
import { parseDayRange } from '../../utils/day-range.js';
import { enumValue, nonEmptyString, positiveInt } from '../../utils/query-params.js';

export async function listHandler(req: Request, res: Response) {
  const pagination = parsePagination(req.query);
  const filters = {
    equipoId: positiveInt(req.query.equipoId),
    accion: enumValue(req.query.accion, AccionTipo),
    usuarioId: positiveInt(req.query.usuarioId),
    ...parseDayRange(req.query.desde, req.query.hasta),
    search: nonEmptyString(req.query.search),
  };

  const result = await historyService.listHistory(pagination, filters);
  res.json(result);
}

export async function equipmentHistoryHandler(req: Request, res: Response) {
  const data = await historyService.getEquipmentHistory(Number(req.params.equipoId));
  res.json(data);
}
