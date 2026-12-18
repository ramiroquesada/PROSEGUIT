import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '../lib/api-client';

interface HistorialEntry {
  id: number;
  accion: string;
  motivo: string;
  comentario: string | null;
  ticket?: string | null;
  /** ENTRADA registrada sin ticket: lo crea el sistema de tickets */
  ticketPendiente?: boolean;
  fecha: string;
  equipo: { id: number; serie: number; modelo: string | null; tipoEquipo: { nombre: string } } | null;
  usuario: { id: number; nombre: string; ficha: number };
  oficinaOrigen: { id: number; nombre: string } | null;
  oficinaDestino: { id: number; nombre: string } | null;
  /** En EDICION: { cambios: { campo: { antes, despues } } } */
  metadata?: { cambios?: Record<string, { antes: string | null; despues: string | null }> } | null;
}

interface HistoryFilters {
  page?: number;
  limit?: number;
  equipoId?: number;
  accion?: string;
  search?: string;
  desde?: string;
  hasta?: string;
}

export function useHistory(filters: HistoryFilters = {}) {
  const params = new URLSearchParams();
  params.set('page', String(filters.page || 1));
  params.set('limit', String(filters.limit || 25));
  if (filters.equipoId) params.set('equipoId', String(filters.equipoId));
  if (filters.accion) params.set('accion', filters.accion);
  if (filters.search) params.set('search', filters.search);
  if (filters.desde) params.set('desde', filters.desde);
  if (filters.hasta) params.set('hasta', filters.hasta);

  return useQuery({
    queryKey: ['history', filters],
    queryFn: () => api.get<{
      data: HistorialEntry[];
      pagination: { page: number; limit: number; total: number; totalPages: number };
    }>(`/history?${params}`),
    staleTime: 60_000,
    // Al cambiar filtro o página se sigue mostrando la tabla anterior hasta que llega la nueva.
    placeholderData: keepPreviousData,
  });
}

export function useEquipmentHistory(equipoId: number) {
  return useQuery({
    queryKey: ['history', 'equipment', equipoId],
    queryFn: () => api.get<HistorialEntry[]>(`/history/equipment/${equipoId}`),
    enabled: equipoId > 0,
  });
}

export type { HistorialEntry };
