import { Router } from 'express';
import { authMiddleware, adminOnly } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import * as controller from './locations.controller.js';
import { z } from 'zod';

const router = Router();

router.use(authMiddleware);

const nombre = z.string().trim().min(1).max(100);
const nameSchema = z.object({ nombre });
const buildingSchema = z.object({ nombre, ciudadId: z.number().int().positive() });
const sectionSchema = z.object({ nombre, edificioId: z.number().int().positive() });
const officeSchema = z.object({ nombre, seccionId: z.number().int().positive() });
const moveOfficeSchema = z.object({
  seccionId: z.number().int().positive(),
  motivo: z.string().trim().max(500).optional(),
});
const mergeOfficeSchema = z.object({
  destinoId: z.number().int().positive(),
  motivo: z.string().trim().max(500).optional(),
});
const moveSectionSchema = z.object({
  edificioId: z.number().int().positive(),
  motivo: z.string().trim().max(500).optional(),
});

router.get('/tree', controller.treeHandler);

router.post('/cities', adminOnly, validate(nameSchema), controller.createCityHandler);
router.put('/cities/:id', adminOnly, validate(nameSchema), controller.updateCityHandler);
router.delete('/cities/:id', adminOnly, controller.deleteCityHandler);

router.post('/buildings', adminOnly, validate(buildingSchema), controller.createBuildingHandler);
router.put('/buildings/:id', adminOnly, validate(nameSchema), controller.updateBuildingHandler);
router.delete('/buildings/:id', adminOnly, controller.deleteBuildingHandler);

router.post('/sections', adminOnly, validate(sectionSchema), controller.createSectionHandler);
router.put('/sections/:id', adminOnly, validate(nameSchema), controller.updateSectionHandler);
router.delete('/sections/:id', adminOnly, controller.deleteSectionHandler);
router.patch('/sections/:id/move', adminOnly, validate(moveSectionSchema), controller.moveSectionHandler);

router.post('/offices', adminOnly, validate(officeSchema), controller.createOfficeHandler);
router.put('/offices/:id', adminOnly, validate(nameSchema), controller.updateOfficeHandler);
router.delete('/offices/:id', adminOnly, controller.deleteOfficeHandler);
router.get('/offices/:id/move-preview', adminOnly, controller.moveOfficePreviewHandler);
router.patch('/offices/:id/move', adminOnly, validate(moveOfficeSchema), controller.moveOfficeHandler);
router.get('/offices/:id/merge-preview', adminOnly, controller.mergeOfficePreviewHandler);
router.post('/offices/:id/merge', adminOnly, validate(mergeOfficeSchema), controller.mergeOfficeHandler);

export default router;
