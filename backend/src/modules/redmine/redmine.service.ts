/**
 * Creación automática de tickets en Redmine.
 *
 * Cuando un técnico registra una ENTRADA y marca "No hay ticket", el registro
 * del historial queda ticketPendiente. PROSEGUIT crea el issue en Redmine con
 * el usuario propio de PROSEGUIT y guarda el número en ese registro.
 *
 * - Si Redmine falla, la ENTRADA no se ve afectada: queda pendiente y se
 *   reintenta sola cada REINTENTO_MS, o a mano con el botón de la ficha.
 * - Para no crear el mismo ticket dos veces (por ejemplo, si Redmine lo creó
 *   pero la respuesta no llegó), el asunto lleva una marca "[PROSEGUIT E<id>]"
 *   y antes de crear se busca un issue con esa marca.
 */
import type { Prisma } from '@prisma/client';
import { prisma } from '../../utils/prisma.js';
import { RUTA_OFICINA } from '../locations/locations.service.js';
import { env } from '../../config/env.js';
import { logger } from '../../utils/logger.js';
import { AppError } from '../../middleware/error-handler.js';
import { ACCION_LABEL } from '../../utils/export-labels.js';
import { PENDIENTE_INCLUDE, oficinaDto, setTicket, type HistorialPendiente } from '../integration/integration.service.js';
import { createRedmineClient, RedmineError, type IssueReciente, type NuevoIssue, type RedmineClient } from './redmine.client.js';

const ASUNTO_MAX = 255;
export const REINTENTO_MS = 10 * 60_000;
export const REINTENTO_LOTE = 20;
export const TICKETS_RECIENTES = 10;

let client: RedmineClient | null = env.redmine.enabled ? createRedmineClient(env.redmine) : null;
let appPublicUrl = env.appPublicUrl;
/** Estado en el que PROSEGUIT reabre un ticket cerrado (por defecto 2, En curso) */
let estadoReabierto = env.redmine.reopenStatusId;
/** Estado en el que queda un ticket cerrado cuando el trabajo terminó (por defecto 3, Resuelta) */
let estadoResuelto = env.redmine.resolvedStatusId;

/** Sólo para tests */
export function configureRedmineForTests(nuevo: RedmineClient | null, url = '', reabrirEn = 2, resolverEn = 3) {
  client = nuevo;
  appPublicUrl = url;
  estadoReabierto = reabrirEn;
  estadoResuelto = resolverEn;
  enCurso.clear();
}

export function isRedmineEnabled() {
  return client !== null;
}

/** Últimos tickets que llegaron a Redmine, para elegir uno sin salir de PROSEGUIT */
export async function listRecentTickets(): Promise<IssueReciente[]> {
  if (!client) throw new AppError(503, 'Redmine no está configurado');
  try {
    return await client.listRecentIssues(TICKETS_RECIENTES);
  } catch (error) {
    if (error instanceof RedmineError) throw new AppError(502, `No se pudieron traer los tickets: ${error.message}`);
    throw error;
  }
}

export function marcaRegistro(historialId: number) {
  return `[PROSEGUIT E${historialId}]`;
}

const fechaUy = new Intl.DateTimeFormat('es-UY', {
  timeZone: 'America/Montevideo',
  day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
});

