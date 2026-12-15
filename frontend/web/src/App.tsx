import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AlertsSettingsPage } from './pages/AlertsSettingsPage';
import { AuthPage } from './pages/AuthPage';
import { EnvironmentsPage } from './pages/EnvironmentsPage';
import { ExecutionsPage } from './pages/ExecutionsPage';
import { IncidentsPage } from './pages/IncidentsPage';
import { MonitorsPage } from './pages/MonitorsPage';
import { OverviewPage } from './pages/OverviewPage';
import { StudioCollectionsPage } from './pages/StudioCollectionsPage';
import { AuthProvider } from './shared/context/AuthContext';

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<AuthPage />} />
          <Route path="/register" element={<AuthPage />} />
          <Route path="/forgot-password" element={<AuthPage />} />
          <Route path="/reset-password" element={<AuthPage />} />

          <Route element={<ProtectedRoute />}>
            <Route path="/" element={<OverviewPage />} />
            <Route path="/studio" element={<StudioCollectionsPage />} />
            <Route path="/collections" element={<StudioCollectionsPage collectionsFocus />} />
            <Route path="/environments" element={<EnvironmentsPage />} />
            <Route path="/monitors" element={<MonitorsPage />} />
            <Route path="/incidents" element={<IncidentsPage />} />
            <Route path="/executions" element={<ExecutionsPage />} />
            <Route path="/alerts" element={<AlertsSettingsPage />} />
            <Route path="/settings" element={<AlertsSettingsPage />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
