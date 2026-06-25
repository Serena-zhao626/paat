import { createContext, useEffect, useState, useCallback, type ReactNode } from 'react';
import type { Database } from 'sql.js';
import { loadDatabase, getDB, markDirty } from '../db/connection';

export interface DBContextValue {
  db: Database | null;
  isLoaded: boolean;
  error: string | null;
  refresh: () => void;
}

export const DBContext = createContext<DBContextValue>({
  db: null,
  isLoaded: false,
  error: null,
  refresh: () => {},
});

export function DBProvider({ children }: { children: ReactNode }) {
  const [db, setDb] = useState<Database | null>(getDB());
  const [isLoaded, setIsLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  const refresh = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let cancelled = false;
    loadDatabase()
      .then((database) => {
        if (cancelled) return;
        setDb(database);
        setIsLoaded(true);
      })
      .catch((e) => {
        if (cancelled) return;
        setError(e?.message ?? 'Failed to load database');
        setIsLoaded(true);
      });
    return () => { cancelled = true; };
  }, []);

  return (
    <DBContext.Provider value={{ db, isLoaded, error, refresh }}>
      {children}
    </DBContext.Provider>
  );
}

export { markDirty };
