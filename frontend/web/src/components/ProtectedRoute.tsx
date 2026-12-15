import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../shared/context/AuthContext';
import { DashboardLayout } from './DashboardLayout';

export function ProtectedRoute() {
  const { isAuthenticated, isBootstrapping } = useAuth();
  const location = useLocation();

  if (isBootstrapping) {
    return (
      <div className="min-h-screen bg-surface text-on-surface flex flex-col items-center justify-center gap-gutter-md">
        <span className="font-headline text-headline-lg tracking-tight uppercase">
          REQNO<span className="text-crimson-scarlet">X</span>
        </span>
        <div className="w-40 h-1 rounded-full bg-outline overflow-hidden">
          <div className="w-1/2 h-full bg-apricot-conduit animate-pulse" />
        </div>
        <span className="font-mono text-mono-sm text-muted-taupe">RESTORING SESSION TELEMETRY...</span>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }

  return (
    <DashboardLayout>
      <Outlet />
    </DashboardLayout>
  );
}
