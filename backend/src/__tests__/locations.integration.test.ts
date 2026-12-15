import { describe, expect, it, beforeAll } from 'vitest';
import { prisma } from '../utils/prisma.js';
import { api, getAdminToken, getTecnicoToken } from './helpers.js';

let adminToken: string;

beforeAll(async () => {
  adminToken = await getAdminToken();
}, 15_000);

describe('Ubicaciones — movimiento de oficina entre ciudades', () => {
  it('mueve la oficina con sus equipos y registra la auditoría', async () => {
    const sourceSection = await api
      .post('/api/v1/locations/sections')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nombre: 'Origen QA', edificioId: 1 });
    expect(sourceSection.status).toBe(201);

    const office = await api
      .post('/api/v1/locations/offices')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nombre: 'Archivo QA', seccionId: sourceSection.body.id });
    expect(office.status).toBe(201);

    const destinationCity = await api
      .post('/api/v1/locations/cities')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nombre: 'Dolores QA' });
    expect(destinationCity.status).toBe(201);

    const destinationBuilding = await api
      .post('/api/v1/locations/buildings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nombre: 'Corralón QA', ciudadId: destinationCity.body.id });
    expect(destinationBuilding.status).toBe(201);

    const destinationSection = await api
      .post('/api/v1/locations/sections')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nombre: 'Administración QA', edificioId: destinationBuilding.body.id });
    expect(destinationSection.status).toBe(201);

    const equipment = await api
      .post('/api/v1/equipment')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        serie: 900_001,
        tipoEquipoId: 1,
        modelo: 'Equipo impacto movimiento',
      });
    expect(equipment.status).toBe(201);

    // El alta siempre entra a Stock; se asigna a la oficina para el escenario.
    const assigned = await api
      .post(`/api/v1/equipment/${equipment.body.id}/transfer`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ oficinaDestinoId: office.body.id, motivo: 'Asignación para el test' });
    expect(assigned.status).toBe(200);

    const preview = await api
      .get(`/api/v1/locations/offices/${office.body.id}/move-preview`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(preview.status).toBe(200);
    expect(preview.body).toMatchObject({
      nombre: 'Archivo QA',
      cantidadEquipos: 1,
      ubicacionActual: {
        ciudadNombre: 'Mercedes QA',
        edificioNombre: 'Intendencia QA',
        seccionNombre: 'Origen QA',
      },
    });

    const moved = await api
      .patch(`/api/v1/locations/offices/${office.body.id}/move`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        seccionId: destinationSection.body.id,
        motivo: 'Reorganización inicial de la jerarquía',
      });
    expect(moved.status).toBe(200);
    expect(moved.body.oficina).toMatchObject({
      id: office.body.id,
      seccionId: destinationSection.body.id,
    });
    expect(moved.body.movimiento).toMatchObject({
      entidad: 'OFICINA',
      entidadId: office.body.id,
      origenCiudadNombre: 'Mercedes QA',
      origenEdificioNombre: 'Intendencia QA',
      origenSeccionNombre: 'Origen QA',
      destinoCiudadNombre: 'Dolores QA',
      destinoEdificioNombre: 'Corralón QA',
      destinoSeccionNombre: 'Administración QA',
      cantidadEquipos: 1,
      motivo: 'Reorganización inicial de la jerarquía',
    });

    const storedOffice = await prisma.oficina.findUnique({ where: { id: office.body.id } });
    expect(storedOffice?.seccionId).toBe(destinationSection.body.id);

    const audit = await prisma.movimientoUbicacion.findFirst({
      where: { entidad: 'OFICINA', entidadId: office.body.id },
      include: { usuario: true },
    });
    expect(audit?.usuario.ficha).toBe(9999);
    expect(audit?.cantidadEquipos).toBe(1);
  });

  it('mueve una sección con sus oficinas a otro edificio y lo registra', async () => {
    const auth = { Authorization: `Bearer ${adminToken}` };
    const building = await api.post('/api/v1/locations/buildings').set(auth)
      .send({ nombre: 'Hacienda QA', ciudadId: 1 });
    expect(building.status).toBe(201);

    const section = await api.post('/api/v1/locations/sections').set(auth)
      .send({ nombre: 'Compras QA', edificioId: 1 });
    expect(section.status).toBe(201);
    const office = await api.post('/api/v1/locations/offices').set(auth)
      .send({ nombre: 'Mesa de compras QA', seccionId: section.body.id });
    expect(office.status).toBe(201);

    const moved = await api.patch(`/api/v1/locations/sections/${section.body.id}/move`).set(auth)
      .send({ edificioId: building.body.id, motivo: 'Está en el edificio de Hacienda' });
    expect(moved.status).toBe(200);
    expect(moved.body.edificioId).toBe(building.body.id);

    const tree = await api.get('/api/v1/locations/tree').set(auth);
    const hacienda = tree.body
      .flatMap((c: any) => c.edificios)
      .find((e: any) => e.id === building.body.id);
    expect(hacienda.secciones[0].oficinas[0].id).toBe(office.body.id);

    const audit = await prisma.movimientoUbicacion.findFirst({
      where: { entidad: 'SECCION', entidadId: section.body.id },
    });
    expect(audit).toMatchObject({
      origenEdificioNombre: 'Intendencia QA',
      destinoEdificioNombre: 'Hacienda QA',
      motivo: 'Está en el edificio de Hacienda',
    });
  });

  it('no deja borrar un edificio que tiene oficinas', async () => {
    const response = await api.delete('/api/v1/locations/buildings/1')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(response.status).toBe(409);
  });

  it('impide que un técnico consulte el movimiento administrativo', async () => {
    const tecnicoToken = await getTecnicoToken();
    const response = await api
      .get('/api/v1/locations/offices/1/move-preview')
      .set('Authorization', `Bearer ${tecnicoToken}`);

    expect(response.status).toBe(403);
  });
});

