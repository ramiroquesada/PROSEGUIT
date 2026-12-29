import { NavLink, useNavigate } from 'react-router';
import {
  LayoutDashboard,
  Monitor,
  Boxes,
  Archive,
  Cable,
  MapPin,
  ArrowLeftRight,
  ScrollText,
  Tag,
  KeyRound,
  LayoutTemplate,
  Shapes,
  Users,
  ShieldCheck,
  LogOut,
  Moon,
  Sun,
} from 'lucide-react';
import { useAuth } from '../../lib/auth-context';
import { useTheme } from '../../lib/theme-context';
import { useDashboardAlerts } from '../../hooks/useDashboard';
import styles from './Sidebar.module.css';

const navItems = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/equipos', label: 'Equipos', icon: Monitor },
  { to: '/stock', label: 'Stock', icon: Boxes },
  { to: '/deposito', label: 'Depósito', icon: Archive },
  { to: '/insumos', label: 'Insumos', icon: Cable },
  { to: '/ubicaciones', label: 'Ubicaciones', icon: MapPin },
  { to: '/prestamos', label: 'Préstamos', icon: ArrowLeftRight },
  { to: '/licencias', label: 'Licencias', icon: KeyRound },
  { to: '/historial', label: 'Historial', icon: ScrollText },
  { to: '/etiquetas', label: 'Etiquetas', icon: Tag },
  { to: '/plantillas', label: 'Plantillas', icon: LayoutTemplate, adminOnly: true },
  { to: '/tipos-equipo', label: 'Tipos de equipo', icon: Shapes, adminOnly: true },
  // Para un técnico es "Mi usuario": desde ahí cambia su contraseña.
  { to: '/usuarios', label: 'Usuarios', techLabel: 'Mi usuario', icon: Users },
  { to: '/accesos', label: 'Accesos', icon: ShieldCheck, adminOnly: true },
];

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function Sidebar({ isOpen, onClose }: SidebarProps) {
  const { user, logout } = useAuth();
  const { data: alertas } = useDashboardAlerts();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate('/login');
  }

  const initials = user?.nombre
    ? user.nombre.split(' ').map((n) => n[0]).slice(0, 2).join('').toUpperCase()
    : '?';

  return (
    <>
      {/* Overlay para cerrar en mobile */}
      {isOpen && <div className={styles.overlay} onClick={onClose} />}

      <aside className={`${styles.sidebar} ${isOpen ? styles.open : ''}`}>
        <div className={styles.brand}>
          <div className={styles.logoMark}>🏛</div>
          <div className={styles.logoText}>
            <h1 className={styles.logo}>Inventario IT</h1>
            <span className={styles.logoSubtitle}>PROSEGUIT</span>
          </div>
          <span className={styles.version} title="Versión instalada">
            v{__APP_VERSION__}
          </span>
        </div>

        <nav className={styles.nav}>
          {navItems.filter((item) => !item.adminOnly || user?.rol === 'ADMIN').map((item) => {
            const badge = item.to === '/' && alertas ? alertas.total : 0;
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `${styles.navItem} ${isActive ? styles.active : ''}`
                }
                onClick={onClose}
              >
                <span className={styles.navIcon}>
                  <Icon size={18} strokeWidth={1.75} />
                </span>
                {user?.rol !== 'ADMIN' && 'techLabel' in item && item.techLabel ? item.techLabel : item.label}
                {badge > 0 && (
                  <span className={styles.navBadge} title={`${badge} alerta${badge === 1 ? '' : 's'}`}>
                    {badge > 99 ? '99+' : badge}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className={styles.userSection}>
          <div className={styles.userCard}>
            <div className={styles.userAvatar}>{initials}</div>
            <div className={styles.userInfo}>
              <span className={styles.userName}>{user?.nombre}</span>
              <span className={styles.userRole}>{user?.rol}</span>
            </div>
            <button
              className={styles.themeBtn}
              onClick={toggleTheme}
              title={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
            >
              {theme === 'dark' ? <Sun size={15} strokeWidth={2} /> : <Moon size={15} strokeWidth={2} />}
            </button>
            <button
              className={styles.logoutBtn}
              onClick={handleLogout}
              title="Cerrar sesión"
            >
              <LogOut size={15} strokeWidth={2} />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
