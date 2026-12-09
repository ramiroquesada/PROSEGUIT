/**
 * Libera espacio en uploads/equipment. Se corre a mano cuando hace falta.
 *
 *   Vista previa (no cambia nada):
 *     node dist/scripts/limpiar-fotos.js
 *   Aplicar:
 *     node dist/scripts/limpiar-fotos.js --apply [--dias=30]
 *
 * Borra:
 *   - Fotos eliminadas desde la app hace más de N días (30 por defecto): el archivo
 *     y su fila. Hasta entonces se conservan por si hubo un error.
 *   - Archivos huérfanos: están en la carpeta pero ninguna foto los referencia
 *     (subidas que fallaron a mitad). Sólo los de más de un día, para no tocar
 *     una subida en curso.
 *
 * El historial (FOTO_AGREGADA / FOTO_ELIMINADA) no se toca.
 * En desarrollo: npx tsx src/scripts/limpiar-fotos.ts [--apply] [--dias=30]
 */
import { readdir, stat, unlink } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { prisma } from '../utils/prisma.js';

const DIA = 86_400_000;
export const UPLOADS_EQUIPMENT_DIR = path.join(process.cwd(), 'uploads', 'equipment');
const URL_PREFIX = '/uploads/equipment/';

export interface FotoDb { id: number; url: string; deletedAt: Date | null }
export interface ArchivoDisco { nombre: string; modificado: Date; bytes: number }

/**
 * Decide qué borrar sin tocar nada.
 * - `filas`: fotos eliminadas hace más de `dias` días (se borra la fila y su archivo si existe).
 * - `archivos`: nombres de archivo a borrar del disco (los de esas filas + huérfanos de más de un día).
 */
export function planificarLimpieza(fotos: FotoDb[], archivos: ArchivoDisco[], dias: number, ahora = new Date()) {
  const corte = ahora.getTime() - dias * DIA;
  const nombreDe = (url: string) => (url.startsWith(URL_PREFIX) ? url.slice(URL_PREFIX.length) : null);

  const filas = fotos.filter((f) => f.deletedAt && f.deletedAt.getTime() < corte);
  const idsFilas = new Set(filas.map((f) => f.id));

  // Un archivo que todavía usa alguna foto (activa o eliminada hace poco) no se borra
  const enUso = new Set(
    fotos.filter((f) => !idsFilas.has(f.id)).map((f) => nombreDe(f.url)).filter((n): n is string => n !== null),
  );
  const deFilas = new Set(filas.map((f) => nombreDe(f.url)).filter((n): n is string => n !== null));
  const referenciados = new Set([...enUso, ...deFilas]);

  const borrar = archivos.filter((a) => {
    if (enUso.has(a.nombre)) return false;
    if (deFilas.has(a.nombre)) return true;
    // Huérfano: nadie lo referencia y no es de una subida en curso
    return !referenciados.has(a.nombre) && ahora.getTime() - a.modificado.getTime() > DIA;
  });

  return {
    filas,
    archivos: borrar,
    huerfanos: borrar.filter((a) => !deFilas.has(a.nombre)).length,
    bytes: borrar.reduce((acc, a) => acc + a.bytes, 0),
  };
}

async function leerCarpeta(dir: string): Promise<ArchivoDisco[]> {
  const nombres = await readdir(dir).catch((e: NodeJS.ErrnoException) => {
    if (e.code === 'ENOENT') return [] as string[];
    throw e;
  });
  const archivos: ArchivoDisco[] = [];
  for (const nombre of nombres) {
    const s = await stat(path.join(dir, nombre));
    if (s.isFile()) archivos.push({ nombre, modificado: s.mtime, bytes: s.size });
  }
  return archivos;
}

const mb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;

async function main() {
  const args = process.argv.slice(2);
  const aplicar = args.includes('--apply');
  const diasArg = args.find((a) => a.startsWith('--dias='));
  const dias = diasArg ? Number(diasArg.split('=')[1]) : 30;
  if (!Number.isInteger(dias) || dias < 1) throw new Error('--dias debe ser un entero >= 1');

  const [fotos, archivos] = await Promise.all([
    prisma.equipoImagen.findMany({ select: { id: true, url: true, deletedAt: true } }),
    leerCarpeta(UPLOADS_EQUIPMENT_DIR),
  ]);
  const plan = planificarLimpieza(fotos, archivos, dias);

  console.log(`Carpeta: ${UPLOADS_EQUIPMENT_DIR}`);
  console.log(`Fotos en la base: ${fotos.length} · archivos en disco: ${archivos.length} (${mb(archivos.reduce((a, f) => a + f.bytes, 0))})`);
  console.log(`Fotos eliminadas hace más de ${dias} días: ${plan.filas.length}`);
  console.log(`Archivos huérfanos (más de un día): ${plan.huerfanos}`);
  console.log(`Espacio a liberar: ${mb(plan.bytes)}`);

  if (!aplicar) {
    console.log('\nVista previa: no se cambió nada. Para aplicar: --apply');
    return;
  }
  if (plan.filas.length === 0 && plan.archivos.length === 0) {
    console.log('\nNada para limpiar.');
    return;
  }

  // Primero la base (si falla no se borró ningún archivo); después el disco
  await prisma.equipoImagen.deleteMany({ where: { id: { in: plan.filas.map((f) => f.id) } } });
  let borrados = 0;
  for (const a of plan.archivos) {
    await unlink(path.join(UPLOADS_EQUIPMENT_DIR, a.nombre))
      .then(() => { borrados++; })
      .catch((e: NodeJS.ErrnoException) => { if (e.code !== 'ENOENT') console.warn(`No se pudo borrar ${a.nombre}: ${e.message}`); });
  }
  console.log(`\nListo: ${plan.filas.length} foto(s) borradas de la base, ${borrados} archivo(s) borrados del disco.`);
}

const isDirectExecution = process.argv[1]
  ? pathToFileURL(process.argv[1]).href === import.meta.url
  : false;

if (isDirectExecution) {
  main()
    .catch((error) => {
      console.error('\nERROR:', error instanceof Error ? error.message : error);
      process.exitCode = 1;
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
