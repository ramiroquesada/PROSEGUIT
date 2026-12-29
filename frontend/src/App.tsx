import { Routes, Route, Navigate, useLocation } from 'react-router';
import { use, lazy, Suspense } from 'react';
import { AuthContext } from './lib/auth-context';
import MainLayout from './components/layout/MainLayout';

const LoginPage = lazy(() => import('./pages/LoginPage'));
const ChangePasswordPage = lazy(() => import('./pages/ChangePasswordPage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const EquipmentListPage = lazy(() => import('./pages/EquipmentListPage'));
const EquipmentDetailPage = lazy(() => import('./pages/EquipmentDetailPage'));
const EquipmentFormPage = lazy(() => import('./pages/EquipmentFormPage'));
const LoansPage = lazy(() => import('./pages/LoansPage'));
const LicensesPage = lazy(() => import('./pages/LicensesPage'));
const UsersPage = lazy(() => import('./pages/UsersPage'));
const LocationsPage = lazy(() => import('./pages/LocationsPage'));
const TemplatesPage = lazy(() => import('./pages/TemplatesPage'));
const EquipmentTypesPage = lazy(() => import('./pages/EquipmentTypesPage'));
const HistoryPage = lazy(() => import('./pages/HistoryPage'));
const BulkEquipmentPage = lazy(() => import('./pages/BulkEquipmentPage'));
const LabelsPage = lazy(() => import('./pages/LabelsPage'));
const AccessLogPage = lazy(() => import('./pages/AccessLogPage'));
const DepositPage = lazy(() => import('./pages/DepositPage'));
const StockPage = lazy(() => import('./pages/StockPage'));
const SuppliesPage = lazy(() => import('./pages/SuppliesPage'));
const SupplyDetailPage = lazy(() => import('./pages/SupplyDetailPage'));
const EquipmentSheetPage = lazy(() => import('./pages/EquipmentSheetPage'));

const PageLoader = () => (
  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', minHeight: '200px', color: 'var(--color-text-secondary)' }}>
    Cargando...
  </div>
);

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, user } = use(AuthContext)!;
  const { pathname } = useLocation();
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (user?.forcePasswordChange && pathname !== '/cambiar-password') {
    return <Navigate to="/cambiar-password" replace />;
  }
  return <>{children}</>;
}

/** Rutas de administración: un técnico que entra por URL vuelve al inicio. */
function AdminRoute({ children }: { children: React.ReactNode }) {
  const { user } = use(AuthContext)!;
  if (user?.rol !== 'ADMIN') return <Navigate to="/" replace />;
  return <>{children}</>;
}

function GuestRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = use(AuthContext)!;
  if (isAuthenticated) return <Navigate to="/" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route
          path="/login"
          element={<GuestRoute><LoginPage /></GuestRoute>}
        />
        <Route
          path="/cambiar-password"
          element={<ProtectedRoute><ChangePasswordPage /></ProtectedRoute>}
        />
        <Route
          path="/*"
          element={<ProtectedRoute><MainLayout /></ProtectedRoute>}
        >
          <Route index element={<DashboardPage />} />
          <Route path="equipos" element={<EquipmentListPage />} />
          <Route path="equipos/nuevo" element={<EquipmentFormPage />} />
          <Route path="equipos/lote" element={<BulkEquipmentPage />} />
          <Route path="equipos/:id" element={<EquipmentDetailPage />} />
          <Route path="equipos/:id/editar" element={<EquipmentFormPage />} />
          <Route path="equipos/:id/hoja" element={<EquipmentSheetPage />} />
          <Route path="stock" element={<StockPage />} />
          <Route path="deposito" element={<DepositPage />} />
          <Route path="insumos" element={<SuppliesPage />} />
          <Route path="insumos/:id" element={<SupplyDetailPage />} />
          <Route path="prestamos" element={<LoansPage />} />
          <Route path="licencias" element={<LicensesPage />} />
          <Route path="ubicaciones" element={<LocationsPage />} />
          <Route path="historial" element={<HistoryPage />} />
          <Route path="etiquetas" element={<LabelsPage />} />
          <Route path="plantillas" element={<AdminRoute><TemplatesPage /></AdminRoute>} />
          <Route path="tipos-equipo" element={<AdminRoute><EquipmentTypesPage /></AdminRoute>} />
          <Route path="usuarios" element={<UsersPage />} />
          <Route path="accesos" element={<AdminRoute><AccessLogPage /></AdminRoute>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
