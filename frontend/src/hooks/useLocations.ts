import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api-client';

export type OfficeType = 'OFICINA' | 'SOPORTE' | 'MANTENIMIENTO' | 'DEPOSITO' | 'STOCK';

interface TreeOffice {
  id: number;
  nombre: string;
  seccionId: number;
  tipo: OfficeType;
  _count: { equipos: number; equiposAsignados: number };
}

interface TreeSection {
  id: number;
  nombre: string;
  edificioId: number;
  oficinas: TreeOffice[];
}

/** Lugar físico (edificio / local) dentro de la ciudad */
interface TreeBuilding {
  id: number;
  nombre: string;
  ciudadId: number;
  secciones: TreeSection[];
}

interface LocationTree {
  id: number;
  nombre: string;
  edificios: TreeBuilding[];
}

interface OfficeMovePreview {
  id: number;
  nombre: string;
  cantidadEquipos: number;
  ubicacionActual: {
    ciudadId: number;
    ciudadNombre: string;
    edificioId: number;
    edificioNombre: string;
    seccionId: number;
    seccionNombre: string;
  };
}

export function useLocationTree() {
  return useQuery({
    queryKey: ['locations-tree'],
    queryFn: () => api.get<LocationTree[]>('/locations/tree'),
    staleTime: 10 * 60 * 1000,
  });
}

export function useEquipmentByOficina(oficinaId: number | null) {
  return useQuery({
    queryKey: ['equipment', { oficinaId }],
    queryFn: () => api.get<{
      data: {
        id: number; serie: number; modelo: string | null; estado: string;
        tipoEquipo: { nombre: string }; ip: string | null;
        oficina: { id: number; nombre: string; tipo: OfficeType };
      }[];
      pagination: { total: number };
    }>(`/equipment?oficinaId=${oficinaId}&limit=100`),
    enabled: oficinaId !== null && oficinaId > 0,
  });
}

export function useOfficeMovePreview(oficinaId: number | null) {
  return useQuery({
    queryKey: ['office-move-preview', oficinaId],
    queryFn: () => api.get<OfficeMovePreview>(`/locations/offices/${oficinaId}/move-preview`),
    enabled: oficinaId !== null && oficinaId > 0,
  });
}

// ── Create ────────────────────────────────────────────────────────────────────

export function useCreateCity() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (nombre: string) => api.post<{ id: number; nombre: string }>('/locations/cities', { nombre }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['locations-tree'] }),
  });
}

export function useCreateBuilding() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ nombre, ciudadId }: { nombre: string; ciudadId: number }) =>
      api.post<{ id: number; nombre: string; ciudadId: number }>('/locations/buildings', { nombre, ciudadId }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['locations-tree'] }),
  });
}

export function useCreateSection() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ nombre, edificioId }: { nombre: string; edificioId: number }) =>
      api.post<{ id: number; nombre: string; edificioId: number }>('/locations/sections', { nombre, edificioId }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['locations-tree'] }),
  });
}

export function useCreateOffice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ nombre, seccionId }: { nombre: string; seccionId: number }) =>
      api.post<{ id: number; nombre: string; seccionId: number }>('/locations/offices', { nombre, seccionId }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['locations-tree'] }),
  });
}

// ── Rename ────────────────────────────────────────────────────────────────────

export function useRenameCity() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, nombre }: { id: number; nombre: string }) =>
      api.put(`/locations/cities/${id}`, { nombre }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['locations-tree'] }),
  });
}

export function useRenameBuilding() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, nombre }: { id: number; nombre: string }) =>
      api.put(`/locations/buildings/${id}`, { nombre }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['locations-tree'] }),
  });
}

export function useRenameSection() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, nombre }: { id: number; nombre: string }) =>
      api.put(`/locations/sections/${id}`, { nombre }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['locations-tree'] }),
  });
}

export function useRenameOffice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, nombre }: { id: number; nombre: string }) =>
      api.put(`/locations/offices/${id}`, { nombre }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['locations-tree'] }),
  });
}

// ── Delete ────────────────────────────────────────────────────────────────────

export function useDeleteCity() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api.delete(`/locations/cities/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['locations-tree'] }),
  });
}

export function useDeleteBuilding() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api.delete(`/locations/buildings/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['locations-tree'] }),
  });
}

export function useDeleteSection() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api.delete(`/locations/sections/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['locations-tree'] }),
  });
}

export function useDeleteOffice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api.delete(`/locations/offices/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['locations-tree'] }),
  });
}

// ── Move (drag and drop) ──────────────────────────────────────────────────────

export function useMoveOffice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, seccionId, motivo }: { id: number; seccionId: number; motivo?: string }) =>
      api.patch(`/locations/offices/${id}/move`, { seccionId, motivo }),
    onSuccess: (_data, variables) => Promise.all([
      qc.invalidateQueries({ queryKey: ['locations-tree'] }),
      qc.invalidateQueries({ queryKey: ['office-move-preview', variables.id] }),
    ]),
  });
}

export function useMoveSection() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, edificioId, motivo }: { id: number; edificioId: number; motivo?: string }) =>
      api.patch(`/locations/sections/${id}/move`, { edificioId, motivo }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['locations-tree'] }),
  });
}

// ── Unificar oficinas ─────────────────────────────────────────────────────────

interface OfficeMergePreview {
  id: number;
  nombre: string;
  tipo: OfficeType;
  unificable: boolean;
  cantidades: {
    equipos: number;
    equiposUbicados: number;
    reservas: number;
    historial: number;
    prestamos: number;
    funcionarios: number;
    usuarios: number;
    movimientosInsumo: number;
  };
}

interface OfficeMergeResult {
  destino: { id: number; nombre: string; seccionId: number; edificioId: number; ciudadId: number };
  cantidades: OfficeMergePreview['cantidades'];
}

export function useOfficeMergePreview(oficinaId: number | null) {
  return useQuery({
    queryKey: ['office-merge-preview', oficinaId],
    queryFn: () => api.get<OfficeMergePreview>(`/locations/offices/${oficinaId}/merge-preview`),
    enabled: oficinaId !== null && oficinaId > 0,
    staleTime: 0,
  });
}

export function useMergeOffice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, destinoId, motivo }: { id: number; destinoId: number; motivo?: string }) =>
      api.post<OfficeMergeResult>(`/locations/offices/${id}/merge`, { destinoId, motivo }),
    // Cambia la oficina de equipos, historial, préstamos, usuarios e insumos: se refresca todo,
    // menos la vista previa de la oficina borrada (daría 404)
    onSuccess: (_data, variables) => {
      qc.removeQueries({ queryKey: ['office-merge-preview', variables.id] });
      return qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'office-merge-preview' });
    },
  });
}

export type { LocationTree, TreeBuilding, TreeSection, TreeOffice, OfficeMovePreview, OfficeMergePreview };
