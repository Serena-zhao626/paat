import { createContext, useState, useCallback, useEffect, type ReactNode } from 'react';
import { sha256 } from '../utils/crypto';

const PIN_HASH_KEY = 'paat_pin_hash';
const PIN_LEN_KEY = 'paat_pin_len';

export interface AuthContextValue {
  isLocked: boolean;
  needsSetup: boolean;
  storedPinLength: number;
  setupPin: (pin: string) => Promise<void>;
  unlock: (pin: string) => Promise<boolean>;
  lock: () => void;
}

export const AuthContext = createContext<AuthContextValue>({
  isLocked: true,
  needsSetup: true,
  storedPinLength: 0,
  setupPin: async () => {},
  unlock: async () => false,
  lock: () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [storedHash, setStoredHash] = useState<string | null>(null);
  const [storedPinLength, setStoredPinLength] = useState(0);
  const [isLocked, setIsLocked] = useState(true);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const h = localStorage.getItem(PIN_HASH_KEY);
    const l = parseInt(localStorage.getItem(PIN_LEN_KEY) || '0', 10);
    // Detect old FNV-1a fallback hashes (8 chars) from before pure-JS SHA-256 migration
    if (h && h.length < 64) {
      localStorage.removeItem(PIN_HASH_KEY);
      localStorage.removeItem(PIN_LEN_KEY);
      setStoredHash(null);
      setStoredPinLength(0);
    } else {
      setStoredHash(h);
      setStoredPinLength(l || 0);
    }
    setIsLocked(true);
    setReady(true);
  }, []);

  const needsSetup = ready && !storedHash;

  const setupPin = useCallback(async (pin: string) => {
    const h = await sha256(pin);
    localStorage.setItem(PIN_HASH_KEY, h);
    localStorage.setItem(PIN_LEN_KEY, String(pin.length));
    setStoredHash(h);
    setStoredPinLength(pin.length);
    setIsLocked(false);
  }, []);

  const unlock = useCallback(async (pin: string): Promise<boolean> => {
    const h = await sha256(pin);
    if (h === storedHash) {
      setIsLocked(false);
      return true;
    }
    return false;
  }, [storedHash]);

  const lock = useCallback(() => {
    setIsLocked(true);
  }, []);

  if (!ready) return null;

  return (
    <AuthContext.Provider value={{ isLocked, needsSetup, storedPinLength, setupPin, unlock, lock }}>
      {children}
    </AuthContext.Provider>
  );
}
