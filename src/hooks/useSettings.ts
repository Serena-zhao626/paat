import { useState, useEffect, useCallback } from 'react';
import type { ExchangeRate } from '../types';
import { useDB } from './useDB';
import { getSetting, setSetting } from '../models/settings';
import { getAllExchangeRates, upsertExchangeRate } from '../models/exchangeRate';
import { CURRENCY_PAIRS } from '../constants';

export function useSettings() {
  const { db, isLoaded } = useDB();
  const [waterline, setWaterline] = useState('10000');
  const [rates, setRates] = useState<ExchangeRate[]>([]);

  const load = useCallback(() => {
    if (!db) return;
    setWaterline(getSetting('waterline', '10000'));
    setRates(getAllExchangeRates());
  }, [db]);

  useEffect(() => { load(); }, [load]);

  const saveWaterline = (value: string) => {
    setSetting('waterline', value);
    setWaterline(value);
  };

  const saveRate = (pair: string, rate: string) => {
    upsertExchangeRate(pair, rate);
    load();
  };

  const saveAllRates = (pairs: { pair: string; rate: string }[]) => {
    for (const { pair, rate } of pairs) {
      if (rate.trim()) upsertExchangeRate(pair, rate.trim());
    }
    load();
  };

  return { waterline, rates, saveWaterline, saveRate, saveAllRates, load };
}
