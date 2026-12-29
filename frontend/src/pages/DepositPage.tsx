import { useState } from 'react';
import { Link } from 'react-router';
import { Archive, Truck } from 'lucide-react';
import { useDepositQueue, useSendMarkedToDeposit } from '../hooks/useEquipment';
import { useDashboardStats } from '../hooks/useDashboard';
import { useRowLink } from '../hooks/useRowLink';
import { usePageTitle } from '../hooks/usePageTitle';
import { CONDICION_LABEL, daysSince } from '../lib/equipment-status';
import { errorMessage, useConfirm, useToast } from '../lib/feedback';
import TypeBadge from '../components/ui/TypeBadge';
import styles from './DepositPage.module.css';

const plural = (n: number) => `${n} equipo${n === 1 ? '' : 's'}`;

/** Equipos marcados para depósito: esperan acá hasta el día que se llevan todos juntos. */
export default function DepositPage() {
  usePageTitle('Depósito');
  const rowLink = useRowLink();
  const confirm = useConfirm();
  const toast = useToast();
  const { data, isLoading, isError } = useDepositQueue();
  const { data: stats } = useDashboardStats();
  const sendMutation = useSendMarkedToDeposit();
  // Se llevan todos salvo los que se destilden: lo marcado después también entra
  const [excluidos, setExcluidos] = useState<Set<number>>(new Set());

  const items = data ?? [];
  const elegidos = items.filter((i) => !excluidos.has(i.id));

  function alternar(id: number) {
    setExcluidos((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  async function llevar() {
    const quedan = items.length - elegidos.length;
    if (!(await confirm({
      title: `¿Llevar ${plural(elegidos.length)} a Depósito?`,
      message: `Hacelo cuando ya los estén llevando: pasan a figurar en Depósito y dejan de pertenecer a su oficina.${quedan ? ` ${quedan === 1 ? 'Queda 1 marcado' : `Quedan ${quedan} marcados`} para otro viaje.` : ''}`,
      confirmLabel: 'Llevar a depósito',
    }))) return;
    try {
      const { enviados, omitidos } = await sendMutation.mutateAsync({ ids: elegidos.map((i) => i.id) });
      if (enviados.length) toast.success(`${plural(enviados.length)} en Depósito`);
      for (const o of omitidos) {
        toast.error(`Serie ${items.find((i) => i.id === o.id)?.serie ?? o.id}: ${o.error}`);
      }
    } catch (err) {
      toast.error(errorMessage(err, 'No se pudieron llevar los equipos'));
    }
  }

  return (
    <div className={styles.page}>
      <div className={styles.toolbar}>
        <div className={styles.counts}>
          <span><strong>{items.length}</strong> marcado{items.length === 1 ? '' : 's'} para llevar</span>
          {stats && (
            <Link to="/equipos?estado=EN_DEPOSITO" className={styles.link}>
              <strong>{stats.enDeposito}</strong> ya en Depósito
            </Link>
          )}
        </div>
        <button type="button" className={styles.sendBtn} onClick={llevar} disabled={elegidos.length === 0 || sendMutation.isPending}>
          <Truck size={16} />
          {sendMutation.isPending ? 'Llevando…' : `Llevar ${plural(elegidos.length)} a depósito`}
        </button>
      </div>

      {isLoading ? (
        <div className={styles.empty}>Cargando…</div>
      ) : isError ? (
        <div className={styles.empty}>No se pudo cargar la lista.</div>
      ) : items.length === 0 ? (
        <div className={styles.empty}>
          <Archive size={22} />
          No hay equipos marcados. En la ficha de un equipo, usá <strong>Marcar para depósito</strong>.
        </div>
      ) : (
        <div className={styles.tableWrapper}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>
                  <input
                    type="checkbox"
                    aria-label="Elegir todos"
                    checked={elegidos.length === items.length}
                    onChange={() => setExcluidos(elegidos.length === items.length ? new Set(items.map((i) => i.id)) : new Set())}
                  />
                </th>
                <th>Serie</th>
                <th>Tipo</th>
                <th>Modelo</th>
                <th>Está en</th>
                <th>Oficina</th>
                <th>Condición</th>
                <th>Motivo</th>
                <th>Marcado</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => {
                const dias = daysSince(item.paraDepositoDesde) ?? 0;
                return (
                  <tr key={item.id} {...rowLink(`/equipos/${item.id}`)}>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={`Llevar serie ${item.serie}`}
                        checked={!excluidos.has(item.id)}
                        onChange={() => alternar(item.id)}
                      />
                    </td>
                    <td className={styles.serie}>{item.serie}</td>
                    <td><TypeBadge label={item.tipoEquipo.nombre} /></td>
                    <td>{item.modelo || item.template?.nombre || '—'}</td>
                    <td>{item.oficina.nombre}</td>
                    <td>{item.oficinaAsignada.id === item.oficina.id ? '—' : item.oficinaAsignada.nombre}</td>
                    <td>{item.condicion ? CONDICION_LABEL[item.condicion] : '—'}</td>
                    <td className={styles.motivo}>{item.paraDepositoMotivo}</td>
                    <td>{dias === 0 ? 'Hoy' : `Hace ${dias} día${dias === 1 ? '' : 's'}`}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
