import { useEffect, useRef, useState } from 'react';

interface StudyTimerProps {
  durationMs?: number;
  warningThresholdMs?: number;
  onExpire: () => void;
}

export function StudyTimer({
  durationMs = 15_000,
  warningThresholdMs = 5_000,
  onExpire,
}: StudyTimerProps) {
  const [remainingMs, setRemainingMs] = useState<number>(durationMs);
  const onExpireRef = useRef(onExpire);
  const expiredRef = useRef(false);

  // همگام نگه داشتن آخرین مرجع callback بدون ریست شدن تایمر
  useEffect(() => {
    onExpireRef.current = onExpire;
  }, [onExpire]);

  useEffect(() => {
    const deadline = Date.now() + durationMs;
    expiredRef.current = false;

    const tick = () => {
      const left = Math.max(0, deadline - Date.now());
      setRemainingMs(left);

      if (left <= 0 && !expiredRef.current) {
        expiredRef.current = true;
        window.clearInterval(intervalId);
        onExpireRef.current();
      }
    };

    const intervalId = window.setInterval(tick, 100);

    const handleVisibilityChange = () => {
      if (!document.hidden) {
        tick();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', tick);

    // پاک‌سازی کامل تایمر و رویدادها هنگام تعویض کارت یا خروج از صفحه
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', tick);
    };
  }, [durationMs]);

  const remainingSeconds = Math.ceil(remainingMs / 1000);
  const progressPercent = Math.max(
    0,
    Math.min(100, (remainingMs / durationMs) * 100)
  );
  const isWarning = remainingMs <= warningThresholdMs;

  return (
    <div
      className={`timer-wrapper ${isWarning ? 'timer-warning' : ''}`}
      role="timer"
      aria-live={isWarning ? 'assertive' : 'off'}
    >
      <div className="row-between">
        <span className="field-hint">زمان باقی‌مانده این کارت</span>
        <span className="timer-text">
          {remainingSeconds} ثانیه
          {isWarning && remainingSeconds > 0 ? ' — عجله کنید!' : ''}
        </span>
      </div>
      <div className="timer-track" aria-hidden="true">
        <div
          className="timer-fill"
          style={{ width: `${progressPercent}%` }}
        />
      </div>
    </div>
  );
}