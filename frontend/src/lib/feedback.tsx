/**
 * Diálogos y avisos de la app, en lugar de alert()/confirm() del navegador.
 *
 *   const confirm = useConfirm();
 *   if (!(await confirm({ title: '¿Eliminar?', message: '…', danger: true }))) return;
 *
 *   const notice = useNotice();
 *   await notice({ title: 'Usuario creado', message: '…', secret: tempPassword });
 *
 *   const toast = useToast();
 *   toast.success('Guardado');  toast.error(err.message);
 *
 * Usa <dialog> nativo: Escape cierra y el foco queda atrapado dentro.
 */
import { createContext, use, useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, Check, CheckCircle2, Copy, Info, X, XCircle } from 'lucide-react';
import styles from './feedback.module.css';

interface DialogOptions {
  title: string;
  message?: React.ReactNode;
  /** Texto a destacar con botón de copiar (p. ej. una contraseña temporal). */
  secret?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}

interface DialogState extends DialogOptions {
  kind: 'confirm' | 'notice';
  resolve: (ok: boolean) => void;
}

type ToastKind = 'success' | 'error' | 'info';
interface Toast { id: number; kind: ToastKind; text: string }

interface FeedbackApi {
  confirm: (opts: DialogOptions) => Promise<boolean>;
  notice: (opts: DialogOptions) => Promise<void>;
  toast: (kind: ToastKind, text: string) => void;
}

const FeedbackContext = createContext<FeedbackApi | null>(null);

function useFeedback(): FeedbackApi {
  const ctx = use(FeedbackContext);
  if (!ctx) throw new Error('useFeedback debe usarse dentro de FeedbackProvider');
  return ctx;
}

export const useConfirm = () => useFeedback().confirm;
export const useNotice = () => useFeedback().notice;
export function useToast() {
  const { toast } = useFeedback();
  return {
    success: (text: string) => toast('success', text),
    error: (text: string) => toast('error', text),
    info: (text: string) => toast('info', text),
  };
}

/** Mensaje legible de un error desconocido (Error del api-client o cualquier otra cosa). */
export function errorMessage(err: unknown, fallback = 'Ocurrió un error'): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

export function FeedbackProvider({ children }: { children: React.ReactNode }) {
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);

  const confirm = useCallback((opts: DialogOptions) => new Promise<boolean>((resolve) => {
    setDialog({ ...opts, kind: 'confirm', resolve });
  }), []);

  const notice = useCallback((opts: DialogOptions) => new Promise<void>((resolve) => {
    setDialog({ ...opts, kind: 'notice', resolve: () => resolve() });
  }), []);

  const toast = useCallback((kind: ToastKind, text: string) => {
    const id = nextId.current++;
    setToasts((t) => [...t, { id, kind, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === 'error' ? 7000 : 4000);
  }, []);

  function close(ok: boolean) {
    dialog?.resolve(ok);
    setDialog(null);
  }

  return (
    <FeedbackContext value={{ confirm, notice, toast }}>
      {children}
      {dialog && <FeedbackDialog state={dialog} onClose={close} />}
      <div className={styles.toasts} role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={styles.toast} data-kind={t.kind}>
            {t.kind === 'success' ? <CheckCircle2 size={16} /> : t.kind === 'error' ? <XCircle size={16} /> : <Info size={16} />}
            <span>{t.text}</span>
            <button type="button" className={styles.toastClose} aria-label="Cerrar aviso"
              onClick={() => setToasts((all) => all.filter((x) => x.id !== t.id))}>
              <X size={14} />
            </button>
          </div>
        ))}
      </div>
    </FeedbackContext>
  );
}

function FeedbackDialog({ state, onClose }: { state: DialogState; onClose: (ok: boolean) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
  }, []);

  async function copy() {
    if (!state.secret) return;
    try {
      await navigator.clipboard.writeText(state.secret);
    } catch {
      // Sin HTTPS el portapapeles puede no estar disponible: se selecciona el texto para copiarlo a mano.
      const range = document.createRange();
      const node = ref.current?.querySelector(`.${styles.secretValue}`);
      if (node) { range.selectNodeContents(node); getSelection()?.removeAllRanges(); getSelection()?.addRange(range); }
      return;
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const isConfirm = state.kind === 'confirm';

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      onCancel={(e) => { e.preventDefault(); onClose(false); }}
      onClick={(e) => { if (e.target === ref.current && isConfirm) onClose(false); }}
      aria-labelledby="feedback-title"
    >
      <div className={styles.body}>
        {state.danger && <span className={styles.dangerIcon}><AlertTriangle size={20} /></span>}
        <div className={styles.text}>
          <h2 id="feedback-title" className={styles.title}>{state.title}</h2>
          {state.message && <div className={styles.message}>{state.message}</div>}
          {state.secret && (
            <div className={styles.secret}>
              <code className={styles.secretValue}>{state.secret}</code>
              <button type="button" className={styles.copyBtn} onClick={copy}>
                {copied ? <><Check size={14} /> Copiada</> : <><Copy size={14} /> Copiar</>}
              </button>
            </div>
          )}
        </div>
      </div>
      <div className={styles.actions}>
        {isConfirm && (
          <button type="button" className={styles.cancelBtn} onClick={() => onClose(false)}>
            {state.cancelLabel ?? 'Cancelar'}
          </button>
        )}
        <button
          type="button"
          className={state.danger ? styles.dangerBtn : styles.primaryBtn}
          onClick={() => onClose(true)}
          autoFocus={!state.secret}
        >
          {state.confirmLabel ?? (isConfirm ? 'Confirmar' : 'Entendido')}
        </button>
      </div>
    </dialog>
  );
}
