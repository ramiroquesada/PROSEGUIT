import { prisma } from '../../utils/prisma.js';
import { AppError } from '../../middleware/error-handler.js';
import { paginatedResult, type PaginationParams } from '../../utils/pagination.js';
import { estadoPorOficina, type EstadoDerivado } from '../../utils/equipment-status.js';

interface LoanFilters {
  activo?: boolean;
  equipoId?: number;
  search?: string;
  /** Sólo activos con fecha prevista ya pasada. */
  vencidos?: boolean;
}

/** Nombre provisorio que se pone cuando no se conoce al funcionario. */
const nombreProvisorio = (ficha: number) => `Funcionario ${ficha}`;

/** Hoy a las 00:00 (fecha sin hora, para comparar con fechaDevolucionPrevista). */
function hoy() {
  const d = new Date();
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
}

/** Datos de un funcionario por ficha, para autocompletar el préstamo (404 si no existe). */
export async function getFuncionario(ficha: number) {
  if (!Number.isInteger(ficha) || ficha <= 0) throw new AppError(400, 'Ficha inválida');
  const f = await prisma.funcionario.findUnique({
    where: { ficha },
    select: { ficha: true, nombre: true, oficina: { select: { id: true, nombre: true } } },
  });
  if (!f) throw new AppError(404, 'No hay un funcionario con esa ficha');
  return { ...f, nombreProvisorio: f.nombre === nombreProvisorio(ficha) };
}

export async function listLoans(pagination: PaginationParams, filters: LoanFilters) {
  const where: any = {};

  if (filters.activo !== undefined) where.activo = filters.activo;
  if (filters.equipoId) where.equipoId = filters.equipoId;
  if (filters.vencidos) {
    where.activo = true;
    where.fechaDevolucionPrevista = { lt: hoy() };
  }

  if (filters.search) {
    const searchNum = Number(filters.search);
    where.OR = [
      { solicitante: { nombre: { contains: filters.search, mode: 'insensitive' } } },
      { equipo: { modelo: { contains: filters.search, mode: 'insensitive' } } },
      ...(Number.isInteger(searchNum) ? [
        { equipo: { serie: searchNum } },
        { solicitanteFicha: searchNum },
      ] : []),
    ];
  }

  const [data, total] = await Promise.all([
    prisma.prestamo.findMany({
      where,
      include: {
        equipo: {
          select: { id: true, serie: true, modelo: true, tipoEquipo: { select: { nombre: true } } },
        },
        oficinaDestino: { select: { id: true, nombre: true } },
        solicitante: { select: { ficha: true, nombre: true } },
        tecnico: { select: { id: true, nombre: true, ficha: true } },
        devueltoPor: { select: { ficha: true, nombre: true } },
        recibidoPor: { select: { id: true, nombre: true } },
      },
      orderBy: { fechaPrestamo: 'desc' },
      skip: (pagination.page - 1) * pagination.limit,
      take: pagination.limit,
    }),
    prisma.prestamo.count({ where }),
  ]);

  return paginatedResult(data, total, pagination);
}