/** Asunto y descripción del ticket para una ENTRADA sin ticket */
export function buildIssue(h: HistorialPendiente, urlApp = appPublicUrl): NuevoIssue {
  const { equipo } = h;
  const asignada = oficinaDto(equipo.oficinaAsignada);
  const origen = h.oficinaOrigen ? oficinaDto(h.oficinaOrigen) : null;
  const marca = marcaRegistro(h.id);

  let asunto = `Entrada a Mantenimiento: ${equipo.tipoEquipo.nombre} serie ${equipo.serie} (${asignada.nombre}) - ${h.motivo}`
    .replace(/\s+/g, ' ').trim();
  const lugar = ASUNTO_MAX - marca.length - 1;
  if (asunto.length > lugar) asunto = `${asunto.slice(0, lugar - 1).trimEnd()}…`;

  const lineas = [
    'Equipo enviado a Mantenimiento desde PROSEGUIT sin ticket relacionado.',
    '',
    `Serie: ${equipo.serie}`,
    `Tipo: ${equipo.tipoEquipo.nombre}`,
    equipo.modelo ? `Modelo: ${equipo.modelo}` : null,
    equipo.matricula ? `Matrícula: ${equipo.matricula}` : null,
    equipo.ip ? `IP: ${equipo.ip}` : null,
    `Oficina: ${asignada.ruta}`,
    origen && origen.id !== asignada.id ? `Estaba en: ${origen.ruta}` : null,
    '',
    `Motivo: ${h.motivo}`,
    h.comentario ? `Comentario: ${h.comentario}` : null,
    `Técnico: ${h.usuario.nombre} (ficha ${h.usuario.ficha})`,
    `Fecha: ${fechaUy.format(h.fecha)}`,
    urlApp ? `Ficha en PROSEGUIT: ${urlApp}/equipos/${equipo.id}` : null,
  ];

  return {
    subject: `${asunto} ${marca}`,
    description: lineas.filter((l): l is string => l !== null).join('\n'),
  };
}

const enCurso = new Map<number, Promise<string>>();

/**
 * Crea (o recupera) el ticket de Redmine de un registro pendiente y lo guarda.
 * Devuelve el número. Si el registro ya tiene ticket, devuelve ese.
 */
export function createTicketForHistory(historialId: number): Promise<string> {
  if (!client) {
    return Promise.reject(new AppError(503, 'La creación de tickets en Redmine no está configurada'));
  }
  // Dos pedidos a la vez para el mismo registro comparten el mismo intento
  const actual = enCurso.get(historialId);
  if (actual) return actual;

  const intento = crearTicket(client, historialId).finally(() => enCurso.delete(historialId));
  enCurso.set(historialId, intento);
  return intento;
}

/** Si en este momento se está creando el ticket de ese registro */
export function isCreatingTicket(historialId: number) {
  return enCurso.has(historialId);
}

async function crearTicket(redmine: RedmineClient, historialId: number): Promise<string> {
  const h = await prisma.historial.findUnique({ where: { id: historialId }, include: PENDIENTE_INCLUDE });
  if (!h) throw new AppError(404, 'Registro de historial no encontrado');
  if (!h.ticketPendiente) {
    if (h.ticket) return h.ticket;
    throw new AppError(409, 'El registro no está esperando un ticket');
  }

  // Ticket creado tarde (Redmine estuvo caído): avisar si el equipo ya salió de Mantenimiento
  const salida = h.oficinaDestinoId
    ? await prisma.historial.findFirst({
      where: { equipoId: h.equipoId, id: { gt: h.id }, oficinaOrigenId: h.oficinaDestinoId, accion: { not: 'ENVIO_SERVICIO_EXTERNO' } },
      orderBy: { id: 'asc' },
      select: { fecha: true },
    })
    : null;

  let numero: number;
  try {
    numero = await redmine.findIssueBySubject(marcaRegistro(h.id)) ?? await (async () => {
      const issue = buildIssue(h);
      if (salida) {
        issue.description += `\n\nAtención: el ticket se creó tarde; el equipo ya salió de Mantenimiento el ${fechaUy.format(salida.fecha)}.`;
      }
      return redmine.createIssue(issue);
    })();
  } catch (error) {
    if (error instanceof RedmineError) throw new AppError(502, `No se pudo crear el ticket: ${error.message}`);
    throw error;
  }

  const { ticket } = await setTicket(h.id, String(numero), 'redmine');
  logger.info({ historialId: h.id, ticket, serie: h.equipo.serie }, 'Ticket creado en Redmine');
  return ticket;
}

