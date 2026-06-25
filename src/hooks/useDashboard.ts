import { useState, useEffect } from 'react';
import type { DashboardData } from '../types';
import { useDB } from './useDB';
import { getDashboardData } from '../logic/calculations';

export function useDashboard() {
  const { db, isLoaded } = useDB();
  const [data, setData] = useState<DashboardData | null>(null);

  useEffect(() => {
    if (!isLoaded || !db) return;
    try {
      const d = getDashboardData(db);
      setData(d);
    } catch (e) {
      console.error('useDashboard error:', e);
    }
  }, [db, isLoaded]);

  const refetch = () => {
    if (!db) return;
    setData(getDashboardData(db));
  };

  return { data, isLoaded, refetch };
}
