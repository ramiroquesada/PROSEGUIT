import type { Request, Response } from 'express';
import { AccionTipo } from '@prisma/client';
import * as historyService from './history.service.js';
import { parsePagination } from '../../utils/pagination.js';
import { sendCsv, EXPORT_LIMIT } from '../../utils/csv.js';
import { ACCION_LABEL } from '../../utils/export-labels.js';
import { parseDayRange } from '../../utils/day-range.js';
import { enumValue, nonEmptyString, positiveInt } from '../../utils/query-params.js';

function historyFilters(req: Request) {
  return {
    equipoId: positiveInt(req.query.equipoId),
    accion: enumValue(req.query.accion, AccionTipo),
    usuarioId: positiveInt(req.query.usuarioId),
    ...parseDayRange(req.query.desde, req.query.hasta),
    search: nonEmptyString(req.query.search),
  };
}

export async function listHandler(req: Request, res: Response) {
  res.json(await historyService.listHistory(parsePagination(req.query), historyFilters(req)));
}

export async function exportHandler(req: Request, res: Response) {
  const { data } = await historyService.listHistory({ page: 1, limit: EXPORT_LIMIT }, historyFilters(req));
  type Fila = (typeof data)[number];
  sendCsv<Fila>(res, 'historial', data, [
    { header: 'Fecha', value: (r) => r.fecha },
    { header: 'Acción', value: (r) => ACCION_LABEL[r.accion] ?? r.accion },
    { header: 'Serie', value: (r) => r.equipo?.serie },
    { header: 'Tipo', value: (r) => r.equipo?.tipoEquipo.nombre },
    { header: 'Modelo', value: (r) => r.equipo?.modelo },
    { header: 'Motivo', value: (r) => r.motivo },
    { header: 'Comentario', value: (r) => r.comentario },
    { header: 'Ticket', value: (r) => r.ticket },
    { header: 'Desde', value: (r) => r.oficinaOrigen?.nombre },
    { header: 'Hacia', value: (r) => r.oficinaDestino?.nombre },
    { header: 'Técnico', value: (r) => r.usuario.nombre },
    { header: 'Ficha técnico', value: (r) => r.usuario.ficha },
  ]);
}

export async function equipmentHistoryHandler(req: Request, res: Response) {
  const data = await historyService.getEquipmentHistory(Number(req.params.equipoId));
  res.json(data);
}
