import { useEffect, useState } from 'react';

export function useWakeLock(active: boolean) {
  const [locked, setLocked] = useState(false);

  useEffect(() => {
    if (!active || typeof navigator === 'undefined' || !('wakeLock' in navigator)) return;
    let sentinel: WakeLockSentinel | null = null;
    let cancelled = false;

    const requestLock = async () => {
      try {
        sentinel = await navigator.wakeLock.request('screen');
        if (!cancelled) setLocked(true);
        sentinel.addEventListener('release', () => {
          if (!cancelled) setLocked(false);
        });
      } catch {
        setLocked(false);
      }
    };

    requestLock();

    const onVisibility = () => {
      if (document.visibilityState === 'visible' && active) {
        requestLock();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibility);
      sentinel?.release().catch(() => {});
    };
  }, [active]);

  return locked;
}