describe('Ubicaciones — unificar oficinas', () => {
  const auth = () => ['Authorization', `Bearer ${adminToken}`] as const;

  it('pasa equipos e historial a la oficina que queda, borra la otra y lo registra', async () => {
    const seccion = await api.post('/api/v1/locations/sections').set(...auth())
      .send({ nombre: 'Unificar QA', edificioId: 1 });
    expect(seccion.status).toBe(201);
    const duplicada = await api.post('/api/v1/locations/offices').set(...auth())
      .send({ nombre: 'Hacienda dup QA', seccionId: seccion.body.id });
    const queda = await api.post('/api/v1/locations/offices').set(...auth())
      .send({ nombre: 'Hacienda QA', seccionId: seccion.body.id });
    expect(duplicada.status).toBe(201);
    expect(queda.status).toBe(201);

    const equipo = await api.post('/api/v1/equipment').set(...auth())
      .send({ serie: 900_101, tipoEquipoId: 1, modelo: 'Equipo unificación' });
    expect(equipo.status).toBe(201);
    const asignado = await api.post(`/api/v1/equipment/${equipo.body.id}/transfer`).set(...auth())
      .send({ oficinaDestinoId: duplicada.body.id, motivo: 'Asignación para el test' });
    expect(asignado.status).toBe(200);

    const preview = await api.get(`/api/v1/locations/offices/${duplicada.body.id}/merge-preview`).set(...auth());
    expect(preview.status).toBe(200);
    expect(preview.body).toMatchObject({ unificable: true, cantidades: { equipos: 1, equiposUbicados: 1 } });
    expect(preview.body.cantidades.historial).toBeGreaterThan(0);

    const res = await api.post(`/api/v1/locations/offices/${duplicada.body.id}/merge`).set(...auth())
      .send({ destinoId: queda.body.id, motivo: 'Duplicada de v1' });
    expect(res.status).toBe(200);
    expect(res.body.destino).toMatchObject({ id: queda.body.id, seccionId: seccion.body.id });

    expect(await prisma.oficina.findUnique({ where: { id: duplicada.body.id } })).toBeNull();
    const eq = await prisma.equipo.findUniqueOrThrow({ where: { id: equipo.body.id } });
    expect(eq.oficinaId).toBe(queda.body.id);
    expect(eq.oficinaAsignadaId).toBe(queda.body.id);
    expect(await prisma.historial.count({ where: { oficinaDestinoId: duplicada.body.id } })).toBe(0);
    expect(await prisma.historial.count({ where: { equipoId: equipo.body.id, oficinaDestinoId: queda.body.id } })).toBeGreaterThan(0);

    const audit = await prisma.movimientoUbicacion.findFirst({
      where: { entidad: 'OFICINA', entidadId: duplicada.body.id },
      orderBy: { id: 'desc' },
    });
    expect(audit).toMatchObject({ entidadNombre: 'Hacienda dup QA', cantidadEquipos: 1 });
    expect(audit?.motivo).toContain('Unificada con «Hacienda QA»');
    expect(audit?.motivo).toContain('Duplicada de v1');
  });

  it('no deja unificar oficinas del sistema ni una oficina consigo misma', async () => {
    const stock = await prisma.oficina.findFirstOrThrow({ where: { tipo: 'STOCK' } });
    const comun = await prisma.oficina.findFirstOrThrow({ where: { tipo: 'OFICINA' } });

    const sistema = await api.post(`/api/v1/locations/offices/${stock.id}/merge`).set(...auth())
      .send({ destinoId: comun.id });
    expect(sistema.status).toBe(409);
    const haciaSistema = await api.post(`/api/v1/locations/offices/${comun.id}/merge`).set(...auth())
      .send({ destinoId: stock.id });
    expect(haciaSistema.status).toBe(409);
    const misma = await api.post(`/api/v1/locations/offices/${comun.id}/merge`).set(...auth())
      .send({ destinoId: comun.id });
    expect(misma.status).toBe(400);

    expect(await prisma.oficina.findUnique({ where: { id: stock.id } })).not.toBeNull();
    expect(await prisma.oficina.findUnique({ where: { id: comun.id } })).not.toBeNull();
  });

  it('sólo los admin pueden unificar', async () => {
    const tecnicoToken = await getTecnicoToken();
    const res = await api.post('/api/v1/locations/offices/1/merge')
      .set('Authorization', `Bearer ${tecnicoToken}`)
      .send({ destinoId: 2 });
    expect(res.status).toBe(403);
  });
});
