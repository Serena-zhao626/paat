interface Tab {
  key: string;
  label: string;
  icon: string;
}

const tabs: Tab[] = [
  { key: '#/', label: '看板', icon: '📊' },
  { key: '#/allocate', label: '配置', icon: '📋' },
  { key: '#/products', label: '产品', icon: '🏷️' },
  { key: '#/calendar', label: '日历', icon: '📅' },
  { key: '#/settings', label: '设置', icon: '⚙️' },
];

export function TabBar() {
  const currentHash = window.location.hash || '#/';

  return (
    <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 safe-bottom z-40">
      <div className="flex max-w-lg mx-auto">
        {tabs.map((tab) => {
          const active = currentHash === tab.key;
          return (
            <a
              key={tab.key}
              href={tab.key}
              className={`flex-1 flex flex-col items-center py-2 text-xs font-medium transition-colors ${
                active ? 'text-slate-900' : 'text-slate-400 hover:text-slate-600'
              }`}
            >
              <span className="text-lg mb-0.5">{tab.icon}</span>
              {tab.label}
            </a>
          );
        })}
      </div>
    </nav>
  );
}
