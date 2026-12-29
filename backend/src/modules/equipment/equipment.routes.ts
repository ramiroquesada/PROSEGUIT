import { Router, type Request, type Response, type NextFunction } from 'express';
import multer from 'multer';
import path from 'path';
import { mkdirSync } from 'fs';
import { rename } from 'fs/promises';
import { IMAGE_EXTENSION, MIME_TO_KIND, detectImageKindFromFile, discardUpload } from '../../utils/image-signature.js';
import { authMiddleware } from '../../middleware/auth.js';
import { AppError } from '../../middleware/error-handler.js';
import { validate } from '../../middleware/validate.js';
import * as controller from './equipment.controller.js';
import {
  createEquipmentRequestSchema,
  transferEquipmentSchema,
  sendToSupportSchema,
  entradaSchema,
  sendToServiceSchema,
  stockStageSchema,
  stockReservationSchema,
  sendToStockSchema,
  sendToDepositSchema,
  markForDepositSchema,
  sendMarkedToDepositSchema,
  updateEquipmentSchema,
} from '@proseguit/shared';
import { z } from 'zod';

const UPLOADS_DIR = path.join(process.cwd(), 'uploads', 'equipment');
mkdirSync(UPLOADS_DIR, { recursive: true });

const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOADS_DIR,
    // La extensión sale del tipo aceptado, nunca del nombre que manda el cliente:
    // un "foto.html" no puede terminar servido como HTML desde /uploads.
    filename: (req, file, cb) => {
      const kind = MIME_TO_KIND[file.mimetype] ?? 'jpeg';
      cb(null, `${req.params.id}_${Date.now()}${IMAGE_EXTENSION[kind]}`);
    },
  }),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB — client_max_body_size en nginx.conf tiene que ser mayor
  fileFilter: (_req, file, cb) => {
    if (MIME_TO_KIND[file.mimetype]) cb(null, true);
    else cb(new AppError(400, 'Formato no soportado. Solo se permiten imágenes JPEG, PNG o WebP'));
  },
});

const INVALID_IMAGE = 'El archivo no es una imagen JPEG, PNG o WebP válida';

/**
 * Después de guardar, confirma por el contenido que el archivo es una imagen.
 * Si el contenido no coincide con ningún formato aceptado se borra; si es otro formato
 * aceptado (p. ej. un PNG declarado como JPEG) se corrige la extensión.
 */
async function verifyUploadedImage(req: Request, _res: Response, next: NextFunction) {
  const file = req.file;
  if (!file) return next();

  const kind = await detectImageKindFromFile(file.path).catch(() => null);
  if (!kind) {
    await discardUpload(file.path);
    throw new AppError(400, INVALID_IMAGE);
  }

  const expectedExt = IMAGE_EXTENSION[kind];
  if (path.extname(file.path) !== expectedExt) {
    const fixedPath = file.path.slice(0, -path.extname(file.path).length) + expectedExt;
    await rename(file.path, fixedPath);
    file.path = fixedPath;
    file.filename = path.basename(fixedPath);
  }
  next();
}

const router = Router();

router.use(authMiddleware);

const returnFromServiceSchema = sendToSupportSchema.extend({
  diagnostico: z.string().optional(),
});

// Routes
router.get('/', controller.listHandler);
router.get('/export', controller.exportHandler);
router.get('/stock/export', controller.exportStockHandler);
router.get('/types', controller.typesHandler);
router.get('/next-serie', controller.nextSerieHandler);
router.get('/stock', controller.stockHandler);
router.get('/maintenance-tickets', controller.maintenanceTicketsHandler);
router.get('/deposit-queue', controller.depositQueueHandler);
router.post('/deposit-queue/send', validate(sendMarkedToDepositSchema), controller.sendMarkedToDepositHandler);
router.get('/:id', controller.getByIdHandler);
router.post('/', validate(createEquipmentRequestSchema), controller.createHandler);
router.put('/:id', validate(updateEquipmentSchema), controller.updateHandler);
router.post('/:id/transfer', validate(transferEquipmentSchema), controller.transferHandler);
router.post('/:id/send-to-support', validate(entradaSchema), controller.sendToSupportHandler);
router.post('/:id/exit', validate(sendToSupportSchema), controller.exitHandler);
router.post('/:id/send-to-service', validate(sendToServiceSchema), controller.sendToServiceHandler);
router.post('/:id/send-to-stock', validate(sendToStockSchema), controller.sendToStockHandler);
router.post('/:id/send-to-deposit', validate(sendToDepositSchema), controller.sendToDepositHandler);
router.post('/:id/deposit-mark', validate(markForDepositSchema), controller.markForDepositHandler);
router.delete('/:id/deposit-mark', controller.unmarkForDepositHandler);
router.patch('/:id/stock-stage', validate(stockStageSchema), controller.stockStageHandler);
router.patch('/:id/stock-reservation', validate(stockReservationSchema), controller.stockReservationHandler);
router.post('/:id/return-from-service', validate(returnFromServiceSchema), controller.returnFromServiceHandler);
router.post('/:id/images', upload.single('image'), verifyUploadedImage, controller.uploadImageHandler);
router.delete('/:id/images/:imageId', controller.deleteImageHandler);
router.patch('/:id/images/:imageId', controller.updateImageDescriptionHandler);

export default router;
