import type { Request, Response } from 'express';
import * as service from './equipment-types.service.js';

export async function listHandler(_req: Request, res: Response) {
  res.json(await service.listEquipmentTypes());
}

export async function createHandler(req: Request, res: Response) {
  res.status(201).json(await service.createEquipmentType(req.body));
}

export async function updateHandler(req: Request, res: Response) {
  res.json(await service.updateEquipmentType(Number(req.params.id), req.body));
}

export async function deleteHandler(req: Request, res: Response) {
  await service.deleteEquipmentType(Number(req.params.id));
  res.status(204).send();
}
