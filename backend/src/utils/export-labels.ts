/** Textos en español para las exportaciones CSV (mismos que muestra la app). */
import { estadoPorOficina } from './equipment-status.js';

export const ESTADO_LABEL: Record<string, string> = {
  NUEVO: 'Nuevo',
  DISPONIBLE: 'Disponible',
  ACTIVO: 'Activo',
  EN_REPARACION: 'En Mantenimiento',
  EN_DEPOSITO: 'En Depósito',
  PRESTADO: 'Prestado',
  EN_SERVICIO_EXTERNO: 'En Servicio Externo',
};

export const ACCION_LABEL: Record<string, string> = {
  CREACION: 'Creación',
  ASIGNACION: 'Salida inicial',
  EDICION: 'Edición',
  TRANSFERENCIA: 'Cambio de oficina asignada',
  ENVIO_SOPORTE: 'Entrada',
  RETORNO_SOPORTE: 'Salida',
  ENVIO_SERVICIO_EXTERNO: 'Envío a Servicio',
  RETORNO_SERVICIO_EXTERNO: 'Retorno de Servicio',
  PRESTAMO: 'Préstamo',
  DEVOLUCION: 'Devolución',
  CAMBIO_ESTADO: 'Cambio de Estado',
  FOTO_AGREGADA: 'Foto agregada',
  FOTO_ELIMINADA: 'Foto eliminada',
};

export const CONDICION_LABEL: Record<string, string> = {
  BUENO: 'Bueno',
  CON_DETALLES: 'Con detalles',
  SOLO_REPUESTOS: 'Sólo para repuestos',
};

export const ETAPA_LABEL: Record<string, string> = { A_REVISAR: 'A revisar', LISTO: 'Listo' };

export const MOVIMIENTO_LABEL: Record<string, string> = { INGRESO: 'Ingreso', ENTREGA: 'Entrega', AJUSTE: 'Ajuste' };

/** Igual que resolveEstado del frontend: NUEVO, PRESTADO y EN_SERVICIO_EXTERNO salen de la DB. */
export function estadoReal(estado: string, tipoOficina: string): string {
  const real = ['NUEVO', 'PRESTADO', 'EN_SERVICIO_EXTERNO'].includes(estado) ? estado : estadoPorOficina(tipoOficina);
  return ESTADO_LABEL[real] ?? real;
}
