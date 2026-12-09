import { prisma } from '../../utils/prisma.js';

/** Con cuántos días de anticipación avisa una garantía, licencia o fin de vida. */
export const DIAS_AVISO = 30;
/** Máximo de ítems por grupo que se devuelven (el total se informa aparte). */
const MAX_ITEMS = 8;

const DIA = 86_400_000;

/** Hoy a medianoche UTC: las fechas de garantía, licencia y préstamo se guardan como día. */
function hoyUtc(ahora = new Date()) {
  return new Date(Date.UTC(ahora.getFullYear(), ahora.getMonth(), ahora.getDate()));
}

const diasHasta = (fecha: Date, hoy: Date) => Math.round((fecha.getTime() - hoy.getTime()) / DIA);

/**
 * Alertas para el dashboard. Cada grupo trae `total` y hasta MAX_ITEMS ítems,
 * del más urgente al menos urgente. Los equipos en Depósito (descarte) no avisan.
 */
export async function getAlerts(ahora = new Date()) {
  const hoy = hoyUtc(ahora);
  const limite = new Date(hoy.getTime() + DIAS_AVISO * DIA);
  const noDescartado = { oficina: { tipo: { not: 'DEPOSITO' as const } } };

  const [
    garantias, garantiasTotal,
    finVida, finVidaTotal,
    licencias, licenciasTotal,
    prestamos, prestamosTotal,
    insumosConMinimo,
  ] = await Promise.all([
    prisma.equipo.findMany({
      where: { ...noDescartado, garantiaHasta: { gte: hoy, lte: limite } },
      select: { id: true, serie: true, modelo: true, garantiaHasta: true, tipoEquipo: { select: { nombre: true } } },
      orderBy: { garantiaHasta: 'asc' },
      take: MAX_ITEMS,
    }),
    prisma.equipo.count({ where: { ...noDescartado, garantiaHasta: { gte: hoy, lte: limite } } }),
    prisma.equipo.findMany({
      where: { ...noDescartado, fechaFinVida: { lte: limite } },
      select: { id: true, serie: true, modelo: true, fechaFinVida: true, tipoEquipo: { select: { nombre: true } } },
      orderBy: { fechaFinVida: 'asc' },
      take: MAX_ITEMS,
    }),
    prisma.equipo.count({ where: { ...noDescartado, fechaFinVida: { lte: limite } } }),
    prisma.licencia.findMany({
      where: { sinExpiracion: false, fechaExpiracion: { not: null, lte: limite } },
      select: { id: true, software: true, fechaExpiracion: true, equipo: { select: { id: true, serie: true } } },
      orderBy: { fechaExpiracion: 'asc' },
      take: MAX_ITEMS,
    }),
    prisma.licencia.count({ where: { sinExpiracion: false, fechaExpiracion: { not: null, lte: limite } } }),
    prisma.prestamo.findMany({
      where: { activo: true, fechaDevolucionPrevista: { lt: hoy } },
      select: {
        id: true, fechaDevolucionPrevista: true,
        equipo: { select: { id: true, serie: true } },
        solicitante: { select: { nombre: true } },
      },
      orderBy: { fechaDevolucionPrevista: 'asc' },
      take: MAX_ITEMS,
    }),
    prisma.prestamo.count({ where: { activo: true, fechaDevolucionPrevista: { lt: hoy } } }),
    prisma.insumo.findMany({
      where: { activo: true, stockMinimo: { not: null } },
      select: { id: true, nombre: true, stock: true, stockMinimo: true, unidad: true },
    }),
  ]);

  // Prisma no compara dos columnas en el where: los insumos con mínimo son pocos y se filtran acá.
  const bajoMinimo = insumosConMinimo
    .filter((i) => i.stock <= (i.stockMinimo ?? 0))
    .sort((a, b) => a.stock - (a.stockMinimo ?? 0) - (b.stock - (b.stockMinimo ?? 0)));

  const grupos = {
    prestamosVencidos: {
      total: prestamosTotal,
      items: prestamos.map((p) => ({
        id: p.id,
        equipoId: p.equipo.id,
        serie: p.equipo.serie,
        funcionario: p.solicitante?.nombre ?? null,
        diasVencido: -diasHasta(p.fechaDevolucionPrevista!, hoy),
      })),
    },
    insumosBajoMinimo: {
      total: bajoMinimo.length,
      items: bajoMinimo.slice(0, MAX_ITEMS),
    },
    licencias: {
      total: licenciasTotal,
      items: licencias.map((l) => ({
        id: l.id,
        software: l.software,
        equipoId: l.equipo?.id ?? null,
        serie: l.equipo?.serie ?? null,
        dias: diasHasta(l.fechaExpiracion!, hoy),
      })),
    },
    garantias: {
      total: garantiasTotal,
      items: garantias.map((g) => ({
        id: g.id, serie: g.serie, modelo: g.modelo, tipo: g.tipoEquipo.nombre,
        dias: diasHasta(g.garantiaHasta!, hoy),
      })),
    },
    finVida: {
      total: finVidaTotal,
      items: finVida.map((f) => ({
        id: f.id, serie: f.serie, modelo: f.modelo, tipo: f.tipoEquipo.nombre,
        dias: diasHasta(f.fechaFinVida!, hoy),
      })),
    },
  };

  const total = Object.values(grupos).reduce((acc, g) => acc + g.total, 0);
  return { diasAviso: DIAS_AVISO, total, ...grupos };
}
