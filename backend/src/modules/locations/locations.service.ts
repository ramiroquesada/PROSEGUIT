import { prisma } from '../../utils/prisma.js';
import { AppError } from '../../middleware/error-handler.js';

/** Include estándar para traer la ruta completa de una oficina: Ciudad › Edificio › Sección */
export const RUTA_OFICINA = { seccion: { include: { edificio: { include: { ciudad: true } } } } } as const;

export async function getLocationTree() {
  return prisma.ciudad.findMany({
    include: {
      edificios: {
        include: {
          secciones: {
            include: {
              oficinas: {
                orderBy: { nombre: 'asc' },
                // Para mostrar y ordenar por cantidad de equipos en Ubicaciones
                include: { _count: { select: { equipos: true, equiposAsignados: true } } },
              },
            },
            orderBy: { nombre: 'asc' },
          },
        },
        orderBy: { nombre: 'asc' },
      },
    },
    orderBy: { nombre: 'asc' },
  });
}

export async function createCity(nombre: string) {
  return prisma.ciudad.create({ data: { nombre } });
}

export async function createBuilding(nombre: string, ciudadId: number) {
  const ciudad = await prisma.ciudad.findUnique({ where: { id: ciudadId } });
  if (!ciudad) throw new AppError(404, 'Ciudad no encontrada');
  return prisma.edificio.create({ data: { nombre, ciudadId } });
}

export async function createSection(nombre: string, edificioId: number) {
  const edificio = await prisma.edificio.findUnique({ where: { id: edificioId } });
  if (!edificio) throw new AppError(404, 'Edificio no encontrado');
  return prisma.seccion.create({ data: { nombre, edificioId } });
}

export async function createOffice(nombre: string, seccionId: number) {
  const seccion = await prisma.seccion.findUnique({ where: { id: seccionId } });
  if (!seccion) throw new AppError(404, 'Sección no encontrada');
  return prisma.oficina.create({ data: { nombre, seccionId } });
}

export async function updateCity(id: number, nombre: string) {
  return prisma.ciudad.update({ where: { id }, data: { nombre } });
}

export async function updateBuilding(id: number, nombre: string) {
  return prisma.edificio.update({ where: { id }, data: { nombre } });
}

export async function updateSection(id: number, nombre: string) {
  return prisma.seccion.update({ where: { id }, data: { nombre } });
}

export async function updateOffice(id: number, nombre: string) {
  return prisma.oficina.update({ where: { id }, data: { nombre } });
}

export async function deleteCity(id: number) {
  const ciudad = await prisma.ciudad.findUnique({
    where: { id },
    include: {
      edificios: { include: { secciones: { include: { _count: { select: { oficinas: true } } } } } },
    },
  });
  if (!ciudad) throw new AppError(404, 'Ciudad no encontrada');

  const hasOficinas = ciudad.edificios.some((e) => e.secciones.some((s) => s._count.oficinas > 0));
  if (hasOficinas) throw new AppError(409, 'La ciudad tiene oficinas — movelas o eliminalas primero');

  return prisma.$transaction(async (tx) => {
    await tx.seccion.deleteMany({ where: { edificio: { ciudadId: id } } });
    await tx.edificio.deleteMany({ where: { ciudadId: id } });
    return tx.ciudad.delete({ where: { id } });
  });
}

export async function deleteBuilding(id: number) {
  const edificio = await prisma.edificio.findUnique({
    where: { id },
    include: { secciones: { include: { _count: { select: { oficinas: true } } } } },
  });
  if (!edificio) throw new AppError(404, 'Edificio no encontrado');

  if (edificio.secciones.some((s) => s._count.oficinas > 0)) {
    throw new AppError(409, 'El edificio tiene oficinas — movelas o eliminalas primero');
  }

  return prisma.$transaction(async (tx) => {
    await tx.seccion.deleteMany({ where: { edificioId: id } });
    return tx.edificio.delete({ where: { id } });
  });
}
export async function deleteSection(id: number) {
  const seccion = await prisma.seccion.findUnique({
    where: { id },
    include: { _count: { select: { oficinas: true } } },
  });
  if (!seccion) throw new AppError(404, 'Sección no encontrada');
  if (seccion._count.oficinas > 0) throw new AppError(409, 'La sección tiene oficinas — eliminalas primero');

  return prisma.seccion.delete({ where: { id } });
}

