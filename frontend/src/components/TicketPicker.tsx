import { useRecentRedmineTickets, useRedmineStatus } from '../hooks/useHistory';
import { errorMessage } from '../lib/feedback';
import styles from './TicketPicker.module.css';

interface Props {
  value: string;
  onChange: (ticket: string) => void;
  autoFocus?: boolean;
}

const fechaCorta = new Intl.DateTimeFormat('es-UY', {
  timeZone: 'America/Montevideo',
  day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

/**
 * Número de ticket: se escribe o se elige entre los últimos que llegaron a
 * Redmine. Si Redmine no está configurado o no responde, queda sólo el campo.
 */
export default function TicketPicker({ value, onChange, autoFocus }: Props) {
  const { data: redmine } = useRedmineStatus();
  const enabled = !!redmine?.enabled;
  const { data: tickets, isPending, error } = useRecentRedmineTickets(enabled);
  const elegido = value.trim();

  return (
    <div className={styles.picker}>
      <input
        type="text"
        className={styles.input}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={enabled ? 'Nº de ticket, o elegilo de la lista' : 'Nº de ticket'}
        aria-label="Nº de ticket"
        maxLength={50}
        autoFocus={autoFocus}
      />

      {enabled && (
        <div className={styles.recent} role="radiogroup" aria-label="Últimos tickets de Redmine">
          <span className={styles.title}>Últimos tickets de Redmine</span>
          {tickets ? (
            tickets.length > 0 ? (
              <div className={styles.list}>
                {tickets.map((t) => (
                  <label key={t.id} className={styles.item} data-selected={elegido === String(t.id) || undefined}>
                    <input
                      type="radio"
                      name="ticketReciente"
                      checked={elegido === String(t.id)}
                      onChange={() => onChange(String(t.id))}
                    />
                    <span className={styles.body}>
                      <span className={styles.subject}>{t.subject}</span>
                      <span className={styles.meta}>
                        {[`#${t.id}`, t.autor, fechaCorta.format(new Date(t.creado)), t.estado].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                  </label>
                ))}
              </div>
            ) : <p className={styles.note}>No hay tickets en Redmine.</p>
          ) : isPending ? (
            <p className={styles.note}>Buscando los últimos tickets…</p>
          ) : (
            <p className={styles.note}>{errorMessage(error, 'No se pudieron traer los tickets')}. Podés escribir el número.</p>
          )}
        </div>
      )}
    </div>
  );
}