/** Igual que createTicketForHistory, pero nunca falla: devuelve null y lo deja en el log. */
export async function tryCreateTicketForHistory(historialId: number): Promise<string | null> {
  try {
    return await createTicketForHistory(historialId);
  } catch (error) {
    logger.warn({ historialId, err: error instanceof Error ? error.message : error }, 'No se pudo crear el ticket en Redmine; queda pendiente');
    return null;
  }
}

/** Ticket de la última ENTRADA pendiente de un equipo (la que se acaba de registrar). */
export async function createTicketForLatestEntrada(equipoId: number): Promise<string | null> {
  if (!client) return null;
  const registro = await prisma.historial.findFirst({
    where: { equipoId, accion: 'ENVIO_SOPORTE', ticketPendiente: true },
    orderBy: { id: 'desc' },
    select: { id: true },
  });
  return registro ? tryCreateTicketForHistory(registro.id) : null;
}

/**
 * Reintenta los registros pendientes, del más viejo al más nuevo. Si Redmine
 * no responde, corta ahí: no tiene sentido seguir con el resto.
 * Devuelve cuántos tickets quedaron creados.
 */
export async function retryPendingTickets(lote = REINTENTO_LOTE): Promise<number> {
  if (!client) return 0;
  const pendientes = await prisma.historial.findMany({
    where: { ticketPendiente: true },
    orderBy: [{ fecha: 'asc' }, { id: 'asc' }],
    take: lote,
    select: { id: true },
  });

  let creados = 0;
  for (const { id } of pendientes) {
    try {
      await createTicketForHistory(id);
      creados++;
    } catch (error) {
      logger.warn({ historialId: id, err: error instanceof Error ? error.message : error }, 'Reintento de ticket en Redmine fallido');
      // Error de conexión o de credenciales: el resto va a fallar igual
      if (error instanceof AppError && error.statusCode === 502) break;
    }
  }
  if (creados > 0) logger.info({ creados }, 'Tickets pendientes creados en Redmine');
  return creados;
}

/** Arranca los reintentos periódicos (un minuto después de iniciar y cada REINTENTO_MS). */
export function startRedmineRetryLoop() {
  if (!client) {
    logger.info('Creación de tickets en Redmine desactivada (falta REDMINE_URL o REDMINE_API_KEY)');
    return () => {};
  }
  logger.info({ url: env.redmine.url, proyecto: env.redmine.project }, 'Creación de tickets en Redmine activada');

  let corriendo = false;
  const correr = async () => {
    if (corriendo) return;
    corriendo = true;
    try {
      await retryPendingTickets();
    } catch (error) {
      logger.error({ err: error }, 'Falló el reintento de tickets pendientes');
    } finally {
      corriendo = false;
    }
  };

  const primero = setTimeout(correr, 60_000);
  const periodico = setInterval(correr, REINTENTO_MS);
  primero.unref();
  periodico.unref();
  return () => { clearTimeout(primero); clearInterval(periodico); };
}

// ── Comentarios en el ticket ─────────────────────────────────────────────────

/**
 * Movimientos que dejan un comentario en el ticket de Redmine. Los que sacan
 * al equipo de Mantenimiento heredan el ticket de la ENTRADA; la asignación
 * desde Stock usa el que eligió el técnico (equipo de reemplazo).
 */
/**
 * Resultado del comentario, para el aviso en la ficha. ticketCerrado dice qué
 * se hizo si el ticket estaba cerrado: reabierto (queda abierto),
 * resuelto (comentado y en Resuelta), quedoAbierto (comentado, pero no se pudo
 * pasar a Resuelta) o sinPermiso
 * (Redmine no dejó reabrirlo).
 */
export interface ResultadoComentario {
  ticket: string;
  ok: boolean;
  ticketCerrado?: 'reabierto' | 'resuelto' | 'quedoAbierto' | 'sinPermiso';
}

/** Movimientos con el equipo todavía en Mantenimiento: un ticket cerrado se reabre y queda abierto */
const SIGUE_EN_MANTENIMIENTO: MovimientoComentado[] = ['entrada', 'envioService', 'retornoService', 'cambioAsignada', 'cambioTicket'];

