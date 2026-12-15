import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { collectionApi, incidentApi, monitorApi } from '../shared/api/api';
import { useAuth } from '../shared/context/AuthContext';
import type { CollectionSummary, Incident, Monitor } from '../shared/types/api';
import { EDITORIAL_ROUTES } from './EditorialMenuOverlay';
import { Icon } from './Icon';

interface SpotlightModalProps {
  open: boolean;
  onClose: () => void;
}

export function SpotlightModal({ open, onClose }: SpotlightModalProps) {
  const { activeWorkspaceId } = useAuth();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [collections, setCollections] = useState<CollectionSummary[]>([]);
  const [monitors, setMonitors] = useState<Monitor[]>([]);
  const [incidents, setIncidents] = useState<Incident[]>([]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    Promise.all([
      collectionApi.list({ workspaceId: activeWorkspaceId, page: 0, size: 8 }).catch(() => null),
      monitorApi.list({ workspaceId: activeWorkspaceId, page: 0, size: 8 }).catch(() => null),
      incidentApi.list({ workspaceId: activeWorkspaceId, page: 0, size: 6 }).catch(() => null),
    ]).then(([cols, mons, incs]) => {
      if (cols) setCollections(cols.items);
      if (mons) setMonitors(mons.items);
      if (incs) setIncidents(incs.items);
    });
  }, [open, activeWorkspaceId]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const lower = query.trim().toLowerCase();

  const filteredRoutes = useMemo(
    () =>
      EDITORIAL_ROUTES.filter(
        (r) =>
          !lower || r.label.toLowerCase().includes(lower) || r.subtitle.toLowerCase().includes(lower),
      ),
    [lower],
  );

  const filteredMonitors = useMemo(
    () =>
      monitors.filter(
        (m) => !lower || m.name.toLowerCase().includes(lower) || m.url.toLowerCase().includes(lower),
      ),
    [monitors, lower],
  );

  const filteredCollections = useMemo(
    () => collections.filter((c) => !lower || c.name.toLowerCase().includes(lower)),
    [collections, lower],
  );

  const filteredIncidents = useMemo(
    () =>
      incidents.filter(
        (i) =>
          !lower ||
          i.title.toLowerCase().includes(lower) ||
          i.monitorName.toLowerCase().includes(lower),
      ),
    [incidents, lower],
  );

  if (!open) return null;

  const go = (path: string) => {
    navigate(path);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-on-surface/35 backdrop-blur-xs flex items-start justify-center pt-20 px-gutter-md"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Global quick search"
    >
      <div
        className="w-full max-w-2xl rounded-lg bg-surface-container-lowest border border-outline shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-gutter-sm px-gutter-md py-gutter-md border-b border-outline">
          <Icon name="search" size={18} className="text-muted-taupe" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to pages, collections, monitors, or incidents..."
            className="flex-1 border-none bg-transparent text-body-md text-on-surface placeholder:text-muted-taupe focus:ring-0 p-0"
          />
          <kbd className="rounded bg-surface-container-low border border-outline px-gutter-sm py-gutter-xs font-mono text-mono-sm text-muted-taupe">
            ESC
          </kbd>
        </div>

        <div className="max-h-[420px] overflow-y-auto editorial-scrollbar p-gutter-md flex flex-col gap-gutter-md">
          <div>
            <p className="font-label text-label-sm uppercase text-muted-taupe mb-gutter-xs">Views</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-xs">
              {filteredRoutes.map((route) => (
                <button
                  key={route.to}
                  type="button"
                  onClick={() => go(route.to)}
                  className="flex items-center justify-between px-gutter-sm py-gutter-sm rounded-sm hover:bg-surface-container-low text-left transition-colors"
                >
                  <span className="flex items-center gap-gutter-sm">
                    <span className="font-mono text-mono-sm text-crimson-scarlet">{route.index}</span>
                    <span className="font-title text-title-sm text-on-surface">{route.label}</span>
                  </span>
                  <Icon name="chevron_right" size={14} className="text-muted-taupe" />
                </button>
              ))}
            </div>
          </div>

          {filteredMonitors.length > 0 && (
            <div>
              <p className="font-label text-label-sm uppercase text-muted-taupe mb-gutter-xs">Monitors</p>
              <div className="flex flex-col gap-gutter-xs">
                {filteredMonitors.map((mon) => (
                  <button
                    key={mon.id}
                    type="button"
                    onClick={() => go(`/monitors?select=${mon.id}`)}
                    className="flex items-center justify-between px-gutter-sm py-gutter-sm rounded-sm hover:bg-surface-container-low text-left"
                  >
                    <span className="font-body text-body-md text-on-surface truncate">
                      {mon.name}{' '}
                      <span className="font-mono text-mono-sm text-muted-taupe">{mon.url}</span>
                    </span>
                    <span className="font-mono text-mono-sm text-muted-taupe">{mon.status}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {filteredCollections.length > 0 && (
            <div>
              <p className="font-label text-label-sm uppercase text-muted-taupe mb-gutter-xs">Collections</p>
              <div className="flex flex-col gap-gutter-xs">
                {filteredCollections.map((col) => (
                  <button
                    key={col.id}
                    type="button"
                    onClick={() => go(`/studio?collectionId=${col.id}`)}
                    className="flex items-center justify-between px-gutter-sm py-gutter-sm rounded-sm hover:bg-surface-container-low text-left"
                  >
                    <span className="font-body text-body-md text-on-surface">{col.name}</span>
                    <Icon name="folder_open" size={15} className="text-muted-taupe" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {filteredIncidents.length > 0 && (
            <div>
              <p className="font-label text-label-sm uppercase text-muted-taupe mb-gutter-xs">Incidents</p>
              <div className="flex flex-col gap-gutter-xs">
                {filteredIncidents.map((inc) => (
                  <button
                    key={inc.id}
                    type="button"
                    onClick={() => go(`/incidents?select=${inc.id}`)}
                    className="flex items-center justify-between px-gutter-sm py-gutter-sm rounded-sm hover:bg-surface-container-low text-left"
                  >
                    <span className="font-body text-body-md text-on-surface truncate">{inc.title}</span>
                    <span className="font-mono text-mono-sm text-crimson-scarlet">{inc.status}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
