import { useState } from 'react';
import { Download } from 'lucide-react';
import { api } from '../../lib/api-client';
import { useToast, errorMessage } from '../../lib/feedback';
import styles from './ExportButton.module.css';

interface Props {
  /** Ruta del API, con los filtros actuales en la query (p. ej. `/equipment/export?search=hp`). */
  endpoint: string;
  /** Nombre por si el servidor no manda uno. */
  fileName: string;
  label?: string;
}

/** Botón "Exportar CSV": baja el listado completo con los filtros que se están viendo. */
export default function ExportButton({ endpoint, fileName, label = 'Exportar CSV' }: Props) {
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  async function handleClick() {
    setBusy(true);
    try {
      await api.download(endpoint, fileName);
    } catch (err) {
      toast.error(errorMessage(err, 'No se pudo exportar'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <button type="button" className={styles.btn} onClick={handleClick} disabled={busy}
      title="Descarga el listado con los filtros actuales (se abre con Excel)">
      <Download size={14} />
      {busy ? 'Exportando…' : label}
    </button>
  );
}
