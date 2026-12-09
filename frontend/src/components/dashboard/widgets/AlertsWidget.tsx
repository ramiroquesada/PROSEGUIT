import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Boxes, CalendarClock, KeyRound, ShieldCheck, Hourglass } from 'lucide-react';
import { useDashboardAlerts } from '../../../hooks/useDashboard';
import widgetStyles from './Widget.module.css';
import styles from './AlertsWidget.module.css';

/** "vence en N días" / "venció hace N días", con color según urgencia. */
function Plazo({ dias }: { dias: number }) {
  const nivel = dias < 0 ? 'alto' : dias <= 7 ? 'medio' : undefined;
  const texto = dias < 0 ? `venció hace ${-dias}d` : dias === 0 ? 'vence hoy' : `en ${dias}d`;
  return <span className={styles.when} data-nivel={nivel}>{texto}</span>;
}

function Grupo({ icon, titulo, total, verMas, children }: {
  icon: ReactNode; titulo: string; total: number; verMas?: string; children: ReactNode;
}) {
  if (total === 0) return null;
  return (
    <div className={styles.group}>
      <div className={styles.groupTitle}>
        {icon} {titulo} <span className={styles.count}>{total}</span>
      </div>
      {children}
      {verMas && <Link to={verMas} className={styles.more}>Ver todos →</Link>}
    </div>
  );
}

export default function AlertsWidget() {
  const { data, isLoading, isError } = useDashboardAlerts();

  return (
    <div className={widgetStyles.widget}>
      <div className={widgetStyles.widgetHeader}>
        <h3 className={widgetStyles.widgetTitle}>Alertas{data && data.total > 0 ? ` (${data.total})` : ''}</h3>
      </div>
      <div className={widgetStyles.widgetBody}>
        {isLoading ? (
          <p className={widgetStyles.loadingText}>Cargando...</p>
        ) : isError || !data ? (
          <p className={widgetStyles.emptyText}>No se pudieron cargar las alertas</p>
        ) : data.total === 0 ? (
          <p className={widgetStyles.emptyText}>Todo en orden: nada vence en los próximos {data.diasAviso} días</p>
        ) : (
          <>
            <Grupo icon={<CalendarClock size={13} />} titulo="Préstamos vencidos" total={data.prestamosVencidos.total} verMas="/prestamos?estado=vencidos">
              {data.prestamosVencidos.items.map((p) => (
                <Link key={p.id} to={`/equipos/${p.equipoId}`} className={styles.item}>
                  <span className={styles.label}>Serie {p.serie}{p.funcionario ? ` — ${p.funcionario}` : ''}</span>
                  <span className={styles.when} data-nivel="alto">hace {p.diasVencido}d</span>
                </Link>
              ))}
            </Grupo>

            <Grupo icon={<Boxes size={13} />} titulo="Insumos en el mínimo" total={data.insumosBajoMinimo.total} verMas="/insumos">
              {data.insumosBajoMinimo.items.map((i) => (
                <Link key={i.id} to={`/insumos/${i.id}`} className={styles.item}>
                  <span className={styles.label}>{i.nombre}</span>
                  <span className={styles.when} data-nivel={i.stock === 0 ? 'alto' : 'medio'}>
                    {i.stock} / mín. {i.stockMinimo}
                  </span>
                </Link>
              ))}
            </Grupo>

            <Grupo icon={<KeyRound size={13} />} titulo="Licencias" total={data.licencias.total} verMas="/licencias">
              {data.licencias.items.map((l) => (
                <Link key={l.id} to={l.equipoId ? `/equipos/${l.equipoId}` : '/licencias'} className={styles.item}>
                  <span className={styles.label}>{l.software}{l.serie ? ` — serie ${l.serie}` : ''}</span>
                  <Plazo dias={l.dias} />
                </Link>
              ))}
            </Grupo>

            <Grupo icon={<ShieldCheck size={13} />} titulo="Garantías por vencer" total={data.garantias.total}>
              {data.garantias.items.map((g) => (
                <Link key={g.id} to={`/equipos/${g.id}`} className={styles.item}>
                  <span className={styles.label}>Serie {g.serie} — {g.modelo ?? g.tipo}</span>
                  <Plazo dias={g.dias} />
                </Link>
              ))}
            </Grupo>

            <Grupo icon={<Hourglass size={13} />} titulo="Fin de vida útil" total={data.finVida.total}>
              {data.finVida.items.map((f) => (
                <Link key={f.id} to={`/equipos/${f.id}`} className={styles.item}>
                  <span className={styles.label}>Serie {f.serie} — {f.modelo ?? f.tipo}</span>
                  <Plazo dias={f.dias} />
                </Link>
              ))}
            </Grupo>
          </>
        )}
      </div>
    </div>
  );
}


