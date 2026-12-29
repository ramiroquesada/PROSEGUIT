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

/** Nº de ticket de la mesa de ayuda (opcional), se guarda en el historial. */
const ticketSchema = z.string().trim().max(50, 'El ticket admite hasta 50 caracteres').optional();

export const transferEquipmentSchema = z.object({
  oficinaDestinoId: z.number().int().positive('La oficina destino es obligatoria'),
  motivo: z.string().min(1, 'El motivo es obligatorio'),
  comentario: z.string().optional(),
  ticket: ticketSchema,
  comentarRedmine: z.boolean().optional(),
  /** Asignar desde Stock: equipo de la oficina destino (en Mantenimiento) al que reemplaza */
  reemplazaEquipoId: z.number().int().positive().optional(),
});

export const sendToSupportSchema = z.object({
  motivo: z.string().min(1, 'El motivo es obligatorio'),
  comentario: z.string().optional(),
  ticket: ticketSchema,
  /** Dejar un comentario en el ticket de Redmine del movimiento (el de la ENTRADA, si se hereda) */
  comentarRedmine: z.boolean().optional(),
});

/**
 * ENTRADA a Mantenimiento: hay que indicar el Nº de ticket o declarar que no
 * hay (`sinTicket: true`). Sin ticket, el registro queda pendiente y el
 * sistema de tickets (integración con Redmine) lo crea y devuelve el número.
 */
export const entradaSchema = sendToSupportSchema
  .extend({ sinTicket: z.boolean().optional() })
  .refine((data) => Boolean(data.ticket) !== Boolean(data.sinTicket), {
    message: 'Indicá el número de ticket o marcá que no hay ticket',
    path: ['ticket'],
  });

/**
 * Alta de un equipo que vino a reparar (ya en uso en una oficina, sin código):
 * se crea en Mantenimiento con su ENTRADA. Misma pregunta del ticket que la ENTRADA.
 */
export const reparacionAltaSchema = z.object({
  oficinaId: z.number().int().positive('Elegí la oficina a la que pertenece el equipo'),
  motivo: z.string().trim().min(1, 'El motivo es obligatorio'),
  comentario: z.string().optional(),
  ticket: ticketSchema,
  sinTicket: z.boolean().optional(),
  comentarRedmine: z.boolean().optional(),
}).refine((data) => Boolean(data.ticket) !== Boolean(data.sinTicket), {
  message: 'Indicá el número de ticket o marcá que no hay ticket',
  path: ['ticket'],
});

/** POST /equipment: el alta, y si vino a reparar, los datos de su ENTRADA */
export const createEquipmentRequestSchema = createEquipmentSchema.extend({
  reparacion: reparacionAltaSchema.optional(),
});

export type ReparacionAltaInput = z.infer<typeof reparacionAltaSchema>;

export const sendToServiceSchema = z.object({
  servicioId: z.number().int().positive('El servicio externo es obligatorio'),
  motivo: z.string().min(1, 'El motivo es obligatorio'),
  comentario: z.string().optional(),
  ticket: ticketSchema,
  comentarRedmine: z.boolean().optional(),
});

export const stockStageSchema = z.object({
  etapa: z.enum(['A_REVISAR', 'LISTO']),
  comentario: z.string().optional(),
  ticket: ticketSchema,
  condicion: condicionEquipoSchema.optional(),
});

/** Reservar un equipo del Stock para una oficina (oficinaId null = liberar). */
export const stockReservationSchema = z.object({
  oficinaId: z.number().int().positive().nullable(),
  nota: z.string().trim().max(200, 'La nota admite hasta 200 caracteres').optional(),
});

export const sendToStockSchema = z.object({
  motivo: z.string().min(1, 'El motivo es obligatorio'),
  comentario: z.string().optional(),
  condicion: condicionEquipoSchema.optional(),
  ticket: ticketSchema,
  comentarRedmine: z.boolean().optional(),
});

/** Mandar a Depósito (descarte / en desuso): mismos datos que pasar a stock */
export const sendToDepositSchema = sendToStockSchema;

/** Cambiar el ticket de una ENTRADA ya registrada (p. ej. quedó en un duplicado que se rechazó) */
export const changeTicketSchema = z.object({
  ticket: z.string().trim().min(1, 'Ingresá el número de ticket').max(50, 'El ticket admite hasta 50 caracteres'),
  comentario: z.string().trim().max(500, 'El comentario admite hasta 500 caracteres').optional(),
  comentarRedmine: z.boolean().optional(),
});

/** Marcar para depósito: el equipo no se mueve hasta que se llevan todos juntos */
export const markForDepositSchema = sendToStockSchema.extend({
  motivo: z.string().trim().min(1, 'El motivo es obligatorio'),
});

/** Llevar al Depósito los equipos marcados que se eligieron */
export const sendMarkedToDepositSchema = z.object({
  ids: z.array(z.number().int().positive()).min(1, 'Elegí al menos un equipo').max(500, 'Hasta 500 equipos por vez'),
  comentario: z.string().trim().max(500, 'El comentario admite hasta 500 caracteres').optional(),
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
