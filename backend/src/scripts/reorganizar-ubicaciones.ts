/**
 * Reorganiza las oficinas en Ciudad › Edificio › Sección a partir de una planilla.
 * Pensado para sacar a las oficinas de "Mercedes › General › General" (como quedaron
 * tras la migración de v1) y ubicarlas en su edificio y sección reales.
 *
 *   1. Exportar la planilla (CSV con ";" para Excel), con todas las oficinas:
 *        node dist/scripts/reorganizar-ubicaciones.js --exportar > planilla.csv
 *   2. Completar en Excel las columnas "Nuevo edificio", "Nueva sección" y, si hace
 *      falta, "Nuevo nombre". Lo que se deja vacío no cambia. Guardar como CSV.
 *   3. Vista previa (no cambia nada):
 *        node dist/scripts/reorganizar-ubicaciones.js --planilla=planilla.csv
 *   4. Aplicar:
 *        node dist/scripts/reorganizar-ubicaciones.js --planilla=planilla.csv --apply
 *
 * Opciones:
 *   --planilla=-        lee la planilla de la entrada estándar (útil con docker exec -T … < planilla.csv)
 *   --ficha=9999        usuario que figura en el registro de movimientos (admin por defecto)
 *   --limpiar-vacios    al aplicar, borra las secciones y edificios de origen que quedaron sin nada
 *
 * Reglas:
 *   - La fila se identifica por "ID oficina"; las columnas de la ruta actual son sólo de referencia.
 *   - La ciudad no cambia (para eso está "Mover oficina" en la pantalla de Ubicaciones).
 *   - Edificios y secciones se buscan por nombre sin importar mayúsculas ni acentos; si no
 *     existen se crean.
 *   - Las oficinas no cambian de id: equipos, historial, préstamos e insumos quedan intactos.
 *     Cada movimiento queda en movimiento_ubicacion.
 *   - Si alguna fila tiene un error (id inexistente, nombre repetido en el destino…) no se aplica nada.
 *   - Todo en una transacción: o se aplica la planilla entera o nada.
 *
 * En desarrollo: npx tsx src/scripts/reorganizar-ubicaciones.ts …
 */
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { prisma } from '../utils/prisma.js';
import { toCsv } from '../utils/csv.js';
import { moveOfficeTx } from '../modules/locations/locations.service.js';

export const COLUMNAS = {
  id: 'ID oficina',
  ciudad: 'Ciudad',
  edificio: 'Edificio',
  seccion: 'Sección',
  oficina: 'Oficina',
  tipo: 'Tipo',
  equipos: 'Equipos',
  nuevoEdificio: 'Nuevo edificio',
  nuevaSeccion: 'Nueva sección',
  nuevoNombre: 'Nuevo nombre',
} as const;

// ── Tipos ────────────────────────────────────────────────────────────────────

export interface OficinaActual {
  id: number;
  nombre: string;
  tipo: string;
  equipos: number;
  seccion: { id: number; nombre: string };
  edificio: { id: number; nombre: string };
  ciudad: { id: number; nombre: string };
}

/** Estructura existente de una ciudad: edificios con sus secciones (para buscar por nombre). */
export interface EstructuraCiudad {
  id: number;
  edificios: { id: number; nombre: string; secciones: { id: number; nombre: string }[] }[];
}

export interface FilaPlanilla {
  linea: number;
  id: number | null;
  nuevoEdificio: string;
  nuevaSeccion: string;
  nuevoNombre: string;
}

export interface Cambio {
  oficina: OficinaActual;
  /** Destino; `edificioId` / `seccionId` nulos = hay que crearlos */
  edificio: { id: number | null; nombre: string };
  seccion: { id: number | null; nombre: string };
  nombre: string;
  mueve: boolean;
  renombra: boolean;
}

// ── Utilidades puras ─────────────────────────────────────────────────────────

/** Para comparar nombres: sin acentos, minúsculas y espacios simples. */
export function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

