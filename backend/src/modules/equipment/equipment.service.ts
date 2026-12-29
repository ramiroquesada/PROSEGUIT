import { Prisma, EstadoEquipo, EtapaStock, CondicionEquipo } from '@prisma/client';
import { unlink } from 'fs/promises';
import path from 'path';
import { prisma } from '../../utils/prisma.js';
import { AppError } from '../../middleware/error-handler.js';
import type { PaginationParams } from '../../utils/pagination.js';
import { paginatedResult } from '../../utils/pagination.js';
import { estadoPorOficina } from '../../utils/equipment-status.js';

interface EquipmentFilters {
  tipoEquipoId?: number;
  estado?: string;
  oficinaId?: number;
  ciudadId?: number;
  edificioId?: number;
  seccionId?: number;
  search?: string;
  sortBy?: 'serie' | 'modelo' | 'tipo';
  sortDir?: 'asc' | 'desc';
}

// NUEVO, PRESTADO y EN_SERVICIO_EXTERNO son estados "reales" en DB (no se derivan de la oficina)
const ESPECIALES: EstadoEquipo[] = ['NUEVO', 'PRESTADO', 'EN_SERVICIO_EXTERNO'];

type Db = Prisma.TransactionClient;

/**
 * Corre una acción sobre un equipo dentro de una transacción, con un bloqueo
 * por equipo. Usa la misma clave (1, equipoId) que préstamos, así un préstamo
 * y una ENTRADA/SALIDA simultáneos sobre el mismo equipo no se pisan: el
 * segundo espera, relee el estado ya actualizado y valida contra él.
 */
