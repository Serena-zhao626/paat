import { useState } from 'react';
import type { UseSyncReturn } from '../../hooks/useSync';
import { ConfirmDialog } from '../shared/ConfirmDialog';

interface Props {
  sync: UseSyncReturn;
}

export function SyncSection({ sync }: Props) {
  const { state, setupSync, disableSync, pull, push, resolveWithRemote, resolveWithLocal, lastConflictInfo, clearConflict, working, message } = sync;

  const [workerUrl, setWorkerUrl] = useState(state.workerUrl || '');
  const [syncPassword, setSyncPassword] = useState('');
  const [showDisableConfirm, setShowDisableConfirm] = useState(false);

  const handleSetup = async () => {
    if (!workerUrl.trim() || !syncPassword.trim()) return;
    await setupSync(workerUrl.trim(), syncPassword.trim());
    setSyncPassword('');
  };

  if (!state.configured) {
    return (
      <section>
        <h2 className="text-sm font-semibold text-slate-700 mb-3">跨设备同步</h2>
        <p className="text-xs text-slate-500 mb-3">
          通过 Cloudflare Worker 在不同设备间同步数据。在两台设备上设置相同的 URL 和密码即可。
        </p>

        {message && (
          <div className={`rounded-lg px-4 py-2.5 text-sm mb-3 ${message.includes('失败') ? 'bg-red-50 text-red-600' : 'bg-emerald-50 text-emerald-700'}`}>
            {message}
          </div>
        )}

        <div className="space-y-3">
          <div>
            <label className="block text-xs text-slate-500 mb-1">Worker URL</label>
            <input
              type="text"
              value={workerUrl}
              onChange={(e) => setWorkerUrl(e.target.value)}
              placeholder="https://paat-sync.username.workers.dev"
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">同步密码</label>
            <input
              type="password"
              value={syncPassword}
              onChange={(e) => setSyncPassword(e.target.value)}
              placeholder="设置一个密码（两台设备用同一个）"
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
            />
          </div>
          <button
            onClick={handleSetup}
            disabled={working || !workerUrl.trim() || !syncPassword.trim()}
            className="px-4 py-2.5 bg-indigo-600 text-white text-sm rounded-lg font-medium hover:bg-indigo-700 disabled:opacity-50"
          >
            {working ? '配置中...' : '启用同步'}
          </button>
        </div>
        <p className="text-xs text-slate-400 mt-2">
          密码将做 SHA-256 哈希后传输，不会以明文形式存储或发送。
        </p>
      </section>
    );
  }

  const syncStatus = state.localDirty ? '有未同步的修改' : '已同步';
  const statusColor = state.localDirty ? 'text-amber-600' : 'text-emerald-600';

  return (
    <section>
      <h2 className="text-sm font-semibold text-slate-700 mb-3">跨设备同步</h2>

      {message && (
        <div className={`rounded-lg px-4 py-2.5 text-sm mb-3 ${message.includes('失败') ? 'bg-red-50 text-red-600' : 'bg-emerald-50 text-emerald-700'}`}>
          {message}
        </div>
      )}

      <div className="bg-slate-100 rounded-lg p-3 mb-3 space-y-1 text-sm">
        <div className="flex justify-between">
          <span className="text-slate-500">状态</span>
          <span className={statusColor}>{syncStatus}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-500">版本</span>
          <span>{state.syncVersion}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-500">上次同步</span>
          <span className="text-xs">{state.lastSyncAt ? new Date(state.lastSyncAt).toLocaleString() : '从未'}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-500">Worker</span>
          <span className="text-xs text-slate-400 truncate ml-4 max-w-48">{state.workerUrl}</span>
        </div>
      </div>

      <div className="flex flex-wrap gap-3 mb-3">
        <button
          onClick={pull}
          disabled={working}
          className="px-4 py-2 bg-slate-800 text-white text-sm rounded-lg font-medium hover:bg-slate-900 disabled:opacity-50"
        >
          {working ? '同步中...' : '⬇ 从云端拉取'}
        </button>
        <button
          onClick={push}
          disabled={working}
          className="px-4 py-2 bg-indigo-600 text-white text-sm rounded-lg font-medium hover:bg-indigo-700 disabled:opacity-50"
        >
          {working ? '同步中...' : '⬆ 推送到云端'}
        </button>
      </div>

      <button
        onClick={() => setShowDisableConfirm(true)}
        className="text-xs text-red-500 hover:text-red-600"
      >
        停用同步
      </button>

      {showDisableConfirm && (
        <ConfirmDialog
          title="停用同步"
          message="停用后将不再自动同步数据。已上传到云端的数据仍保留。确认停用？"
          confirmLabel="停用"
          variant="danger"
          onConfirm={() => { disableSync(); setShowDisableConfirm(false); }}
          onCancel={() => setShowDisableConfirm(false)}
        />
      )}

      {/* Conflict dialog */}
      {lastConflictInfo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4">
          <div className="bg-white rounded-xl shadow-xl p-6 max-w-sm w-full">
            <h3 className="text-base font-semibold text-slate-900 mb-2">数据冲突</h3>
            <p className="text-sm text-slate-600 mb-4">
              另一台设备上有更新的数据。请选择保留哪边的数据：
            </p>
            <div className="bg-slate-50 rounded-lg p-3 mb-4 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-500">远端版本</span>
                <span className="font-medium">{lastConflictInfo.remoteVersion}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">远端更新时间</span>
                <span>{new Date(lastConflictInfo.updatedAt + 'Z').toLocaleString()}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">本地版本</span>
                <span>{state.syncVersion}</span>
              </div>
            </div>
            <p className="text-xs text-red-500 mb-4">
              选择一端会丢弃另一端的数据，请谨慎操作。
            </p>
            <div className="flex gap-3">
              <button
                onClick={resolveWithRemote}
                disabled={working}
                className="flex-1 px-3 py-2.5 bg-red-600 text-white text-sm rounded-lg font-medium hover:bg-red-700 disabled:opacity-50"
              >
                用远端覆盖本地
              </button>
              <button
                onClick={resolveWithLocal}
                disabled={working}
                className="flex-1 px-3 py-2.5 bg-indigo-600 text-white text-sm rounded-lg font-medium hover:bg-indigo-700 disabled:opacity-50"
              >
                用本地覆盖远端
              </button>
            </div>
            <button
              onClick={clearConflict}
              className="mt-3 w-full text-center text-xs text-slate-400 hover:text-slate-600"
            >
              稍后处理
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
