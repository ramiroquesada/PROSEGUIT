/**
 * API para el sistema externo de tickets (programa de Julián que conecta
 * Redmine con PROSEGUIT). Se autentica con X-Api-Key, no con usuarios.
 *
 * Flujo de las ENTRADAS sin ticket:
 *   1. El técnico hace una ENTRADA y marca "no hay ticket" → historial.ticketPendiente = true
 *   2. El sistema de tickets consulta GET /integration/pending-tickets
 *   3. Crea el ticket en Redmine y devuelve el número con PUT /integration/history/:id/ticket
 */
import type { Prisma } from '@prisma/client';
import { prisma } from '../../utils/prisma.js';
import { AppError } from '../../middleware/error-handler.js';
import { RUTA_OFICINA } from '../locations/locations.service.js';
import { estadoPorOficina } from '../../utils/equipment-status.js';

export const MAX_PENDIENTES = 200;

interface OficinaConRuta {
  id: number;
  nombre: string;
  seccion: { nombre: string; edificio: { nombre: string; ciudad: { nombre: string } } };
}

/** Oficina con su ruta "Ciudad › Edificio › Sección › Oficina" */
export function oficinaDto(o: OficinaConRuta) {
  return {
    id: o.id,
    nombre: o.nombre,
    ruta: [o.seccion.edificio.ciudad.nombre, o.seccion.edificio.nombre, o.seccion.nombre, o.nombre].join(' › '),
  };
}

/** Mismo criterio que resolveEstado: NUEVO, PRESTADO y EN_SERVICIO_EXTERNO salen de la base. */
function estadoActual(estado: string, tipoOficina: string) {
  return ['NUEVO', 'PRESTADO', 'EN_SERVICIO_EXTERNO'].includes(estado) ? estado : estadoPorOficina(tipoOficina);
}

export const PENDIENTE_INCLUDE = {
  usuario: { select: { nombre: true, ficha: true } },
  oficinaOrigen: { include: RUTA_OFICINA },
  equipo: {
    include: {
      tipoEquipo: { select: { nombre: true } },
      oficinaAsignada: { include: RUTA_OFICINA },
    },
  },
} satisfies Prisma.HistorialInclude;

export type HistorialPendiente = Prisma.HistorialGetPayload<{ include: typeof PENDIENTE_INCLUDE }>;

export function pendienteDto(h: HistorialPendiente) {
  return {
    historialId: h.id,
    fecha: h.fecha,
    accion: h.accion,
    motivo: h.motivo,
    comentario: h.comentario,
    tecnico: h.usuario,
    equipo: {
      id: h.equipo.id,
      serie: h.equipo.serie,
      tipo: h.equipo.tipoEquipo.nombre,
      modelo: h.equipo.modelo,
      matricula: h.equipo.matricula,
      ip: h.equipo.ip,
    },
    /** De dónde salió el equipo al entrar a Mantenimiento */
    oficinaOrigen: h.oficinaOrigen ? oficinaDto(h.oficinaOrigen) : null,
    /** Oficina a la que pertenece el equipo */
    oficinaAsignada: oficinaDto(h.equipo.oficinaAsignada),
  };
}

/** ENTRADAS registradas sin ticket, de la más vieja a la más nueva. */
export async function listPendingTickets() {
  const registros = await prisma.historial.findMany({
    where: { ticketPendiente: true },
    include: PENDIENTE_INCLUDE,
    orderBy: [{ fecha: 'asc' }, { id: 'asc' }],
    take: MAX_PENDIENTES,
  });
  return { data: registros.map(pendienteDto) };
}

/**
 * Guarda el número de ticket que creó el sistema de tickets y saca el registro
 * de pendientes. Repetir el mismo pedido no falla (devuelve lo mismo); un
 * número distinto sobre un registro que ya tiene ticket da 409.
 */
export async function setTicket(historialId: number, ticket: string, origen: 'integracion' | 'redmine' = 'integracion'): Promise<{ historialId: number; ticket: string; ticketPendiente: false }> {
  const actual = await prisma.historial.findUnique({ where: { id: historialId } });
  if (!actual) throw new AppError(404, 'Registro de historial no encontrado');

  if (!actual.ticketPendiente) {
    if (actual.ticket === ticket) return { historialId, ticket, ticketPendiente: false };
    throw new AppError(
      409,
      actual.ticket
        ? `El registro ya tiene el ticket ${actual.ticket}`
        : 'El registro no está esperando un ticket',
    );
  }

  const metadata = (actual.metadata && typeof actual.metadata === 'object' && !Array.isArray(actual.metadata))
    ? actual.metadata as Prisma.JsonObject
    : {};

  // La condición ticketPendiente evita pisar a otro pedido que llegó al mismo tiempo
  const { count } = await prisma.historial.updateMany({
    where: { id: historialId, ticketPendiente: true },
    data: {
      ticket,
      ticketPendiente: false,
      metadata: {
        ...metadata,
        [origen === 'redmine' ? 'ticketPorRedmine' : 'ticketPorIntegracion']: { fecha: new Date().toISOString() },
      },
    },
  });

  if (count === 0) return setTicket(historialId, ticket, origen);
  return { historialId, ticket, ticketPendiente: false };
}

/** Ficha resumida de un equipo por número de serie, con sus últimos movimientos. */
export async function getEquipmentBySerie(serie: number) {
  const equipo = await prisma.equipo.findUnique({
    where: { serie },
    include: {
      tipoEquipo: { select: { nombre: true } },
      oficina: { include: RUTA_OFICINA },
      oficinaAsignada: { include: RUTA_OFICINA },
      historial: {
        orderBy: { fecha: 'desc' },
        take: 50,
        select: {
          id: true, fecha: true, accion: true, motivo: true, comentario: true,
          ticket: true, ticketPendiente: true,
          usuario: { select: { nombre: true, ficha: true } },
        },
      },
    },
  });
  if (!equipo) throw new AppError(404, 'No hay un equipo con esa serie');

  return {
    id: equipo.id,
    serie: equipo.serie,
    tipo: equipo.tipoEquipo.nombre,
    modelo: equipo.modelo,
    matricula: equipo.matricula,
    ip: equipo.ip,
    mac: equipo.mac,
    estado: estadoActual(equipo.estado, equipo.oficina.tipo),
    ubicacionActual: oficinaDto(equipo.oficina),
    oficinaAsignada: oficinaDto(equipo.oficinaAsignada),
    historial: equipo.historial,
  };
}

/** Registros del historial con ese número de ticket exacto. */
export async function findByTicket(ticket: string) {
  const registros = await prisma.historial.findMany({
    where: { ticket },
    orderBy: { fecha: 'desc' },
    take: 100,
    select: {
      id: true, fecha: true, accion: true, motivo: true, comentario: true,
      usuario: { select: { nombre: true, ficha: true } },
      equipo: { select: { id: true, serie: true, modelo: true, tipoEquipo: { select: { nombre: true } } } },
    },
  });
  return { data: registros };
}