/** Oficinas de las que depende el funcionamiento de la app: sin ellas las acciones dan 409 */
const OFICINAS_DEL_SISTEMA = ['MANTENIMIENTO', 'STOCK', 'DEPOSITO'] as const;

export async function deleteOffice(id: number) {
  const oficina = await prisma.oficina.findUnique({
    where: { id },
    include: {
      _count: {
        select: {
          equipos: true,
          equiposAsignados: true,
          historialOrigen: true,
          historialDestino: true,
          prestamos: true,
          movimientosInsumo: true,
        },
      },
    },
  });
  if (!oficina) throw new AppError(404, 'Oficina no encontrada');

  if ((OFICINAS_DEL_SISTEMA as readonly string[]).includes(oficina.tipo)) {
    throw new AppError(409, 'No se puede eliminar: es una oficina del sistema (Mantenimiento, Stock o Depósito)');
  }

  const c = oficina._count;
  if (c.equipos + c.equiposAsignados > 0) {
    throw new AppError(409, 'No se puede eliminar: la oficina tiene equipos ubicados o asignados');
  }

  // Borrarla dejaría el historial, los préstamos y los movimientos sin oficina
  // (se pierde la trazabilidad de adónde fueron los equipos).
  if (c.historialOrigen + c.historialDestino + c.prestamos + c.movimientosInsumo > 0) {
    throw new AppError(
      409,
      'No se puede eliminar: la oficina figura en el historial, préstamos o movimientos de insumos. ' +
      'Si cambió de nombre o de lugar, renombrala o movela en vez de borrarla.',
    );
  }

  return prisma.oficina.delete({ where: { id } });
}


function cantidadEquipos(oficina: { tipo: string; _count: { equipos: number; equiposAsignados: number } }) {
  return oficina.tipo === 'MANTENIMIENTO' ? oficina._count.equipos : oficina._count.equiposAsignados;
}

export async function getOfficeMovePreview(id: number) {
  const oficina = await prisma.oficina.findUnique({
    where: { id },
    include: {
      ...RUTA_OFICINA,
      _count: { select: { equipos: true, equiposAsignados: true } },
    },
  });
  if (!oficina) throw new AppError(404, 'Oficina no encontrada');

  const { seccion } = oficina;
  return {
    id: oficina.id,
    nombre: oficina.nombre,
    cantidadEquipos: cantidadEquipos(oficina),
    ubicacionActual: {
      ciudadId: seccion.edificio.ciudad.id,
      ciudadNombre: seccion.edificio.ciudad.nombre,
      edificioId: seccion.edificio.id,
      edificioNombre: seccion.edificio.nombre,
      seccionId: seccion.id,
      seccionNombre: seccion.nombre,
    },
  };
}

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

/**
 * Mueve una oficina a otra sección (de cualquier edificio o ciudad) y lo deja en el registro
 * de movimientos. Los equipos siguen apuntando a la misma oficina, así que "se mueven" con ella.
 * Recibe la transacción para que el script de reorganización pueda agrupar varios movimientos.
 */
