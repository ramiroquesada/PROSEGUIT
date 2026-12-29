import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api-client';
import { compressImage } from '../lib/compress-image';
import type { OfficeType } from './useLocations';
import type { Condicion } from '../lib/equipment-status';

interface EquipmentFilters {
  page?: number;
  limit?: number;
  tipoEquipoId?: number;
  estado?: string;
  ciudadId?: number;
  edificioId?: number;
  seccionId?: number;
  oficinaId?: number;
  search?: string;
  sortBy?: 'serie' | 'modelo' | 'tipo';
  sortDir?: 'asc' | 'desc';
}

/** Lo que agregan las acciones de equipo cuando PROSEGUIT está conectado a Redmine */
export interface AccionRedmine {
  /** Comentario en el ticket: null si no se pidió o no había ticket de Redmine */
  redmineComentario?: {
    ticket: string;
    ok: boolean;
    /** Si el ticket estaba cerrado: reabierto (queda abierto), resuelto (queda Resuelta), quedoAbierto o sinPermiso */
    ticketCerrado?: 'reabierto' | 'resuelto' | 'quedoAbierto' | 'sinPermiso';
  } | null;
}

/** Equipo de una oficina que está en Mantenimiento, con el ticket de su ENTRADA */
export interface TicketEnMantenimiento {
  equipoId: number;
  serie: number;
  tipo: string;
  modelo: string | null;
  historialId: number;
  ticket: string | null;
  ticketPendiente: boolean;
  motivo: string;
  fecha: string;
}

/** Para entregar un equipo de reemplazo con el mismo ticket */
export function useMaintenanceTickets(oficinaId: number | null) {
  return useQuery({
    queryKey: ['equipment', 'maintenance-tickets', oficinaId],
    queryFn: () => api.get<TicketEnMantenimiento[]>(`/equipment/maintenance-tickets?oficinaId=${oficinaId}`),
    enabled: !!oficinaId,
    staleTime: 30_000,
  });
}

export interface Template {
  id: number;
  nombre: string;
  marca: string | null;
  tipoEquipo: { id: number; nombre: string };
  especificaciones: Record<string, unknown> | null;
}

export function useEquipmentList(filters: EquipmentFilters = {}) {
  const params = new URLSearchParams();
  params.set('page', String(filters.page || 1));
  params.set('limit', String(filters.limit || 25));

  if (filters.tipoEquipoId) params.set('tipoEquipoId', String(filters.tipoEquipoId));
  if (filters.estado)       params.set('estado', filters.estado);
  if (filters.ciudadId)     params.set('ciudadId', String(filters.ciudadId));
  if (filters.edificioId)   params.set('edificioId', String(filters.edificioId));
  if (filters.seccionId)    params.set('seccionId', String(filters.seccionId));
  if (filters.oficinaId)    params.set('oficinaId', String(filters.oficinaId));
  if (filters.search)       params.set('search', filters.search);
  if (filters.sortBy)       params.set('sortBy', filters.sortBy);
  if (filters.sortDir)      params.set('sortDir', filters.sortDir);

  return useQuery({
    queryKey: ['equipment', filters],
    queryFn: () => api.get<{
      data: Equipment[];
      pagination: { page: number; limit: number; total: number; totalPages: number };
    }>(`/equipment?${params}`),
    staleTime: 30_000,
  });
}

export function useEquipmentDetail(id: number) {
  return useQuery({
    queryKey: ['equipment', id],
    queryFn: () => api.get<Equipment>(`/equipment/${id}`),
    enabled: id > 0,
    staleTime: 30_000,
  });
}

export function useEquipmentTypes() {
  return useQuery({
    queryKey: ['equipment-types'],
    queryFn: () => api.get<{ id: number; nombre: string; icono: string | null }[]>('/equipment/types'),
    staleTime: 30 * 60 * 1000,
  });
}

interface Equipment {
  id: number;
  serie: number;
  modelo: string | null;
  estado: string;
  ip: string | null;
  mac: string | null;
  matricula: string | null;
  asignadoA: string | null;
  proveedor: string | null;
  fechaAdquisicion: string | null;
  nroInventario: string | null;
  garantiaHasta: string | null;
  fechaFinVida: string | null;
  precioCompra: string | null;
  observacion: string | null;
  imagenes: { id: number; url: string; descripcion: string | null; createdAt: string }[];
  tipoEquipo: { id: number; nombre: string; icono: string | null };
  oficina: {
    id: number;
    nombre: string;
    tipo: OfficeType;
    seccion: {
      id: number;
      nombre: string;
      edificio: { id: number; nombre: string; ciudad: { id: number; nombre: string } };
    };
  };
  oficinaAsignada: {
    id: number;
    nombre: string;
    tipo: OfficeType;
    seccion: {
      id: number;
      nombre: string;
      edificio: { id: number; nombre: string; ciudad: { id: number; nombre: string } };
    };
  };
  template: { id: number; nombre: string; marca?: string | null; especificaciones?: Record<string, unknown> | null } | null;
  stockEtapa: StockEtapa | null;
  stockDesde: string | null;
  condicion: Condicion | null;
  reservadoPara: { id: number; nombre: string; seccion: { id: number; nombre: string; edificioId: number; edificio: { ciudadId: number } } } | null;
  reservadoNota: string | null;
  reservadoDesde: string | null;
  /** Marcado para llevar al Depósito: sigue donde está hasta el traslado */
  paraDepositoDesde: string | null;
  paraDepositoMotivo: string | null;
  createdAt: string;
  updatedAt: string;
}

