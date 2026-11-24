import { useEffect, useRef, useState } from 'react';
import { sfx } from '../../lib/sound';

interface Props {
  onScore: (score: number, finished?: boolean, eliminated?: boolean, statusText?: string) => void;
}

export function SantaToss({ onScore }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [score, setScore] = useState(0);
  const scoreRef = useRef(0);
  const dragStartRef = useRef<{ x: number; y: number; t: number } | null>(null);

  const stateRef = useRef({
    chimneyX: 160,
    chimneyDir: 2.3,
    santa: null as null | { x: number; y: number; vx: number; vy: number; scale: number },
    feedback: '',
    feedbackTimer: 0,
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    const W = 320;
    const H = 370;

    const loop = () => {
      const s = stateRef.current;
      ctx.clearRect(0, 0, W, H);

      // Night sky gradient
      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#0a1930');
      sky.addColorStop(1, '#1e3a5f');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H);

      // Moon & snowy rooftops
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(270, 50, 22, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#1e293b';
      ctx.fillRect(0, 125, W, 55);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 120, W, 10);

      // Moving chimney
      s.chimneyX += s.chimneyDir;
      if (s.chimneyX > W - 54 || s.chimneyX < 54) s.chimneyDir *= -1;

      const cx = s.chimneyX;
      ctx.fillStyle = '#991b1b';
      ctx.fillRect(cx - 28, 88, 56, 42);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(cx - 32, 82, 64, 10);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(cx - 20, 86, 40, 8);

      // Launch pad snowbank
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.ellipse(W / 2, H + 10, 200, 65, 0, Math.PI, Math.PI * 2);
      ctx.fill();

      // Update flying Santa
      if (s.santa) {
        s.santa.x += s.santa.vx;
        s.santa.y += s.santa.vy;
        s.santa.vy += 0.38; // gravity
        s.santa.scale = Math.max(0.45, s.santa.scale - 0.014);

        ctx.font = `${Math.round(44 * s.santa.scale)}px serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('🎅', s.santa.x, s.santa.y);

        // Check chimney score when falling near chimney rim
        if (s.santa.vy > 0 && Math.abs(s.santa.y - 96) < 22 && Math.abs(s.santa.x - cx) < 34) {
          scoreRef.current += 100;
          setScore(scoreRef.current);
          s.feedback = '+100 HO HO HO!';
          s.feedbackTimer = 40;
          s.santa = null;
          sfx.jingleChime();
          onScore(scoreRef.current, false, false, `${scoreRef.current} pts`);
        } else if (s.santa.y > H + 30 || s.santa.x < -30 || s.santa.x > W + 30) {
          s.feedback = 'MISS! Try again!';
          s.feedbackTimer = 28;
          s.santa = null;
          sfx.pop();
        }
      } else {
        // Resting Santa ready to flick
        ctx.font = '46px serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('🎅', W / 2, H - 48);
        ctx.fillStyle = 'rgba(255,255,255,0.65)';
        ctx.font = 'bold 12px sans-serif';
        ctx.fillText('SWIPE UP TO FLICK SANTA ↑', W / 2, H - 14);
      }

      if (s.feedbackTimer > 0) {
        s.feedbackTimer--;
        ctx.fillStyle = '#fde047';
        ctx.font = 'bold 18px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(s.feedback, W / 2, 195);
      }

      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [onScore]);

  const handleStart = (x: number, y: number) => {
    dragStartRef.current = { x, y, t: Date.now() };
  };

  const handleEnd = (x: number, y: number) => {
    const start = dragStartRef.current;
    dragStartRef.current = null;
    if (!start || stateRef.current.santa) return;
    const dx = x - start.x;
    const dy = start.y - y;
    if (dy < 18) return;
    const dt = Math.max(80, Math.min(450, Date.now() - start.t));
    const power = Math.min(17.5, Math.max(10.5, (dy / dt) * 24));
    const vx = Math.max(-7, Math.min(7, (dx / dt) * 14));
    stateRef.current.santa = { x: 160, y: 315, vx, vy: -power, scale: 1 };
    sfx.pop();
  };

  return (
    <div className="glass-card rounded-3xl p-4 text-center space-y-2">
      <div className="flex items-center justify-between text-xs font-extrabold text-amber-200 px-1">
        <span>Swipe up to land Santa in the chimney!</span>
        <span className="text-base text-amber-300">{score} pts</span>
      </div>
      <canvas
        ref={canvasRef}
        width={320}
        height={370}
        onPointerDown={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          handleStart(e.clientX - r.left, e.clientY - r.top);
        }}
        onPointerUp={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          handleEnd(e.clientX - r.left, e.clientY - r.top);
        }}
        className="mx-auto w-full max-w-[320px] rounded-2xl border-2 border-amber-300/40 touch-none cursor-grab active:cursor-grabbing"
      />
    </div>
  );
}
