import { Router } from 'express';
import { authMiddleware } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { changeTicketSchema } from '@proseguit/shared';
import * as controller from './history.controller.js';

const router = Router();

router.use(authMiddleware);

router.get('/', controller.listHandler);
router.get('/export', controller.exportHandler);
router.get('/equipment/:equipoId', controller.equipmentHistoryHandler);
router.get('/redmine', controller.redmineStatusHandler);
router.get('/redmine/recent-tickets', controller.recentRedmineTicketsHandler);
router.patch('/:id/ticket', validate(changeTicketSchema), controller.changeTicketHandler);
router.post('/:id/redmine-ticket', controller.createRedmineTicketHandler);

export default router;
