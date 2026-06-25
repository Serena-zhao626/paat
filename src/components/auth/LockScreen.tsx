import { useState, useContext, useCallback } from 'react';
import { AuthContext } from '../../context/AuthContext';

const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'];
const MAX_PIN = 6;
const MIN_PIN = 4;

type SetupStep = 'none' | 'first' | 'second';

export function LockScreen() {
  const { needsSetup, storedPinLength, setupPin, unlock } = useContext(AuthContext);

  const [mode, setMode] = useState<'unlock' | 'setup'>(needsSetup ? 'setup' : 'unlock');
  const [step, setStep] = useState<SetupStep>(needsSetup ? 'first' : 'none');
  const [pin, setPin] = useState('');
  const [firstPin, setFirstPin] = useState('');
  const [error, setError] = useState('');
  const [shake, setShake] = useState(false);
  const [verifying, setVerifying] = useState(false);

  const triggerShake = () => {
    setShake(true);
    setTimeout(() => setShake(false), 500);
  };

  const doUnlock = useCallback(async (pinValue: string) => {
    setVerifying(true);
    try {
      const ok = await unlock(pinValue);
      if (!ok) {
        setPin('');
        setError('PIN 不正确');
        triggerShake();
      }
    } catch {
      setPin('');
      setError('验证失败，请重试');
      triggerShake();
    }
    setVerifying(false);
  }, [unlock]);

  const handleDigit = useCallback(
    (d: string) => {
      setError('');
      const next = pin + d;
      if (next.length > MAX_PIN) return;
      setPin(next);

      // Auto-verify in unlock mode only when exact stored length reached
      if (mode === 'unlock' && storedPinLength > 0 && next.length === storedPinLength) {
        doUnlock(next);
      }
    },
    [pin, mode, storedPinLength, doUnlock]
  );

  const handleDelete = useCallback(() => {
    setError('');
    setPin((p) => p.slice(0, -1));
  }, []);

  const handleUnlockSubmit = useCallback(() => {
    if (pin.length < MIN_PIN) {
      setError(`至少需要 ${MIN_PIN} 位数字`);
      triggerShake();
      return;
    }
    doUnlock(pin);
  }, [pin, doUnlock]);

  const handleContinue = useCallback(() => {
    if (pin.length < MIN_PIN) {
      setError(`至少需要 ${MIN_PIN} 位数字`);
      triggerShake();
      return;
    }
    setFirstPin(pin);
    setPin('');
    setStep('second');
  }, [pin]);

  const handleConfirm = useCallback(async () => {
    if (pin !== firstPin) {
      setError('两次输入不一致');
      triggerShake();
      setPin('');
      setFirstPin('');
      setStep('first');
      return;
    }
    try {
      await setupPin(pin);
    } catch {
      setError('设置失败，请重试');
      triggerShake();
      setPin('');
      setFirstPin('');
      setStep('first');
    }
  }, [pin, firstPin, setupPin]);

  const displayDots = pin;

  return (
    <div className="min-h-svh flex flex-col items-center justify-center px-6 bg-slate-900">
      {/* Header */}
      <div className="mb-10 text-center">
        <h1 className="text-2xl font-bold text-white mb-2">个人资产追踪</h1>
        <p className="text-slate-400 text-sm">
          {mode === 'setup'
            ? step === 'first'
              ? `设置解锁密码（${MIN_PIN}~${MAX_PIN} 位）`
              : '请再次输入以确认'
            : '请输入解锁密码'}
        </p>
      </div>

      {/* PIN dots */}
      <div className={`flex gap-3 mb-10 ${shake ? 'animate-[shake_0.5s_ease-in-out]' : ''}`}>
        {Array.from({ length: MAX_PIN }).map((_, i) => (
          <div
            key={i}
            className={`w-4 h-4 rounded-full border-2 transition-colors ${
              i < displayDots.length
                ? 'bg-blue-400 border-blue-400'
                : 'border-slate-600'
            }`}
          />
        ))}
      </div>

      {/* Error */}
      <div className="h-6 mb-4">
        {error && <p className="text-red-400 text-sm">{error}</p>}
      </div>

      {/* Keypad */}
      <div className="grid grid-cols-3 gap-3 w-64">
        {DIGITS.map((d) =>
          d === '' ? (
            <div key="empty" />
          ) : d === 'del' ? (
            <button
              key="del"
              onClick={handleDelete}
              disabled={verifying}
              className="h-14 rounded-xl bg-slate-800 text-slate-400 text-sm active:bg-slate-700 transition-colors select-none disabled:opacity-50"
            >
              ⌫
            </button>
          ) : (
            <button
              key={d}
              onClick={() => handleDigit(d)}
              disabled={verifying}
              className="h-14 rounded-xl bg-slate-800 text-white text-xl font-medium active:bg-slate-700 transition-colors select-none disabled:opacity-50"
            >
              {d}
            </button>
          )
        )}
      </div>

      {/* Action buttons */}
      <div className="mt-8 min-h-[48px]">
        {mode === 'setup' && step === 'first' && pin.length >= MIN_PIN && (
          <button
            onClick={handleContinue}
            className="px-8 py-3 bg-blue-600 text-white rounded-xl font-medium active:bg-blue-700 transition-colors"
          >
            继续
          </button>
        )}
        {mode === 'setup' && step === 'second' && pin.length >= MIN_PIN && (
          <button
            onClick={handleConfirm}
            className="px-8 py-3 bg-blue-600 text-white rounded-xl font-medium active:bg-blue-700 transition-colors"
          >
            确认设置
          </button>
        )}
        {/* Manual unlock button (for when auto-verify isn't available) */}
        {mode === 'unlock' && pin.length >= MIN_PIN && storedPinLength === 0 && (
          <button
            onClick={handleUnlockSubmit}
            disabled={verifying}
            className="px-8 py-3 bg-blue-600 text-white rounded-xl font-medium active:bg-blue-700 transition-colors disabled:opacity-50"
          >
            确认
          </button>
        )}
      </div>

      <style>{`
        @keyframes shake {
          0%, 100% { transform: translateX(0); }
          20% { transform: translateX(-8px); }
          40% { transform: translateX(8px); }
          60% { transform: translateX(-6px); }
          80% { transform: translateX(6px); }
        }
      `}</style>
    </div>
  );
}
