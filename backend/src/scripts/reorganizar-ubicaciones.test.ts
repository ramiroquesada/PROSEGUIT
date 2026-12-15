import { describe, it, expect, vi } from 'vitest';

vi.mock('../utils/prisma.js', () => ({ prisma: {} }));

import {
  parseCsv, leerPlanilla, planificar, normalizar,
  type OficinaActual, type EstructuraCiudad,
} from './reorganizar-ubicaciones.js';

const MERCEDES = { id: 1, nombre: 'Mercedes' };
const GENERAL_ED = { id: 10, nombre: 'General' };
const GENERAL_SEC = { id: 100, nombre: 'General' };

function oficina(id: number, nombre: string, extra: Partial<OficinaActual> = {}): OficinaActual {
  return { id, nombre, tipo: 'OFICINA', equipos: 2, seccion: GENERAL_SEC, edificio: GENERAL_ED, ciudad: MERCEDES, ...extra };
}

const estructura: EstructuraCiudad[] = [{
  id: 1,
  edificios: [
    { id: 10, nombre: 'General', secciones: [{ id: 100, nombre: 'General' }] },
    { id: 11, nombre: 'Intendencia', secciones: [{ id: 110, nombre: 'Informática' }] },
  ],
}];

const ENCABEZADO = 'ID oficina;Ciudad;Edificio;Sección;Oficina;Tipo;Equipos;Nuevo edificio;Nueva sección;Nuevo nombre';

describe('parseCsv', () => {
  it('lee el CSV de Excel con ";", BOM, comillas y CRLF', () => {
    const filas = parseCsv('﻿a;b;c\r\n1;"Hacienda; Dirección";"dice ""hola"""\r\n\r\n');
    expect(filas).toEqual([['a', 'b', 'c'], ['1', 'Hacienda; Dirección', 'dice "hola"']]);
  });

  it('acepta la planilla guardada con comas', () => {
    expect(parseCsv('a,b\n1,2')).toEqual([['a', 'b'], ['1', '2']]);
  });
});

describe('leerPlanilla', () => {
  it('lee las columnas por nombre y limpia espacios', () => {
    const filas = leerPlanilla(`${ENCABEZADO}\n5;Mercedes;General;General;Soporte;SOPORTE;3; Intendencia ;Informática  ;\n`);
    expect(filas).toEqual([{ linea: 2, id: 5, nuevoEdificio: 'Intendencia', nuevaSeccion: 'Informática', nuevoNombre: '' }]);
  });

  it('avisa si faltan columnas', () => {
    expect(() => leerPlanilla('ID oficina;Oficina\n1;x')).toThrow(/Nuevo edificio/);
  });
});