export type MovimientoComentado =
  | 'entrada' | 'salida' | 'envioService' | 'retornoService'
  | 'cambioAsignada' | 'cambioTicket' | 'paseAStock' | 'paseADeposito' | 'marcaDeposito' | 'asignacion';

const COMENTARIO_INCLUDE = {
  usuario: { select: { nombre: true, ficha: true } },
  oficinaDestino: { include: RUTA_OFICINA },
  equipo: { select: { id: true, serie: true, tipoEquipo: { select: { nombre: true } } } },
} satisfies Prisma.HistorialInclude;

type RegistroComentado = Prisma.HistorialGetPayload<{ include: typeof COMENTARIO_INCLUDE }>;

function tituloNota(
  tipo: MovimientoComentado,
  h: RegistroComentado,
  equipo: string,
  servicio: string | null | undefined,
): string {
  const destino = h.oficinaDestino;
  const servicioTxt = servicio ? ` ${servicio}` : '';
  switch (tipo) {
    case 'entrada':
      return `El ${equipo} entró a Mantenimiento en PROSEGUIT.`;
    case 'salida':
      if (destino?.tipo === 'STOCK') return `Se registró la SALIDA en PROSEGUIT: el ${equipo} quedó en Stock disponible.`;
      if (destino?.tipo === 'DEPOSITO') return `Se registró la SALIDA en PROSEGUIT: el ${equipo} pasó a Depósito (descarte).`;
      return `Se registró la SALIDA en PROSEGUIT: el ${equipo} está listo y puede retirarse.`;
    case 'envioService':
      return `El ${equipo} se envió al servicio externo${servicioTxt}.`;
    case 'retornoService':
      return `El ${equipo} volvió del servicio externo${servicioTxt} y sigue en Mantenimiento.`;
    case 'cambioAsignada':
      return `Se cambió la oficina asignada del ${equipo}; sigue en Mantenimiento.`;
    case 'cambioTicket':
      return `El ${equipo} está en Mantenimiento y se vinculó a este ticket en PROSEGUIT.`;
    case 'paseAStock':
      return `El ${equipo} pasó a Stock disponible.`;
    case 'paseADeposito':
      return `El ${equipo} pasó a Depósito (descarte / en desuso).`;
    case 'marcaDeposito':
      return `El ${equipo} no vuelve a uso: quedó marcado para llevar a Depósito (descarte / en desuso).`;
    case 'asignacion': {
      const meta = h.metadata as { reemplazaA?: { serie: number } } | null;
      const reemplazo = meta?.reemplazaA ? ` como reemplazo del equipo serie ${meta.reemplazaA.serie}` : '';
      return `Se entregó el ${equipo}${destino ? ` en ${destino.nombre}` : ''}${reemplazo}.`;
    }
  }
}

/** Texto del comentario para el ticket, según el movimiento registrado */
export function buildNote(
  tipo: MovimientoComentado,
  h: RegistroComentado,
  extra: { servicio?: string | null; diagnostico?: string | null; previos?: RegistroComentado[] } = {},
  urlApp = appPublicUrl,
): string {
  const equipo = `${h.equipo.tipoEquipo.nombre} serie ${h.equipo.serie}`;
  const conDestino = ['salida', 'cambioAsignada', 'asignacion'].includes(tipo);
  const lineas = [
    tituloNota(tipo, h, equipo, extra.servicio),
    '',
    conDestino && h.oficinaDestino ? `Oficina: ${oficinaDto(h.oficinaDestino).ruta}` : null,
    extra.diagnostico ? `Diagnóstico: ${extra.diagnostico}` : null,
    `Motivo: ${h.motivo}`,
    h.comentario ? `Comentario: ${h.comentario}` : null,
    `Técnico: ${h.usuario.nombre} (ficha ${h.usuario.ficha})`,
    `Fecha: ${fechaUy.format(h.fecha)}`,
    urlApp ? `Ficha en PROSEGUIT: ${urlApp}/equipos/${h.equipo.id}` : null,
    ...(extra.previos?.length ? ['', 'Lo registrado hasta ahora:', ...extra.previos.flatMap(resumenMovimiento)] : []),
  ];
  return lineas.filter((l): l is string => l !== null).join('\n');
}

