import { Router } from 'express';
import { z } from 'zod';
import { authMiddleware, adminOnly } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import * as controller from './equipment-types.controller.js';

const router = Router();

router.use(authMiddleware);

const createSchema = z.object({
  nombre: z.string().trim().min(1, 'El nombre es obligatorio').max(50, 'Máximo 50 caracteres'),
  icono: z.string().max(50).nullable().optional(),
});

const updateSchema = createSchema.partial();

router.get('/', controller.listHandler);
router.post('/', adminOnly, validate(createSchema), controller.createHandler);
router.put('/:id', adminOnly, validate(updateSchema), controller.updateHandler);
router.delete('/:id', adminOnly, controller.deleteHandler);

export default router;
