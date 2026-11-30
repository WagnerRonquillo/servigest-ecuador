import { BrowserRouter, Navigate, Route, Routes, NavLink } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import NotificacionesBell from './components/NotificacionesBell';
import LoginPage from './pages/LoginPage';
import SolicitudesPage from './pages/SolicitudesPage';
import NuevaSolicitudPage from './pages/NuevaSolicitudPage';
import DashboardPage from './pages/DashboardPage';
import './index.css';

const ROLES_CREAR_SOLICITUD = ['cliente', 'coordinador', 'administrador'];

function AppLayout({ children }) {
  const { usuario, logout } = useAuth();
  const puedeCrear = usuario && ROLES_CREAR_SOLICITUD.includes(usuario.rol);

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-left">
          <div className="brand">ServiGest Ecuador</div>
          <nav className="nav-links" aria-label="Navegación principal">
            <NavLink
              to="/solicitudes"
              className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
            >
              Solicitudes
            </NavLink>
            {puedeCrear && (
              <NavLink
                to="/solicitudes/nueva"
                className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
              >
                Nueva Solicitud
              </NavLink>
            )}
            <NavLink
              to="/dashboard"
              className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
            >
              Dashboard
            </NavLink>
          </nav>
        </div>

        <div className="topbar-right">
          <NotificacionesBell />
          <span className="user-pill">
            {usuario?.nombre_completo} · <strong>{usuario?.rol}</strong>
          </span>
          <button type="button" className="btn-secondary btn-logout" onClick={logout}>
            Salir
          </button>
        </div>
      </header>
      <main className="main-content">{children}</main>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/solicitudes"
            element={
              <ProtectedRoute>
                <AppLayout>
                  <SolicitudesPage />
                </AppLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/solicitudes/nueva"
            element={
              <ProtectedRoute allowedRoles={ROLES_CREAR_SOLICITUD}>
                <AppLayout>
                  <NuevaSolicitudPage />
                </AppLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <AppLayout>
                  <DashboardPage />
                </AppLayout>
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/solicitudes" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}