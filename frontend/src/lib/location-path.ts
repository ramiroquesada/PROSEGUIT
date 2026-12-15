/**
 * Ruta legible de una oficina: Ciudad › Edificio › Sección › Oficina.
 * Recibe la oficina tal como la devuelve el backend con el include de ruta completa.
 */
export interface OfficeWithPath {
  nombre: string;
  seccion: {
    nombre: string;
    edificio: { nombre: string; ciudad: { nombre: string } };
  };
}

export function officePath(oficina: OfficeWithPath, sep = ' › ', incluirOficina = true): string {
  const { seccion } = oficina;
  const partes = [seccion.edificio.ciudad.nombre, seccion.edificio.nombre, seccion.nombre];
  if (incluirOficina) partes.push(oficina.nombre);
  return partes.join(sep);
}
