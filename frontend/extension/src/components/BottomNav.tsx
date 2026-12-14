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
  label: string;
  compactLabel: string;
  icon: IconName;
}> = [
  { id: 'runner', label: 'Runner', compactLabel: 'Runner', icon: 'bolt' },
  { id: 'collections', label: 'Collections', compactLabel: 'Collections', icon: 'folder_open' },
  { id: 'env_hist', label: 'Env & Hist', compactLabel: 'Env', icon: 'tune' },
  { id: 'monitors', label: 'Monitors', compactLabel: 'Monitors', icon: 'monitoring' },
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
      aria-label={compact ? 'Popup navigation' : 'Extension primary navigation'}
      className="bg-surface-container-lowest border-t border-outline-variant grid grid-cols-4 sticky bottom-0 z-20 shrink-0"
    >
      {NAV_ITEMS.map((item) => {
        const active = currentTab === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => handleClick(item.id)}
            aria-current={active ? 'page' : undefined}
            className={`flex flex-col items-center justify-center gap-xs ${
              compact ? 'py-xs' : 'py-sm'
            } border-t-2 transition-colors duration-state-change ${
              active
                ? 'text-accent-cyan border-accent-cyan'
                : 'text-on-surface-variant hover:text-on-surface border-transparent'
            }`}
          >
            <Icon name={item.icon} className={compact ? 'w-4 h-4' : 'w-[18px] h-[18px]'} />
            <span className="font-label text-label-sm">
              {compact ? item.compactLabel : item.label}
            </span>
          </button>
        );
      })}
    </nav>
  );
};