/** Nombre tal como se va a guardar: espacios simples, sin bordes. */
export function limpiarNombre(texto: string): string {
  return texto.replace(/\s+/g, ' ').trim();
}

/**
 * CSV de Excel en español: separador ";" (o "," si la planilla vino así), comillas dobles,
 * BOM opcional y CRLF/LF. Devuelve filas de celdas.
 */
export function parseCsv(texto: string): string[][] {
  const src = texto.replace(/^﻿/, '');
  const primera = src.split(/\r?\n/, 1)[0] ?? '';
  const sep = primera.includes(';') || !primera.includes(',') ? ';' : ',';

  const filas: string[][] = [];
  let fila: string[] = [];
  let celda = '';
  let comillas = false;

  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (comillas) {
      if (c === '"' && src[i + 1] === '"') { celda += '"'; i++; }
      else if (c === '"') comillas = false;
      else celda += c;
    } else if (c === '"') {
      comillas = true;
    } else if (c === sep) {
      fila.push(celda); celda = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      fila.push(celda); celda = '';
      filas.push(fila); fila = [];
    } else {
      celda += c;
    }
  }
  if (celda !== '' || fila.length > 0) { fila.push(celda); filas.push(fila); }
  return filas.filter((f) => f.some((v) => v.trim() !== ''));
}

