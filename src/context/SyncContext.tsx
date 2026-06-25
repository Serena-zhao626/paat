import { createContext, useContext, type ReactNode } from 'react';
import { useSync, type UseSyncReturn } from '../hooks/useSync';

export const SyncContext = createContext<UseSyncReturn | null>(null);

export function SyncProvider({ children, onDataChanged }: { children: ReactNode; onDataChanged: () => void }) {
  const sync = useSync(onDataChanged);
  return (
    <SyncContext.Provider value={sync}>
      {children}
    </SyncContext.Provider>
  );
}

export function useSyncContext(): UseSyncReturn {
  const ctx = useContext(SyncContext);
  if (!ctx) throw new Error('useSyncContext must be used within SyncProvider');
  return ctx;
}
