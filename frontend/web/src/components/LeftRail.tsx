import { Link, useLocation } from 'react-router-dom';
import { Icon, type IconName } from './Icon';

interface LeftRailProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  openIncidentCount: number;
}

interface RailNavItem {
  index: string;
  label: string;
  to: string;
  matchPaths: string[];
  icon: IconName;
  showIncidentBadge?: boolean;
}

const RAIL_ITEMS: RailNavItem[] = [
  { index: '01', label: 'Overview', to: '/', matchPaths: ['/'], icon: 'analytics' },
  { index: '02', label: 'API Studio', to: '/studio', matchPaths: ['/studio'], icon: 'terminal' },
  { index: '03', label: 'Collections', to: '/collections', matchPaths: ['/collections'], icon: 'folder_open' },
  { index: '04', label: 'Environments', to: '/environments', matchPaths: ['/environments'], icon: 'vpn_key' },
  { index: '05', label: 'Monitors', to: '/monitors', matchPaths: ['/monitors'], icon: 'monitor_heart' },
  {
    index: '06',
    label: 'Incidents',
    to: '/incidents',
    matchPaths: ['/incidents'],
    icon: 'warning',
    showIncidentBadge: true,
  },
  { index: '07', label: 'Executions', to: '/executions', matchPaths: ['/executions'], icon: 'history' },
  {
    index: '08',
    label: 'Alerts & Settings',
    to: '/settings',
    matchPaths: ['/settings', '/alerts'],
    icon: 'tune',
  },
];

export function LeftRail({ collapsed, onToggleCollapse, openIncidentCount }: LeftRailProps) {
  const { pathname } = useLocation();

  return (
    <aside
      aria-label="Workspace index navigation"
      className={`${
        collapsed ? 'w-16' : 'w-[220px]'
      } shrink-0 border-r border-outline bg-surface-container-low hidden md:flex flex-col justify-between transition-all duration-rail-toggle`}
    >
      <div className="p-gutter-md flex flex-col gap-gutter-xs">
        <div className="flex items-center justify-between pb-gutter-sm mb-gutter-xs border-b border-outline">
          {!collapsed && (
            <span className="font-label text-label-sm uppercase text-muted-taupe">00 INDEX</span>
          )}
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expand left rail' : 'Collapse left rail'}
            className="inline-flex items-center justify-center w-7 h-7 rounded-sm hover:bg-surface-container-lowest text-muted-taupe hover:text-on-surface transition-colors"
          >
            <Icon name={collapsed ? 'left_panel_open' : 'left_panel_close'} size={17} />
          </button>
        </div>

        {RAIL_ITEMS.map((item) => {
          const isActive = item.matchPaths.includes(pathname);
          return (
            <Link
              key={item.to}
              to={item.to}
              title={collapsed ? `${item.index} ${item.label}` : undefined}
              className={`group flex items-center justify-between px-gutter-sm py-gutter-sm rounded-sm border transition-colors ${
                isActive
                  ? 'bg-surface-container-lowest border-outline text-on-surface font-semibold'
                  : 'border-transparent text-muted-taupe hover:text-on-surface hover:bg-surface-container-lowest/70'
              }`}
            >
              <span className="flex items-center gap-gutter-sm min-w-0">
                <Icon
                  name={item.icon}
                  size={17}
                  className={isActive ? 'text-crimson-scarlet' : 'text-muted-taupe group-hover:text-on-surface'}
                />
                {!collapsed && <span className="text-body-md truncate">{item.label}</span>}
              </span>

              {!collapsed && item.showIncidentBadge && openIncidentCount > 0 ? (
                <span className="rounded-full bg-crimson-tint text-crimson-scarlet px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums">
                  {openIncidentCount}
                </span>
              ) : (
                !collapsed && (
                  <span
                    className={`font-mono text-mono-sm ${
                      isActive ? 'text-crimson-scarlet' : 'text-muted-taupe'
                    }`}
                  >
                    {item.index}
                  </span>
                )
              )}
            </Link>
          );
        })}
      </div>

      <div className="p-gutter-md border-t border-outline">
        <div className="flex items-center gap-gutter-sm">
          <span className="w-2 h-2 rounded-full bg-status-up shrink-0" aria-hidden="true" />
          {!collapsed && (
            <span className="font-mono text-mono-sm text-muted-taupe truncate">SSRF Guard · Active</span>
          )}
        </div>
      </div>
    </aside>
  );
}
