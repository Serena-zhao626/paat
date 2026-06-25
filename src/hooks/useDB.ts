import { useContext } from 'react';
import { DBContext, type DBContextValue } from '../context/DBContext';

export function useDB(): DBContextValue {
  return useContext(DBContext);
}
