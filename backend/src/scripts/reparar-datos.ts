/**
 * Repara datos heredados de seguit v1 que el audit (`audit-data`) marca como
 * inconsistentes. Se corre a mano y sólo cuando hace falta.
 *
 *   Vista previa (no cambia nada):
 *     node dist/scripts/reparar-datos.js
 *   Aplicar una o varias reparaciones:
 *     node dist/scripts/reparar-datos.js --apply --prestamos --textos
 *
 * Reparaciones (sin ninguna, la vista previa muestra todas):
 *   --prestamos  Cierra préstamos activos duplicados: por equipo queda activo
 *                sólo el más reciente; los anteriores se cierran con fecha de
 *                devolución = fecha del préstamo que los reemplazó. También
 *                cierra los que figuran activos pero ya tienen fecha de devolución.
 *   --textos     Corrige texto con doble codificación ("GenÃ©rica" → "Genérica")
 *                en nombres de tipos, plantillas, oficinas, secciones, ciudades,
 *                funcionarios y en modelo/observación de equipos.
 *
 * Todo se aplica en una sola transacción: o se aplica todo o nada.
 * En desarrollo: npx tsx src/scripts/reparar-datos.ts [--apply] [--prestamos] [--textos]
 */
import { prisma } from '../utils/prisma.js';
import type { PrismaClient } from '@prisma/client';
import { pathToFileURL } from 'node:url';

// ─── Texto con doble codificación ────────────────────────────

/** "Ã©", "Ã±", "Âº"…: un byte de arranque UTF-8 leído como Latin-1. */
const MOJIBAKE = /[ÂÃ][\u0080-¿]/;

/**
 * Devuelve el texto corregido, o null si no hay nada que corregir o si no se
 * puede corregir con seguridad (caracteres fuera de Latin-1 o bytes inválidos).
 */
export function repararMojibake(texto: string): string | null {
  if (!MOJIBAKE.test(texto)) return null;
  for (const ch of texto) {
    if (ch.codePointAt(0)! > 0xff) return null;
  }
  const reparado = Buffer.from(texto, 'latin1').toString('utf8');
  if (reparado.includes('�') || reparado === texto) return null;
  return reparado;
}

type CampoTexto = { tabla: string; campo: string; leer: (db: PrismaClient) => Promise<Array<{ id: number; valor: string | null }>>; escribir: (db: PrismaClient, id: number, valor: string) => Promise<unknown> };

const CAMPOS_TEXTO: CampoTexto[] = [
  {
    tabla: 'tipo_equipo', campo: 'nombre',
    leer: async (db) => (await db.tipoEquipo.findMany({ select: { id: true, nombre: true } })).map((r) => ({ id: r.id, valor: r.nombre })),
    escribir: (db, id, valor) => db.tipoEquipo.update({ where: { id }, data: { nombre: valor } }),
  },
  {
    tabla: 'modelo_template', campo: 'nombre',
    leer: async (db) => (await db.modeloTemplate.findMany({ select: { id: true, nombre: true } })).map((r) => ({ id: r.id, valor: r.nombre })),
    escribir: (db, id, valor) => db.modeloTemplate.update({ where: { id }, data: { nombre: valor } }),
  },
  {
    tabla: 'ciudad', campo: 'nombre',
    leer: async (db) => (await db.ciudad.findMany({ select: { id: true, nombre: true } })).map((r) => ({ id: r.id, valor: r.nombre })),
    escribir: (db, id, valor) => db.ciudad.update({ where: { id }, data: { nombre: valor } }),
  },
  {
    tabla: 'edificio', campo: 'nombre',
    leer: async (db) => (await db.edificio.findMany({ select: { id: true, nombre: true } })).map((r) => ({ id: r.id, valor: r.nombre })),
    escribir: (db, id, valor) => db.edificio.update({ where: { id }, data: { nombre: valor } }),
  },
  {
    tabla: 'seccion', campo: 'nombre',
    leer: async (db) => (await db.seccion.findMany({ select: { id: true, nombre: true } })).map((r) => ({ id: r.id, valor: r.nombre })),
    escribir: (db, id, valor) => db.seccion.update({ where: { id }, data: { nombre: valor } }),
  },
  {
    tabla: 'oficina', campo: 'nombre',
    leer: async (db) => (await db.oficina.findMany({ select: { id: true, nombre: true } })).map((r) => ({ id: r.id, valor: r.nombre })),
    escribir: (db, id, valor) => db.oficina.update({ where: { id }, data: { nombre: valor } }),
  },
  {
    tabla: 'funcionario', campo: 'nombre',
    leer: async (db) => (await db.funcionario.findMany({ select: { ficha: true, nombre: true } })).map((r) => ({ id: r.ficha, valor: r.nombre })),
    escribir: (db, ficha, valor) => db.funcionario.update({ where: { ficha }, data: { nombre: valor } }),
  },
  {
    tabla: 'equipo', campo: 'modelo',
    leer: async (db) => (await db.equipo.findMany({ select: { id: true, modelo: true } })).map((r) => ({ id: r.id, valor: r.modelo })),
    escribir: (db, id, valor) => db.equipo.update({ where: { id }, data: { modelo: valor } }),
  },
  {
    tabla: 'equipo', campo: 'observacion',
    leer: async (db) => (await db.equipo.findMany({ select: { id: true, observacion: true } })).map((r) => ({ id: r.id, valor: r.observacion })),
    escribir: (db, id, valor) => db.equipo.update({ where: { id }, data: { observacion: valor } }),
  },
];