export type StockEtapa = 'A_REVISAR' | 'LISTO';

export interface StockItem {
  id: number;
  serie: number;
  modelo: string | null;
  estado: string;
  stockEtapa: StockEtapa | null;
  stockDesde: string | null;
  condicion: Condicion | null;
  garantiaHasta: string | null;
  createdAt: string;
  reservadoPara: { id: number; nombre: string } | null;
  reservadoNota: string | null;
  reservadoDesde: string | null;
  tipoEquipo: { id: number; nombre: string };
  template: { id: number; nombre: string; marca: string | null } | null;
}

/** Equipos físicamente en Stock (disponibles). */
export function useStock() {
  return useQuery({
    queryKey: ['equipment', 'stock'],
    queryFn: () => api.get<StockItem[]>('/equipment/stock'),
    staleTime: 30_000,
  });
}

export function useSetStockStage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...data }: { id: number; etapa: StockEtapa; comentario?: string; ticket?: string; condicion?: Condicion }) =>
      api.patch(`/equipment/${id}/stock-stage`, data),
    onSuccess: (_data, { id }) => {
      qc.invalidateQueries({ queryKey: ['equipment'] });
      qc.invalidateQueries({ queryKey: ['history', 'equipment', id] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

/** Reserva un equipo del Stock para una oficina (oficinaId null = liberar). */
export function useStockReservation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...data }: { id: number; oficinaId: number | null; nota?: string }) =>
      api.patch(`/equipment/${id}/stock-reservation`, data),
    onSuccess: (_data, { id }) => {
      qc.invalidateQueries({ queryKey: ['equipment'] });
      qc.invalidateQueries({ queryKey: ['history', 'equipment', id] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

/** Pase directo a Stock desde cualquier ubicación (sin ENTRADA/SALIDA). */
export function useSendToStock() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...data }: { id: number; motivo: string; comentario?: string; ticket?: string; condicion?: Condicion; comentarRedmine?: boolean }) =>
      api.post<AccionRedmine>(`/equipment/${id}/send-to-stock`, data),
    onSuccess: (_data, { id }) => {
      qc.invalidateQueries({ queryKey: ['equipment'] });
      qc.invalidateQueries({ queryKey: ['history', 'equipment', id] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

export interface DepositQueueItem {
  id: number;
  serie: number;
  modelo: string | null;
  condicion: Condicion | null;
  paraDepositoDesde: string;
  paraDepositoMotivo: string | null;
  tipoEquipo: { id: number; nombre: string };
  template: { nombre: string } | null;
  oficina: { id: number; nombre: string; tipo: OfficeType };
  oficinaAsignada: { id: number; nombre: string; tipo: OfficeType };
}

/** Equipos marcados para depósito que todavía no se llevaron. */
export function useDepositQueue() {
  return useQuery({
    queryKey: ['equipment', 'deposit-queue'],
    queryFn: () => api.get<DepositQueueItem[]>('/equipment/deposit-queue'),
    staleTime: 30_000,
  });
}

/** Marca un equipo para depósito, o le quita la marca (`marcar: false`). */
export function useDepositMark() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...data }: { id: number } & (
      | { marcar: false }
      | { marcar: true; motivo: string; comentario?: string; ticket?: string; condicion?: Condicion; comentarRedmine?: boolean }
    )) => (data.marcar
      ? api.post<AccionRedmine>(`/equipment/${id}/deposit-mark`, data)
      : api.delete<AccionRedmine>(`/equipment/${id}/deposit-mark`)),
    onSuccess: (_data, { id }) => {
      qc.invalidateQueries({ queryKey: ['equipment'] });
      qc.invalidateQueries({ queryKey: ['history', 'equipment', id] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

/** Día del traslado: pasa los marcados elegidos al Depósito. */
export function useSendMarkedToDeposit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: { ids: number[]; comentario?: string }) =>
      api.post<{ enviados: number[]; omitidos: { id: number; error: string }[] }>('/equipment/deposit-queue/send', data),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['equipment'] });
      qc.invalidateQueries({ queryKey: ['history'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

export function useSendToDeposit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...data }: { id: number; motivo: string; comentario?: string; ticket?: string; condicion?: Condicion; comentarRedmine?: boolean }) =>
      api.post<AccionRedmine>(`/equipment/${id}/send-to-deposit`, data),
    onSuccess: (_data, { id }) => {
      qc.invalidateQueries({ queryKey: ['equipment'] });
      qc.invalidateQueries({ queryKey: ['history', 'equipment', id] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

export function useTransferEquipment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...data }: { id: number; oficinaDestinoId: number; motivo: string; comentario?: string; ticket?: string; comentarRedmine?: boolean; reemplazaEquipoId?: number }) =>
      api.post<AccionRedmine>(`/equipment/${id}/transfer`, data),
    onSuccess: (_data, { id }) => {
      qc.invalidateQueries({ queryKey: ['equipment', id] });
      qc.invalidateQueries({ queryKey: ['equipment'] });
      qc.invalidateQueries({ queryKey: ['history', 'equipment', id] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

export function useSendToSupport() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...data }: { id: number; motivo: string; comentario?: string; ticket?: string; sinTicket?: boolean; comentarRedmine?: boolean }) =>
      api.post<AccionRedmine & { redmineTicket?: string | null }>(`/equipment/${id}/send-to-support`, data),
    onSuccess: (_data, { id }) => {
      qc.invalidateQueries({ queryKey: ['equipment'] });
      qc.invalidateQueries({ queryKey: ['history', 'equipment', id] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

export function useExitEquipment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...data }: { id: number; motivo: string; comentario?: string; ticket?: string; comentarRedmine?: boolean }) =>
      api.post<AccionRedmine>(`/equipment/${id}/exit`, data),
    onSuccess: (_data, { id }) => {
      qc.invalidateQueries({ queryKey: ['equipment', id] });
      qc.invalidateQueries({ queryKey: ['equipment'] });
      qc.invalidateQueries({ queryKey: ['history', 'equipment', id] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

export function useSendToService() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...data }: { id: number; servicioId: number; motivo: string; comentario?: string; ticket?: string; comentarRedmine?: boolean }) =>
      api.post<AccionRedmine>(`/equipment/${id}/send-to-service`, data),
    onSuccess: (_data, { id }) => {
      // Prefijo completo: refresca ficha, listado, stock y panel de ubicaciones
      qc.invalidateQueries({ queryKey: ['equipment'] });
      qc.invalidateQueries({ queryKey: ['history', 'equipment', id] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

export function useReturnFromService() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...data }: { id: number; motivo: string; diagnostico?: string; comentario?: string; ticket?: string; comentarRedmine?: boolean }) =>
      api.post<AccionRedmine>(`/equipment/${id}/return-from-service`, data),
    onSuccess: (_data, { id }) => {
      qc.invalidateQueries({ queryKey: ['equipment'] });
      qc.invalidateQueries({ queryKey: ['history', 'equipment', id] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

export function useUploadEquipmentImage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, file, descripcion }: { id: number; file: File; descripcion?: string }) => {
      const formData = new FormData();
      formData.append('image', await compressImage(file));
      if (descripcion) formData.append('descripcion', descripcion);
      return api.upload<{ imagen: { id: number; url: string; descripcion: string | null; createdAt: string } }>(`/equipment/${id}/images`, formData);
    },
    onSuccess: (_data, { id }) => {
      qc.invalidateQueries({ queryKey: ['equipment', id] });
      qc.invalidateQueries({ queryKey: ['history', 'equipment', id] });
    },
  });
}

export function useDeleteEquipmentImage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ equipoId, imageId }: { equipoId: number; imageId: number }) =>
      api.delete(`/equipment/${equipoId}/images/${imageId}`),
    onSuccess: (_data, { equipoId }) => {
      qc.invalidateQueries({ queryKey: ['equipment', equipoId] });
      qc.invalidateQueries({ queryKey: ['history', 'equipment', equipoId] });
    },
  });
}

export function useUpdateImageDescription() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ equipoId, imageId, descripcion }: { equipoId: number; imageId: number; descripcion: string | null }) =>
      api.patch<{ imagen: { id: number; descripcion: string | null } }>(`/equipment/${equipoId}/images/${imageId}`, { descripcion }),
    onSuccess: (_data, { equipoId }) => {
      qc.invalidateQueries({ queryKey: ['equipment', equipoId] });
    },
  });
}

export function useNextSerie() {
  return useQuery({
    queryKey: ['equipment', 'next-serie'],
    queryFn: () => api.get<{ nextSerie: number }>('/equipment/next-serie'),
    staleTime: 0, // siempre refetch al abrir el formulario
  });
}

export function useTemplates(tipoEquipoId?: number) {
  const params = tipoEquipoId ? `?tipoEquipoId=${tipoEquipoId}` : '';
  return useQuery({
    queryKey: ['templates', tipoEquipoId],
    queryFn: () => api.get<Template[]>(`/model-templates${params}`),
    staleTime: 30 * 1000, // 30 seconds, consistent with other hooks
  });
}

export type { Equipment };
