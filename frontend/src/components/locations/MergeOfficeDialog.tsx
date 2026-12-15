import { useEffect, useState } from 'react';
import { Merge, X } from 'lucide-react';
import { useMergeOffice, useOfficeMergePreview } from '../../hooks/useLocations';
import type { LocationTree, OfficeMergePreview } from '../../hooks/useLocations';
import { errorMessage } from '../../lib/feedback';
// Usa los mismos estilos que el diálogo "Mover oficina"
import styles from '../../pages/LocationsPage.module.css';

const TIPOS_UNIFICABLES = ['OFICINA', 'SOPORTE'];

export interface MergeResultPath {
  ciudadId: number;
  edificioId: number;
  seccionId: number;
  oficinaId: number;
  nombre: string;
}

interface Props {
  oficina: { id: number; nombre: string };
  tree: LocationTree[];
  onClose: () => void;
  onMerged: (destino: MergeResultPath) => void;
}

function plural(n: number, uno: string, varios: string) {
  return `${n} ${n === 1 ? uno : varios}`;
}

/** Lista legible de lo que se pasa a la otra oficina (sólo lo que no es cero). */
function detalle(c: OfficeMergePreview['cantidades']) {
  const items = [
    c.equipos && plural(c.equipos, 'equipo asignado', 'equipos asignados'),
    c.equiposUbicados !== c.equipos && c.equiposUbicados && plural(c.equiposUbicados, 'equipo ubicado ahí', 'equipos ubicados ahí'),
    c.reservas && plural(c.reservas, 'reserva de stock', 'reservas de stock'),
    c.historial && plural(c.historial, 'registro de historial', 'registros de historial'),
    c.prestamos && plural(c.prestamos, 'préstamo', 'préstamos'),
    c.funcionarios && plural(c.funcionarios, 'funcionario', 'funcionarios'),
    c.usuarios && plural(c.usuarios, 'usuario', 'usuarios'),
    c.movimientosInsumo && plural(c.movimientosInsumo, 'entrega de insumos', 'entregas de insumos'),
  ];
  return items.filter((x): x is string => typeof x === 'string');
}

