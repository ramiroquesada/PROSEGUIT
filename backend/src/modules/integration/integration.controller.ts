import type { Request, Response } from 'express';
import * as integrationService from './integration.service.js';
import { AppError } from '../../middleware/error-handler.js';
import { positiveInt } from '../../utils/query-params.js';

function idParam(value: unknown, mensaje: string): number {
  const id = positiveInt(value);
  if (!id) throw new AppError(400, mensaje);
  return id;
}

export async function pendingTicketsHandler(_req: Request, res: Response) {
  res.json(await integrationService.listPendingTickets());
}

export async function setTicketHandler(req: Request, res: Response) {
  const id = idParam(req.params.id, 'Id de historial inválido');
  res.json(await integrationService.setTicket(id, req.body.ticket));
}

export async function equipmentBySerieHandler(req: Request, res: Response) {
  const serie = idParam(req.params.serie, 'Número de serie inválido');
  res.json(await integrationService.getEquipmentBySerie(serie));
}

export async function ticketHandler(req: Request, res: Response) {
  const ticket = String(req.params.ticket ?? '').trim();
  if (!ticket || ticket.length > 50) throw new AppError(400, 'Número de ticket inválido');
  res.json(await integrationService.findByTicket(ticket));
}
