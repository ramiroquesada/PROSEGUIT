import { prisma } from '../../utils/prisma.js';
import { AppError } from '../../middleware/error-handler.js';

const withCounts = {
  _count: { select: { equipos: true, templates: true } },
} as const;

/** Normaliza el nombre: recorta y colapsa espacios internos */
function normalizeNombre(nombre: string): string {
  return nombre.trim().replace(/\s+/g, ' ');
}

/** Falla con 409 si ya existe otro tipo con el mismo nombre (sin distinguir mayúsculas) */
async function assertNombreDisponible(nombre: string, excludeId?: number) {
  const existing = await prisma.tipoEquipo.findFirst({
    where: {
      nombre: { equals: nombre, mode: 'insensitive' },
      ...(excludeId ? { NOT: { id: excludeId } } : {}),
    },
    select: { id: true, nombre: true },
  });
  if (existing) {
    throw new AppError(409, `Ya existe un tipo de equipo llamado "${existing.nombre}"`);
  }
}

export async function listEquipmentTypes() {
  return prisma.tipoEquipo.findMany({
    include: withCounts,
    orderBy: { nombre: 'asc' },
  });
}

export async function createEquipmentType(data: { nombre: string; icono?: string | null }) {
  const nombre = normalizeNombre(data.nombre);
  if (!nombre) throw new AppError(400, 'El nombre es obligatorio');
  await assertNombreDisponible(nombre);

  return prisma.tipoEquipo.create({
    data: { nombre, icono: data.icono?.trim() || null },
    include: withCounts,
  });
}

export async function updateEquipmentType(id: number, data: { nombre?: string; icono?: string | null }) {
  const existing = await prisma.tipoEquipo.findUnique({ where: { id } });
  if (!existing) throw new AppError(404, 'Tipo de equipo no encontrado');

  const update: { nombre?: string; icono?: string | null } = {};
  if (data.nombre !== undefined) {
    const nombre = normalizeNombre(data.nombre);
    if (!nombre) throw new AppError(400, 'El nombre es obligatorio');
    if (nombre.toLowerCase() !== existing.nombre.toLowerCase()) {
      await assertNombreDisponible(nombre, id);
    }
    update.nombre = nombre;
  }
  if (data.icono !== undefined) update.icono = data.icono?.trim() || null;

  return prisma.tipoEquipo.update({
    where: { id },
    data: update,
    include: withCounts,
  });
}

export async function deleteEquipmentType(id: number) {
  const existing = await prisma.tipoEquipo.findUnique({
    where: { id },
    include: withCounts,
  });
  if (!existing) throw new AppError(404, 'Tipo de equipo no encontrado');

  const { equipos, templates } = existing._count;
  if (equipos > 0 || templates > 0) {
    const partes = [
      equipos > 0 ? `${equipos} equipo${equipos !== 1 ? 's' : ''}` : null,
      templates > 0 ? `${templates} plantilla${templates !== 1 ? 's' : ''}` : null,
    ].filter(Boolean).join(' y ');
    throw new AppError(400, `No se puede eliminar: lo usan ${partes}. Cambiales el tipo primero.`);
  }

  await prisma.tipoEquipo.delete({ where: { id } });
}
