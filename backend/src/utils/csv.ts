import type { Response } from 'express';

/**
 * CSV pensado para abrir con doble clic en Excel en español:
 * separador ";" (la coma es el decimal), BOM UTF-8 para que respete los acentos
 * y fin de línea CRLF.
 */
export interface CsvColumn<T> {
  header: string;
  value: (row: T) => string | number | boolean | Date | null | undefined;
}

/** Máximo de filas por exportación (el inventario completo entra de sobra). */
export const EXPORT_LIMIT = 50_000;

const SEPARADOR = ';';

/** Fecha y hora de Uruguay (UTC-3, sin horario de verano) como "dd/mm/aaaa hh:mm". */
export function formatFechaUy(fecha: Date, conHora = true): string {
  const uy = new Date(fecha.getTime() - 3 * 60 * 60 * 1000);
  const p = (n: number) => String(n).padStart(2, '0');
  const dia = `${p(uy.getUTCDate())}/${p(uy.getUTCMonth() + 1)}/${uy.getUTCFullYear()}`;
  return conHora ? `${dia} ${p(uy.getUTCHours())}:${p(uy.getUTCMinutes())}` : dia;
}

/** Fecha guardada como día (medianoche UTC), sin correrla de día. */
export function formatDiaUtc(fecha: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(fecha.getUTCDate())}/${p(fecha.getUTCMonth() + 1)}/${fecha.getUTCFullYear()}`;
}

function celda(valor: unknown): string {
  if (valor === null || valor === undefined) return '';
  let texto = valor instanceof Date ? formatFechaUy(valor) : typeof valor === 'boolean' ? (valor ? 'Sí' : 'No') : String(valor);
  // Evita que Excel interprete texto como fórmula (inyección CSV)
  if (/^[=+\-@\t\r]/.test(texto)) texto = `'${texto}`;
  if (/[";\r\n]/.test(texto)) texto = `"${texto.replace(/"/g, '""')}"`;
  return texto;
}

export function toCsv<T>(rows: T[], columns: CsvColumn<T>[]): string {
  const lineas = [columns.map((c) => celda(c.header)).join(SEPARADOR)];
  for (const row of rows) {
    lineas.push(columns.map((c) => celda(c.value(row))).join(SEPARADOR));
  }
  return '﻿' + lineas.join('\r\n') + '\r\n';
}

/** Envía el CSV como descarga: `nombre-2026-12-08.csv`. */
export function sendCsv<T>(res: Response, nombre: string, rows: T[], columns: CsvColumn<T>[]) {
  const fecha = formatFechaUy(new Date(), false).split('/').reverse().join('-');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${nombre}-${fecha}.csv"`);
  res.setHeader('Cache-Control', 'no-store');
  res.send(toCsv(rows, columns));
}
