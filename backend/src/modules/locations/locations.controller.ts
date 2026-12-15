import type { Request, Response } from 'express';
import * as locationsService from './locations.service.js';

export async function treeHandler(_req: Request, res: Response) {
  const tree = await locationsService.getLocationTree();
  res.json(tree);
}

export async function createCityHandler(req: Request, res: Response) {
  const city = await locationsService.createCity(req.body.nombre);
  res.status(201).json(city);
}

export async function createBuildingHandler(req: Request, res: Response) {
  const building = await locationsService.createBuilding(req.body.nombre, req.body.ciudadId);
  res.status(201).json(building);
}

export async function createSectionHandler(req: Request, res: Response) {
  const section = await locationsService.createSection(req.body.nombre, req.body.edificioId);
  res.status(201).json(section);
}

export async function createOfficeHandler(req: Request, res: Response) {
  const office = await locationsService.createOffice(req.body.nombre, req.body.seccionId);
  res.status(201).json(office);
}

export async function updateCityHandler(req: Request, res: Response) {
  const city = await locationsService.updateCity(Number(req.params.id), req.body.nombre);
  res.json(city);
}

export async function updateBuildingHandler(req: Request, res: Response) {
  const building = await locationsService.updateBuilding(Number(req.params.id), req.body.nombre);
  res.json(building);
}

export async function updateSectionHandler(req: Request, res: Response) {
  const section = await locationsService.updateSection(Number(req.params.id), req.body.nombre);
  res.json(section);
}

export async function updateOfficeHandler(req: Request, res: Response) {
  const office = await locationsService.updateOffice(Number(req.params.id), req.body.nombre);
  res.json(office);
}

export async function deleteCityHandler(req: Request, res: Response) {
  await locationsService.deleteCity(Number(req.params.id));
  res.status(204).end();
}

export async function deleteBuildingHandler(req: Request, res: Response) {
  await locationsService.deleteBuilding(Number(req.params.id));
  res.status(204).end();
}

export async function deleteSectionHandler(req: Request, res: Response) {
  await locationsService.deleteSection(Number(req.params.id));
  res.status(204).end();
}

export async function deleteOfficeHandler(req: Request, res: Response) {
  await locationsService.deleteOffice(Number(req.params.id));
  res.status(204).end();
}

export async function moveOfficePreviewHandler(req: Request, res: Response) {
  const preview = await locationsService.getOfficeMovePreview(Number(req.params.id));
  res.json(preview);
}

export async function moveOfficeHandler(req: Request, res: Response) {
  const result = await locationsService.moveOffice(
    Number(req.params.id),
    req.body.seccionId,
    req.user!.userId,
    req.body.motivo,
  );
  res.json(result);
}

export async function moveSectionHandler(req: Request, res: Response) {
  const section = await locationsService.moveSection(
    Number(req.params.id),
    req.body.edificioId,
    req.user!.userId,
    req.body.motivo,
  );
  res.json(section);
}

export async function mergeOfficePreviewHandler(req: Request, res: Response) {
  res.json(await locationsService.getOfficeMergePreview(Number(req.params.id)));
}

export async function mergeOfficeHandler(req: Request, res: Response) {
  const result = await locationsService.mergeOffices(
    Number(req.params.id),
    req.body.destinoId,
    req.user!.userId,
    req.body.motivo,
  );
  res.json(result);
}
