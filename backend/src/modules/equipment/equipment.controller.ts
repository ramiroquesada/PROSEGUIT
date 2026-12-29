import type { Request, Response } from 'express';
import * as equipmentService from './equipment.service.js';
import { parsePagination } from '../../utils/pagination.js';
import { sendCsv, EXPORT_LIMIT, formatFechaUy, formatDiaUtc } from '../../utils/csv.js';
import { estadoReal, CONDICION_LABEL, ETAPA_LABEL } from '../../utils/export-labels.js';
import {
  assertTicketExists, commentOnLatestMovement, createTicketForLatestEntrada, ensureTicketForCurrentEntrada,
  isRedmineEnabled, type MovimientoComentado,
} from '../redmine/redmine.service.js';

export async function listHandler(req: Request, res: Response) {
  const result = await equipmentService.listEquipment(parsePagination(req.query), equipmentFilters(req));
  res.json(result);
}

/** Mismo listado y filtros que la pantalla Equipos, completo y en CSV. */
export async function exportHandler(req: Request, res: Response) {
  const { data } = await equipmentService.listEquipment({ page: 1, limit: EXPORT_LIMIT }, equipmentFilters(req));
  type Fila = (typeof data)[number];
  const dia = (d: Date | null) => (d ? formatDiaUtc(d) : '');
  sendCsv<Fila>(res, 'equipos', data, [
    { header: 'Serie', value: (r) => r.serie },
    { header: 'Tipo', value: (r) => r.tipoEquipo.nombre },
    { header: 'Modelo', value: (r) => r.modelo || r.template?.nombre },
    { header: 'Estado', value: (r) => estadoReal(r.estado, r.oficina.tipo) },
    { header: 'Condición', value: (r) => (r.condicion ? CONDICION_LABEL[r.condicion] : '') },
    { header: 'Ciudad', value: (r) => r.oficina.seccion.edificio.ciudad.nombre },
    { header: 'Edificio', value: (r) => r.oficina.seccion.edificio.nombre },
    { header: 'Sección', value: (r) => r.oficina.seccion.nombre },
    { header: 'Ubicación actual', value: (r) => r.oficina.nombre },
    { header: 'Oficina asignada', value: (r) => r.oficinaAsignada.nombre },
    { header: 'Matrícula', value: (r) => r.matricula },
    { header: 'Nº inventario', value: (r) => r.nroInventario },
    { header: 'IP', value: (r) => r.ip },
    { header: 'MAC', value: (r) => r.mac },
    { header: 'Asignado a', value: (r) => r.asignadoA },
    { header: 'Proveedor', value: (r) => r.proveedor },
    { header: 'Fecha de compra', value: (r) => dia(r.fechaAdquisicion) },
    { header: 'Garantía hasta', value: (r) => dia(r.garantiaHasta) },
    { header: 'Fin de vida', value: (r) => dia(r.fechaFinVida) },
    { header: 'Observación', value: (r) => r.observacion },
  ]);
}

export async function exportStockHandler(_req: Request, res: Response) {
  const data = await equipmentService.listStock();
  type Fila = (typeof data)[number];
  const dias = (d: Date | null) => (d ? Math.max(0, Math.floor((Date.now() - d.getTime()) / 86_400_000)) : '');
  sendCsv<Fila>(res, 'stock', data, [
    { header: 'Serie', value: (r) => r.serie },
    { header: 'Tipo', value: (r) => r.tipoEquipo.nombre },
    { header: 'Modelo', value: (r) => r.modelo || r.template?.nombre },
    { header: 'Origen', value: (r) => (r.estado === 'NUEVO' ? 'Nuevo' : 'Usado') },
    { header: 'Condición', value: (r) => (r.condicion ? CONDICION_LABEL[r.condicion] : '') },
    { header: 'Etapa', value: (r) => ETAPA_LABEL[r.stockEtapa ?? 'LISTO'] },
    { header: 'En stock desde', value: (r) => (r.stockDesde ? formatFechaUy(r.stockDesde, false) : '') },
    { header: 'Días en stock', value: (r) => dias(r.stockDesde) },
    { header: 'Garantía hasta', value: (r) => (r.garantiaHasta ? formatDiaUtc(r.garantiaHasta) : '') },
    { header: 'Reservado para', value: (r) => r.reservadoPara?.nombre },
    { header: 'Nota de la reserva', value: (r) => r.reservadoNota },
  ]);
}

