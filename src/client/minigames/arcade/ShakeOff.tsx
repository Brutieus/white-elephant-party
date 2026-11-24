import { useEffect, useRef, useState } from 'react';
import { sfx } from '../../lib/sound';

interface Props {
  onScore: (score: number, finished?: boolean, eliminated?: boolean, statusText?: string) => void;
}

export function ShakeOff({ onScore }: Props) {
  const [shakes, setShakes] = useState(0);
  const [sensorActive, setSensorActive] = useState(false);
  const countRef = useRef(0);
  const lastPeakRef = useRef(0);

  const registerShake = (amount = 1) => {
    countRef.current += amount;
    setShakes(countRef.current);
    if (countRef.current % 3 === 0) sfx.pop();
    onScore(countRef.current * 10, false, false, `${countRef.current} shakes 🔔`);
  };

  useEffect(() => {
    const onMotion = (e: DeviceMotionEvent) => {
      const acc = e.accelerationIncludingGravity || e.acceleration;
      if (!acc) return;
      const mag = Math.hypot(acc.x || 0, acc.y || 0, acc.z || 0);
      const now = Date.now();
      if (mag > 19 && now - lastPeakRef.current > 110) {
        lastPeakRef.current = now;
        setSensorActive(true);
        registerShake(1);
      }
    };
    window.addEventListener('devicemotion', onMotion);
    return () => window.removeEventListener('devicemotion', onMotion);
  }, []);

  const requestIOSMotion = async () => {
    const dm = DeviceMotionEvent as unknown as { requestPermission?: () => Promise<string> };
    if (typeof dm?.requestPermission === 'function') {
      try {
        const res = await dm.requestPermission();
        if (res === 'granted') setSensorActive(true);
      } catch {
        // fallback button still works
      }
    }
  };

  return (
    <div className="glass-card rounded-3xl p-5 text-center space-y-4">
      <div className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
        {sensorActive ? '📱 Accelerometer Active — SHAKE LIKE CRAZY!' : 'Shake Your Phone OR Mash the Bell!'}
      </div>

      <div className="font-display text-6xl font-extrabold text-amber-200 tabular-nums">
        {shakes}
      </div>

      <button
        onPointerDown={() => registerShake(1)}
        className="w-full rounded-3xl bg-gradient-to-br from-amber-400 via-yellow-300 to-orange-500 py-10 text-2xl font-extrabold text-amber-950 shadow-[0_0_30px_rgba(251,191,36,0.5)] active:scale-95 transition select-none"
      >
        🔔 SHAKE / TAP FAST!
      </button>

      {!sensorActive && (
        <button
          onClick={requestIOSMotion}
          className="text-xs font-bold underline text-amber-200/80"
        >
          Enable Phone Motion Sensor (iOS)
        </button>
      )}
    </div>
  );
}
