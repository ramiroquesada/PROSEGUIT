import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api-client';

interface Prestamo {
  id: number;
  equipoId: number;
  activo: boolean;
  fechaPrestamo: string;
  fechaDevolucion: string | null;
  fechaDevolucionPrevista: string | null;
  motivo: string | null;
  equipo: {
    id: number;
    serie: number;
    modelo: string | null;
    tipoEquipo: { nombre: string };
  };
  oficinaDestino: { id: number; nombre: string };
  solicitante: { ficha: number; nombre: string } | null;
  tecnico: { id: number; nombre: string; ficha: number };
  devueltoPor: { ficha: number; nombre: string } | null;
  recibidoPor: { id: number; nombre: string } | null;
}

interface LoanFilters {
  page?: number;
  limit?: number;
  activo?: boolean;
  equipoId?: number;
  search?: string;
  vencidos?: boolean;
}

/** Activo y con la fecha prevista ya pasada (la fecha es sólo día, en UTC). */
export function isLoanOverdue(p: Pick<Prestamo, 'activo' | 'fechaDevolucionPrevista'>) {
  if (!p.activo || !p.fechaDevolucionPrevista) return false;
  const hoy = new Date().toLocaleDateString('sv-SE');
  return p.fechaDevolucionPrevista.slice(0, 10) < hoy;
}

export interface FuncionarioInfo {
  ficha: number;
  nombre: string;
  oficina: { id: number; nombre: string } | null;
  nombreProvisorio: boolean;
}

/** Busca un funcionario por ficha (error 404 = no existe). */
export function useFuncionario(ficha: number) {
  return useQuery({
    queryKey: ['loans', 'funcionario', ficha],
    queryFn: () => api.get<FuncionarioInfo>(`/loans/funcionarios/${ficha}`),
    enabled: ficha > 0,
    retry: false,
    staleTime: 60_000,
  });
}

export function useLoans(filters: LoanFilters = {}) {
  const params = new URLSearchParams();
  params.set('page', String(filters.page || 1));
  params.set('limit', String(filters.limit || 25));
  if (filters.activo !== undefined) params.set('activo', String(filters.activo));
  if (filters.equipoId) params.set('equipoId', String(filters.equipoId));
  if (filters.search) params.set('search', filters.search);
  if (filters.vencidos) params.set('vencidos', 'true');

  return useQuery({
    queryKey: ['loans', filters],
    queryFn: () => api.get<{
      data: Prestamo[];
      pagination: { page: number; limit: number; total: number; totalPages: number };
    }>(`/loans?${params}`),
    staleTime: 30_000,
  });
}

export function useCreateLoan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: {
      equipoId: number;
      oficinaDestinoId: number;
      solicitanteFicha: number;
      solicitanteNombre?: string;
      fechaDevolucionPrevista?: string;
      motivo?: string;
    }) => api.post<Prestamo>('/loans', data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['loans'] });
      qc.invalidateQueries({ queryKey: ['history'] });
      qc.invalidateQueries({ queryKey: ['equipment'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

export function useReturnLoan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, devueltoPorFicha }: { id: number; devueltoPorFicha: number }) =>
      api.post<Prestamo>(`/loans/${id}/return`, { devueltoPorFicha }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['loans'] });
      qc.invalidateQueries({ queryKey: ['history'] });
      qc.invalidateQueries({ queryKey: ['equipment'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

export function useServiceProviders() {
  return useQuery({
    queryKey: ['service-providers'],
    queryFn: () => api.get<{ id: number; nombre: string; activo: boolean }[]>('/service-providers'),
    staleTime: 10 * 60 * 1000,
  });
}

export type { Prestamo };
