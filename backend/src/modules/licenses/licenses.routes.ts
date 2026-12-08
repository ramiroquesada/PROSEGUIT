import { Router } from 'express';
import { authMiddleware } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import * as controller from './licenses.controller.js';
import { z } from 'zod';

const router = Router();

router.use(authMiddleware);

// El formulario manda solo la fecha (YYYY-MM-DD, lo que da un <input type="date">);
// también se acepta fecha y hora ISO completa para clientes de API.
const fechaSchema = z.union([z.iso.date(), z.iso.datetime()], { error: 'Fecha inválida' });

const createSchema = z.object({
  software: z.string().min(1, 'Software es requerido').max(100),
  version: z.string().max(50).optional(),
  clave: z.string().max(200).optional(),
  tipo: z.string().max(50).optional(),
  proveedor: z.string().max(200).optional(),
  precioCompra: z.number().positive().optional(),
  fechaCompra: fechaSchema.optional(),
  fechaExpiracion: fechaSchema.optional(),
  sinExpiracion: z.boolean().optional().default(false),
  observacion: z.string().optional(),
  equipoId: z.number().int().positive().optional(),
});

const updateSchema = createSchema.partial().extend({
  version: z.string().max(50).nullable().optional(),
  clave: z.string().max(200).nullable().optional(),
  tipo: z.string().max(50).nullable().optional(),
  proveedor: z.string().max(200).nullable().optional(),
  precioCompra: z.number().positive().nullable().optional(),
  fechaCompra: fechaSchema.nullable().optional(),
  fechaExpiracion: fechaSchema.nullable().optional(),
  observacion: z.string().nullable().optional(),
  equipoId: z.number().int().positive().nullable().optional(),
});

// IMPORTANTE: /summary ANTES de /:id para evitar conflicto de rutas
router.get('/summary', controller.summaryHandler);
router.get('/', controller.listHandler);
router.get('/:id', controller.getOneHandler);
router.post('/', validate(createSchema), controller.createHandler);
router.put('/:id', validate(updateSchema), controller.updateHandler);
router.delete('/:id', controller.deleteHandler);

export { createSchema as createLicenseSchema, updateSchema as updateLicenseSchema };

export default router;
