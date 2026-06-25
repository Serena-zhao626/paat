import { useEffect, useState } from 'react';
import { TabBar } from './TabBar';
import { DashboardPage } from '../dashboard/DashboardPage';
import { CalendarPage } from '../calendar/CalendarPage';
import { SettingsPage } from '../settings/SettingsPage';
import { AllocatePage } from '../allocate/AllocatePage';
import { ProductCatalogPage } from '../products/ProductCatalogPage';

function getHash(): string {
  return window.location.hash || '#/';
}

export function AppShell() {
  const [hash, setHash] = useState(getHash());

  useEffect(() => {
    const onHashChange = () => setHash(getHash());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  return (
    <div className="max-w-lg mx-auto min-h-screen bg-slate-50">
      <header className="sticky top-0 z-30 bg-slate-50/80 backdrop-blur-sm border-b border-slate-200/60 safe-top">
        <div className="px-4 py-3 flex items-center justify-between">
          <span className="text-sm font-semibold text-slate-700">个人资产追踪</span>
          <span className="text-xs text-slate-400">离线</span>
        </div>
      </header>
      <main>
        {hash === '#/allocate' ? <AllocatePage /> : hash === '#/calendar' ? <CalendarPage /> : hash === '#/products' ? <ProductCatalogPage /> : hash === '#/settings' ? <SettingsPage /> : <DashboardPage />}
      </main>
      <TabBar />
    </div>
  );
}
