import type { LocationTree } from '../hooks/useLocations';

export interface MaintenanceOffice {
  ciudadId: number;
  edificioId: number;
  seccionId: number;
  oficinaId: number;
  fullPath: string;
}

export function findMaintenanceOffice(locations: LocationTree[]): MaintenanceOffice | null {
  for (const ciudad of locations) {
    for (const edificio of ciudad.edificios) {
      for (const seccion of edificio.secciones) {
        const oficina = seccion.oficinas.find((item) => item.tipo === 'MANTENIMIENTO');
        if (oficina) {
          return {
            ciudadId: ciudad.id,
            edificioId: edificio.id,
            seccionId: seccion.id,
            oficinaId: oficina.id,
            fullPath: `${ciudad.nombre} › ${edificio.nombre} › ${seccion.nombre} › ${oficina.nombre}`,
          };
        }
      }
    }
  }
  return null;
}