describe('planificar', () => {
  it('ubica la oficina en un edificio y sección existentes (sin importar acentos ni mayúsculas)', () => {
    const { cambios, errores } = planificar(
      [{ linea: 2, id: 1, nuevoEdificio: 'intendencia', nuevaSeccion: 'INFORMATICA', nuevoNombre: '' }],
      [oficina(1, 'Soporte')],
      estructura,
    );
    expect(errores).toEqual([]);
    expect(cambios).toHaveLength(1);
    expect(cambios[0]).toMatchObject({
      edificio: { id: 11, nombre: 'Intendencia' },
      seccion: { id: 110, nombre: 'Informática' },
      nombre: 'Soporte',
      mueve: true,
      renombra: false,
    });
  });

  it('marca para crear el edificio y la sección que no existen', () => {
    const { cambios } = planificar(
      [{ linea: 2, id: 1, nuevoEdificio: 'Corralón', nuevaSeccion: 'Arquitectura', nuevoNombre: 'Oficina Arquitectura Corralón' }],
      [oficina(1, 'Arquitectura corralon')],
      estructura,
    );
    expect(cambios[0]).toMatchObject({
      edificio: { id: null, nombre: 'Corralón' },
      seccion: { id: null, nombre: 'Arquitectura' },
      nombre: 'Oficina Arquitectura Corralón',
      mueve: true,
      renombra: true,
    });
  });

  it('unifica un edificio nuevo escrito de distintas formas en varias filas', () => {
    const { cambios } = planificar(
      [
        { linea: 2, id: 1, nuevoEdificio: 'Corralón', nuevaSeccion: 'Arquitectura', nuevoNombre: '' },
        { linea: 3, id: 2, nuevoEdificio: 'corralon', nuevaSeccion: 'ARQUITECTURA', nuevoNombre: '' },
      ],
      [oficina(1, 'Oficina A'), oficina(2, 'Oficina B')],
      estructura,
    );
    expect(cambios.map((c) => [c.edificio.nombre, c.seccion.nombre])).toEqual([
      ['Corralón', 'Arquitectura'],
      ['Corralón', 'Arquitectura'],
    ]);
  });

  it('si sólo cambia el edificio, conserva el nombre de la sección', () => {
    const { cambios } = planificar(
      [{ linea: 2, id: 1, nuevoEdificio: 'Intendencia', nuevaSeccion: '', nuevoNombre: '' }],
      [oficina(1, 'Mesa de entrada')],
      estructura,
    );
    expect(cambios[0].seccion).toEqual({ id: null, nombre: 'General' });
  });

  it('ignora filas vacías y las que ya están donde dicen', () => {
    const { cambios, errores } = planificar(
      [
        { linea: 2, id: 1, nuevoEdificio: '', nuevaSeccion: '', nuevoNombre: '' },
        { linea: 3, id: 2, nuevoEdificio: 'General', nuevaSeccion: 'General', nuevoNombre: 'Compras' },
      ],
      [oficina(1, 'Soporte'), oficina(2, 'Compras')],
      estructura,
    );
    expect(errores).toEqual([]);
    expect(cambios).toEqual([]);
  });

  it('rechaza ids inexistentes y filas repetidas', () => {
    const { errores } = planificar(
      [
        { linea: 2, id: 99, nuevoEdificio: 'Intendencia', nuevaSeccion: '', nuevoNombre: '' },
        { linea: 3, id: 1, nuevoEdificio: 'Intendencia', nuevaSeccion: '', nuevoNombre: '' },
        { linea: 4, id: 1, nuevoEdificio: 'Corralón', nuevaSeccion: '', nuevoNombre: '' },
        { linea: 5, id: null, nuevoEdificio: 'Corralón', nuevaSeccion: '', nuevoNombre: '' },
      ],
      [oficina(1, 'Soporte')],
      estructura,
    );
    expect(errores).toHaveLength(3);
    expect(errores[0]).toMatch(/no existe la oficina con ID 99/);
    expect(errores[1]).toMatch(/más de una vez/);
    expect(errores[2]).toMatch(/falta el ID/);
  });

  it('detecta dos oficinas que terminarían con el mismo nombre en la misma sección', () => {
    const { errores } = planificar(
      [
        { linea: 2, id: 1, nuevoEdificio: 'Corralón', nuevaSeccion: 'Arquitectura', nuevoNombre: 'Oficina' },
        { linea: 3, id: 2, nuevoEdificio: 'corralon', nuevaSeccion: 'arquitectura', nuevoNombre: 'oficina' },
      ],
      [oficina(1, 'Arquitectura 1'), oficina(2, 'Arquitectura 2')],
      estructura,
    );
    expect(errores.length).toBeGreaterThan(0);
    expect(errores[0]).toMatch(/mismo nombre/);
  });

  it('detecta el choque con una oficina que ya está en el destino y no se mueve', () => {
    const informatica = { id: 110, nombre: 'Informática' };
    const intendencia = { id: 11, nombre: 'Intendencia' };
    const { errores } = planificar(
      [{ linea: 2, id: 1, nuevoEdificio: 'Intendencia', nuevaSeccion: 'Informática', nuevoNombre: '' }],
      [oficina(1, 'Soporte'), oficina(2, 'soporte', { seccion: informatica, edificio: intendencia })],
      estructura,
    );
    expect(errores).toHaveLength(1);
  });

  it('permite que dos oficinas intercambien de sección sin choque', () => {
    const informatica = { id: 110, nombre: 'Informática' };
    const intendencia = { id: 11, nombre: 'Intendencia' };
    const { errores } = planificar(
      [{ linea: 2, id: 2, nuevoEdificio: 'General', nuevaSeccion: 'General', nuevoNombre: 'Soporte viejo' }],
      [oficina(1, 'Soporte'), oficina(2, 'Soporte', { seccion: informatica, edificio: intendencia })],
      estructura,
    );
    expect(errores).toEqual([]);
  });
});

describe('normalizar', () => {
  it('ignora acentos, mayúsculas y espacios de más', () => {
    expect(normalizar('  Dirección   de  HACIENDA ')).toBe('direccion de hacienda');
  });
});
