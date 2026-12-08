import { z } from 'zod';

/** Condición física de la unidad, independiente de dónde esté. */
export const condicionEquipoSchema = z.enum(['BUENO', 'CON_DETALLES', 'SOLO_REPUESTOS']);

export const createEquipmentSchema = z.object({
  serie: z.number().int().positive('El número de serie es obligatorio'),
  modelo: z.string().optional(),
  templateId: z.number().int().optional(),
  tipoEquipoId: z.number().int().positive('El tipo de equipo es obligatorio'),
  // Sin oficina: todo equipo nuevo se crea en la oficina de Stock.
  ip: z.string().optional(),
  mac: z.string().optional(),
  matricula: z.string().optional(),
  asignadoA: z.string().optional(),
  proveedor: z.string().optional(),
  fechaAdquisicion: z.coerce.date().optional().nullable(),
  nroInventario: z.string().optional(),
  garantiaHasta: z.coerce.date().optional().nullable(),
  fechaFinVida: z.coerce.date().optional().nullable(),
  precioCompra: z.number().positive().optional().nullable(),
  observacion: z.string().optional(),
  especificaciones: z.record(z.string(), z.unknown()).optional(),
  condicion: condicionEquipoSchema.optional().nullable(),
});

export const transferEquipmentSchema = z.object({
  oficinaDestinoId: z.number().int().positive('La oficina destino es obligatoria'),
  motivo: z.string().min(1, 'El motivo es obligatorio'),
  comentario: z.string().optional(),
});

export const sendToSupportSchema = z.object({
  motivo: z.string().min(1, 'El motivo es obligatorio'),
  comentario: z.string().optional(),
});

export const sendToServiceSchema = z.object({
  servicioId: z.number().int().positive('El servicio externo es obligatorio'),
  motivo: z.string().min(1, 'El motivo es obligatorio'),
  comentario: z.string().optional(),
});

export const stockStageSchema = z.object({
  etapa: z.enum(['A_REVISAR', 'LISTO']),
  comentario: z.string().optional(),
  condicion: condicionEquipoSchema.optional(),
});

export const sendToStockSchema = z.object({
  motivo: z.string().min(1, 'El motivo es obligatorio'),
  comentario: z.string().optional(),
  condicion: condicionEquipoSchema.optional(),
});

/**
 * Texto opcional que en edición se puede borrar: `null` o "" (o sólo espacios)
 * se guardan como null; `undefined` significa "no tocar".
 */
const clearableText = z
  .string()
  .nullable()
  .optional()
  .transform((v) => (v === undefined ? undefined : v === null ? null : v.trim() || null));

/** Edición de equipo: como el alta, pero los campos opcionales se pueden vaciar. */
export const updateEquipmentSchema = createEquipmentSchema.partial().extend({
  modelo: clearableText,
  templateId: z.number().int().nullable().optional(),
  ip: clearableText,
  mac: clearableText,
  matricula: clearableText,
  asignadoA: clearableText,
  proveedor: clearableText,
  nroInventario: clearableText,
  observacion: clearableText,
  motivo: z.string().trim().min(1, 'El motivo es obligatorio'),
});

export type UpdateEquipmentInput = z.infer<typeof updateEquipmentSchema>;
