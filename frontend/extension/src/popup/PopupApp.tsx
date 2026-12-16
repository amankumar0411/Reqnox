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
  const { booting, isAuthenticated } = useExtension();
  const [popupTab, setPopupTab] = useState<SidePanelTab>('runner');

  if (booting) {
    return (
      <div className="w-[400px] h-[600px] bg-surface flex flex-col items-center justify-center gap-2 border border-outline">
        <span className="font-display text-headline-md font-bold tracking-tight text-on-surface">
          REQNO<span className="text-crimson-scarlet">X</span>
        </span>
        <span className="font-mono text-mono-sm text-muted-taupe">Loading Reqnox...</span>
      </div>
    );
  }

  if (popupTab === 'auth' || (!isAuthenticated && popupTab !== 'runner')) {
    return (
      <div className="w-[400px] h-[600px] bg-surface border border-outline overflow-y-auto">
        <AuthSyncScreen onBackToRunner={() => setPopupTab('runner')} />
      </div>
    );
  }

  return (
    <div className="w-[400px] h-[600px] bg-surface flex flex-col justify-between border border-outline overflow-hidden">
      <TopChromeBar compact onNavigateTab={setPopupTab} />

      <div className="flex-1 flex flex-col min-h-0 overflow-y-auto">
        {popupTab === 'runner' && (
          <QuickRequestRunnerScreen
            compact
            onOpenAuth={() => setPopupTab('auth')}
            onOpenMonitors={() => setPopupTab('monitors')}
          />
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
