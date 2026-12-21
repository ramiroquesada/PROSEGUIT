/**
 * Cliente mínimo de la API REST de Redmine: buscar un issue por texto del
 * asunto y crear uno. Se autentica con la API key del usuario de Redmine
 * propio de PROSEGUIT (encabezado X-Redmine-API-Key).
 */

export interface RedmineConfig {
  url: string;
  apiKey: string;
  project: string;
  trackerId: number;
  statusId: number;
  priorityId: number;
}

export interface NuevoIssue {
  subject: string;
  description: string;
}

export interface RedmineClient {
  /** Id del issue cuyo asunto contiene ese texto (también cerrados), o null */
  findIssueBySubject(texto: string): Promise<number | null>;
  /** Crea el issue y devuelve su id */
  createIssue(issue: NuevoIssue): Promise<number>;
  /** Datos básicos de un issue; RedmineError con status 404 si no existe */
  getIssue(issueId: number): Promise<{ id: number; subject: string }>;
  /** Agrega un comentario (nota) a un issue existente */
  addNote(issueId: number, notes: string): Promise<void>;
}

export class RedmineError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
    this.name = 'RedmineError';
  }
}

export const REDMINE_TIMEOUT_MS = 8_000;

export function createRedmineClient(
  config: RedmineConfig,
  fetchImpl: typeof fetch = fetch,
  timeoutMs = REDMINE_TIMEOUT_MS,
): RedmineClient {
  async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    let response: Response;
    try {
      response = await fetchImpl(`${config.url}${path}`, {
        ...init,
        headers: {
          'X-Redmine-API-Key': config.apiKey,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      const causa = error instanceof Error ? error.message : String(error);
      throw new RedmineError(`Redmine no respondió (${causa})`);
    }

    if (!response.ok) {
      const cuerpo = await response.text().catch(() => '');
      let detalle = '';
      try {
        const json = JSON.parse(cuerpo) as { errors?: string[] };
        if (Array.isArray(json.errors)) detalle = `: ${json.errors.join(', ')}`;
      } catch { /* cuerpo no JSON */ }
      const motivo = response.status === 401 ? 'la API key de Redmine no es válida'
        : response.status === 403 ? 'el usuario de Redmine no tiene permiso'
          : `Redmine respondió ${response.status}`;
      throw new RedmineError(`${motivo}${detalle}`, response.status);
    }

    // PUT responde 204 sin cuerpo
    const texto = await response.text();
    return (texto ? JSON.parse(texto) : undefined) as T;
  }

  return {
    async findIssueBySubject(texto) {
      const params = new URLSearchParams({
        project_id: config.project,
        status_id: '*',
        subject: `~${texto}`,
        limit: '5',
      });
      const data = await request<{ issues?: { id: number; subject: string }[] }>(`/issues.json?${params}`);
      const issue = (data.issues ?? []).find((i) => i.subject.includes(texto));
      return issue ? issue.id : null;
    },

    async createIssue({ subject, description }) {
      const data = await request<{ issue?: { id?: number } }>('/issues.json', {
        method: 'POST',
        body: JSON.stringify({
          issue: {
            project_id: config.project,
            tracker_id: config.trackerId,
            status_id: config.statusId,
            priority_id: config.priorityId,
            subject,
            description,
          },
        }),
      });
      const id = data.issue?.id;
      if (!id) throw new RedmineError('Redmine no devolvió el número del ticket');
      return id;
    },

    async getIssue(issueId) {
      const data = await request<{ issue: { id: number; subject: string } }>(`/issues/${issueId}.json`);
      return { id: data.issue.id, subject: data.issue.subject };
    },

    async addNote(issueId, notes) {
      await request<void>(`/issues/${issueId}.json`, {
        method: 'PUT',
        body: JSON.stringify({ issue: { notes } }),
      });
    },
  };
}
