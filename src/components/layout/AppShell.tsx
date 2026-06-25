import { useEffect, useState, useRef } from 'react';
import { TabBar } from './TabBar';
import { DashboardPage } from '../dashboard/DashboardPage';
import { CalendarPage } from '../calendar/CalendarPage';
import { SettingsPage } from '../settings/SettingsPage';
import { AllocatePage } from '../allocate/AllocatePage';
import { ProductCatalogPage } from '../products/ProductCatalogPage';
import { useSyncContext } from '../../context/SyncContext';
import { onDirty, persistDB } from '../../db/connection';
import { markSyncDirty } from '../../services/sync';

function getHash(): string {
  return window.location.hash || '#/';
}

export function AppShell() {
  const [hash, setHash] = useState(getHash());
  const sync = useSyncContext();
  const pushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Keep a ref to avoid stale closure in the dirty listener
  const syncRef = useRef(sync);
  syncRef.current = sync;

  useEffect(() => {
    const onHashChange = () => setHash(getHash());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Register dirty listener: mark sync dirty and schedule auto-push (3s debounce)
  useEffect(() => {
    return onDirty(() => {
      markSyncDirty();
      const s = syncRef.current;
      if (!s.state.configured) return;
      if (pushTimerRef.current) clearTimeout(pushTimerRef.current);
      pushTimerRef.current = setTimeout(async () => {
        await persistDB();
        s.push();
      }, 3000);
    });
  }, []);

  // Auto-pull on page load
  useEffect(() => {
    if (sync.state.configured) {
      sync.pull();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const syncIndicator = sync.state.configured
    ? sync.state.localDirty
      ? '未同步'
      : '已同步'
    : '离线';

  return (
    <div className="max-w-lg mx-auto min-h-screen bg-slate-50">
      <header className="sticky top-0 z-30 bg-slate-50/80 backdrop-blur-sm border-b border-slate-200/60 safe-top">
        <div className="px-4 py-3 flex items-center justify-between">
          <span className="text-sm font-semibold text-slate-700">个人资产追踪</span>
          <span className={`text-xs ${sync.state.configured ? (sync.state.localDirty ? 'text-amber-500' : 'text-emerald-500') : 'text-slate-400'}`}>
            {syncIndicator}
          </span>
        </div>
      </header>
      <main>
        {hash === '#/allocate' ? <AllocatePage /> : hash === '#/calendar' ? <CalendarPage /> : hash === '#/products' ? <ProductCatalogPage /> : hash === '#/settings' ? <SettingsPage /> : <DashboardPage />}
      </main>
      <TabBar />
    </div>
  );
}