export async function createLoan(data: {
  equipoId: number;
  oficinaDestinoId: number;
  solicitanteFicha: number;
  solicitanteNombre?: string;
  fechaDevolucionPrevista?: string;
  motivo?: string;
}, tecnicoId: number) {
  if (data.fechaDevolucionPrevista && new Date(data.fechaDevolucionPrevista) < hoy()) {
    throw new AppError(400, 'La fecha prevista de devolución no puede ser anterior a hoy');
  }
  return prisma.$transaction(async (tx) => {
    // Serializa todos los préstamos del mismo equipo, incluso antes de poder
    // aplicar la restricción única sobre los datos heredados.
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(1, ${data.equipoId})::text`;

    const equipo = await tx.equipo.findUnique({
      where: { id: data.equipoId },
      include: { oficina: { select: { tipo: true } } },
    });
    if (!equipo) throw new AppError(404, 'Equipo no encontrado');

    // Sólo se presta un equipo que físicamente se puede entregar
    if (equipo.estado === 'EN_SERVICIO_EXTERNO') {
      throw new AppError(400, 'El equipo está en servicio externo');
    }
    if (equipo.oficina.tipo === 'MANTENIMIENTO') {
      throw new AppError(400, 'El equipo está en Mantenimiento: dale SALIDA antes de prestarlo');
    }
    if (equipo.oficina.tipo === 'DEPOSITO') {
      throw new AppError(400, 'El equipo está en el Depósito y no se puede prestar');
    }
    if (equipo.paraDepositoDesde) {
      throw new AppError(400, 'El equipo está marcado para depósito y no se puede prestar');
    }

    // Antes una oficina inexistente terminaba en un 500 por la clave foránea
    const destino = await tx.oficina.findUnique({
      where: { id: data.oficinaDestinoId },
      select: { tipo: true },
    });
    if (!destino) throw new AppError(404, 'Oficina destino no encontrada');
    if (destino.tipo === 'MANTENIMIENTO' || destino.tipo === 'STOCK' || destino.tipo === 'DEPOSITO') {
      throw new AppError(400, 'El préstamo tiene que ir a una oficina (no a Mantenimiento, Stock ni Depósito)');
    }

    const activeLoan = await tx.prestamo.findFirst({
      where: { equipoId: data.equipoId, activo: true },
      select: { id: true },
    });
    if (activeLoan || equipo.estado === 'PRESTADO') {
      throw new AppError(400, 'El equipo ya está prestado');
    }

    // Si se cargó el nombre, crea la ficha con él o reemplaza el nombre provisorio.
    const nombre = data.solicitanteNombre?.trim();
    const existente = await tx.funcionario.findUnique({ where: { ficha: data.solicitanteFicha } });
    if (!existente) {
      await tx.funcionario.create({
        data: { ficha: data.solicitanteFicha, nombre: nombre || nombreProvisorio(data.solicitanteFicha) },
      });
    } else if (nombre && existente.nombre === nombreProvisorio(data.solicitanteFicha)) {
      await tx.funcionario.update({ where: { ficha: data.solicitanteFicha }, data: { nombre } });
    }

    const prestamo = await tx.prestamo.create({
      data: {
        equipoId: data.equipoId,
        oficinaDestinoId: data.oficinaDestinoId,
        solicitanteFicha: data.solicitanteFicha,
        tecnicoId,
        motivo: data.motivo,
        fechaDevolucionPrevista: data.fechaDevolucionPrevista ? new Date(data.fechaDevolucionPrevista) : null,
        activo: true,
      },
      include: {
        equipo: { select: { id: true, serie: true, modelo: true } },
        solicitante: true,
      },
    });

    await tx.equipo.update({
      where: { id: data.equipoId },
      data: {
        estado: 'PRESTADO',
        historial: {
          create: {
            accion: 'PRESTAMO',
            oficinaOrigenId: equipo.oficinaId,
            oficinaDestinoId: data.oficinaDestinoId,
            usuarioId: tecnicoId,
            motivo: data.motivo || 'Préstamo de equipo',
          },
        },
      },
    });

    return prestamo;
  });
}

export async function returnLoan(prestamoId: number, data: {
  devueltoPorFicha: number;
}, recibidoPorId: number) {
  return prisma.$transaction(async (tx) => {
    // Impide dos devoluciones simultáneas del mismo préstamo.
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(2, ${prestamoId})::text`;

    const prestamo = await tx.prestamo.findUnique({
      where: { id: prestamoId },
      include: { equipo: true },
    });

    if (!prestamo) throw new AppError(404, 'Préstamo no encontrado');
    if (!prestamo.activo) throw new AppError(400, 'El préstamo ya fue devuelto');

    // Serializa cambios de estado del equipo con altas u otras devoluciones.
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(1, ${prestamo.equipoId})::text`;

    if (data.devueltoPorFicha > 0) {
      await tx.funcionario.upsert({
        where: { ficha: data.devueltoPorFicha },
        update: {},
        create: { ficha: data.devueltoPorFicha, nombre: nombreProvisorio(data.devueltoPorFicha) },
      });
    }

    const updated = await tx.prestamo.update({
      where: { id: prestamoId },
      data: {
        activo: false,
        fechaDevolucion: new Date(),
        devueltoPorFicha: data.devueltoPorFicha > 0 ? data.devueltoPorFicha : null,
        recibidoPorId,
      },
      include: {
        equipo: { select: { id: true, serie: true, modelo: true } },
        solicitante: true,
      },
    });

    const remainingActiveLoans = await tx.prestamo.count({
      where: { equipoId: prestamo.equipoId, activo: true },
    });

    let nextState: 'PRESTADO' | EstadoDerivado = 'PRESTADO';
    if (remainingActiveLoans === 0) {
      const oficinaEquipo = await tx.oficina.findUnique({ where: { id: prestamo.equipo.oficinaId } });
      nextState = oficinaEquipo ? estadoPorOficina(oficinaEquipo.tipo) : 'ACTIVO';
    }

    await tx.equipo.update({
      where: { id: prestamo.equipoId },
      data: {
        estado: nextState,
        historial: {
          create: {
            accion: 'DEVOLUCION',
            oficinaDestinoId: prestamo.equipo.oficinaId,
            usuarioId: recibidoPorId,
            motivo: 'Devolución de préstamo',
          },
        },
      },
    });

    return updated;
  });
}