/** Un movimiento que se había comentado en el ticket anterior, para repetirlo en el nuevo */
function resumenMovimiento(h: RegistroComentado): string[] {
  const { diagnostico } = (h.metadata ?? {}) as { diagnostico?: string };
  const accion = h.accion === 'ENVIO_SOPORTE' ? 'ENTRADA a Mantenimiento' : ACCION_LABEL[h.accion] ?? h.accion;
  return [
    `- ${fechaUy.format(h.fecha)}, ${accion}: ${h.motivo} (${h.usuario.nombre}, ficha ${h.usuario.ficha})`,
    ...(diagnostico ? [`  Diagnóstico: ${diagnostico}`] : []),
    ...(h.comentario ? [`  Comentario: ${h.comentario}`] : []),
  ];
}

/** Un número de issue de Redmine (los tickets viejos escritos a mano, tipo "HD-12", no lo son) */
export function esTicketRedmine(ticket: string | null | undefined): ticket is string {
  return !!ticket && /^\d{1,9}$/.test(ticket);
}

/**
 * Deja un comentario en el ticket de Redmine del último movimiento del equipo
 * (el que se acaba de registrar). Nunca falla: devuelve el resultado para
 * avisarle al técnico, o null si no había nada que comentar.
 */
export async function commentOnLatestMovement(
  equipoId: number,
  tipo: MovimientoComentado,
): Promise<ResultadoComentario | null> {
  if (!client) return null;
  const h = await prisma.historial.findFirst({
    where: { equipoId },
    orderBy: { id: 'desc' },
    include: COMENTARIO_INCLUDE,
  });
  if (!h || !esTicketRedmine(h.ticket)) return null;

  let extra: Parameters<typeof buildNote>[2] = {};
  if (tipo === 'cambioTicket') {
    // Lo comentado en el ticket anterior no se ve en el nuevo: se repite desde la ENTRADA
    const { cambioTicket } = (h.metadata ?? {}) as { cambioTicket?: { historialId: number } };
    if (cambioTicket) {
      extra = {
        previos: await prisma.historial.findMany({
          where: { equipoId, id: { gte: cambioTicket.historialId, lt: h.id }, ticket: h.ticket, accion: { not: 'EDICION' } },
          orderBy: { id: 'asc' },
          include: COMENTARIO_INCLUDE,
        }),
      };
    }
  }
  if (tipo === 'envioService' || tipo === 'retornoService') {
    const envio = await prisma.envioServicio.findFirst({
      where: { equipoId },
      orderBy: { fechaEnvio: 'desc' },
      select: { diagnostico: true, servicio: { select: { nombre: true } } },
    });
    extra = { servicio: envio?.servicio.nombre, diagnostico: tipo === 'retornoService' ? envio?.diagnostico : null };
  }

  const issueId = Number(h.ticket);
  const nota = buildNote(tipo, h, extra);
  let cerradoEn: number | null = null;
  try {
    // Un ticket cerrado no acepta comentarios: hay que reabrirlo
    const [issue, cerrados] = await Promise.all([client.getIssue(issueId), client.getClosedStatusIds()]);
    if (cerrados.has(issue.statusId)) cerradoEn = issue.statusId;
  } catch (error) {
    // Sin poder ver el estado se intenta comentar igual
    logger.warn({ ticket: h.ticket, err: error instanceof Error ? error.message : error }, 'No se pudo leer el estado del ticket en Redmine');
  }

  try {
    if (cerradoEn === null) {
      await client.updateIssue(issueId, { notes: nota });
      logger.info({ historialId: h.id, ticket: h.ticket, tipo }, 'Comentario agregado en Redmine');
      return { ticket: h.ticket, ok: true };
    }

    if (SIGUE_EN_MANTENIMIENTO.includes(tipo)) {
      // Hay trabajo pendiente: se reabre y queda abierto
      await client.updateIssue(issueId, {
        notes: `${nota}\n\nPROSEGUIT reabrió el ticket porque el equipo está en Mantenimiento.`,
        statusId: estadoReabierto,
      });
      logger.info({ historialId: h.id, ticket: h.ticket, tipo }, 'Ticket reabierto en Redmine');
      return { ticket: h.ticket, ok: true, ticketCerrado: 'reabierto' };
    }

    // Trabajo terminado: el usuario PROSEGUIT no puede cerrar tickets, así que
    // queda en Resuelta con el comentario. Primero directo de cerrado a Resuelta;
    // si el flujo de Redmine no lo permite, se reabre y después se resuelve.
    try {
      await client.updateIssue(issueId, { notes: nota, statusId: estadoResuelto });
    } catch (error) {
      if (!(error instanceof RedmineError) || error.status === undefined) throw error;
      await client.updateIssue(issueId, { notes: nota, statusId: estadoReabierto });
      try {
        await client.updateIssue(issueId, { statusId: estadoResuelto });
      } catch (segundo) {
        logger.warn({ ticket: h.ticket, err: segundo instanceof Error ? segundo.message : segundo }, 'Se comentó en el ticket pero no se pudo pasar a Resuelta');
        return { ticket: h.ticket, ok: true, ticketCerrado: 'quedoAbierto' };
      }
    }
    logger.info({ historialId: h.id, ticket: h.ticket, tipo, cerradoEn }, 'Comentario agregado en ticket cerrado (queda Resuelta)');
    return { ticket: h.ticket, ok: true, ticketCerrado: 'resuelto' };
  } catch (error) {
    logger.warn({ historialId: h.id, ticket: h.ticket, err: error instanceof Error ? error.message : error }, 'No se pudo comentar en Redmine');
    return {
      ticket: h.ticket,
      ok: false,
      ...(cerradoEn !== null ? { ticketCerrado: 'sinPermiso' as const } : {}),
    };
  }
}

