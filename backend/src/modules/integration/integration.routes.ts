import { Router } from 'express';
import { z } from 'zod';
import { integrationKeyMiddleware } from '../../middleware/integration-key.js';
import { validate } from '../../middleware/validate.js';
import * as controller from './integration.controller.js';

/**
 * API para el sistema de tickets (Redmine). Autenticación con X-Api-Key
 * (INTEGRATION_API_KEY), no con usuarios. Ver docs/INTEGRACION_TICKETS.md.
 */
const router = Router();

router.use(integrationKeyMiddleware);

const ticketBodySchema = z.object({
  ticket: z.string().trim().min(1, 'El ticket es obligatorio').max(50, 'El ticket admite hasta 50 caracteres'),
});

router.get('/pending-tickets', controller.pendingTicketsHandler);
router.put('/history/:id/ticket', validate(ticketBodySchema), controller.setTicketHandler);
router.get('/equipment/:serie', controller.equipmentBySerieHandler);
router.get('/tickets/:ticket', controller.ticketHandler);

export default router;
