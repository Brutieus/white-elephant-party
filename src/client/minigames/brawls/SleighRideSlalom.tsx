import { useEffect, useRef, useState } from 'react';
import { sfx } from '../../lib/sound';

interface Props {
  onScore: (score: number, finished?: boolean, eliminated?: boolean, statusText?: string) => void;
}

export function SleighRideSlalom({ onScore }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [score, setScore] = useState(0);
  const [crashed, setCrashed] = useState(false);
  const steerRef = useRef<number>(0); // -1 left, 0 straight, +1 right

  useEffect(() => {
    const onOrient = (e: DeviceOrientationEvent) => {
      if (typeof e.gamma === 'number') {
        if (e.gamma < -8) steerRef.current = -1;
        else if (e.gamma > 8) steerRef.current = 1;
        else steerRef.current = 0;
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') steerRef.current = -1;
      if (e.key === 'ArrowRight') steerRef.current = 1;
    };
    const onKeyUp = () => {
      steerRef.current = 0;
    };
    window.addEventListener('deviceorientation', onOrient);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('deviceorientation', onOrient);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 310;
    const H = 340;
    let raf = 0;
    let sleighX = W / 2;
    let ticks = 0;
    let bells = 0;
    let alive = true;

    const items: Array<{ x: number; y: number; kind: 'tree' | 'snowman' | 'bell' }> = [];

    const loop = () => {
      ticks++;
      ctx.clearRect(0, 0, W, H);

      // Snowy slope
      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, '#dbeafe');
      grad.addColorStop(1, '#f8fafc');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      // Speed tracks
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        const yOff = ((ticks * 5 + i * 90) % (H + 40)) - 20;
        ctx.beginPath();
        ctx.moveTo(40 + i * 75, yOff);
        ctx.lineTo(40 + i * 75, yOff + 25);
        ctx.stroke();
      }

      if (alive) {
        sleighX = Math.max(24, Math.min(W - 24, sleighX + steerRef.current * 4.4));

        // Spawn obstacles & gold bells
        if (ticks % 22 === 0) {
          const r = Math.random();
          items.push({
            x: 24 + Math.random() * (W - 48),
            y: -24,
            kind: r < 0.34 ? 'bell' : r < 0.7 ? 'tree' : 'snowman',
          });
        }

        const speed = Math.min(6.4, 3.2 + ticks * 0.0025);
        for (let i = items.length - 1; i >= 0; i--) {
          const it = items[i];
          it.y += speed;

          ctx.font = '28px serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(it.kind === 'bell' ? '🔔' : it.kind === 'tree' ? '🌲' : '⛄', it.x, it.y);

          if (Math.hypot(it.x - sleighX, it.y - (H - 52)) < 24) {
            if (it.kind === 'bell') {
              bells += 1;
              items.splice(i, 1);
              sfx.jingleChime();
            } else {
              alive = false;
              setCrashed(true);
              sfx.buzzer();
              const finalPts = Math.round(ticks / 2) + bells * 100;
              setScore(finalPts);
              onScore(finalPts, true, true, `CRASHED! (${bells} bells · ${finalPts} pts)`);
            }
          } else if (it.y > H + 30) {
            items.splice(i, 1);
          }
        }

        if (ticks % 12 === 0 && alive) {
          const pts = Math.round(ticks / 2) + bells * 100;
          setScore(pts);
          onScore(pts, false, false, `🔔 ${bells} bells · ${pts} pts`);
        }
      }

      // Draw Santa's Sleigh
      ctx.font = '34px serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(alive ? '🛷' : '💥', sleighX, H - 52);

      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [onScore]);

  return (
    <div className="glass-card rounded-3xl p-4 text-center space-y-3">
      <div className="flex justify-between text-xs font-extrabold text-amber-200 px-1">
        <span>{crashed ? '💥 SLEIGH CRASHED!' : 'Tilt phone or HOLD Left/Right!'}</span>
        <span className="text-amber-300">{score} pts</span>
      </div>

      <canvas
        ref={canvasRef}
        width={310}
        height={340}
        className="mx-auto w-full max-w-[310px] rounded-2xl border-2 border-amber-300/40"
      />

      <div className="grid grid-cols-2 gap-3 select-none">
        <button
          disabled={crashed}
          onPointerDown={() => (steerRef.current = -1)}
          onPointerUp={() => (steerRef.current = 0)}
          onPointerLeave={() => (steerRef.current = 0)}
          className="rounded-2xl bg-sky-500 py-4 font-extrabold text-sky-950 active:scale-95 disabled:opacity-40"
        >
          ⬅️ HOLD LEFT
        </button>
        <button
          disabled={crashed}
          onPointerDown={() => (steerRef.current = 1)}
          onPointerUp={() => (steerRef.current = 0)}
          onPointerLeave={() => (steerRef.current = 0)}
          className="rounded-2xl bg-sky-500 py-4 font-extrabold text-sky-950 active:scale-95 disabled:opacity-40"
        >
          HOLD RIGHT ➡️
        </button>
      </div>
    </div>
  );
}
