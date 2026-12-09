import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { ArrowLeft, Printer } from 'lucide-react';
import { useEquipmentDetail } from '../hooks/useEquipment';
import { usePageTitle } from '../hooks/usePageTitle';
import { useAuth } from '../lib/auth-context';
import { CONDICION_LABEL } from '../lib/equipment-status';
import styles from './EquipmentSheetPage.module.css';

/** Oficinas que no son un destino real de entrega (el equipo está "de paso"). */
const SIN_DESTINO = new Set(['STOCK', 'MANTENIMIENTO', 'DEPOSITO']);

function hoy() {
  return new Date().toLocaleDateString('es-UY', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

/** Una celda editable en pantalla que se imprime como texto. */
function Campo({ label, value, onChange, placeholder, wide }: {
  label: string; value: string; onChange: (v: string) => void; placeholder?: string; wide?: boolean;
}) {
  return (
    <label className={styles.campo} data-wide={wide || undefined}>
      <span className={styles.campoLabel}>{label}</span>
      <input className={styles.campoInput} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

/**
 * Hoja de entrega imprimible: datos del equipo + quién entrega y quién recibe, con lugar para firmar.
 * Los campos de destino se completan en pantalla (no se guardan) y salen como texto al imprimir.
 */
export default function EquipmentSheetPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const { user } = useAuth();
  const { data: eq, isLoading, isError } = useEquipmentDetail(Number(id));
  usePageTitle(eq ? `Hoja de entrega — serie ${eq.serie}` : 'Hoja de entrega');

  const asignada = eq?.oficinaAsignada;
  const destinoInicial = asignada && !SIN_DESTINO.has(asignada.tipo)
    ? `${asignada.seccion.ciudad.nombre} · ${asignada.seccion.nombre} · ${asignada.nombre}`
    : '';

  const [destino, setDestino] = useState<string | null>(null);
  const [recibe, setRecibe] = useState(params.get('recibe') ?? '');
  const [fichaRecibe, setFichaRecibe] = useState(params.get('ficha') ?? '');
  const [ticket, setTicket] = useState(params.get('ticket') ?? '');
  const [accesorios, setAccesorios] = useState('');
  const [notas, setNotas] = useState('');

  if (isLoading) return <p className={styles.state}>Cargando...</p>;
  if (isError || !eq) return <p className={styles.state}>No se encontró el equipo.</p>;

  const especificaciones = Object.entries(eq.template?.especificaciones ?? {})
    .filter(([, v]) => v !== null && v !== '');

  const datos: [string, string | number | null | undefined][] = [
    ['Tipo', eq.tipoEquipo.nombre],
    ['Marca', eq.template?.marca],
    ['Modelo', eq.modelo ?? eq.template?.nombre],
    ['N° de serie', eq.serie],
    ['Matrícula', eq.matricula],
    ['N° de inventario', eq.nroInventario],
    ['MAC', eq.mac],
    ['IP', eq.ip],
    ['Condición', eq.condicion ? CONDICION_LABEL[eq.condicion] : null],
  ];

  return (
    <div className={styles.page}>
      <div className={styles.toolbar}>
        <Link to={`/equipos/${eq.id}`} className={styles.back}><ArrowLeft size={15} /> Volver a la ficha</Link>
        <span className={styles.hint}>Completá los datos de destino; no se guardan, salen sólo en la hoja impresa.</span>
        <button className={styles.printBtn} onClick={() => window.print()}><Printer size={15} /> Imprimir</button>
      </div>

      <article className={styles.sheet}>
        <header className={styles.head}>
          <div>
            <div className={styles.brand}>PROSEGUIT · Soporte IT</div>
            <h1 className={styles.title}>Hoja de entrega de equipo</h1>
          </div>
          <div className={styles.headMeta}>
            <div>Fecha: <strong>{hoy()}</strong></div>
            <div>Serie: <strong>{eq.serie}</strong></div>
            {ticket && <div>Ticket: <strong>{ticket}</strong></div>}
          </div>
        </header>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Equipo</h2>
          <dl className={styles.datos}>
            {datos.filter(([, v]) => v !== null && v !== undefined && v !== '').map(([k, v]) => (
              <div key={k} className={styles.dato}><dt>{k}</dt><dd>{v}</dd></div>
            ))}
          </dl>
          {especificaciones.length > 0 && (
            <dl className={styles.specs}>
              {especificaciones.map(([k, v]) => (
                <div key={k} className={styles.dato}><dt>{k}</dt><dd>{String(v)}</dd></div>
              ))}
            </dl>
          )}
          {eq.observacion && <p className={styles.obs}><strong>Observación:</strong> {eq.observacion}</p>}
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Entrega</h2>
          <div className={styles.campos}>
            <Campo label="Destino" wide value={destino ?? destinoInicial} onChange={setDestino} placeholder="Ciudad · Sección · Oficina" />
            <Campo label="Recibe (nombre)" value={recibe} onChange={setRecibe} />
            <Campo label="Ficha" value={fichaRecibe} onChange={setFichaRecibe} />
            <Campo label="Ticket" value={ticket} onChange={setTicket} />
            <Campo label="Accesorios entregados" wide value={accesorios} onChange={setAccesorios} placeholder="Cargador, mouse, teclado, cable de red..." />
          </div>
          <label className={styles.campo} data-wide>
            <span className={styles.campoLabel}>Observaciones</span>
            <textarea className={styles.campoArea} rows={2} value={notas} onChange={(e) => setNotas(e.target.value)} />
          </label>
        </section>

        <section className={styles.firmas}>
          <div className={styles.firma}>
            <div className={styles.linea} />
            <div>Entrega: <strong>{user?.nombre}</strong></div>
            <div className={styles.firmaSub}>Ficha {user?.ficha} · Soporte IT</div>
          </div>
          <div className={styles.firma}>
            <div className={styles.linea} />
            <div>Recibe: <strong>{recibe || '______________________'}</strong></div>
            <div className={styles.firmaSub}>Ficha {fichaRecibe || '________'}</div>
          </div>
        </section>

        <footer className={styles.foot}>
          El funcionario que recibe declara recibir el equipo en las condiciones descritas y se compromete a su buen uso.
        </footer>
      </article>
    </div>
  );
}
