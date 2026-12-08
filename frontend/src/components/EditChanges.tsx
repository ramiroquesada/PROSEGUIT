import styles from './EditChanges.module.css';

/** Nombres legibles de los campos que registra el backend en una EDICION */
const CAMPO_LABEL: Record<string, string> = {
  serie: 'Serie',
  modelo: 'Modelo',
  tipoEquipoId: 'Tipo',
  templateId: 'Plantilla',
  ip: 'IP',
  mac: 'MAC',
  matricula: 'Matrícula',
  asignadoA: 'Asignado a',
  proveedor: 'Proveedor',
  fechaAdquisicion: 'Adquisición',
  nroInventario: 'N° inventario',
  garantiaHasta: 'Garantía hasta',
  fechaFinVida: 'Fin de vida',
  precioCompra: 'Precio',
  observacion: 'Observación',
  condicion: 'Condición',
};

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

function formatValor(value: string | null) {
  if (value === null) return <em className={styles.empty}>vacío</em>;
  if (DAY_RE.test(value)) {
    const [y, m, d] = value.split('-');
    return `${d}/${m}/${y}`;
  }
  return value;
}

interface Props {
  cambios: Record<string, { antes: string | null; despues: string | null }>;
}

/** Lista "campo: antes → después" de una edición de equipo */
export default function EditChanges({ cambios }: Props) {
  const entries = Object.entries(cambios);
  if (entries.length === 0) return null;
  return (
    <ul className={styles.list}>
      {entries.map(([campo, { antes, despues }]) => (
        <li key={campo} className={styles.item}>
          <span className={styles.campo}>{CAMPO_LABEL[campo] ?? campo}:</span>{' '}
          <span className={styles.antes}>{formatValor(antes)}</span>
          <span className={styles.arrow} aria-label="cambió a">→</span>
          <span className={styles.despues}>{formatValor(despues)}</span>
        </li>
      ))}
    </ul>
  );
}