export default function MergeOfficeDialog({ oficina, tree, onClose, onMerged }: Props) {
  const { data: preview, isLoading } = useOfficeMergePreview(oficina.id);
  const merge = useMergeOffice();

  // Arranca en la misma sección de la oficina: el caso típico es un duplicado al lado
  const origen = tree
    .flatMap((c) => c.edificios.flatMap((e) => e.secciones.map((s) => ({ c, e, s }))))
    .find(({ s }) => s.oficinas.some((o) => o.id === oficina.id));

  const [ciudadId, setCiudadId] = useState<number | null>(origen?.c.id ?? null);
  const [edificioId, setEdificioId] = useState<number | null>(origen?.e.id ?? null);
  const [seccionId, setSeccionId] = useState<number | null>(origen?.s.id ?? null);
  const [destinoId, setDestinoId] = useState<number | null>(null);
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState('');

  const ciudad = tree.find((c) => c.id === ciudadId) ?? null;
  const edificio = ciudad?.edificios.find((e) => e.id === edificioId) ?? null;
  const seccion = edificio?.secciones.find((s) => s.id === seccionId) ?? null;
  const candidatas = (seccion?.oficinas ?? [])
    .filter((o) => o.id !== oficina.id && TIPOS_UNIFICABLES.includes(o.tipo));
  const destino = candidatas.find((o) => o.id === destinoId) ?? null;

  useEffect(() => {
    const previo = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape' && !merge.isPending) onClose();
    }
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previo;
    };
  }, [merge.isPending, onClose]);

  function close() {
    if (!merge.isPending) onClose();
  }

  async function handleMerge() {
    if (!destino) {
      setError('Elegí la oficina con la que se unifica');
      return;
    }
    try {
      const res = await merge.mutateAsync({ id: oficina.id, destinoId: destino.id, motivo: motivo.trim() || undefined });
      onMerged({
        ciudadId: res.destino.ciudadId,
        edificioId: res.destino.edificioId,
        seccionId: res.destino.seccionId,
        oficinaId: res.destino.id,
        nombre: res.destino.nombre,
      });
    } catch (err) {
      setError(errorMessage(err, 'No se pudo unificar la oficina'));
    }
  }

  const items = preview ? detalle(preview.cantidades) : [];

  return (
    <div
      className={styles.modalBackdrop}
      onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}
    >
      <section className={styles.moveDialog} role="dialog" aria-modal="true" aria-labelledby="merge-office-title">
        <header className={styles.moveHeader}>
          <div>
            <h3 id="merge-office-title">Unificar oficina</h3>
            <p>Pasa todo lo de <strong>{oficina.nombre}</strong> a otra oficina y la borra.</p>
          </div>
          <button className={styles.panelClose} onClick={close} aria-label="Cerrar" disabled={merge.isPending}>
            <X size={18} />
          </button>
        </header>

        {isLoading ? (
          <p className={styles.moveLoading}>Calculando el impacto...</p>
        ) : !preview ? (
          <p className={styles.moveError} role="alert">No se pudo calcular el impacto.</p>
        ) : !preview.unificable ? (
          <div className={styles.moveBody}>
            <p className={styles.moveError} role="alert">
              {oficina.nombre} es una oficina del sistema (Mantenimiento, Stock o Depósito): no se puede unificar.
            </p>
          </div>
        ) : (
          <div className={styles.moveBody}>
            <div className={styles.routeComparison}>
              <div className={styles.routeBlock}>
                <span>Se borra</span>
                <strong>{oficina.nombre}</strong>
                <p>{origen ? `${origen.c.nombre} › ${origen.e.nombre} › ${origen.s.nombre}` : ''}</p>
              </div>
              <Merge className={styles.routeArrow} size={20} aria-hidden="true" />
              <div className={styles.routeBlock} data-destination="true">
                <span>Queda</span>
                <strong>{destino ? destino.nombre : 'Sin elegir'}</strong>
                <p>{destino && ciudad && edificio && seccion
                  ? `${ciudad.nombre} › ${edificio.nombre} › ${seccion.nombre}`
                  : 'Elegí la oficina que queda'}</p>
              </div>
            </div>

            <div className={`${styles.moveFields} ${styles.mergeFields}`}>
              <label>
                <span>Ciudad</span>
                <select
                  value={ciudadId ?? ''}
                  onChange={(e) => {
                    setCiudadId(e.target.value ? Number(e.target.value) : null);
                    setEdificioId(null); setSeccionId(null); setDestinoId(null); setError('');
                  }}
                >
                  <option value="">Seleccionar ciudad</option>
                  {tree.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                </select>
              </label>
              <label>
                <span>Edificio</span>
                <select
                  value={edificioId ?? ''}
                  disabled={!ciudad}
                  onChange={(e) => {
                    setEdificioId(e.target.value ? Number(e.target.value) : null);
                    setSeccionId(null); setDestinoId(null); setError('');
                  }}
                >
                  <option value="">Seleccionar edificio</option>
                  {ciudad?.edificios.map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}
                </select>
              </label>
              <label>
                <span>Sección</span>
                <select
                  value={seccionId ?? ''}
                  disabled={!edificio}
                  onChange={(e) => {
                    setSeccionId(e.target.value ? Number(e.target.value) : null);
                    setDestinoId(null); setError('');
                  }}
                >
                  <option value="">Seleccionar sección</option>
                  {edificio?.secciones.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
                </select>
              </label>
              <label>
                <span>Oficina que queda</span>
                <select
                  autoFocus
                  value={destinoId ?? ''}
                  disabled={!seccion}
                  onChange={(e) => { setDestinoId(e.target.value ? Number(e.target.value) : null); setError(''); }}
                >
                  <option value="">{seccion && candidatas.length === 0 ? 'No hay otras oficinas' : 'Seleccionar oficina'}</option>
                  {candidatas.map((o) => <option key={o.id} value={o.id}>{o.nombre}</option>)}
                </select>
              </label>
            </div>

            <label className={styles.reasonField}>
              <span>Motivo o referencia <small>(opcional)</small></span>
              <textarea
                value={motivo}
                maxLength={500}
                onChange={(e) => setMotivo(e.target.value)}
                placeholder="Ej.: oficina duplicada de seguit v1"
              />
            </label>

            <div className={styles.impactNotice}>
              <strong>Pasa a {destino ? destino.nombre : 'la oficina que queda'}</strong>
              {items.length > 0 ? (
                <ul className={styles.mergeCounts}>
                  {items.map((t) => <li key={t}>{t}</li>)}
                </ul>
              ) : (
                <p>La oficina no tiene nada asociado: sólo se borra.</p>
              )}
            </div>

            <p className={styles.mergeWarning}>
              No se puede deshacer. En el historial, los movimientos que decían «{oficina.nombre}» van a
              mostrar la oficina que queda; la unificación queda registrada con el nombre viejo.
            </p>

            {error && <p className={styles.moveError} role="alert">{error}</p>}

            <footer className={styles.moveFooter}>
              <button className={styles.secondaryButton} onClick={close} disabled={merge.isPending}>
                Cancelar
              </button>
              <button
                className={`${styles.primaryButton} ${styles.dangerButton}`}
                onClick={handleMerge}
                disabled={merge.isPending || !destino}
              >
                {merge.isPending ? 'Unificando...' : 'Unificar y borrar'}
              </button>
            </footer>
          </div>
        )}
      </section>
    </div>
  );
}
