const API_URL = import.meta.env.VITE_API_URL || '/api/v1';

interface RequestOptions extends RequestInit {
  skipAuth?: boolean;
}

/** Cuánto se espera a que otra pestaña termine de guardar la sesión que está renovando */
const ESPERA_OTRA_PESTANA_MS = 1500;

/** Respuestas de /auth/refresh que significan "esta sesión ya no sirve" (404: otra pestaña ganó la carrera) */
const SESION_RECHAZADA = [400, 401, 404];

const esperar = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Usuario dueño de un access token (sin validar la firma: sólo para comparar sesiones) */
function tokenUserId(token: string | null): number | null {
  try {
    const payload = token!.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(payload)).userId ?? null;
  } catch {
    return null;
  }
}

/**
 * La sesión se comparte entre pestañas por localStorage: cada renovación anula el refresh
 * token anterior, así que antes de renovar hay que tomar el último guardado. No se usa
 * `navigator.locks` porque producción va por http:// y ahí el navegador no lo habilita.
 */
class ApiClient {
  private accessToken: string | null = null;
  private refreshToken: string | null = null;
  private refreshPromise: Promise<boolean> | null = null;

  constructor() {
    this.accessToken = localStorage.getItem('accessToken');
    this.refreshToken = localStorage.getItem('refreshToken');
  }

  setTokens(accessToken: string, refreshToken: string) {
    this.accessToken = accessToken;
    this.refreshToken = refreshToken;
    localStorage.setItem('accessToken', accessToken);
    localStorage.setItem('refreshToken', refreshToken);
  }

  /** Refresh token de esta sesión (para que el backend no la cierre al cambiar la contraseña). */
  getRefreshToken() {
    this.syncFromStorage();
    return this.refreshToken;
  }

  clearTokens() {
    this.accessToken = null;
    this.refreshToken = null;
    localStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
  }

  /** Toma la sesión guardada por la última pestaña que la renovó. */
  private syncFromStorage() {
    const accessToken = localStorage.getItem('accessToken');
    const refreshToken = localStorage.getItem('refreshToken');
    if (refreshToken === this.refreshToken && accessToken === this.accessToken) return;

    // En otra pestaña entró otro usuario: seguir acá registraría acciones a su nombre
    // con la pantalla del anterior. Se recarga para mostrar la sesión que corresponde.
    if (accessToken && this.accessToken && tokenUserId(accessToken) !== tokenUserId(this.accessToken)) {
      window.location.replace('/');
      throw new ApiError(401, 'Se inició sesión con otro usuario en otra pestaña');
    }
    this.accessToken = accessToken;
    this.refreshToken = refreshToken;
  }

  /** fetch con el token de la sesión; si venció, lo renueva y repite el pedido. */
  private async fetchWithAuth(endpoint: string, init: RequestInit = {}): Promise<Response> {
    let usado: string | null = null;
    const enviar = () => {
      usado = this.accessToken;
      const headers = { ...(init.headers as Record<string, string>) };
      if (usado) headers['Authorization'] = `Bearer ${usado}`;
      return fetch(`${API_URL}${endpoint}`, { ...init, headers });
    };

    let response = await enviar();
    if (response.status !== 401 || !this.refreshToken) return response;

    // Quizás otra pestaña (u otro pedido de ésta) ya renovó: alcanza con usar ese token
    this.syncFromStorage();
    if (this.accessToken && this.accessToken !== usado) {
      response = await enviar();
      if (response.status !== 401) return response;
    }

    return (await this.tryRefresh()) ? enviar() : response;
  }

  private async request<T>(endpoint: string, options: RequestOptions = {}): Promise<T> {
    const { skipAuth, ...fetchOptions } = options;

    const init: RequestInit = {
      ...fetchOptions,
      headers: {
        'Content-Type': 'application/json',
        ...((fetchOptions.headers as Record<string, string>) || {}),
      },
    };

    const response = skipAuth
      ? await fetch(`${API_URL}${endpoint}`, init)
      : await this.fetchWithAuth(endpoint, init);

    if (!response.ok) {
      const error = await response.json().catch(() => ({ error: 'Error de red' }));
      throw new ApiError(response.status, error.error || 'Error desconocido');
    }

    // 204 (borrados) y respuestas vacías no traen JSON: leerlas con json() tira
    // "Unexpected end of JSON input" aunque la operación haya salido bien.
    const texto = await response.text();
    return (texto ? JSON.parse(texto) : undefined) as T;
  }