function equipmentFilters(req: Request) {
  const sortByRaw = req.query.sortBy as string | undefined;
  const sortBy: 'serie' | 'modelo' | 'tipo' | undefined =
    (sortByRaw === 'serie' || sortByRaw === 'modelo' || sortByRaw === 'tipo') ? sortByRaw : undefined;
  const sortDirRaw = req.query.sortDir as string | undefined;
  const sortDir: 'asc' | 'desc' | undefined =
    (sortDirRaw === 'asc' || sortDirRaw === 'desc') ? sortDirRaw : undefined;

  return {
    tipoEquipoId: req.query.tipoEquipoId ? Number(req.query.tipoEquipoId) : undefined,
    estado: req.query.estado as string | undefined,
    oficinaId: req.query.oficinaId ? Number(req.query.oficinaId) : undefined,
    ciudadId: req.query.ciudadId ? Number(req.query.ciudadId) : undefined,
    edificioId: req.query.edificioId ? Number(req.query.edificioId) : undefined,
    seccionId: req.query.seccionId ? Number(req.query.seccionId) : undefined,
    search: req.query.search as string | undefined,
    sortBy,
    sortDir,
  };
}

export async function getByIdHandler(req: Request, res: Response) {
  const equipo = await equipmentService.getEquipmentById(Number(req.params.id));
  res.json(equipo);
}

export async function createHandler(req: Request, res: Response) {
  const reparacion = req.body.reparacion as
    | { ticket?: string; sinTicket?: boolean; comentarRedmine?: boolean }
    | undefined;
  if (reparacion && isRedmineEnabled()) await assertTicketExists(reparacion.ticket);

  const equipo = await equipmentService.createEquipment(req.body, req.user!.userId);
  if (!reparacion) {
    res.status(201).json(equipo);
    return;
  }

  // Vino a reparar: su ENTRADA se trata como cualquier otra (ticket en Redmine)
  const redmineTicket = reparacion.sinTicket === true && isRedmineEnabled()
    ? await createTicketForLatestEntrada(equipo.id)
    : null;
  const redmineComentario = reparacion.ticket && reparacion.comentarRedmine === true && isRedmineEnabled()
    ? await commentOnLatestMovement(equipo.id, 'entrada')
    : null;
  res.status(201).json({ ...equipo, redmineTicket, redmineComentario });
}

export async function updateHandler(req: Request, res: Response) {
  const equipo = await equipmentService.updateEquipment(
    Number(req.params.id),
    req.body,
    req.user!.userId,
  );
  res.json(equipo);
}

/**
 * Acción de equipo con Redmine: verifica que el ticket escrito exista, crea
 * antes el ticket pendiente de la ENTRADA (así la acción lo hereda) y, si se
 * pidió, deja el comentario en el ticket. Sin Redmine configurado no hace nada.
 */
async function conRedmine<T extends object>(
  req: Request,
  tipo: MovimientoComentado | ((equipo: T) => MovimientoComentado),
  accion: (id: number) => Promise<T>,
) {
  const id = Number(req.params.id);
  const comentar = req.body.comentarRedmine === true && isRedmineEnabled();
  if (isRedmineEnabled()) {
    await assertTicketExists(req.body.ticket);
    if (comentar) await ensureTicketForCurrentEntrada(id);
  }
  const equipo = await accion(id);
  const redmineComentario = comentar
    ? await commentOnLatestMovement(id, typeof tipo === 'function' ? tipo(equipo) : tipo)
    : null;
  return { ...equipo, redmineComentario };
}

export async function transferHandler(req: Request, res: Response) {
  // En Mantenimiento cambia la oficina asignada; desde Stock entrega el equipo
  // (por ejemplo, de reemplazo de otro que está en Mantenimiento con ticket).
  res.json(await conRedmine(
    req,
    (equipo: { oficina: { tipo: string } }) => (equipo.oficina.tipo === 'MANTENIMIENTO' ? 'cambioAsignada' : 'asignacion'),
    (id) => equipmentService.transferEquipment(id, req.body, req.user!.userId),
  ));
}

export async function sendToSupportHandler(req: Request, res: Response) {
  const result = await conRedmine(
    req,
    'entrada',
    (id) => equipmentService.sendToSupport(id, req.body, req.user!.userId),
  );
  // Sin ticket: PROSEGUIT lo crea en Redmine. Si Redmine falla, la ENTRADA ya
  // quedó registrada y el ticket queda pendiente para el reintento.
  const redmineTicket = req.body.sinTicket === true && isRedmineEnabled()
    ? await createTicketForLatestEntrada(result.id)
    : null;
  res.json({ ...result, redmineTicket });
}

