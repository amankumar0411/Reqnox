import React, { useState } from 'react';
import { BottomNav } from '../components/BottomNav';
import { TopChromeBar } from '../components/TopChromeBar';
import { AuthSyncScreen } from '../screens/AuthSyncScreen';
import { CollectionsScreen } from '../screens/CollectionsScreen';
import { EnvironmentsHistoryScreen } from '../screens/EnvironmentsHistoryScreen';
import { MonitorsNotificationsScreen } from '../screens/MonitorsNotificationsScreen';
import { QuickRequestRunnerScreen } from '../screens/QuickRequestRunnerScreen';
import { useExtension } from '../shared/state/ExtensionContext';
import type { SidePanelTab } from '../shared/types/api';

export const PopupApp: React.FC = () => {
  const { booting } = useExtension();
  const [popupTab, setPopupTab] = useState<SidePanelTab>('runner');

  if (booting) {
    return (
      <div className="w-[400px] h-[600px] bg-surface flex items-center justify-center border border-outline-variant">
        <span className="font-mono text-mono-sm text-accent-cyan">Loading Reqnox...</span>
      </div>
    );
  }

  if (popupTab === 'auth') {
    return (
      <div className="w-[400px] h-[600px] bg-surface flex flex-col border border-outline-variant overflow-y-auto">
        <AuthSyncScreen onBackToRunner={() => setPopupTab('runner')} />
      </div>
    );
  }

  return (
    <div className="w-[400px] h-[600px] bg-surface flex flex-col justify-between border border-outline-variant overflow-hidden">
      <TopChromeBar compact onNavigateTab={setPopupTab} />

      <div className="flex-1 flex flex-col min-h-0 overflow-y-auto">
        {popupTab === 'runner' && (
          <QuickRequestRunnerScreen compact onOpenAuth={() => setPopupTab('auth')} />
        )}
        {popupTab === 'collections' && <CollectionsScreen onOpenRunner={() => setPopupTab('runner')} />}
        {popupTab === 'env_hist' && (
          <EnvironmentsHistoryScreen onOpenRunner={() => setPopupTab('runner')} />
        )}
        {popupTab === 'monitors' && (
          <MonitorsNotificationsScreen onOpenAuth={() => setPopupTab('auth')} />
        )}
      </div>

      <BottomNav compact popupActiveTab={popupTab} onSelectTab={setPopupTab} />
    </div>
  );
};