  private tryRefresh(): Promise<boolean> {
    if (this.refreshPromise) return this.refreshPromise;
    this.refreshPromise = this.doRefresh().finally(() => {
      this.refreshPromise = null;
    });
    return this.refreshPromise;
  }

  /**
   * Devuelve false (y manda al login) sólo si el servidor rechazó la sesión. Un corte de red
   * o un error del servidor no la cierran: falla ese pedido y el próximo vuelve a intentar.
   */
  private async doRefresh(): Promise<boolean> {
    this.syncFromStorage();
    const enviado = this.refreshToken;
    if (!enviado) return this.expireSession();

    let res: Response;
    try {
      res = await fetch(`${API_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: enviado }),
      });
    } catch {
      throw new ApiError(0, 'No se pudo conectar con el servidor. Probá de nuevo.');
    }

    if (res.ok) {
      const data = await res.json();
      this.setTokens(data.accessToken, data.refreshToken);
      return true;
    }

    if (!SESION_RECHAZADA.includes(res.status)) {
      throw new ApiError(res.status, 'No se pudo renovar la sesión. Probá de nuevo.');
    }

    // Rechazado: puede que otra pestaña haya renovado al mismo tiempo y todavía no guardó
    const limite = Date.now() + ESPERA_OTRA_PESTANA_MS;
    while (localStorage.getItem('refreshToken') === enviado && Date.now() < limite) {
      await esperar(100);
    }
    this.syncFromStorage();
    return this.refreshToken && this.refreshToken !== enviado ? true : this.expireSession();
  }

  private expireSession(): false {
    this.clearTokens();
    window.dispatchEvent(new Event('auth:expired'));
    return false;
  }

  get<T>(endpoint: string, options?: RequestOptions) {
    return this.request<T>(endpoint, { ...options, method: 'GET' });
  }

  post<T>(endpoint: string, body?: unknown, options?: RequestOptions) {
    return this.request<T>(endpoint, { ...options, method: 'POST', body: JSON.stringify(body) });
  }

  put<T>(endpoint: string, body?: unknown, options?: RequestOptions) {
    return this.request<T>(endpoint, { ...options, method: 'PUT', body: JSON.stringify(body) });
  }

  patch<T>(endpoint: string, body?: unknown, options?: RequestOptions) {
    return this.request<T>(endpoint, { ...options, method: 'PATCH', body: JSON.stringify(body) });
  }

  delete<T>(endpoint: string, options?: RequestOptions) {
    return this.request<T>(endpoint, { ...options, method: 'DELETE' });
  }

  /**
   * Descarga un archivo del API (p. ej. un CSV) con el token y lo guarda con el
   * nombre que manda el servidor en Content-Disposition.
   */
  async download(endpoint: string, fallbackName: string): Promise<void> {
    const response = await this.fetchWithAuth(endpoint);
    if (!response.ok) {
      const error = await response.json().catch(() => ({ error: 'No se pudo descargar el archivo' }));
      throw new ApiError(response.status, error.error || 'Error desconocido');
    }
    const nombre = /filename="([^"]+)"/.exec(response.headers.get('Content-Disposition') ?? '')?.[1] ?? fallbackName;
    const url = URL.createObjectURL(await response.blob());
    const a = document.createElement('a');
    a.href = url;
    a.download = nombre;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /** Sube un archivo (multipart/form-data). No pone Content-Type para que el browser lo genere con el boundary. */
  async upload<T>(endpoint: string, formData: FormData): Promise<T> {
    const response = await this.fetchWithAuth(endpoint, { method: 'POST', body: formData });

    if (!response.ok) {
      // Un 413 de nginx llega como HTML, no como JSON
      const fallback = response.status === 413 ? 'La imagen es demasiado grande' : 'Error de red';
      const error = await response.json().catch(() => ({ error: fallback }));
      throw new ApiError(response.status, error.error || 'Error desconocido');
    }

    return response.json();
  }
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export const api = new ApiClient();