export async function moveOfficeTx(tx: Tx, id: number, seccionId: number, usuarioId: number, motivo?: string) {
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(3, ${id})::text`;

  const oficina = await tx.oficina.findUnique({
    where: { id },
    include: {
      ...RUTA_OFICINA,
      _count: { select: { equipos: true, equiposAsignados: true } },
    },
  });
  if (!oficina) throw new AppError(404, 'Oficina no encontrada');
  if (oficina.seccionId === seccionId) {
    throw new AppError(400, 'La oficina ya pertenece a la sección seleccionada');
  }

  const destino = await tx.seccion.findUnique({
    where: { id: seccionId },
    include: { edificio: { include: { ciudad: true } } },
  });
  if (!destino) throw new AppError(404, 'Sección destino no encontrada');

  const actualizada = await tx.oficina.update({
    where: { id },
    data: { seccionId },
    include: RUTA_OFICINA,
  });

  const origen = oficina.seccion;
  const movimiento = await tx.movimientoUbicacion.create({
    data: {
      entidad: 'OFICINA',
      entidadId: oficina.id,
      entidadNombre: oficina.nombre,
      origenCiudadId: origen.edificio.ciudad.id,
      origenCiudadNombre: origen.edificio.ciudad.nombre,
      origenEdificioId: origen.edificio.id,
      origenEdificioNombre: origen.edificio.nombre,
      origenSeccionId: origen.id,
      origenSeccionNombre: origen.nombre,
      destinoCiudadId: destino.edificio.ciudad.id,
      destinoCiudadNombre: destino.edificio.ciudad.nombre,
      destinoEdificioId: destino.edificio.id,
      destinoEdificioNombre: destino.edificio.nombre,
      destinoSeccionId: destino.id,
      destinoSeccionNombre: destino.nombre,
      cantidadEquipos: cantidadEquipos(oficina),
      motivo: motivo?.trim() || null,
      usuarioId,
    },
  });

  return { oficina: actualizada, movimiento };
}

export async function moveOffice(id: number, seccionId: number, usuarioId: number, motivo?: string) {
  try {
    return await prisma.$transaction((tx) => moveOfficeTx(tx, id, seccionId, usuarioId, motivo));
  } catch (e: any) {
    if (e?.code === 'P2002') throw new AppError(409, 'Ya existe una oficina con ese nombre en la sección destino');
    throw e;
  }
}

/** Mueve una sección (con todas sus oficinas) a otro edificio, de la misma u otra ciudad. */
export async function moveSection(id: number, edificioId: number, usuarioId: number, motivo?: string) {
  try {
    return await prisma.$transaction(async (tx) => {
      const seccion = await tx.seccion.findUnique({
        where: { id },
        include: {
          edificio: { include: { ciudad: true } },
          oficinas: { include: { _count: { select: { equipos: true, equiposAsignados: true } } } },
        },
      });
      if (!seccion) throw new AppError(404, 'Sección no encontrada');
      if (seccion.edificioId === edificioId) {
        throw new AppError(400, 'La sección ya pertenece al edificio seleccionado');
      }

      const destino = await tx.edificio.findUnique({ where: { id: edificioId }, include: { ciudad: true } });
      if (!destino) throw new AppError(404, 'Edificio destino no encontrado');

      const actualizada = await tx.seccion.update({ where: { id }, data: { edificioId } });

      await tx.movimientoUbicacion.create({
        data: {
          entidad: 'SECCION',
          entidadId: seccion.id,
          entidadNombre: seccion.nombre,
          origenCiudadId: seccion.edificio.ciudad.id,
          origenCiudadNombre: seccion.edificio.ciudad.nombre,
          origenEdificioId: seccion.edificio.id,
          origenEdificioNombre: seccion.edificio.nombre,
          destinoCiudadId: destino.ciudad.id,
          destinoCiudadNombre: destino.ciudad.nombre,
          destinoEdificioId: destino.id,
          destinoEdificioNombre: destino.nombre,
          cantidadEquipos: seccion.oficinas.reduce((total, o) => total + cantidadEquipos(o), 0),
          motivo: motivo?.trim() || null,
          usuarioId,
        },
      });

      return actualizada;
    });
  } catch (e: any) {
    if (e?.code === 'P2002') throw new AppError(409, 'Ya existe una sección con ese nombre en el edificio destino');
    throw e;
  }
}
