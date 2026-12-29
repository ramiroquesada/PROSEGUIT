import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api-client';
import type { AccionRedmine } from './useEquipment';

interface HistorialEntry {
  id: number;
  accion: string;
  motivo: string;
  comentario: string | null;
  ticket?: string | null;
  /** ENTRADA registrada sin ticket: PROSEGUIT lo crea en Redmine */
  ticketPendiente?: boolean;
  fecha: string;
  equipo: { id: number; serie: number; modelo: string | null; tipoEquipo: { nombre: string } } | null;
  usuario: { id: number; nombre: string; ficha: number };
  oficinaOrigen: { id: number; nombre: string } | null;
  oficinaDestino: { id: number; nombre: string } | null;
  /** En EDICION: { cambios: { campo: { antes, despues } } } */
  metadata?: {
    cambios?: Record<string, { antes: string | null; despues: string | null }>;
    /** ASIGNACION desde Stock que reemplaza a un equipo en Mantenimiento */
    reemplazaA?: { id: number; serie: number };
  } | null;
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

/** Si el backend está configurado para crear tickets en Redmine */
export function useRedmineStatus() {
  return useQuery({
    queryKey: ['history', 'redmine'],
    queryFn: () => api.get<{ enabled: boolean }>('/history/redmine'),
    staleTime: 5 * 60_000,
  });
}

export interface TicketReciente {
  id: number;
  subject: string;
  estado: string;
  autor: string | null;
  creado: string;
}

/** Últimos tickets que llegaron a Redmine. Se piden de nuevo cada vez que se abre la lista */
export function useRecentRedmineTickets(enabled: boolean) {
  return useQuery({
    queryKey: ['history', 'redmine', 'recent-tickets'],
    queryFn: () => api.get<TicketReciente[]>('/history/redmine/recent-tickets'),
    enabled,
    staleTime: 0,
    retry: false,
  });
}

/** Cambia el ticket de una ENTRADA ya registrada (y de lo que lo heredó) */
export function useChangeTicket() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ historialId, ...data }: { historialId: number; ticket: string; comentario?: string; comentarRedmine?: boolean }) =>
      api.patch<AccionRedmine & { ticket: string }>(`/history/${historialId}/ticket`, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['history'] });
      qc.invalidateQueries({ queryKey: ['equipment'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

/** Crea ahora el ticket de Redmine de una ENTRADA que quedó pendiente */
export function useCreateRedmineTicket() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ historialId }: { historialId: number; equipoId: number }) =>
      api.post<{ historialId: number; ticket: string }>(`/history/${historialId}/redmine-ticket`),
    onSuccess: (_data, { equipoId }) => {
      qc.invalidateQueries({ queryKey: ['history', 'equipment', equipoId] });
    },
    onError: (_err, { equipoId }) => {
      // Puede que otro (el reintento automático) lo haya creado mientras tanto
      qc.invalidateQueries({ queryKey: ['history', 'equipment', equipoId] });
    },
  });
}

export type { HistorialEntry };