/** Lee las filas de la planilla según los encabezados (en cualquier orden). */
export function leerPlanilla(texto: string): FilaPlanilla[] {
  const [encabezado, ...datos] = parseCsv(texto);
  if (!encabezado) throw new Error('La planilla está vacía');

  const idx = (nombre: string) => encabezado.findIndex((h) => normalizar(h) === normalizar(nombre));
  const iId = idx(COLUMNAS.id);
  const iEd = idx(COLUMNAS.nuevoEdificio);
  const iSec = idx(COLUMNAS.nuevaSeccion);
  const iNom = idx(COLUMNAS.nuevoNombre);
  const faltan = [
    iId < 0 && COLUMNAS.id, iEd < 0 && COLUMNAS.nuevoEdificio, iSec < 0 && COLUMNAS.nuevaSeccion, iNom < 0 && COLUMNAS.nuevoNombre,
  ].filter(Boolean);
  if (faltan.length) throw new Error(`Faltan columnas en la planilla: ${faltan.join(', ')}`);

  return datos.map((celdas, i) => {
    const id = Number((celdas[iId] ?? '').trim());
    return {
      linea: i + 2,
      id: Number.isInteger(id) && id > 0 ? id : null,
      nuevoEdificio: limpiarNombre(celdas[iEd] ?? ''),
      nuevaSeccion: limpiarNombre(celdas[iSec] ?? ''),
      nuevoNombre: limpiarNombre((celdas[iNom] ?? '').replace(/^'/, '')),
    };
  });
}

/**
 * Decide qué hacer con cada fila sin tocar la base. Valida contra el estado final
 * (después de todos los movimientos), así dos oficinas no terminan con el mismo nombre
 * en la misma sección.
 */
export function planificar(filas: FilaPlanilla[], oficinas: OficinaActual[], ciudades: EstructuraCiudad[]) {
  const errores: string[] = [];
  const cambios: Cambio[] = [];
  const porId = new Map(oficinas.map((o) => [o.id, o]));
  const vistas = new Set<number>();
  // Edificios y secciones que todavía no existen: manda la primera forma en que se escribieron
  // ("Intendencia" e "intendencia" en dos filas son el mismo edificio nuevo).
  const nombresNuevos = new Map<string, string>();
  const nombreCanonico = (clave: string, nombre: string) => {
    if (!nombresNuevos.has(clave)) nombresNuevos.set(clave, nombre);
    return nombresNuevos.get(clave)!;
  };

  for (const fila of filas) {
    if (!fila.nuevoEdificio && !fila.nuevaSeccion && !fila.nuevoNombre) continue;
    if (fila.id === null) { errores.push(`Línea ${fila.linea}: falta el ID de la oficina`); continue; }
    const oficina = porId.get(fila.id);
    if (!oficina) { errores.push(`Línea ${fila.linea}: no existe la oficina con ID ${fila.id}`); continue; }
    if (vistas.has(oficina.id)) { errores.push(`Línea ${fila.linea}: la oficina ${oficina.id} (${oficina.nombre}) aparece más de una vez`); continue; }
    vistas.add(oficina.id);

    const ciudad = ciudades.find((c) => c.id === oficina.ciudad.id);
    const nombreEdificio = fila.nuevoEdificio || oficina.edificio.nombre;
    const edificio = ciudad?.edificios.find((e) => normalizar(e.nombre) === normalizar(nombreEdificio));

    // Si cambia de edificio sin decir la sección, se lleva el nombre de la sección actual
    const nombreSeccion = fila.nuevaSeccion || oficina.seccion.nombre;
    const seccion = edificio?.secciones.find((s) => normalizar(s.nombre) === normalizar(nombreSeccion));
    const nombre = fila.nuevoNombre || oficina.nombre;

    const mueve = seccion?.id !== oficina.seccion.id;
    const renombra = nombre !== oficina.nombre;
    if (!mueve && !renombra) continue;

    const edificioFinal = edificio?.nombre
      ?? nombreCanonico(`e|${oficina.ciudad.id}|${normalizar(nombreEdificio)}`, nombreEdificio);
    const seccionFinal = seccion?.nombre
      ?? nombreCanonico(`s|${oficina.ciudad.id}|${normalizar(edificioFinal)}|${normalizar(nombreSeccion)}`, nombreSeccion);

    cambios.push({
      oficina,
      edificio: { id: edificio?.id ?? null, nombre: edificioFinal },
      seccion: { id: seccion?.id ?? null, nombre: seccionFinal },
      nombre,
      mueve,
      renombra,
    });
  }

  // Estado final: nombre normalizado de cada oficina por sección destino
  const claveDestino = (ciudadId: number, edificio: string, seccion: string) =>
    `${ciudadId}|${normalizar(edificio)}|${normalizar(seccion)}`;
  const cambiosPorId = new Map(cambios.map((c) => [c.oficina.id, c]));
  const ocupadas = new Map<string, OficinaActual[]>();
  for (const o of oficinas) {
    const c = cambiosPorId.get(o.id);
    const clave = c
      ? `${claveDestino(o.ciudad.id, c.edificio.nombre, c.seccion.nombre)}|${normalizar(c.nombre)}`
      : `${claveDestino(o.ciudad.id, o.edificio.nombre, o.seccion.nombre)}|${normalizar(o.nombre)}`;
    ocupadas.set(clave, [...(ocupadas.get(clave) ?? []), o]);
  }
  for (const c of cambios) {
    const clave = `${claveDestino(c.oficina.ciudad.id, c.edificio.nombre, c.seccion.nombre)}|${normalizar(c.nombre)}`;
    const choque = (ocupadas.get(clave) ?? []).filter((o) => o.id !== c.oficina.id);
    if (choque.length) {
      errores.push(
        `La oficina ${c.oficina.id} (${c.oficina.nombre}) terminaría con el mismo nombre que ` +
        `${choque.map((o) => `${o.id} (${o.nombre})`).join(', ')} en ${c.edificio.nombre} › ${c.seccion.nombre}. ` +
        'Cambiale el nombre con "Nuevo nombre".',
      );
    }
  }

  return { cambios, errores };
}

// ── Base de datos ────────────────────────────────────────────────────────────

async function cargarEstado() {
  const ciudades = await prisma.ciudad.findMany({
    orderBy: { nombre: 'asc' },
    include: {
      edificios: {
        orderBy: { nombre: 'asc' },
        include: {
          secciones: {
            orderBy: { nombre: 'asc' },
            include: {
              oficinas: {
                orderBy: { nombre: 'asc' },
                include: { _count: { select: { equipos: true, equiposAsignados: true } } },
              },
            },
          },
        },
      },
    },
  });

  const oficinas: OficinaActual[] = ciudades.flatMap((c) => c.edificios.flatMap((e) => e.secciones.flatMap((s) =>
    s.oficinas.map((o) => ({
      id: o.id,
      nombre: o.nombre,
      tipo: o.tipo,
      equipos: o.tipo === 'MANTENIMIENTO' ? o._count.equipos : o._count.equiposAsignados,
      seccion: { id: s.id, nombre: s.nombre },
      edificio: { id: e.id, nombre: e.nombre },
      ciudad: { id: c.id, nombre: c.nombre },
    })))));

  const estructura: EstructuraCiudad[] = ciudades.map((c) => ({
    id: c.id,
    edificios: c.edificios.map((e) => ({ id: e.id, nombre: e.nombre, secciones: e.secciones.map((s) => ({ id: s.id, nombre: s.nombre })) })),
  }));

  return { oficinas, estructura };
}

async function exportar() {
  const { oficinas } = await cargarEstado();
  process.stdout.write(toCsv(oficinas, [
    { header: COLUMNAS.id, value: (o) => o.id },
    { header: COLUMNAS.ciudad, value: (o) => o.ciudad.nombre },
    { header: COLUMNAS.edificio, value: (o) => o.edificio.nombre },
    { header: COLUMNAS.seccion, value: (o) => o.seccion.nombre },
    { header: COLUMNAS.oficina, value: (o) => o.nombre },
    { header: COLUMNAS.tipo, value: (o) => o.tipo },
    { header: COLUMNAS.equipos, value: (o) => o.equipos },
    { header: COLUMNAS.nuevoEdificio, value: () => '' },
    { header: COLUMNAS.nuevaSeccion, value: () => '' },
    { header: COLUMNAS.nuevoNombre, value: () => '' },
  ]));
}

async function leerEntrada(ruta: string): Promise<string> {
  if (ruta !== '-') return readFile(ruta, 'utf8');
  const partes: Buffer[] = [];
  for await (const parte of process.stdin) partes.push(parte as Buffer);
  return Buffer.concat(partes).toString('utf8');
}

function describir(c: Cambio): string {
  const o = c.oficina;
  const desde = `${o.edificio.nombre} › ${o.seccion.nombre} › ${o.nombre}`;
  const hasta = `${c.edificio.nombre}${c.edificio.id === null ? ' (nuevo)' : ''} › ` +
    `${c.seccion.nombre}${c.seccion.id === null ? ' (nueva)' : ''} › ${c.nombre}`;
  return `  [${o.id}] ${o.ciudad.nombre}: ${desde}  →  ${hasta}  (${o.equipos} equipo${o.equipos === 1 ? '' : 's'})`;
}

async function main() {
  const args = process.argv.slice(2);
  const valor = (nombre: string) => args.find((a) => a.startsWith(`--${nombre}=`))?.split('=').slice(1).join('=');

  if (args.includes('--exportar')) { await exportar(); return; }

  const ruta = valor('planilla');
  if (!ruta) {
    console.log('Uso:');
    console.log('  --exportar > planilla.csv                 genera la planilla con todas las oficinas');
    console.log('  --planilla=planilla.csv [--apply]         vista previa / aplicar');
    console.log('  opciones: --ficha=9999  --limpiar-vacios  --planilla=- (lee de la entrada estándar)');
    return;
  }

  const aplicar = args.includes('--apply');
  const limpiarVacios = args.includes('--limpiar-vacios');
  const ficha = Number(valor('ficha') ?? 9999);

  const filas = leerPlanilla(await leerEntrada(ruta));
  const { oficinas, estructura } = await cargarEstado();
  const { cambios, errores } = planificar(filas, oficinas, estructura);

  console.log(`Planilla: ${filas.length} fila(s) · ${cambios.length} oficina(s) con cambios`);
  const nuevosEdificios = new Set(cambios.filter((c) => c.edificio.id === null).map((c) => `${c.oficina.ciudad.nombre} › ${c.edificio.nombre}`));
  const nuevasSecciones = new Set(cambios.filter((c) => c.seccion.id === null).map((c) => `${c.edificio.nombre} › ${c.seccion.nombre}`));
  if (nuevosEdificios.size) console.log(`Edificios a crear: ${[...nuevosEdificios].join(' · ')}`);
  if (nuevasSecciones.size) console.log(`Secciones a crear: ${[...nuevasSecciones].join(' · ')}`);
  console.log('');
  for (const c of cambios) console.log(describir(c));

  if (errores.length) {
    console.log(`\n${errores.length} error(es) — no se aplica nada hasta corregirlos:`);
    for (const e of errores) console.log(`  - ${e}`);
    process.exitCode = 1;
    return;
  }
  if (cambios.length === 0) { console.log('Nada para cambiar.'); return; }
  if (!aplicar) { console.log('\nVista previa: no se cambió nada. Para aplicar: --apply'); return; }

  const usuario = await prisma.usuario.findUnique({ where: { ficha } });
  if (!usuario) throw new Error(`No existe el usuario con ficha ${ficha} (usá --ficha=…)`);

  const motivo = 'Reorganización por edificio (planilla)';
  const vaciados = await prisma.$transaction(async (tx) => {
    const edificios = new Map<string, number>();
    const secciones = new Map<string, number>();
    const origenes = new Set<number>();

    for (const c of cambios) {
      const ciudadId = c.oficina.ciudad.id;
      if (c.mueve) {
        const claveEd = `${ciudadId}|${normalizar(c.edificio.nombre)}`;
        let edificioId = c.edificio.id ?? edificios.get(claveEd);
        if (edificioId === undefined) {
          edificioId = (await tx.edificio.create({ data: { nombre: c.edificio.nombre, ciudadId } })).id;
        }
        edificios.set(claveEd, edificioId);

        const claveSec = `${edificioId}|${normalizar(c.seccion.nombre)}`;
        let seccionId = c.seccion.id ?? secciones.get(claveSec);
        if (seccionId === undefined) {
          seccionId = (await tx.seccion.create({ data: { nombre: c.seccion.nombre, edificioId } })).id;
        }
        secciones.set(claveSec, seccionId);

        await moveOfficeTx(tx, c.oficina.id, seccionId, usuario.id, motivo);
        origenes.add(c.oficina.seccion.id);
      }
      if (c.renombra) {
        await tx.oficina.update({ where: { id: c.oficina.id }, data: { nombre: c.nombre } });
      }
    }

    if (!limpiarVacios) return { secciones: 0, edificios: 0 };

    // Sólo lo que quedó vacío por esta reorganización
    const vacias = await tx.seccion.findMany({
      where: { id: { in: [...origenes] }, oficinas: { none: {} } },
      select: { id: true, edificioId: true },
    });
    await tx.seccion.deleteMany({ where: { id: { in: vacias.map((s) => s.id) } } });
    const edificiosVacios = await tx.edificio.findMany({
      where: { id: { in: [...new Set(vacias.map((s) => s.edificioId))] }, secciones: { none: {} } },
      select: { id: true },
    });
    await tx.edificio.deleteMany({ where: { id: { in: edificiosVacios.map((e) => e.id) } } });
    return { secciones: vacias.length, edificios: edificiosVacios.length };
  }, { timeout: 120_000, maxWait: 10_000 });

  console.log(`\nListo: ${cambios.filter((c) => c.mueve).length} oficina(s) movidas, ${cambios.filter((c) => c.renombra).length} renombradas.`);
  if (limpiarVacios) console.log(`Borrados por quedar vacíos: ${vaciados.secciones} sección(es), ${vaciados.edificios} edificio(s).`);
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
