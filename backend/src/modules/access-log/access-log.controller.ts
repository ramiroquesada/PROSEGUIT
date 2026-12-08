import type { Request, Response } from 'express';
import { EventoAcceso } from '@prisma/client';
import * as accessLogService from './access-log.service.js';
import { parsePagination } from '../../utils/pagination.js';
import { parseDayRange } from '../../utils/day-range.js';
import { enumValue, positiveInt } from '../../utils/query-params.js';

export async function listHandler(req: Request, res: Response) {
  const pagination = parsePagination(req.query);
  const filters = {
    evento: enumValue(req.query.evento, EventoAcceso),
    ficha: positiveInt(req.query.ficha),
    ...parseDayRange(req.query.desde, req.query.hasta),
  };
  res.json(await accessLogService.listAccess(pagination, filters));
}

export async function summaryHandler(_req: Request, res: Response) {
  res.json(await accessLogService.getSummary());
}
