/**
 * Lectura defensiva de query params: un valor mal formado se ignora (como si no se
 * hubiera mandado) en lugar de llegar a Prisma y terminar en un 500.
 */

/** Entero positivo que entra en una columna INT de PostgreSQL */
export function positiveInt(value: unknown): number | undefined {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
  return Number.isInteger(n) && n > 0 && n <= 2_147_483_647 ? n : undefined;
}

/** Texto no vacío, recortado */
export function nonEmptyString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

/** Valor que pertenece a un enum (p. ej. un enum de Prisma) */
export function enumValue<T extends string>(value: unknown, allowed: Record<string, T>): T | undefined {
  return typeof value === 'string' && (Object.values(allowed) as string[]).includes(value)
    ? (value as T)
    : undefined;
}
