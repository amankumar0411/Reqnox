import { useEffect } from 'react';
import { Link } from 'react-router-dom';

export interface EditorialRouteItem {
  index: string;
  label: string;
  subtitle: string;
  to: string;
  accent?: boolean;
}

export const EDITORIAL_ROUTES: EditorialRouteItem[] = [
  { index: '01', label: 'Overview', subtitle: 'Telemetry & Latency Cockpit', to: '/' },
  { index: '02', label: 'API Studio', subtitle: 'Composer, cURL & Assertions', to: '/studio' },
  { index: '03', label: 'Collections', subtitle: 'Nested Folders & v2.1 Import', to: '/collections' },
  { index: '04', label: 'Environments', subtitle: 'AES-256-GCM Secrets Vault', to: '/environments' },
  { index: '05', label: 'Monitors', subtitle: 'Automated Probes & Schedules', to: '/monitors' },
  { index: '06', label: 'Incidents', subtitle: 'Triage, Acknowledge & Resolve', to: '/incidents', accent: true },
  { index: '07', label: 'Executions', subtitle: 'Audit Ledger & CSV Export', to: '/executions' },
  { index: '08', label: 'Alerts & Settings', subtitle: 'Channels, Inbox & Account', to: '/settings', accent: true },
];

interface EditorialMenuOverlayProps {
  open: boolean;
  onClose: () => void;
  activePath: string;
}

export function EditorialMenuOverlay({ open, onClose, activePath }: EditorialMenuOverlayProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Full-screen editorial navigation"
      className="fixed inset-0 z-50 bg-surface text-on-surface flex flex-col justify-between p-gutter-lg lg:p-page-margin overflow-y-auto animate-in fade-in duration-200"
    >
      <div className="flex items-center justify-between h-16 border-b border-outline pb-gutter-md">
        <div className="flex items-center gap-gutter-md">
          <span className="font-headline text-headline-md tracking-tight text-on-surface uppercase">
            REQNO<span className="text-crimson-scarlet">X</span>
          </span>
          <span className="font-label text-label-sm uppercase text-muted-taupe">NAVIGATION INDEX</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-gutter-sm rounded-full bg-primary text-on-primary px-gutter-lg py-gutter-sm font-label text-label-lg transition-colors duration-pill-invert hover:bg-crimson-scarlet"
        >
          <span>Close</span>
          <span className="font-mono text-mono-md" aria-hidden="true">
            ×
          </span>
        </button>
      </div>

      <div className="relative my-gutter-xl grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-center">
        <div className="hidden lg:flex lg:col-span-4 flex-col gap-gutter-md">
          <span className="font-label text-label-sm uppercase text-muted-taupe">SYSTEM ARCHITECTURE</span>
          <svg className="w-full h-64 conduit-glow" viewBox="0 0 320 240" fill="none" aria-hidden="true">
            <path
              d="M 20 20 L 140 20 Q 156 20 156 36 L 156 104 Q 156 120 172 120 L 296 120 M 156 104 L 156 204 Q 156 220 172 220 L 260 220"
              stroke="#F4A96C"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <circle cx="20" cy="20" r="5" fill="#D11F3A" />
            <circle cx="296" cy="120" r="5" fill="#F4A96C" />
            <circle cx="260" cy="220" r="5" fill="#F4A96C" />
          </svg>
          <p className="font-body text-body-md text-muted-taupe max-w-xs">
            Direct telemetry routing across workspaces, automated monitors, encrypted secrets, and SSRF-hardened API
            probes.
          </p>
        </div>

        <nav
          className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-x-gutter-xl gap-y-gutter-md"
          aria-label="Editorial index"
        >
          {EDITORIAL_ROUTES.map((item) => {
            const isActive = activePath === item.to;
            return (
              <Link
                key={item.index}
                to={item.to}
                onClick={onClose}
                className="group flex items-baseline justify-between gap-gutter-md py-gutter-sm border-b border-outline hover:border-crimson-scarlet transition-colors"
              >
                <div className="flex items-baseline gap-gutter-md">
                  <span
                    className={`font-mono text-mono-md ${
                      item.accent || isActive ? 'text-crimson-scarlet' : 'text-muted-taupe'
                    }`}
                  >
                    {item.index}
                  </span>
                  <span
                    className={`font-headline text-headline-lg transition-colors ${
                      isActive ? 'text-crimson-scarlet' : 'text-on-surface group-hover:text-crimson-scarlet'
                    }`}
                  >
                    {item.label}
                  </span>
                </div>
                <span className="hidden sm:inline font-mono text-mono-sm text-muted-taupe group-hover:text-on-surface">
                  {item.subtitle}
                </span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-gutter-md border-t border-outline pt-gutter-md">
        <span className="font-mono text-mono-sm text-muted-taupe">REQNOX TELEMETRY · 1/1 EDITORIAL EDITION</span>
        <span className="font-mono text-mono-sm text-muted-taupe">PRESS ESC TO RETURN</span>
      </div>
    </div>
  );
}
