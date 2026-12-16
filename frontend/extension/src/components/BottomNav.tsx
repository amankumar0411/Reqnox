import React from 'react';
import { useExtension } from '../shared/state/ExtensionContext';
import type { SidePanelTab } from '../shared/types/api';
import { Icon, type IconName } from './Icon';

interface BottomNavProps {
  compact?: boolean;
  popupActiveTab?: SidePanelTab;
  onSelectTab?: (tab: SidePanelTab) => void;
}

const NAV_ITEMS: Array<{
  id: Exclude<SidePanelTab, 'auth'>;
  index: string;
  label: string;
  icon: IconName;
}> = [
  { id: 'runner', index: '01', label: 'Runner', icon: 'bolt' },
  { id: 'collections', index: '02', label: 'Collections', icon: 'folder_open' },
  { id: 'env_hist', index: '03', label: 'Env & Hist', icon: 'tune' },
  { id: 'monitors', index: '04', label: 'Monitors', icon: 'monitoring' },
];

export const BottomNav: React.FC<BottomNavProps> = ({
  compact = false,
  popupActiveTab,
  onSelectTab,
}) => {
  const { activeTab, setActiveTab, openSidePanel } = useExtension();
  const currentTab = popupActiveTab ?? activeTab;

  const handleClick = (tab: Exclude<SidePanelTab, 'auth'>) => {
    if (compact) {
      if (tab === 'runner') {
        onSelectTab?.('runner');
        return;
      }
      void openSidePanel(tab, true).then((opened) => {
        if (!opened) {
          onSelectTab?.(tab);
        } else {
          window.close();
        }
      });
      return;
    }
    if (onSelectTab) {
      onSelectTab(tab);
      return;
    }
    void setActiveTab(tab);
  };

  return (
    <nav
      aria-label={compact ? 'Popup quick navigation' : 'Extension sections'}
      className={`${
        compact ? 'h-[52px]' : 'h-[56px]'
      } sticky bottom-0 z-30 bg-surface-container-low border-t border-outline grid grid-cols-4 shrink-0`}
    >
      {NAV_ITEMS.map((item) => {
        const active = currentTab === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => handleClick(item.id)}
            aria-current={active ? 'page' : undefined}
            className={`flex flex-col items-center justify-center gap-0.5 px-1 border-t-2 transition-colors duration-state-change ${
              active
                ? 'bg-surface-container-lowest border-t-crimson-scarlet text-on-surface'
                : 'border-t-transparent text-muted-taupe hover:text-on-surface'
            }`}
          >
            <div className="flex items-center gap-1">
              <Icon name={item.icon} className="w-4 h-4" />
              {!compact && (
                <span
                  className={`font-mono text-eyebrow-mono tabular-nums ${
                    active ? 'text-crimson-scarlet' : ''
                  }`}
                >
                  {item.index}
                </span>
              )}
            </div>
            <span className="font-mono text-eyebrow-mono uppercase tracking-wider">
              {item.label}
            </span>
          </button>
        );
      })}
    </nav>
  );
};
