import { useNavigate } from 'react-router';
import {
  CheckCircle2, Wrench, Package, Boxes,
  ArrowLeftRight, Truck,
} from 'lucide-react';
import type { DashboardStats } from '../../../hooks/useDashboard';
import styles from './StatsRow.module.css';

interface StatsRowProps {
  stats: DashboardStats | undefined;
  loading: boolean;
}

export default function StatsRow({ stats, loading }: StatsRowProps) {
  const navigate = useNavigate();

  return (
    <div className={styles.statsGrid}>
      <StatCard
        label="Equipos Activos"
        value={stats?.activos}
        loading={loading}
        color="success"
        icon={<CheckCircle2 size={20} strokeWidth={1.75} />}
        onClick={() => navigate('/equipos?estado=ACTIVO')}
      />
      <StatCard
        label="En Mantenimiento"
        value={stats?.enReparacion}
        loading={loading}
        color="warning"
        icon={<Wrench size={20} strokeWidth={1.75} />}
        onClick={() => navigate('/equipos?estado=EN_REPARACION')}
      />
      <StatCard
        label="En Depósito"
        value={stats?.enDeposito}
        loading={loading}
        color="neutral"
        icon={<Package size={20} strokeWidth={1.75} />}
        onClick={() => navigate('/equipos?estado=EN_DEPOSITO')}
      />
      <StatCard
        label="En Stock"
        value={stats?.enStock}
        hint={stats?.stockARevisar ? `${stats.stockARevisar} a revisar` : undefined}
        loading={loading}
        color="indigo"
        icon={<Boxes size={20} strokeWidth={1.75} />}
        onClick={() => navigate('/stock')}
      />
      <StatCard
        label="Préstamos Activos"
        value={stats?.prestamosActivos}
        loading={loading}
        color="info"
        icon={<ArrowLeftRight size={20} strokeWidth={1.75} />}
        onClick={() => navigate('/prestamos')}
      />
      <StatCard
        label="Servicio externo"
        value={stats?.enServicioExterno}
        loading={loading}
        color="purple"
        icon={<Truck size={20} strokeWidth={1.75} />}
        onClick={() => navigate('/equipos?estado=EN_SERVICIO_EXTERNO')}
      />
    </div>
  );
}

function StatCard({ label, value, hint, loading, color, icon, onClick }: {
  label: string;
  value: number | undefined;
  hint?: string;
  loading: boolean;
  color: string;
  icon: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <div className={styles.statCard} data-color={color} onClick={onClick} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(); } }}>
      <div className={styles.statHeader}>
        <div className={styles.statIcon}>{icon}</div>
        <span className={styles.statArrow}>→</span>
      </div>
      <div className={styles.statBody}>
        <span className={styles.statValue}>{loading ? '—' : (value ?? 0)}</span>
        <span className={styles.statLabel}>{label}</span>
        {hint && <span className={styles.statHint}>{hint}</span>}
      </div>
    </div>
  );
}
