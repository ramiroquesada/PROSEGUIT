import { createContext, use, useState, useCallback, useEffect, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api } from './api-client';

interface User {
  id: number;
  nombre: string;
  ficha: number;
  rol: string;
  forcePasswordChange?: boolean;
}

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  login: (ficha: number, password: string) => Promise<void>;
  logout: () => Promise<void>;
  updateUser: (patch: Partial<User>) => void;
}

export const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  // Al salir se borra todo lo cacheado: en una PC compartida, el siguiente
  // usuario no tiene que ver datos (ni permisos) del anterior.
  const queryClient = useQueryClient();
  const [user, setUser] = useState<User | null>(() => {
    const stored = localStorage.getItem('user');
    return stored ? JSON.parse(stored) : null;
  });

  const login = useCallback(async (ficha: number, password: string) => {
    const data = await api.post<{
      accessToken: string;
      refreshToken: string;
      usuario: User;
    }>('/auth/login', { ficha, password }, { skipAuth: true });

    api.setTokens(data.accessToken, data.refreshToken);
    localStorage.setItem('user', JSON.stringify(data.usuario));
    queryClient.clear();
    setUser(data.usuario);
  }, [queryClient]);

  const updateUser = useCallback((patch: Partial<User>) => {
    setUser((prev) => {
      if (!prev) return prev;
      const updated = { ...prev, ...patch };
      localStorage.setItem('user', JSON.stringify(updated));
      return updated;
    });
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout', {
        refreshToken: localStorage.getItem('refreshToken'),
      });
    } catch {
      // Ignorar errores de logout
    }
    api.clearTokens();
    localStorage.removeItem('user');
    queryClient.clear();
    setUser(null);
  }, [queryClient]);

  useEffect(() => {
    function handleAuthExpired() {
      localStorage.removeItem('user');
      queryClient.clear();
      setUser(null);
      window.location.href = '/login?sesion=vencida';
    }
    window.addEventListener('auth:expired', handleAuthExpired);
    return () => window.removeEventListener('auth:expired', handleAuthExpired);
  }, [queryClient]);

  return (
    <AuthContext value={{
      user,
      isAuthenticated: user !== null,
      login,
      logout,
      updateUser,
    }}>
      {children}
    </AuthContext>
  );
}

export function useAuth(): AuthState {
  const context = use(AuthContext);
  if (!context) {
    throw new Error('useAuth debe usarse dentro de AuthProvider');
  }
  return context;
}

/** true si el usuario logueado es administrador (el backend igual valida cada pedido). */
export function useIsAdmin(): boolean {
  return useAuth().user?.rol === 'ADMIN';
}