export interface ArregloTexto {
  tabla: string;
  campo: string;
  id: number;
  antes: string;
  despues: string;
}

export interface TextoSinArreglo {
  tabla: string;
  campo: string;
  id: number;
  valor: string;
}

export async function planificarTextos(db: PrismaClient) {
  const arreglos: ArregloTexto[] = [];
  const revisar: TextoSinArreglo[] = [];
  for (const c of CAMPOS_TEXTO) {
    for (const fila of await c.leer(db)) {
      if (!fila.valor || !MOJIBAKE.test(fila.valor)) continue;
      const despues = repararMojibake(fila.valor);
      if (despues) arreglos.push({ tabla: c.tabla, campo: c.campo, id: fila.id, antes: fila.valor, despues });
      else revisar.push({ tabla: c.tabla, campo: c.campo, id: fila.id, valor: fila.valor });
    }
  }
  return { arreglos, revisar };
}

// ─── Préstamos activos duplicados ────────────────────────────

export interface CierrePrestamo {
  prestamoId: number;
  equipoId: number;
  serie: number;
  fechaPrestamo: Date;
  /** Fecha de devolución que se le pone. */
  cierre: Date;
  motivo: 'DUPLICADO' | 'YA_DEVUELTO';
}

export async function planificarPrestamos(db: PrismaClient): Promise<CierrePrestamo[]> {
  const activos = await db.prestamo.findMany({
    where: { activo: true },
    select: { id: true, equipoId: true, fechaPrestamo: true, fechaDevolucion: true, equipo: { select: { serie: true } } },
    orderBy: [{ equipoId: 'asc' }, { fechaPrestamo: 'desc' }, { id: 'desc' }],
  });

  const cierres: CierrePrestamo[] = [];
  const vigentes: typeof activos = [];

  for (const p of activos) {
    if (p.fechaDevolucion) {
      cierres.push({ prestamoId: p.id, equipoId: p.equipoId, serie: p.equipo.serie, fechaPrestamo: p.fechaPrestamo, cierre: p.fechaDevolucion, motivo: 'YA_DEVUELTO' });
    } else {
      vigentes.push(p);
    }
  }

  // vigentes viene ordenado por equipo y del más nuevo al más viejo.
  for (let i = 1; i < vigentes.length; i++) {
    const p = vigentes[i];
    const anterior = vigentes[i - 1];
    if (p.equipoId !== anterior.equipoId) continue;
    cierres.push({ prestamoId: p.id, equipoId: p.equipoId, serie: p.equipo.serie, fechaPrestamo: p.fechaPrestamo, cierre: anterior.fechaPrestamo, motivo: 'DUPLICADO' });
  }

  return cierres;
}

// ─── Main ────────────────────────────────────────────────────

const fecha = (d: Date) => d.toISOString().slice(0, 10);

async function main() {
  const args = new Set(process.argv.slice(2));
  const apply = args.has('--apply');
  const ninguna = !args.has('--prestamos') && !args.has('--textos');
  const hacerPrestamos = args.has('--prestamos') || ninguna;
  const hacerTextos = args.has('--textos') || ninguna;

  if (apply && ninguna) {
    throw new Error('Con --apply hay que indicar qué reparar: --prestamos y/o --textos');
  }

  const prestamos = hacerPrestamos ? await planificarPrestamos(prisma) : [];
  const textos = hacerTextos ? await planificarTextos(prisma) : { arreglos: [], revisar: [] };

  if (hacerPrestamos) {
    console.log(`\nPRÉSTAMOS A CERRAR: ${prestamos.length}`);
    for (const c of prestamos) {
      const razon = c.motivo === 'DUPLICADO' ? 'hay otro préstamo activo más nuevo' : 'ya tenía fecha de devolución';
      console.log(`  #${c.prestamoId}  serie ${c.serie}  prestado ${fecha(c.fechaPrestamo)} → cierre ${fecha(c.cierre)}  (${razon})`);
    }
  }

  if (hacerTextos) {
    console.log(`\nTEXTOS A CORREGIR: ${textos.arreglos.length}`);
    for (const a of textos.arreglos) console.log(`  ${a.tabla}.${a.campo} #${a.id}: "${a.antes}" → "${a.despues}"`);
    if (textos.revisar.length) {
      console.log(`\nTEXTOS RAROS QUE NO SE TOCAN (revisar a mano): ${textos.revisar.length}`);
      for (const r of textos.revisar) console.log(`  ${r.tabla}.${r.campo} #${r.id}: "${r.valor}"`);
    }
  }

  if (!apply) {
    console.log('\nVista previa: no se modificó nada. Para aplicar: --apply --prestamos y/o --textos');
    return;
  }

  await prisma.$transaction(async (tx) => {
    const db = tx as unknown as PrismaClient;
    for (const c of prestamos) {
      await db.prestamo.update({ where: { id: c.prestamoId }, data: { activo: false, fechaDevolucion: c.cierre } });
    }
    for (const a of textos.arreglos) {
      const campo = CAMPOS_TEXTO.find((c) => c.tabla === a.tabla && c.campo === a.campo)!;
      await campo.escribir(db, a.id, a.despues);
    }
  }, { timeout: 60_000 });

  console.log(`\nListo: ${prestamos.length} préstamo(s) cerrados, ${textos.arreglos.length} texto(s) corregidos.`);
  console.log('Revisá con: node dist/scripts/audit-data.js');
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
