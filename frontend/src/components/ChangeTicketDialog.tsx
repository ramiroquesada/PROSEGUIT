import { useState } from 'react';
import { useChangeTicket, useRedmineStatus, type HistorialEntry } from '../hooks/useHistory';
import { useEscapeKey } from '../hooks/useEscapeKey';
import { errorMessage, useToast } from '../lib/feedback';
import TicketPicker from './TicketPicker';
import styles from '../pages/EquipmentDetailPage.module.css';

interface Props {
  entrada: HistorialEntry;
  /** El equipo sigue en Mantenimiento por esta ENTRADA: se puede avisar en el ticket nuevo */
  enCurso: boolean;
  onClose: () => void;
}

/** Cambia el ticket de una ENTRADA ya registrada (p. ej. si el que tenía era un duplicado). */
export default function ChangeTicketDialog({ entrada, enCurso, onClose }: Props) {
  const toast = useToast();
  const { data: redmine } = useRedmineStatus();
  const mutation = useChangeTicket();
  const [ticket, setTicket] = useState('');
  const [comentario, setComentario] = useState('');
  const [comentar, setComentar] = useState(true);
  const [error, setError] = useState('');
  useEscapeKey(true, onClose);

  const nuevo = ticket.trim();
  const puedeComentar = enCurso && !!redmine?.enabled && /^\d{1,9}$/.test(nuevo);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!nuevo) { setError('Elegí o escribí el ticket nuevo'); return; }
    if (nuevo === entrada.ticket) { setError('Es el ticket que ya tiene'); return; }
    try {
      const { redmineComentario: r } = await mutation.mutateAsync({
        historialId: entrada.id,
        ticket: nuevo,
        comentario: comentario.trim() || undefined,
        comentarRedmine: puedeComentar && comentar,
      });
      toast.success(`El equipo quedó con el ticket ${nuevo}`);
      if (r && !r.ok) toast.error(`No se pudo comentar en el ticket ${nuevo} de Redmine`);
      else if (r?.ticketCerrado === 'reabierto') toast.info(`El ticket ${nuevo} estaba cerrado: se reabrió en Redmine`);
      onClose();
    } catch (err) {
      setError(errorMessage(err, 'No se pudo cambiar el ticket'));
    }
  }

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div className={styles.modal} role="dialog" aria-label="Cambiar ticket" onClick={(e) => e.stopPropagation()}>
        <h3 className={styles.modalTitle}>{entrada.ticket ? 'Cambiar ticket' : 'Vincular a un ticket'}</h3>
        <p className={styles.modalEquipo}>
          ENTRADA: <strong>{entrada.motivo}</strong>{entrada.ticket && <> — ticket actual <strong>{entrada.ticket}</strong></>}
        </p>
        {error && <div className={styles.modalError}>{error}</div>}
        <form onSubmit={handleSubmit} className={styles.modalForm}>
          <div className={styles.field}>
            <span className={styles.label}>Ticket nuevo *</span>
            <TicketPicker value={ticket} onChange={(t) => { setTicket(t); setError(''); }} autoFocus />
          </div>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="cambio-ticket-comentario">Por qué se cambia</label>
            <input
              id="cambio-ticket-comentario"
              className={styles.input}
              value={comentario}
              onChange={(e) => setComentario(e.target.value)}
              placeholder="Opcional. Ej: el otro era un duplicado"
              maxLength={500}
            />
          </div>
          {puedeComentar && (
            <label className={styles.redmineCheck}>
              <input type="checkbox" checked={comentar} onChange={(e) => setComentar(e.target.checked)} />
              Agregar un comentario en el ticket {nuevo} de Redmine, con lo registrado desde la ENTRADA
            </label>
          )}
          <div className={styles.modalActions}>
            <button type="button" className={styles.cancelBtn} onClick={onClose}>Cancelar</button>
            <button type="submit" className={styles.confirmBtn} data-variant="primary" disabled={mutation.isPending}>
              {mutation.isPending ? 'Guardando…' : 'Guardar ticket'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
