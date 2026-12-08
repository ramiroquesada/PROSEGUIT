import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api-client';

export interface EquipmentTypeWithCounts {
  id: number;
  nombre: string;
  icono: string | null;
  _count: { equipos: number; templates: number };
}

export interface EquipmentTypeInput {
  nombre: string;
}

/** Tipos con la cantidad de equipos y plantillas que los usan (pantalla de administración) */
export function useEquipmentTypesAdmin() {
  return useQuery({
    queryKey: ['equipment-types', 'admin'],
    queryFn: () => api.get<EquipmentTypeWithCounts[]>('/equipment-types'),
    staleTime: 60_000,
  });
}

/**
 * Un cambio de tipo afecta los selectores (['equipment-types']), las plantillas que muestran
 * el nombre del tipo, y el listado/ficha de equipos.
 */
function useInvalidateTypes() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ['equipment-types'] });
    qc.invalidateQueries({ queryKey: ['templates'] });
    qc.invalidateQueries({ queryKey: ['equipment'] });
    qc.invalidateQueries({ queryKey: ['dashboard'] });
  };
}

export function useCreateEquipmentType() {
  const invalidate = useInvalidateTypes();
  return useMutation({
    mutationFn: (data: EquipmentTypeInput) => api.post<EquipmentTypeWithCounts>('/equipment-types', data),
    onSuccess: invalidate,
  });
}

export function useUpdateEquipmentType() {
  const invalidate = useInvalidateTypes();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: EquipmentTypeInput }) =>
      api.put<EquipmentTypeWithCounts>(`/equipment-types/${id}`, data),
    onSuccess: invalidate,
  });
}

export function useDeleteEquipmentType() {
  const invalidate = useInvalidateTypes();
  return useMutation({
    mutationFn: (id: number) => api.delete(`/equipment-types/${id}`),
    onSuccess: invalidate,
  });
}
