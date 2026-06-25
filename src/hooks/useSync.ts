import { useState, useCallback, useEffect, useRef } from 'react';
import {
  getSyncState,
  configureSync,
  clearSyncConfig,
  syncPull,
  syncPush,
  resolveConflictUseRemote,
  resolveConflictUseLocal,
  checkRemoteVersion,
  getCachedRemoteBlob,
  type SyncState,
} from '../services/sync';

const POLL_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes

export interface UseSyncReturn {
  state: SyncState;
  setupSync: (workerUrl: string, password: string) => Promise<void>;
  disableSync: () => void;
  pull: () => Promise<'imported' | 'conflict' | 'none'>;
  push: () => Promise<boolean>;
  resolveWithRemote: () => Promise<void>;
  resolveWithLocal: () => Promise<void>;
  lastConflictInfo: { remoteVersion: number; updatedAt: string } | null;
  clearConflict: () => void;
  working: boolean;
  message: string | null;
}

export function useSync(onDataChanged: () => void): UseSyncReturn {
  const [state, setState] = useState<SyncState>(getSyncState);
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [conflictInfo, setConflictInfo] = useState<{ remoteVersion: number; updatedAt: string } | null>(null);
  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const showMsg = useCallback((msg: string) => {
    setMessage(msg);
    setTimeout(() => setMessage(null), 4000);
  }, []);

  const setupSync = useCallback(async (workerUrl: string, password: string) => {
    setWorking(true);
    try {
      await configureSync(workerUrl, password);
      setState(getSyncState());
      showMsg('同步配置已保存');
    } catch (e) {
      showMsg(`配置失败: ${(e as Error).message}`);
    } finally {
      setWorking(false);
    }
  }, [showMsg]);

  const disableSync = useCallback(() => {
    clearSyncConfig();
    setState(getSyncState());
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    showMsg('同步已停用');
  }, [showMsg]);

  const pull = useCallback(async (): Promise<'imported' | 'conflict' | 'none'> => {
    setWorking(true);
    try {
      const result = await syncPull();
      if (result.action === 'imported') {
        setState(getSyncState());
        onDataChanged();
        showMsg(`已同步远端数据 (版本 ${result.remoteVersion})`);
      } else if (result.action === 'conflict') {
        setConflictInfo({ remoteVersion: result.remoteVersion!, updatedAt: result.updatedAt! });
        setState(getSyncState());
      }
      return result.action;
    } catch (e) {
      showMsg(`拉取失败: ${(e as Error).message}`);
      return 'none';
    } finally {
      setWorking(false);
    }
  }, [onDataChanged, showMsg]);

  const push = useCallback(async (): Promise<boolean> => {
    setWorking(true);
    try {
      const result = await syncPush();
      setState(getSyncState());
      if (result.ok) {
        showMsg(`已同步到云端 (版本 ${result.version})`);
        return true;
      } else if (result.error === 'conflict') {
        const cached = getCachedRemoteBlob();
        // Need to get remote info for conflict dialog
        const remote = await checkRemoteVersion();
        if (remote) {
          setConflictInfo({ remoteVersion: remote.version, updatedAt: remote.updated_at });
        }
        showMsg('云端有更新的数据，请先拉取');
        return false;
      } else {
        showMsg(`推送失败: ${result.error}`);
        return false;
      }
    } catch (e) {
      showMsg(`推送失败: ${(e as Error).message}`);
      return false;
    } finally {
      setWorking(false);
    }
  }, [showMsg]);

  const resolveWithRemote = useCallback(async () => {
    setWorking(true);
    try {
      await resolveConflictUseRemote();
      setState(getSyncState());
      setConflictInfo(null);
      onDataChanged();
      showMsg('已使用远端数据覆盖本地');
    } catch (e) {
      showMsg(`操作失败: ${(e as Error).message}`);
    } finally {
      setWorking(false);
    }
  }, [onDataChanged, showMsg]);

  const resolveWithLocal = useCallback(async () => {
    setWorking(true);
    try {
      await resolveConflictUseLocal();
      setState(getSyncState());
      setConflictInfo(null);
      showMsg('已使用本地数据覆盖远端');
    } catch (e) {
      showMsg(`操作失败: ${(e as Error).message}`);
    } finally {
      setWorking(false);
    }
  }, [showMsg]);

  const clearConflict = useCallback(() => {
    setConflictInfo(null);
  }, []);

  // Periodic polling
  useEffect(() => {
    if (!state.configured) return;
    pollTimerRef.current = setInterval(async () => {
      try {
        const result = await syncPull();
        if (result.action === 'imported') {
          setState(getSyncState());
          onDataChanged();
          showMsg(`自动同步: 已更新到版本 ${getSyncState().syncVersion}`);
        }
      } catch {
        // silent fail on interval
      }
    }, POLL_INTERVAL_MS);
    return () => {
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    };
  }, [state.configured, onDataChanged, showMsg]);

  return {
    state,
    setupSync,
    disableSync,
    pull,
    push,
    resolveWithRemote,
    resolveWithLocal,
    lastConflictInfo: conflictInfo,
    clearConflict,
    working,
    message,
  };
}
