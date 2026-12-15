import { useEffect, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { incidentApi } from '../shared/api/api';
import { useAuth } from '../shared/context/AuthContext';
import { EditorialMenuOverlay } from './EditorialMenuOverlay';
import { LeftRail } from './LeftRail';
import { SpotlightModal } from './SpotlightModal';
import { TopHeader } from './TopHeader';

export function DashboardLayout({ children }: { children: ReactNode }) {
  const { activeWorkspaceId } = useAuth();
  const { pathname } = useLocation();
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [spotlightOpen, setSpotlightOpen] = useState(false);
  const [openIncidentCount, setOpenIncidentCount] = useState(0);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSpotlightOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    incidentApi
      .list({ workspaceId: activeWorkspaceId, status: 'OPEN', page: 0, size: 1 })
      .then((res) => setOpenIncidentCount(res.totalElements))
      .catch(() => null);
  }, [activeWorkspaceId, pathname]);

  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface">
      <TopHeader
        onOpenMenu={() => setMenuOpen(true)}
        onOpenSpotlight={() => setSpotlightOpen(true)}
      />

      <div className="flex-1 flex min-w-0">
        <LeftRail
          collapsed={railCollapsed}
          onToggleCollapse={() => setRailCollapsed((c) => !c)}
          openIncidentCount={openIncidentCount}
        />

        <main className="flex-1 min-w-0 p-gutter-md lg:p-page-margin">{children}</main>
      </div>

      <EditorialMenuOverlay open={menuOpen} onClose={() => setMenuOpen(false)} activePath={pathname} />
      <SpotlightModal open={spotlightOpen} onClose={() => setSpotlightOpen(false)} />
    </div>
  );
}