/**
 * Antes de sacar un equipo de Mantenimiento: si la ENTRADA que lo trajo
 * todavía espera ticket, intenta crearlo ahora, así la SALIDA (o el pase a
 * stock, depósito o service) hereda el número y puede comentar en él.
 */
export async function ensureTicketForCurrentEntrada(equipoId: number): Promise<void> {
  if (!client) return;
  const equipo = await prisma.equipo.findUnique({
    where: { id: equipoId },
    select: { oficinaId: true, oficina: { select: { tipo: true } } },
  });
  if (equipo?.oficina.tipo !== 'MANTENIMIENTO') return;
  const llegada = await prisma.historial.findFirst({
    where: { equipoId, oficinaDestinoId: equipo.oficinaId },
    orderBy: { id: 'desc' },
    select: { id: true, accion: true, ticketPendiente: true },
  });
  if (llegada?.accion === 'ENVIO_SOPORTE' && llegada.ticketPendiente) {
    await tryCreateTicketForHistory(llegada.id);
  }
}

/**
 * Un número escrito a mano tiene que existir en Redmine: si no, los
 * comentarios irían a parar a otro ticket. Si Redmine no responde, se acepta
 * (no se traba la acción por eso).
 */
export async function assertTicketExists(ticket: string | null | undefined): Promise<void> {
  if (!client || !esTicketRedmine(ticket)) return;
  try {
    await client.getIssue(Number(ticket));
  } catch (error) {
    if (error instanceof RedmineError && (error.status === 404 || error.status === 403)) {
      throw new AppError(400, `El ticket ${ticket} no existe en Redmine`);
    }
    logger.warn({ ticket, err: error instanceof Error ? error.message : error }, 'No se pudo verificar el ticket en Redmine; se acepta');
  }
}
