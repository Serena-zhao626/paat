import { useCallback } from 'react';
import { insertDisposition } from '../models/disposition';
import { useDB } from './useDB';

export function useDispositions() {
  const { refresh } = useDB();

  const dispose = useCallback(
    (
      holdingId: number,
      dispositionType: string,
      actualAmount: string,
      notes: string | null,
      dispositionDate: string,
      redeemAmount?: string | null
    ) => {
      insertDisposition(holdingId, dispositionType, actualAmount, notes, dispositionDate, redeemAmount);
      refresh();
    },
    [refresh]
  );

  return { dispose };
}
