import type { Request, Response } from 'express';
import * as loansService from './loans.service.js';
import { parsePagination } from '../../utils/pagination.js';
import { sendCsv, EXPORT_LIMIT, formatDiaUtc } from '../../utils/csv.js';

function loanFilters(req: Request) {
  return {
    activo: req.query.activo !== undefined ? req.query.activo === 'true' : undefined,
    equipoId: req.query.equipoId ? Number(req.query.equipoId) : undefined,
    search: req.query.search as string | undefined,
    vencidos: req.query.vencidos === 'true',
  };
}

export async function listHandler(req: Request, res: Response) {
  res.json(await loansService.listLoans(parsePagination(req.query), loanFilters(req)));
}

export async function exportHandler(req: Request, res: Response) {
  const { data } = await loansService.listLoans({ page: 1, limit: EXPORT_LIMIT }, loanFilters(req));
  type Fila = (typeof data)[number];
  const hoy = new Date().toISOString().slice(0, 10);
  sendCsv<Fila>(res, 'prestamos', data, [
    { header: 'Serie', value: (r) => r.equipo.serie },
    { header: 'Tipo', value: (r) => r.equipo.tipoEquipo.nombre },
    { header: 'Modelo', value: (r) => r.equipo.modelo },
    { header: 'Ficha', value: (r) => r.solicitanteFicha },
    { header: 'Funcionario', value: (r) => r.solicitante?.nombre },
    { header: 'Destino', value: (r) => r.oficinaDestino.nombre },
    { header: 'Técnico', value: (r) => r.tecnico.nombre },
    { header: 'Fecha préstamo', value: (r) => r.fechaPrestamo },
    { header: 'Devolución prevista', value: (r) => (r.fechaDevolucionPrevista ? formatDiaUtc(r.fechaDevolucionPrevista) : '') },
    { header: 'Fecha devolución', value: (r) => r.fechaDevolucion },
    { header: 'Devuelto por', value: (r) => r.devueltoPor?.nombre },
    { header: 'Estado', value: (r) => (!r.activo ? 'Devuelto' : r.fechaDevolucionPrevista && r.fechaDevolucionPrevista.toISOString().slice(0, 10) < hoy ? 'Vencido' : 'Activo') },
    { header: 'Motivo', value: (r) => r.motivo },
  ]);
}

export async function funcionarioHandler(req: Request, res: Response) {
  res.json(await loansService.getFuncionario(Number(req.params.ficha)));
}

export async function createHandler(req: Request, res: Response) {
  const prestamo = await loansService.createLoan(req.body, req.user!.userId);
  res.status(201).json(prestamo);
}

export async function returnHandler(req: Request, res: Response) {
  const prestamo = await loansService.returnLoan(
    Number(req.params.id),
    req.body,
    req.user!.userId,
  );
  res.json(prestamo);
}