export async function exitHandler(req: Request, res: Response) {
  res.json(await conRedmine(req, 'salida', (id) => equipmentService.exitEquipment(id, req.body, req.user!.userId)));
}

export async function sendToServiceHandler(req: Request, res: Response) {
  res.json(await conRedmine(req, 'envioService', (id) => equipmentService.sendToService(id, req.body, req.user!.userId)));
}

export async function returnFromServiceHandler(req: Request, res: Response) {
  res.json(await conRedmine(req, 'retornoService', (id) => equipmentService.returnFromService(id, req.body, req.user!.userId)));
}

/** Equipos de una oficina que están en Mantenimiento, con el ticket de su ENTRADA (para reemplazos) */
export async function maintenanceTicketsHandler(req: Request, res: Response) {
  const oficinaId = Number(req.query.oficinaId);
  if (!Number.isInteger(oficinaId) || oficinaId <= 0) {
    res.status(400).json({ error: 'oficinaId inválido' });
    return;
  }
  res.json(await equipmentService.getMaintenanceTicketsForOffice(oficinaId));
}

export async function typesHandler(_req: Request, res: Response) {
  const tipos = await equipmentService.getEquipmentTypes();
  res.json(tipos);
}

export async function nextSerieHandler(_req: Request, res: Response) {
  const nextSerie = await equipmentService.getNextSerie();
  res.json({ nextSerie });
}

export async function uploadImageHandler(req: Request, res: Response) {
  if (!req.file) {
    res.status(400).json({ error: 'No se recibió ningún archivo' });
    return;
  }
  const descripcion = typeof req.body.descripcion === 'string' && req.body.descripcion.trim()
    ? req.body.descripcion.trim()
    : undefined;
  const imagen = await equipmentService.saveEquipmentImage(
    Number(req.params.id),
    req.file.path,
    req.user!.userId,
    descripcion,
  );
  res.status(201).json({ imagen });
}

export async function deleteImageHandler(req: Request, res: Response) {
  await equipmentService.deleteEquipmentImage(
    Number(req.params.id),
    Number(req.params.imageId),
    req.user!.userId,
  );
  res.json({ message: 'Imagen eliminada' });
}

export async function updateImageDescriptionHandler(req: Request, res: Response) {
  const descripcion = typeof req.body.descripcion === 'string' && req.body.descripcion.trim()
    ? req.body.descripcion.trim()
    : null;
  const imagen = await equipmentService.updateImageDescription(
    Number(req.params.id),
    Number(req.params.imageId),
    descripcion,
    req.user!.userId,
  );
  res.json({ imagen });
}

export async function stockHandler(_req: Request, res: Response) {
  const equipos = await equipmentService.listStock();
  res.json(equipos);
}

export async function stockStageHandler(req: Request, res: Response) {
  const equipo = await equipmentService.setStockStage(
    Number(req.params.id),
    req.body,
    req.user!.userId,
  );
  res.json(equipo);
}

export async function stockReservationHandler(req: Request, res: Response) {
  const equipo = await equipmentService.setStockReservation(
    Number(req.params.id),
    req.body,
    req.user!.userId,
  );
  res.json(equipo);
}

export async function sendToDepositHandler(req: Request, res: Response) {
  res.json(await conRedmine(req, 'paseADeposito', (id) => equipmentService.sendToDeposit(id, req.body, req.user!.userId)));
}

export async function markForDepositHandler(req: Request, res: Response) {
  res.json(await conRedmine(req, 'marcaDeposito', (id) => equipmentService.markForDeposit(id, req.body, req.user!.userId)));
}

export async function unmarkForDepositHandler(req: Request, res: Response) {
  res.json(await equipmentService.unmarkForDeposit(Number(req.params.id), req.user!.userId));
}

export async function depositQueueHandler(_req: Request, res: Response) {
  res.json(await equipmentService.listMarkedForDeposit());
}

/** Lleva los marcados al Depósito. No comenta en Redmine: ya se avisó al marcarlos. */
export async function sendMarkedToDepositHandler(req: Request, res: Response) {
  res.json(await equipmentService.sendMarkedToDeposit(req.body.ids, req.body.comentario, req.user!.userId));
}

export async function sendToStockHandler(req: Request, res: Response) {
  res.json(await conRedmine(req, 'paseAStock', (id) => equipmentService.sendToStock(id, req.body, req.user!.userId)));
}