export async function withEquipmentLock<T>(equipoId: number, fn: (db: Db) => Promise<T>): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(1, ${equipoId})::text`;
    return fn(tx);
  });
}

async function getMaintenanceOffice(db: Db = prisma) {
  const oficina = await db.oficina.findFirst({
    where: { tipo: 'MANTENIMIENTO' },
    include: { seccion: { include: { edificio: { include: { ciudad: true } } } } },
  });
  if (!oficina) {
    throw new AppError(409, 'No hay una oficina de Mantenimiento configurada');
  }
  return oficina;
}

async function getStockOffice(db: Db = prisma) {
  const oficina = await db.oficina.findFirst({
    where: { tipo: 'STOCK' },
    include: { seccion: { include: { edificio: { include: { ciudad: true } } } } },
  });
  if (!oficina) {
    throw new AppError(409, 'No hay una oficina de Stock configurada');
  }
  return oficina;
}

async function getDepositOffice(db: Db = prisma) {
  const oficina = await db.oficina.findFirst({
    where: { tipo: 'DEPOSITO' },
    orderBy: { id: 'asc' },
  });
  if (!oficina) {
    throw new AppError(409, 'No hay una oficina de Depósito configurada');
  }
  return oficina;
}

/** Marcado para depósito: antes de darle otro destino hay que quitarle la marca. */
function rechazarSiVaADeposito(equipo: { paraDepositoDesde: Date | null }) {
  if (equipo.paraDepositoDesde) {
    throw new AppError(400, 'El equipo está marcado para depósito: quitale la marca primero');
  }
}

const SIN_MARCA_DEPOSITO = { paraDepositoDesde: null, paraDepositoMotivo: null };

/** Campos de stock al entrar físicamente a la oficina de Stock. */
function entradaAStock(etapa: EtapaStock) {
  return { stockEtapa: etapa, stockDesde: new Date() };
}

/** Campos de stock al salir físicamente de la oficina de Stock. */
const SALIDA_DE_STOCK = { stockEtapa: null, stockDesde: null, reservadoParaId: null, reservadoNota: null, reservadoDesde: null };

/**
 * "Nuevo" = nunca asignado a una oficina. Si estaba NUEVO al recibir la
 * ENTRADA (p. ej. falla de fábrica detectada en Stock), lo sigue siendo
 * mientras esté en Mantenimiento.
 */
/**
 * Ticket de la ENTRADA que trajo al equipo a donde está (Mantenimiento). La
 * SALIDA y el envío y retorno de service lo heredan si no se escribe otro,
 * así todo el paso por Mantenimiento queda bajo el mismo ticket. Si llegó por
 * otro camino (datos viejos), no hereda nada.
 */
export async function ticketDeEntradaActual(equipo: { id: number; oficinaId: number }, db: Db = prisma): Promise<string | null> {
  const llegada = await db.historial.findFirst({
    where: { equipoId: equipo.id, oficinaDestinoId: equipo.oficinaId },
    orderBy: { id: 'desc' },
    select: { accion: true, ticket: true },
  });
  return llegada?.accion === 'ENVIO_SOPORTE' ? llegada.ticket : null;
}

async function sigueSiendoNuevo(equipo: { id: number; estado: EstadoEquipo; oficina: { tipo: string } }, db: Db = prisma) {
  if (equipo.estado === 'NUEVO') return true;
  if (equipo.oficina.tipo !== 'MANTENIMIENTO') return false;
  const entrada = await db.historial.findFirst({
    where: { equipoId: equipo.id, accion: 'ENVIO_SOPORTE' },
    orderBy: { fecha: 'desc' },
    select: { metadata: true },
  });
  const meta = entrada?.metadata as { estadoAnterior?: string } | null | undefined;
  return meta?.estadoAnterior === 'NUEVO';
}

export async function listEquipment(pagination: PaginationParams, filters: EquipmentFilters) {
  const where: Prisma.EquipoWhereInput = {};
  const andConditions: Prisma.EquipoWhereInput[] = [];

  if (filters.tipoEquipoId) where.tipoEquipoId = filters.tipoEquipoId;

  // La jerarquía agrupa por oficina asignada. La ubicación física temporal
  // se muestra en el resultado, pero no mueve al equipo de su oficina dueña.
  if (filters.oficinaId) {
    const oficinaFiltro = await prisma.oficina.findUnique({
      where: { id: filters.oficinaId },
      select: { tipo: true },
    });
    if (oficinaFiltro?.tipo === 'MANTENIMIENTO') {
      where.oficinaId = filters.oficinaId;
    } else {
      where.oficinaAsignadaId = filters.oficinaId;
    }
  } else if (filters.seccionId) {
    andConditions.push({ oficinaAsignada: { seccionId: filters.seccionId } });
  } else if (filters.edificioId) {
    andConditions.push({ oficinaAsignada: { seccion: { edificioId: filters.edificioId } } });
  } else if (filters.ciudadId) {
    andConditions.push({ oficinaAsignada: { seccion: { edificio: { ciudadId: filters.ciudadId } } } });
  }

  // Filtro de estado
  // NUEVO, PRESTADO, EN_SERVICIO_EXTERNO → filtrar por campo DB directamente
  // EN_REPARACION, EN_DEPOSITO, ACTIVO → derivar del tipo de oficina
  if (filters.estado === 'NUEVO') {
    andConditions.push({ estado: 'NUEVO' });
  } else if (filters.estado === 'EN_REPARACION') {
    andConditions.push({
      estado: { notIn: ESPECIALES },
      oficina: { tipo: 'MANTENIMIENTO' },
    });
  } else if (filters.estado === 'EN_DEPOSITO') {
    andConditions.push({
      estado: { notIn: ESPECIALES },
      oficina: { tipo: 'DEPOSITO' },
    });
  } else if (filters.estado === 'DISPONIBLE') {
    andConditions.push({
      estado: { notIn: ESPECIALES },
      oficina: { tipo: 'STOCK' },
    });
  } else if (filters.estado === 'ACTIVO') {
    andConditions.push({
      estado: { notIn: ESPECIALES },
      oficina: { tipo: { in: ['OFICINA', 'SOPORTE'] } },
    });
  } else if (filters.estado) {
    // PRESTADO, EN_SERVICIO_EXTERNO — filtrar por campo DB directamente
    andConditions.push({ estado: filters.estado as EstadoEquipo });
  }

  if (andConditions.length > 0) {
    where.AND = andConditions;
  }

  if (filters.search) {
    const searchNum = Number(filters.search);
    where.OR = [
      { modelo:      { contains: filters.search, mode: 'insensitive' } },
      { matricula:   { contains: filters.search, mode: 'insensitive' } },
      { asignadoA:   { contains: filters.search, mode: 'insensitive' } },
      { nroInventario: { contains: filters.search, mode: 'insensitive' } },
      { observacion: { contains: filters.search, mode: 'insensitive' } },
      { ip:          { contains: filters.search, mode: 'insensitive' } },
      { mac:         { contains: filters.search, mode: 'insensitive' } },
      { tipoEquipo:  { nombre: { contains: filters.search, mode: 'insensitive' } } },
      { oficina:     { nombre: { contains: filters.search, mode: 'insensitive' } } },
      { oficina:     { seccion: { nombre: { contains: filters.search, mode: 'insensitive' } } } },
      { oficina:     { seccion: { edificio: { nombre: { contains: filters.search, mode: 'insensitive' } } } } },
      { oficina:     { seccion: { edificio: { ciudad: { nombre: { contains: filters.search, mode: 'insensitive' } } } } } },
      { oficinaAsignada: { nombre: { contains: filters.search, mode: 'insensitive' } } },
      ...(Number.isInteger(searchNum) && searchNum > 0 ? [{ serie: searchNum }] : []),
    ];
  }

  let orderBy: Prisma.EquipoOrderByWithRelationInput;
  if (filters.sortBy === 'serie') {
    orderBy = { serie: filters.sortDir ?? 'asc' };
  } else if (filters.sortBy === 'modelo') {
    orderBy = { modelo: filters.sortDir ?? 'asc' };
  } else if (filters.sortBy === 'tipo') {
    orderBy = { tipoEquipo: { nombre: filters.sortDir ?? 'asc' } };
  } else {
    orderBy = { updatedAt: 'desc' };
  }

  const [data, total] = await Promise.all([
    prisma.equipo.findMany({
      where,
      include: {
        tipoEquipo: true,
        oficina: {
          include: {
            seccion: { include: { edificio: { include: { ciudad: true } } } },
          },
        },
        oficinaAsignada: {
          include: { seccion: { include: { edificio: { include: { ciudad: true } } } } },
        },
        template: true,
      },
      orderBy,
      skip: (pagination.page - 1) * pagination.limit,
      take: pagination.limit,
    }),
    prisma.equipo.count({ where }),
  ]);

  return paginatedResult(data, total, pagination);
}

export async function getEquipmentById(id: number) {
  const equipo = await prisma.equipo.findUnique({
    where: { id },
    include: {
      tipoEquipo: true,
      oficina: {
        include: {
          seccion: { include: { edificio: { include: { ciudad: true } } } },
        },
      },
      oficinaAsignada: {
        include: {
          seccion: { include: { edificio: { include: { ciudad: true } } } },
        },
      },
      template: true,
      reservadoPara: { select: { id: true, nombre: true, seccion: { select: { id: true, nombre: true, edificioId: true, edificio: { select: { ciudadId: true } } } } } },
      imagenes: { where: { deletedAt: null }, orderBy: { createdAt: 'asc' } },
      // El historial no va acá: la ficha lo pide aparte (GET /history/equipment/:id)
    },
  });

  if (!equipo) throw new AppError(404, 'Equipo no encontrado');
  return equipo;
}

export async function createEquipment(data: {
  serie: number;
  modelo?: string;
  templateId?: number;
  tipoEquipoId: number;
  ip?: string;
  mac?: string;
  matricula?: string;
  asignadoA?: string;
  proveedor?: string;
  fechaAdquisicion?: Date | null;
  nroInventario?: string;
  garantiaHasta?: Date | null;
  fechaFinVida?: Date | null;
  precioCompra?: number | null;
  observacion?: string;
  especificaciones?: Prisma.InputJsonValue;
  condicion?: CondicionEquipo | null;
  /** Vino a reparar: se crea en Mantenimiento, asignado a su oficina, con su ENTRADA */
  reparacion?: {
    oficinaId: number;
    motivo: string;
    comentario?: string;
    ticket?: string;
    sinTicket?: boolean;
  };
}, usuarioId: number) {
  const existing = await prisma.equipo.findUnique({ where: { serie: data.serie } });
  if (existing) throw new AppError(409, 'Ya existe un equipo con ese número de serie');

  if (data.matricula) {
    const dup = await prisma.equipo.findUnique({ where: { matricula: data.matricula } });
    if (dup) throw new AppError(409, 'Ya existe un equipo con esa matrícula');
  }

  // Validate templateId if provided
  if (data.templateId) {
    const template = await prisma.modeloTemplate.findUnique({
      where: { id: data.templateId },
    });
    if (!template) throw new AppError(404, 'Plantilla no encontrada');
    if (template.tipoEquipoId !== data.tipoEquipoId) {
      throw new AppError(400, 'La plantilla no corresponde al tipo de equipo seleccionado');
    }
  }

  const { reparacion, ...datos } = data;
  if (reparacion) return createEquipmentForRepair(datos, reparacion, usuarioId);

  // Todo equipo nuevo entra al Stock: queda NUEVO, disponible y listo para entregar.
  const stock = await getStockOffice();

  const equipo = await prisma.equipo.create({
    data: {
      serie: data.serie,
      modelo: data.modelo,
      templateId: data.templateId,
      tipoEquipoId: data.tipoEquipoId,
      oficinaId: stock.id,
      oficinaAsignadaId: stock.id,
      estado: 'NUEVO',
      ...entradaAStock('LISTO'),
      ip: data.ip,
      mac: data.mac,
      matricula: data.matricula,
      asignadoA: data.asignadoA,
      proveedor: data.proveedor,
      fechaAdquisicion: data.fechaAdquisicion,
      nroInventario: data.nroInventario,
      garantiaHasta: data.garantiaHasta,
      fechaFinVida: data.fechaFinVida,
      precioCompra: data.precioCompra,
      observacion: data.observacion,
      especificaciones: data.especificaciones ?? Prisma.JsonNull,
      condicion: data.condicion ?? CondicionEquipo.BUENO,
      historial: {
        create: {
          accion: 'CREACION',
          oficinaDestinoId: stock.id,
          usuarioId,
          motivo: 'Alta de equipo',
        },
      },
    },
    include: {
      tipoEquipo: true,
      oficina: true,
      oficinaAsignada: true,
    },
  });

  return equipo;
}

/** Campos de la ficha cuyo cambio queda registrado en el historial de la edición */
const CAMPOS_AUDITADOS = [
  'serie', 'modelo', 'tipoEquipoId', 'templateId', 'ip', 'mac', 'matricula', 'asignadoA',
  'proveedor', 'fechaAdquisicion', 'nroInventario', 'garantiaHasta', 'fechaFinVida',
  'precioCompra', 'observacion', 'condicion',
] as const;

type CampoAuditado = (typeof CAMPOS_AUDITADOS)[number];
export type CambiosEdicion = Partial<Record<CampoAuditado, { antes: string | null; despues: string | null }>>;

/** Valor comparable y legible: fechas como YYYY-MM-DD, decimales como texto */
function valorAuditado(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value);
}

/**
 * Compara la ficha actual con lo que se va a guardar y devuelve sólo lo que cambia.
 * Los campos que no vienen en `data` (undefined) no se tocan y no se comparan.
 */
export function diffEquipo(
  actual: Partial<Record<CampoAuditado, unknown>>,
  data: Partial<Record<CampoAuditado, unknown>>,
): CambiosEdicion {
  const cambios: CambiosEdicion = {};
  for (const campo of CAMPOS_AUDITADOS) {
    if (data[campo] === undefined) continue;
    const antes = valorAuditado(actual[campo]);
    const despues = valorAuditado(data[campo]);
    if (antes !== despues) cambios[campo] = { antes, despues };
  }
  return cambios;
}

export async function updateEquipment(id: number, data: {
  serie?: number;
  modelo?: string | null;
  templateId?: number | null;
  tipoEquipoId?: number;
  ip?: string | null;
  mac?: string | null;
  matricula?: string | null;
  asignadoA?: string | null;
  proveedor?: string | null;
  fechaAdquisicion?: Date | null;
  nroInventario?: string | null;
  garantiaHasta?: Date | null;
  fechaFinVida?: Date | null;
  precioCompra?: number | null;
  observacion?: string | null;
  especificaciones?: Prisma.InputJsonValue;
  condicion?: CondicionEquipo | null;
  motivo: string;
}, usuarioId: number) {
  return withEquipmentLock(id, async (db) => {
    const equipo = await db.equipo.findUnique({ where: { id } });
    if (!equipo) throw new AppError(404, 'Equipo no encontrado');

    if (data.serie && data.serie !== equipo.serie) {
      const existing = await db.equipo.findUnique({ where: { serie: data.serie } });
      if (existing) throw new AppError(409, 'Ya existe un equipo con ese número de serie');
    }

    if (data.matricula && data.matricula !== equipo.matricula) {
      const dup = await db.equipo.findUnique({ where: { matricula: data.matricula } });
      if (dup) throw new AppError(409, 'Ya existe un equipo con esa matrícula');
    }

    const { especificaciones, motivo, ...campos } = data;
    const finalTipoEquipoId = campos.tipoEquipoId ?? equipo.tipoEquipoId;

    if (campos.templateId !== undefined && campos.templateId !== null) {
      const template = await db.modeloTemplate.findUnique({ where: { id: campos.templateId } });
      if (!template) throw new AppError(404, 'Plantilla no encontrada');
      if (template.tipoEquipoId !== finalTipoEquipoId) {
        throw new AppError(400, 'La plantilla no corresponde al tipo de equipo seleccionado');
      }
    } else if (campos.templateId === undefined && equipo.templateId && finalTipoEquipoId !== equipo.tipoEquipoId) {
      // Cambió el tipo y la plantilla vieja era de otro tipo: se desvincula
      const actual = await db.modeloTemplate.findUnique({ where: { id: equipo.templateId } });
      if (actual && actual.tipoEquipoId !== finalTipoEquipoId) campos.templateId = null;
    }

    const cambios = diffEquipo(equipo, campos);

    // Los ids de tipo y plantilla se guardan también con su nombre, para leer el historial
    if (cambios.tipoEquipoId) {
      const tipos = await db.tipoEquipo.findMany({
        where: { id: { in: [equipo.tipoEquipoId, finalTipoEquipoId] } },
        select: { id: true, nombre: true },
      });
      const nombre = (tid: number) => tipos.find((t) => t.id === tid)?.nombre ?? String(tid);
      cambios.tipoEquipoId = { antes: nombre(equipo.tipoEquipoId), despues: nombre(finalTipoEquipoId) };
    }
    if (cambios.templateId) {
      const ids = [equipo.templateId, campos.templateId].filter((v): v is number => typeof v === 'number');
      const plantillas = ids.length
        ? await db.modeloTemplate.findMany({ where: { id: { in: ids } }, select: { id: true, nombre: true } })
        : [];
      const nombre = (tid: number | null | undefined) =>
        tid == null ? null : plantillas.find((p) => p.id === tid)?.nombre ?? String(tid);
      cambios.templateId = { antes: nombre(equipo.templateId), despues: nombre(campos.templateId) };
    }

    return db.equipo.update({
      where: { id },
      data: {
        ...campos,
        ...(especificaciones !== undefined ? { especificaciones } : {}),
        historial: {
          create: {
            accion: 'EDICION',
            oficinaDestinoId: equipo.oficinaId,
            usuarioId,
            motivo,
            ...(Object.keys(cambios).length > 0 ? { metadata: { cambios } } : {}),
          },
        },
      },
      include: {
        tipoEquipo: true,
        oficina: true,
      },
    });
  });
}

export async function transferEquipment(id: number, data: {
  oficinaDestinoId: number;
  motivo: string;
  comentario?: string;
  ticket?: string;
  reemplazaEquipoId?: number;
}, usuarioId: number) {
  return withEquipmentLock(id, async (db) => {
    const equipo = await db.equipo.findUnique({
      where: { id },
      include: { oficina: true },
    });
    if (!equipo) throw new AppError(404, 'Equipo no encontrado');
    rechazarSiVaADeposito(equipo);

    if (equipo.oficina.tipo === 'STOCK') {
      return assignFromStock(equipo, data, usuarioId, db);
    }

    if (equipo.oficina.tipo !== 'MANTENIMIENTO') {
      throw new AppError(400, 'La oficina asignada sólo se puede cambiar mientras el equipo está en Mantenimiento o en Stock');
    }
    if (equipo.oficinaAsignadaId === data.oficinaDestinoId) {
      throw new AppError(400, 'El equipo ya tiene esa oficina asignada');
    }

    const oficinaDest = await db.oficina.findUnique({ where: { id: data.oficinaDestinoId } });
    if (!oficinaDest) throw new AppError(404, 'Oficina destino no encontrada');
    if (oficinaDest.tipo === 'MANTENIMIENTO') {
      throw new AppError(400, 'Mantenimiento es una ubicación temporal y no puede ser la oficina asignada');
    }

    const updated = await db.equipo.update({
      where: { id },
      data: {
        oficinaAsignadaId: data.oficinaDestinoId,
        historial: {
          create: {
            accion: 'TRANSFERENCIA',
            oficinaOrigenId: equipo.oficinaAsignadaId,
            oficinaDestinoId: data.oficinaDestinoId,
            usuarioId,
            motivo: data.motivo,
            comentario: data.comentario,
            ticket: data.ticket || await ticketDeEntradaActual(equipo, db),
          },
        },
      },
      include: {
        tipoEquipo: true,
        oficina: {
          include: { seccion: { include: { edificio: { include: { ciudad: true } } } } },
        },
        oficinaAsignada: {
          include: { seccion: { include: { edificio: { include: { ciudad: true } } } } },
        },
      },
    });

    return updated;
  });
}

/**
 * Asignación desde Stock: el equipo sale físicamente del stock y queda
 * en la oficina destino (ubicación actual y asignada a la vez).
 */
async function assignFromStock(
  equipo: { id: number; estado: EstadoEquipo; oficinaId: number },
  data: { oficinaDestinoId: number; motivo: string; comentario?: string; ticket?: string; reemplazaEquipoId?: number },
  usuarioId: number,
  db: Db,
) {
  if (equipo.estado === 'PRESTADO') throw new AppError(400, 'El equipo está prestado');
  if (equipo.estado === 'EN_SERVICIO_EXTERNO') throw new AppError(400, 'El equipo está en servicio externo');

  const oficinaDest = await db.oficina.findUnique({ where: { id: data.oficinaDestinoId } });
  if (!oficinaDest) throw new AppError(404, 'Oficina destino no encontrada');
  if (oficinaDest.tipo === 'MANTENIMIENTO') {
    throw new AppError(400, 'Para revisar un equipo del stock usá ENTRADA');
  }
  if (oficinaDest.tipo === 'STOCK') {
    throw new AppError(400, 'El equipo ya está en Stock');
  }

  // Reemplazo: el equipo que se va a reemplazar es de esa oficina y está en Mantenimiento
  let reemplazaA: { id: number; serie: number } | null = null;
  if (data.reemplazaEquipoId) {
    const reemplazado = await db.equipo.findUnique({
      where: { id: data.reemplazaEquipoId },
      select: { id: true, serie: true, oficinaAsignadaId: true, oficina: { select: { tipo: true } } },
    });
    if (!reemplazado || reemplazado.oficinaAsignadaId !== oficinaDest.id) {
      throw new AppError(400, 'El equipo a reemplazar no es de esa oficina');
    }
    if (reemplazado.oficina.tipo !== 'MANTENIMIENTO') {
      throw new AppError(400, 'El equipo a reemplazar no está en Mantenimiento');
    }
    reemplazaA = { id: reemplazado.id, serie: reemplazado.serie };
  }

  return db.equipo.update({
    where: { id: equipo.id },
    data: {
      oficinaId: oficinaDest.id,
      oficinaAsignadaId: oficinaDest.id,
      estado: estadoPorOficina(oficinaDest.tipo),
      ...SALIDA_DE_STOCK,
      historial: {
        create: {
          // Mandarlo al Depósito (descarte) no es entregarlo a una oficina:
          // se registra como traslado para que el historial no diga "asignación".
          accion: oficinaDest.tipo === 'DEPOSITO' ? 'TRANSFERENCIA' : 'ASIGNACION',
          oficinaOrigenId: equipo.oficinaId,
          oficinaDestinoId: oficinaDest.id,
          usuarioId,
          motivo: data.motivo,
          comentario: data.comentario,
          ticket: data.ticket || null,
          ...(reemplazaA ? { metadata: { reemplazaA } } : {}),
        },
      },
    },
    include: {
      tipoEquipo: true,
      oficina: { include: { seccion: { include: { edificio: { include: { ciudad: true } } } } } },
      oficinaAsignada: { include: { seccion: { include: { edificio: { include: { ciudad: true } } } } } },
    },
  });
}

/**
 * Alta de un equipo que ya estaba en uso y vino a reparar sin código: no pasa
 * por Stock. Queda asignado a su oficina, físicamente en Mantenimiento, con el
 * registro de alta en esa oficina y su ENTRADA (ticket o ticket pendiente).
 * Cuando está pronto, la SALIDA lo devuelve a la oficina.
 */
async function createEquipmentForRepair(
  data: Omit<Parameters<typeof createEquipment>[0], 'reparacion'>,
  reparacion: NonNullable<Parameters<typeof createEquipment>[0]['reparacion']>,
  usuarioId: number,
) {
  const oficina = await prisma.oficina.findUnique({ where: { id: reparacion.oficinaId } });
  if (!oficina) throw new AppError(404, 'Oficina no encontrada');
  if (oficina.tipo !== 'OFICINA' && oficina.tipo !== 'SOPORTE') {
    throw new AppError(400, 'El equipo tiene que pertenecer a una oficina (no a Mantenimiento, Stock ni Depósito)');
  }
  const mantenimiento = await getMaintenanceOffice();

  return prisma.$transaction(async (db) => {
    const equipo = await db.equipo.create({
      data: {
        serie: data.serie,
        modelo: data.modelo,
        templateId: data.templateId,
        tipoEquipoId: data.tipoEquipoId,
        oficinaId: mantenimiento.id,
        oficinaAsignadaId: oficina.id,
        estado: 'EN_REPARACION',
        ip: data.ip,
        mac: data.mac,
        matricula: data.matricula,
        asignadoA: data.asignadoA,
        proveedor: data.proveedor,
        fechaAdquisicion: data.fechaAdquisicion,
        nroInventario: data.nroInventario,
        garantiaHasta: data.garantiaHasta,
        fechaFinVida: data.fechaFinVida,
        precioCompra: data.precioCompra,
        observacion: data.observacion,
        especificaciones: data.especificaciones ?? Prisma.JsonNull,
        // Un equipo usado: su estado físico se define al repararlo
        condicion: data.condicion ?? null,
        historial: {
          create: {
            accion: 'CREACION',
            oficinaDestinoId: oficina.id,
            usuarioId,
            motivo: 'Alta de equipo que vino a reparar',
            metadata: { altaEnReparacion: true },
          },
        },
      },
    });
    await db.historial.create({
      data: {
        equipoId: equipo.id,
        accion: 'ENVIO_SOPORTE',
        oficinaOrigenId: oficina.id,
        oficinaDestinoId: mantenimiento.id,
        usuarioId,
        motivo: reparacion.motivo,
        comentario: reparacion.comentario,
        ticket: reparacion.ticket || null,
        ticketPendiente: !reparacion.ticket && reparacion.sinTicket === true,
        // Ya estaba en uso: la SALIDA registra un retorno, no una asignación
        metadata: { estadoAnterior: 'ACTIVO', altaEnReparacion: true },
      },
    });
    return db.equipo.findUniqueOrThrow({
      where: { id: equipo.id },
      include: { tipoEquipo: true, oficina: true, oficinaAsignada: true },
    });
  });
}

export async function sendToSupport(id: number, data: {
  motivo: string;
  comentario?: string;
  ticket?: string;
  /** El técnico declaró que no hay ticket: queda pendiente para el sistema de tickets */
  sinTicket?: boolean;
}, usuarioId: number) {
  return withEquipmentLock(id, async (db) => {
    const equipo = await db.equipo.findUnique({
      where: { id },
      include: { oficina: true },
    });
    if (!equipo) throw new AppError(404, 'Equipo no encontrado');
    if (equipo.estado === 'PRESTADO') throw new AppError(400, 'El equipo está prestado');
    if (equipo.estado === 'EN_SERVICIO_EXTERNO') throw new AppError(400, 'El equipo está en servicio externo');
    if (equipo.oficina.tipo === 'MANTENIMIENTO') {
      throw new AppError(400, 'El equipo ya se encuentra en Mantenimiento');
    }

    const mantenimiento = await getMaintenanceOffice(db);

    const updated = await db.equipo.update({
      where: { id },
      data: {
        estado: 'EN_REPARACION',
        oficinaId: mantenimiento.id,
        ...SALIDA_DE_STOCK,
        historial: {
          create: {
            accion: 'ENVIO_SOPORTE',
            oficinaOrigenId: equipo.oficinaId,
            oficinaDestinoId: mantenimiento.id,
            usuarioId,
            motivo: data.motivo,
            comentario: data.comentario,
            ticket: data.ticket || null,
            ticketPendiente: !data.ticket && data.sinTicket === true,
            // Permite que un equipo NUEVO que entra a Mantenimiento sin haberse
            // asignado nunca recupere su condición de nuevo en la SALIDA.
            metadata: { estadoAnterior: equipo.estado },
          },
        },
      },
      include: {
        tipoEquipo: true,
        oficina: {
          include: { seccion: { include: { edificio: { include: { ciudad: true } } } } },
        },
        oficinaAsignada: {
          include: { seccion: { include: { edificio: { include: { ciudad: true } } } } },
        },
      },
    });

    return updated;
  });
}

export async function exitEquipment(id: number, data: {
  motivo: string;
  comentario?: string;
  ticket?: string;
}, usuarioId: number) {
  return withEquipmentLock(id, async (db) => {
    const equipo = await db.equipo.findUnique({
      where: { id },
      include: { oficina: true, oficinaAsignada: true },
    });
    if (!equipo) throw new AppError(404, 'Equipo no encontrado');
    if (equipo.estado === 'PRESTADO') throw new AppError(400, 'El equipo está prestado');
    if (equipo.estado === 'EN_SERVICIO_EXTERNO') throw new AppError(400, 'El equipo está en servicio externo');
    rechazarSiVaADeposito(equipo);
    if (equipo.oficina.tipo !== 'MANTENIMIENTO') {
      throw new AppError(400, 'Sólo se puede dar SALIDA a un equipo que está en Mantenimiento');
    }
    if (equipo.oficinaAsignada.tipo === 'MANTENIMIENTO') {
      throw new AppError(409, 'El equipo no tiene una oficina asignada válida');
    }

    const esNuevo = await sigueSiendoNuevo(equipo, db);
    const ticket = data.ticket || await ticketDeEntradaActual(equipo, db);
    const vaAStock = equipo.oficinaAsignada.tipo === 'STOCK';

    // Hacia Stock: un equipo NUEVO conserva su estado y queda listo; el resto
    // queda DISPONIBLE pero "a revisar" hasta que alguien lo marque como listo.
    const destino = vaAStock
      ? {
          estado: esNuevo ? EstadoEquipo.NUEVO : EstadoEquipo.DISPONIBLE,
          ...entradaAStock(esNuevo ? 'LISTO' : 'A_REVISAR'),
        }
      : { estado: estadoPorOficina(equipo.oficinaAsignada.tipo) };

    const accion = vaAStock
      ? (esNuevo ? 'TRANSFERENCIA' : 'RETORNO_SOPORTE')
      : (esNuevo ? 'ASIGNACION' : 'RETORNO_SOPORTE');

    const updated = await db.equipo.update({
      where: { id },
      data: {
        oficinaId: equipo.oficinaAsignadaId,
        ...destino,
        historial: {
          create: {
            accion,
            oficinaOrigenId: equipo.oficinaId,
            oficinaDestinoId: equipo.oficinaAsignadaId,
            usuarioId,
            motivo: data.motivo,
            comentario: data.comentario,
            ticket,
          },
        },
      },
      include: {
        tipoEquipo: true,
        oficina: { include: { seccion: { include: { edificio: { include: { ciudad: true } } } } } },
        oficinaAsignada: { include: { seccion: { include: { edificio: { include: { ciudad: true } } } } } },
      },
    });

    return updated;
  });
}

export async function sendToService(id: number, data: {
  servicioId: number;
  motivo: string;
  comentario?: string;
  ticket?: string;
}, usuarioId: number) {
  return withEquipmentLock(id, async (db) => {
    const equipo = await db.equipo.findUnique({
      where: { id },
      include: { oficina: true },
    });
    if (!equipo) throw new AppError(404, 'Equipo no encontrado');
    // Sigue físicamente en Mantenimiento mientras está afuera: sin este chequeo
    // se podía enviar dos veces y quedaban dos envíos abiertos.
    if (equipo.estado === 'EN_SERVICIO_EXTERNO') throw new AppError(400, 'El equipo ya está en servicio externo');
    if (equipo.estado === 'PRESTADO') throw new AppError(400, 'El equipo está prestado');
    rechazarSiVaADeposito(equipo);
    if (equipo.oficina.tipo !== 'MANTENIMIENTO') {
      throw new AppError(400, 'El equipo debe recibir ENTRADA antes de enviarlo a servicio externo');
    }

    const servicio = await db.servicioExterno.findUnique({ where: { id: data.servicioId } });
    if (!servicio) throw new AppError(404, 'Servicio externo no encontrado');
    const ticket = data.ticket || await ticketDeEntradaActual(equipo, db);

    await db.envioServicio.create({
      data: {
        equipoId: id,
        servicioId: data.servicioId,
        tecnicoId: usuarioId,
        motivo: data.motivo,
      },
    });

    const updated = await db.equipo.update({
      where: { id },
      data: {
        estado: 'EN_SERVICIO_EXTERNO',
        historial: {
          create: {
            accion: 'ENVIO_SERVICIO_EXTERNO',
            oficinaOrigenId: equipo.oficinaId,
            usuarioId,
            motivo: data.motivo,
            comentario: data.comentario,
            ticket,
            metadata: { servicioId: data.servicioId, servicioNombre: servicio.nombre },
          },
        },
      },
    });

    return updated;
  });
}

export async function returnFromService(id: number, data: {
  motivo: string;
  diagnostico?: string;
  comentario?: string;
  ticket?: string;
}, usuarioId: number) {
  return withEquipmentLock(id, async (db) => {
    const equipo = await db.equipo.findUnique({ where: { id } });
    if (!equipo) throw new AppError(404, 'Equipo no encontrado');
    if (equipo.estado !== 'EN_SERVICIO_EXTERNO') {
      throw new AppError(400, 'El equipo no está en servicio externo');
    }

    // Cerrar el EnvioServicio más reciente abierto
    const envioAbierto = await db.envioServicio.findFirst({
      where: { equipoId: id, fechaRetorno: null },
      orderBy: { fechaEnvio: 'desc' },
    });

    if (envioAbierto) {
      await db.envioServicio.update({
        where: { id: envioAbierto.id },
        data: {
          fechaRetorno: new Date(),
          diagnostico: data.diagnostico,
        },
      });
    }

    // Derivar estado de la oficina actual, no hardcodear ACTIVO
    const oficinaActual = await db.oficina.findUnique({ where: { id: equipo.oficinaId } });
    const estadoDerivado = oficinaActual ? estadoPorOficina(oficinaActual.tipo) : 'ACTIVO';
    const ticket = data.ticket || await ticketDeEntradaActual(equipo, db);

    const updated = await db.equipo.update({
      where: { id },
      data: {
        estado: estadoDerivado,
        historial: {
          create: {
            accion: 'RETORNO_SERVICIO_EXTERNO',
            usuarioId,
            motivo: data.motivo,
            comentario: data.comentario,
            ticket,
            metadata: envioAbierto
              ? { envioServicioId: envioAbierto.id, ...(data.diagnostico ? { diagnostico: data.diagnostico } : {}) }
              : undefined,
          },
        },
      },
    });

    return updated;
  });
}

/**
 * Pase directo a Stock desde cualquier ubicación (oficina, Mantenimiento o
 * Depósito), sin pasar por ENTRADA/SALIDA. El equipo queda físicamente en
 * Stock y le pertenece al Stock. Un equipo usado queda DISPONIBLE y "a
 * revisar"; uno que nunca se asignó conserva NUEVO y queda listo.
 */
export async function sendToStock(id: number, data: {
  motivo: string;
  comentario?: string;
  ticket?: string;
  condicion?: CondicionEquipo;
}, usuarioId: number) {
  return withEquipmentLock(id, async (db) => {
    const equipo = await db.equipo.findUnique({
      where: { id },
      include: { oficina: true },
    });
    if (!equipo) throw new AppError(404, 'Equipo no encontrado');
    if (equipo.estado === 'PRESTADO') throw new AppError(400, 'El equipo está prestado');
    if (equipo.estado === 'EN_SERVICIO_EXTERNO') throw new AppError(400, 'El equipo está en servicio externo');
    if (equipo.oficina.tipo === 'STOCK') throw new AppError(400, 'El equipo ya está en Stock');
    rechazarSiVaADeposito(equipo);

    const stock = await getStockOffice(db);
    const esNuevo = await sigueSiendoNuevo(equipo, db);

    return db.equipo.update({
      where: { id },
      data: {
        oficinaId: stock.id,
        oficinaAsignadaId: stock.id,
        estado: esNuevo ? EstadoEquipo.NUEVO : EstadoEquipo.DISPONIBLE,
        ...entradaAStock(esNuevo ? 'LISTO' : 'A_REVISAR'),
        ...(data.condicion ? { condicion: data.condicion } : {}),
        historial: {
          create: {
            accion: 'TRANSFERENCIA',
            oficinaOrigenId: equipo.oficinaId,
            oficinaDestinoId: stock.id,
            usuarioId,
            motivo: data.motivo,
            comentario: data.comentario,
            ticket: data.ticket || (equipo.oficina.tipo === 'MANTENIMIENTO' ? await ticketDeEntradaActual(equipo, db) : null),
            metadata: {
              paseAStock: true,
              estadoAnterior: equipo.estado,
              oficinaAsignadaAnteriorId: equipo.oficinaAsignadaId,
              ...(data.condicion ? { condicion: data.condicion } : {}),
            },
          },
        },
      },
      include: {
        tipoEquipo: true,
        oficina: { include: { seccion: { include: { edificio: { include: { ciudad: true } } } } } },
        oficinaAsignada: { include: { seccion: { include: { edificio: { include: { ciudad: true } } } } } },
      },
    });
  });
}

/**
 * Pase directo a Depósito (descarte / en desuso) desde una oficina, Mantenimiento
 * o Stock, sin pasar por ENTRADA → cambiar asignada → SALIDA. El equipo queda
 * físicamente en Depósito y le pertenece. Se recupera con "Pasar a stock".
 *
 * Sin `motivo` es el traslado de un equipo marcado: usa el motivo de la marca y
 * falla si mientras tanto se la quitaron.
 */
export async function sendToDeposit(id: number, data: {
  motivo?: string;
  comentario?: string;
  ticket?: string;
  condicion?: CondicionEquipo;
}, usuarioId: number) {
  return withEquipmentLock(id, async (db) => {
    const equipo = await db.equipo.findUnique({
      where: { id },
      include: { oficina: true },
    });
    if (!equipo) throw new AppError(404, 'Equipo no encontrado');
    if (equipo.estado === 'PRESTADO') throw new AppError(400, 'El equipo está prestado');
    if (equipo.estado === 'EN_SERVICIO_EXTERNO') throw new AppError(400, 'El equipo está en servicio externo');
    if (equipo.oficina.tipo === 'DEPOSITO') throw new AppError(400, 'El equipo ya está en el Depósito');
    if (!data.motivo && !equipo.paraDepositoDesde) throw new AppError(400, 'El equipo ya no está marcado para depósito');

    const deposito = await getDepositOffice(db);
    const ticketMarca = equipo.paraDepositoDesde ? await ticketDeMarcaDeposito(id, db) : null;

    return db.equipo.update({
      where: { id },
      data: {
        oficinaId: deposito.id,
        oficinaAsignadaId: deposito.id,
        // Explícito: un NUEVO se lee directo de la base y si no seguiría figurando como nuevo
        estado: EstadoEquipo.EN_DEPOSITO,
        ...SALIDA_DE_STOCK,
        ...SIN_MARCA_DEPOSITO,
        ...(data.condicion ? { condicion: data.condicion } : {}),
        historial: {
          create: {
            accion: 'TRANSFERENCIA',
            oficinaOrigenId: equipo.oficinaId,
            oficinaDestinoId: deposito.id,
            usuarioId,
            motivo: data.motivo || equipo.paraDepositoMotivo || 'Marcado para depósito',
            comentario: data.comentario,
            ticket: data.ticket || ticketMarca || (equipo.oficina.tipo === 'MANTENIMIENTO' ? await ticketDeEntradaActual(equipo, db) : null),
            metadata: {
              paseADeposito: true,
              ...(equipo.paraDepositoDesde ? { marcadoDesde: equipo.paraDepositoDesde.toISOString() } : {}),
              estadoAnterior: equipo.estado,
              oficinaAsignadaAnteriorId: equipo.oficinaAsignadaId,
              ...(data.condicion ? { condicion: data.condicion } : {}),
            },
          },
        },
      },
      include: {
        tipoEquipo: true,
        oficina: { include: { seccion: { include: { edificio: { include: { ciudad: true } } } } } },
        oficinaAsignada: { include: { seccion: { include: { edificio: { include: { ciudad: true } } } } } },
      },
    });
  });
}

/** Ticket con el que se marcó el equipo para depósito (el último marcado). */
async function ticketDeMarcaDeposito(equipoId: number, db: Db) {
  const marca = await db.historial.findFirst({
    where: { equipoId, accion: 'CAMBIO_ESTADO', metadata: { path: ['paraDeposito'], equals: true } },
    orderBy: { id: 'desc' },
    select: { ticket: true },
  });
  return marca?.ticket ?? null;
}

/**
 * Marca un equipo para llevarlo al Depósito. No se mueve ni cambia de estado:
 * espera donde está hasta el traslado (`sendMarkedToDeposit`). Si estaba en
 * Stock deja de contar como disponible y pierde la reserva.
 */
export async function markForDeposit(id: number, data: {
  motivo: string;
  comentario?: string;
  ticket?: string;
  condicion?: CondicionEquipo;
}, usuarioId: number) {
  return withEquipmentLock(id, async (db) => {
    const equipo = await db.equipo.findUnique({ where: { id }, include: { oficina: true } });
    if (!equipo) throw new AppError(404, 'Equipo no encontrado');
    if (equipo.estado === 'PRESTADO') throw new AppError(400, 'El equipo está prestado');
    if (equipo.estado === 'EN_SERVICIO_EXTERNO') throw new AppError(400, 'El equipo está en servicio externo');
    if (equipo.oficina.tipo === 'DEPOSITO') throw new AppError(400, 'El equipo ya está en el Depósito');
    if (equipo.paraDepositoDesde) throw new AppError(400, 'El equipo ya está marcado para depósito');

    return db.equipo.update({
      where: { id },
      data: {
        paraDepositoDesde: new Date(),
        paraDepositoMotivo: data.motivo,
        reservadoParaId: null,
        reservadoNota: null,
        reservadoDesde: null,
        ...(data.condicion ? { condicion: data.condicion } : {}),
        historial: {
          create: {
            // Sin oficina destino: no es una llegada (ver ticketDeEntradaActual)
            accion: 'CAMBIO_ESTADO',
            usuarioId,
            motivo: `Marcado para depósito: ${data.motivo}`,
            comentario: data.comentario,
            ticket: data.ticket || (equipo.oficina.tipo === 'MANTENIMIENTO' ? await ticketDeEntradaActual(equipo, db) : null),
            metadata: { paraDeposito: true, ...(data.condicion ? { condicion: data.condicion } : {}) },
          },
        },
      },
    });
  });
}

/** Quita la marca: el equipo sigue donde está y vuelve a tener todas sus acciones. */
export async function unmarkForDeposit(id: number, usuarioId: number) {
  return withEquipmentLock(id, async (db) => {
    const equipo = await db.equipo.findUnique({ where: { id } });
    if (!equipo) throw new AppError(404, 'Equipo no encontrado');
    if (!equipo.paraDepositoDesde) throw new AppError(400, 'El equipo no está marcado para depósito');

    return db.equipo.update({
      where: { id },
      data: {
        ...SIN_MARCA_DEPOSITO,
        historial: {
          create: {
            accion: 'CAMBIO_ESTADO',
            usuarioId,
            motivo: 'Se quitó la marca para depósito',
            metadata: { paraDeposito: false },
          },
        },
      },
    });
  });
}

/** Equipos marcados para depósito que todavía no se llevaron, del más viejo al más nuevo. */
export async function listMarkedForDeposit() {
  return prisma.equipo.findMany({
    where: { paraDepositoDesde: { not: null } },
    select: {
      id: true,
      serie: true,
      modelo: true,
      condicion: true,
      paraDepositoDesde: true,
      paraDepositoMotivo: true,
      tipoEquipo: { select: { id: true, nombre: true } },
      template: { select: { nombre: true } },
      oficina: { select: { id: true, nombre: true, tipo: true } },
      oficinaAsignada: { select: { id: true, nombre: true, tipo: true } },
    },
    orderBy: [{ paraDepositoDesde: 'asc' }, { serie: 'asc' }],
  });
}

/**
 * Día del traslado: pasa al Depósito los equipos marcados que se eligieron.
 * Cada uno va en su propia transacción: si uno no se puede mover (le quitaron
 * la marca, se prestó…), los demás se mueven igual y ése vuelve en `omitidos`.
 */
export async function sendMarkedToDeposit(ids: number[], comentario: string | undefined, usuarioId: number) {
  const enviados: number[] = [];
  const omitidos: { id: number; error: string }[] = [];
  for (const id of new Set(ids)) {
    try {
      await sendToDeposit(id, { comentario }, usuarioId);
      enviados.push(id);
    } catch (error) {
      // Sin oficina Depósito no se puede mover ninguno
      if (!(error instanceof AppError) || error.statusCode === 409) throw error;
      omitidos.push({ id, error: error.message });
    }
  }
  return { enviados, omitidos };
}

/**
 * Equipos físicamente en Stock (disponibles), excluyendo los que están
 * prestados, en servicio externo o marcados para depósito. Ordenados por antigüedad en stock.
 */
export async function listStock() {
  return prisma.equipo.findMany({
    where: {
      oficina: { tipo: 'STOCK' },
      estado: { notIn: ['PRESTADO', 'EN_SERVICIO_EXTERNO'] },
      paraDepositoDesde: null,
    },
    select: {
      id: true,
      serie: true,
      modelo: true,
      estado: true,
      stockEtapa: true,
      stockDesde: true,
      condicion: true,
      garantiaHasta: true,
      createdAt: true,
      reservadoNota: true,
      reservadoDesde: true,
      reservadoPara: { select: { id: true, nombre: true } },
      tipoEquipo: { select: { id: true, nombre: true } },
      template: { select: { id: true, nombre: true, marca: true } },
    },
    orderBy: [{ stockDesde: 'asc' }, { serie: 'asc' }],
  });
}

/** Cambia la etapa de un equipo en Stock (A revisar ↔ Listo). */
export async function setStockStage(id: number, data: {
  etapa: EtapaStock;
  comentario?: string;
  ticket?: string;
  condicion?: CondicionEquipo;
}, usuarioId: number) {
  return withEquipmentLock(id, async (db) => {
    const equipo = await db.equipo.findUnique({
      where: { id },
      include: { oficina: true },
    });
    if (!equipo) throw new AppError(404, 'Equipo no encontrado');
    if (equipo.oficina.tipo !== 'STOCK') {
      throw new AppError(400, 'El equipo no está en Stock');
    }
    rechazarSiVaADeposito(equipo);
    if (equipo.stockEtapa === data.etapa) {
      throw new AppError(400, data.etapa === 'LISTO' ? 'El equipo ya está listo' : 'El equipo ya está a revisar');
    }

    return db.equipo.update({
      where: { id },
      data: {
        stockEtapa: data.etapa,
        ...(data.condicion ? { condicion: data.condicion } : {}),
        // Si no tenía fecha (equipo cargado a mano en Stock), arranca a contar ahora.
        ...(equipo.stockDesde ? {} : { stockDesde: new Date() }),
        historial: {
          create: {
            accion: 'CAMBIO_ESTADO',
            oficinaDestinoId: equipo.oficinaId,
            usuarioId,
            motivo: data.etapa === 'LISTO' ? 'Revisado: listo para entregar' : 'Marcado para revisar',
            comentario: data.comentario,
            ticket: data.ticket || null,
            metadata: { stockEtapa: data.etapa, ...(data.condicion ? { condicion: data.condicion } : {}) },
          },
        },
      },
    });
  });
}

/**
 * Reserva (o libera, con oficinaId null) un equipo del Stock para una oficina.
 * El equipo sigue disponible en Stock; la reserva se borra sola cuando sale.
 */
export async function setStockReservation(id: number, data: {
  oficinaId: number | null;
  nota?: string;
}, usuarioId: number) {
  return withEquipmentLock(id, async (db) => {
    const equipo = await db.equipo.findUnique({
      where: { id },
      include: { oficina: true, reservadoPara: { select: { nombre: true } } },
    });
    if (!equipo) throw new AppError(404, 'Equipo no encontrado');
    if (equipo.oficina.tipo !== 'STOCK') {
      throw new AppError(400, 'Sólo se pueden reservar equipos que están en Stock');
    }
    rechazarSiVaADeposito(equipo);

    if (data.oficinaId === null) {
      if (!equipo.reservadoParaId) throw new AppError(400, 'El equipo no tiene reserva');
      return db.equipo.update({
        where: { id },
        data: {
          reservadoParaId: null,
          reservadoNota: null,
          reservadoDesde: null,
          historial: {
            create: {
              accion: 'CAMBIO_ESTADO',
              oficinaDestinoId: equipo.oficinaId,
              usuarioId,
              motivo: `Reserva liberada (era para ${equipo.reservadoPara?.nombre ?? 'otra oficina'})`,
              metadata: { reserva: null },
            },
          },
        },
      });
    }

    const oficina = await db.oficina.findUnique({ where: { id: data.oficinaId } });
    if (!oficina) throw new AppError(404, 'Oficina no encontrada');
    if (oficina.tipo !== 'OFICINA' && oficina.tipo !== 'SOPORTE') {
      throw new AppError(400, 'Sólo se puede reservar para una oficina común o de Soporte');
    }

    const nota = data.nota?.trim() || null;
    return db.equipo.update({
      where: { id },
      data: {
        reservadoParaId: oficina.id,
        reservadoNota: nota,
        reservadoDesde: equipo.reservadoParaId === oficina.id && equipo.reservadoDesde ? equipo.reservadoDesde : new Date(),
        historial: {
          create: {
            accion: 'CAMBIO_ESTADO',
            oficinaDestinoId: oficina.id,
            usuarioId,
            motivo: `Reservado para ${oficina.nombre}`,
            comentario: nota,
            metadata: { reserva: { oficinaId: oficina.id } },
          },
        },
      },
    });
  });
}

export async function getEquipmentTypes() {
  return prisma.tipoEquipo.findMany({ orderBy: { nombre: 'asc' } });
}

/** Devuelve el próximo número de serie disponible (máximo actual + 1) */
export async function getNextSerie(): Promise<number> {
  const result = await prisma.equipo.aggregate({ _max: { serie: true } });
  return (result._max.serie ?? 0) + 1;
}

/** Fotos activas que puede tener un equipo (las eliminadas no cuentan). */
export const MAX_FOTOS_POR_EQUIPO = 20;

/** Agrega una nueva imagen al equipo */
export async function saveEquipmentImage(equipoId: number, uploadedFilePath: string, usuarioId: number, descripcion?: string) {
  const equipo = await prisma.equipo.findUnique({ where: { id: equipoId } });
  if (!equipo) {
    await unlink(uploadedFilePath).catch(() => {});
    throw new AppError(404, 'Equipo no encontrado');
  }
  const activas = await prisma.equipoImagen.count({ where: { equipoId, deletedAt: null } });
  if (activas >= MAX_FOTOS_POR_EQUIPO) {
    await unlink(uploadedFilePath).catch(() => {});
    throw new AppError(400, `El equipo ya tiene ${MAX_FOTOS_POR_EQUIPO} fotos. Eliminá alguna antes de subir otra.`);
  }

  const filename = path.basename(uploadedFilePath);
  const url = `/uploads/equipment/${filename}`;

  const imagen = await prisma.equipoImagen.create({ data: { equipoId, url, descripcion } });

  await prisma.historial.create({
    data: {
      equipoId,
      accion: 'FOTO_AGREGADA',
      usuarioId,
      motivo: 'Foto agregada',
      oficinaDestinoId: equipo.oficinaId,
    },
  });

  return imagen;
}

/** Soft-delete de una imagen del equipo */
export async function deleteEquipmentImage(equipoId: number, imageId: number, usuarioId: number) {
  const equipo = await prisma.equipo.findUnique({ where: { id: equipoId } });
  const imagen = await prisma.equipoImagen.findFirst({ where: { id: imageId, equipoId, deletedAt: null } });
  if (!imagen) throw new AppError(404, 'Imagen no encontrada');

  await prisma.equipoImagen.update({ where: { id: imageId }, data: { deletedAt: new Date() } });

  if (equipo) {
    await prisma.historial.create({
      data: {
        equipoId,
        accion: 'FOTO_ELIMINADA',
        usuarioId,
        motivo: 'Foto eliminada',
        oficinaDestinoId: equipo.oficinaId,
      },
    });
  }
}

/** Actualiza la descripción de una imagen */
export async function updateImageDescription(equipoId: number, imageId: number, descripcion: string | null, usuarioId: number) {
  const equipo = await prisma.equipo.findUnique({ where: { id: equipoId } });
  const imagen = await prisma.equipoImagen.findFirst({ where: { id: imageId, equipoId, deletedAt: null } });
  if (!imagen) throw new AppError(404, 'Imagen no encontrada');

  const updated = await prisma.equipoImagen.update({ where: { id: imageId }, data: { descripcion } });

  if (equipo) {
    await prisma.historial.create({
      data: {
        equipoId,
        accion: 'EDICION',
        usuarioId,
        motivo: 'Descripción de foto actualizada',
        oficinaDestinoId: equipo.oficinaId,
      },
    });
  }

  return updated;
}

/**
 * Equipos de una oficina que están en Mantenimiento, con el ticket de su
 * ENTRADA. Al entregar un equipo desde Stock a esa oficina (reemplazo), la
 * ficha los ofrece para usar el mismo ticket.
 */
export async function getMaintenanceTicketsForOffice(oficinaId: number) {
  const equipos = await prisma.equipo.findMany({
    where: { oficinaAsignadaId: oficinaId, oficina: { tipo: 'MANTENIMIENTO' } },
    select: { id: true, serie: true, oficinaId: true, modelo: true, tipoEquipo: { select: { nombre: true } } },
    orderBy: { serie: 'asc' },
    take: 50,
  });

  const conTicket = await Promise.all(equipos.map(async (eq) => {
    const entrada = await prisma.historial.findFirst({
      where: { equipoId: eq.id, oficinaDestinoId: eq.oficinaId },
      orderBy: { id: 'desc' },
      select: { id: true, accion: true, ticket: true, ticketPendiente: true, motivo: true, fecha: true },
    });
    if (entrada?.accion !== 'ENVIO_SOPORTE') return null;
    return {
      equipoId: eq.id,
      serie: eq.serie,
      tipo: eq.tipoEquipo.nombre,
      modelo: eq.modelo,
      historialId: entrada.id,
      ticket: entrada.ticket,
      ticketPendiente: entrada.ticketPendiente,
      motivo: entrada.motivo,
      fecha: entrada.fecha,
    };
  }));
  return conTicket.filter((x) => x !== null);
}
