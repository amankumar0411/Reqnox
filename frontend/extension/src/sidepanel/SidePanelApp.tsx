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
  const { booting, activeTab } = useExtension();

  if (booting) {
    return (
      <div className="min-h-screen w-full max-w-[420px] mx-auto bg-surface flex items-center justify-center border-x border-outline-variant">
        <span className="font-mono text-mono-sm text-accent-cyan">Initializing Reqnox...</span>
      </div>
    );
  }

  if (activeTab === 'auth') {
    return (
      <div className="min-h-screen w-full max-w-[420px] mx-auto bg-surface border-x border-outline-variant">
        <AuthSyncScreen />
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full max-w-[420px] mx-auto bg-surface flex flex-col justify-between border-x border-outline-variant">
      <TopChromeBar />

      {activeTab === 'runner' && <QuickRequestRunnerScreen />}
      {activeTab === 'collections' && <CollectionsScreen />}
      {activeTab === 'env_hist' && <EnvironmentsHistoryScreen />}
      {activeTab === 'monitors' && <MonitorsNotificationsScreen />}

      <BottomNav />
    </div>
  );
};
