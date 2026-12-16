import React from 'react';
import { BottomNav } from '../components/BottomNav';
import { TopChromeBar } from '../components/TopChromeBar';
import { AuthSyncScreen } from '../screens/AuthSyncScreen';
import { CollectionsScreen } from '../screens/CollectionsScreen';
import { EnvironmentsHistoryScreen } from '../screens/EnvironmentsHistoryScreen';
import { MonitorsNotificationsScreen } from '../screens/MonitorsNotificationsScreen';
import { QuickRequestRunnerScreen } from '../screens/QuickRequestRunnerScreen';
import { useExtension } from '../shared/state/ExtensionContext';

export const SidePanelApp: React.FC = () => {
  const { booting, activeTab, isAuthenticated, setActiveTab } = useExtension();

  if (booting) {
    return (
      <div className="min-h-screen w-full max-w-[420px] mx-auto bg-surface flex flex-col items-center justify-center gap-2 border-x border-outline">
        <span className="font-display text-headline-md font-bold tracking-tight text-on-surface">
          REQNO<span className="text-crimson-scarlet">X</span>
        </span>
        <span className="font-mono text-mono-sm text-muted-taupe">Restoring workspace sync...</span>
      </div>
    );
  }

  // Protected route gate: cloud workspace views require JWT auth
  if (activeTab === 'auth' || (!isAuthenticated && activeTab !== 'runner')) {
    return <AuthSyncScreen onBackToRunner={() => void setActiveTab('runner')} />;
  }

  return (
    <div className="min-h-screen w-full max-w-[420px] mx-auto bg-surface flex flex-col justify-between border-x border-outline overflow-x-hidden">
      <TopChromeBar />

      {activeTab === 'runner' && <QuickRequestRunnerScreen />}
      {activeTab === 'collections' && <CollectionsScreen />}
      {activeTab === 'env_hist' && <EnvironmentsHistoryScreen />}
      {activeTab === 'monitors' && <MonitorsNotificationsScreen />}

      <BottomNav />
    </div>
  );
};
