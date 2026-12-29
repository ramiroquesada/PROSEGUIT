import { AppError } from '../../middleware/error-handler.js';
import { prisma } from '../../utils/prisma.js';
import { withEquipmentLock } from '../equipment/equipment.service.js';
import { assertTicketExists, commentOnLatestMovement, isCreatingTicket, isRedmineEnabled } from '../redmine/redmine.service.js';

/**
 * Cambia el ticket de una ENTRADA ya registrada, por ejemplo si quedó en un
 * duplicado que después se rechazó. También lo cambia en lo que lo heredó: los
 * movimientos de ese paso por Mantenimiento y la entrega del equipo de reemplazo.
 * El ticket viejo no se toca en Redmine; el cambio queda en el historial.
 */
export async function changeEntradaTicket(
  historialId: number,
  data: { ticket: string; comentario?: string; comentarRedmine?: boolean },
  usuarioId: number,
) {
  const registro = await prisma.historial.findUnique({ where: { id: historialId }, select: { equipoId: true } });
  if (!registro) throw new AppError(404, 'Registro de historial no encontrado');
  await assertTicketExists(data.ticket);
  if (isCreatingTicket(historialId)) {
    throw new AppError(409, 'Se está creando el ticket en Redmine: esperá unos segundos y actualizá la página');
  }

  const { equipoId } = registro;
  const esActual = await withEquipmentLock(equipoId, async (db) => {
    const entrada = await db.historial.findUniqueOrThrow({ where: { id: historialId } });
    if (entrada.accion !== 'ENVIO_SOPORTE') throw new AppError(400, 'Sólo se puede cambiar el ticket de una ENTRADA');
    if (entrada.ticket === data.ticket) throw new AppError(400, 'La ENTRADA ya tiene ese ticket');

    // La condición evita pisar un ticket que se guardó mientras tanto
    const { count } = await db.historial.updateMany({
      where: { id: historialId, ticket: entrada.ticket, ticketPendiente: entrada.ticketPendiente },
      data: { ticket: data.ticket, ticketPendiente: false },
    });
    if (count === 0) throw new AppError(409, 'El ticket cambió mientras tanto: actualizá la página');

    // Este paso por Mantenimiento va hasta la ENTRADA siguiente
    const siguiente = await db.historial.findFirst({
      where: { equipoId, accion: 'ENVIO_SOPORTE', id: { gt: historialId } },
      orderBy: { id: 'asc' },
      select: { id: true },
    });

    const afectados = [equipoId];
    if (entrada.ticket) {
      const desdeLaEntrada = { ticket: entrada.ticket, id: { gt: historialId, ...(siguiente ? { lt: siguiente.id } : {}) } };
      await db.historial.updateMany({ where: { equipoId, ...desdeLaEntrada }, data: { ticket: data.ticket } });

      const reemplazos = await db.historial.findMany({
        where: { accion: 'ASIGNACION', metadata: { path: ['reemplazaA', 'id'], equals: equipoId }, ...desdeLaEntrada },
        select: { id: true, equipoId: true },
      });
      await db.historial.updateMany({ where: { id: { in: reemplazos.map((r) => r.id) } }, data: { ticket: data.ticket } });
      afectados.push(...reemplazos.map((r) => r.equipoId));
    }

    await db.historial.createMany({
      data: [...new Set(afectados)].map((id) => ({
        equipoId: id,
        // Sin oficina destino: no es una llegada (ver ticketDeEntradaActual)
        accion: 'EDICION' as const,
        usuarioId,
        motivo: `Ticket cambiado: ${entrada.ticket ?? 'pendiente'} → ${data.ticket}`,
        comentario: data.comentario || null,
        ticket: data.ticket,
        metadata: { cambioTicket: { historialId, antes: entrada.ticket, despues: data.ticket } },
      })),
    });

    const equipo = await db.equipo.findUniqueOrThrow({ where: { id: equipoId }, select: { oficinaId: true, oficina: { select: { tipo: true } } } });
    return !siguiente && equipo.oficina.tipo === 'MANTENIMIENTO' && equipo.oficinaId === entrada.oficinaDestinoId;
  });

  // Sólo si el equipo sigue en Mantenimiento por esta ENTRADA: comentar puede reabrir el ticket
  const redmineComentario = data.comentarRedmine && esActual && isRedmineEnabled()
    ? await commentOnLatestMovement(equipoId, 'cambioTicket')
    : null;
  return { historialId, ticket: data.ticket, redmineComentario };
}
