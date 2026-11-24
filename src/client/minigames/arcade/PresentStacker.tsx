import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ArrowDown } from 'lucide-react';
import { sfx } from '../../lib/sound';

interface Props {
  onScore: (score: number, finished?: boolean, eliminated?: boolean, statusText?: string) => void;
}

const COLS = 7;
const BOX_W = 40;
const BOX_H = 30;
const COLORS = ['#dc2626', '#059669', '#d97706', '#2563eb', '#9333ea'];

export function PresentStacker({ onScore }: Props) {
  const [showIntro, setShowIntro] = useState(true);
  const [height, setHeight] = useState(0);
  const [toppled, setToppled] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const gameRef = useRef({
    stackCols: [3], // base present at center column 3
    activeCol: 3,
    activeY: 20,
    speed: 2.2,
    toppled: false,
    score: 0,
  });

  useEffect(() => {
    const t = setTimeout(() => setShowIntro(false), 2100);
    return () => clearTimeout(t);
  }, []);

  const move = (delta: -1 | 1) => {
    if (showIntro || gameRef.current.toppled) return;
    gameRef.current.activeCol = Math.max(0, Math.min(COLS - 1, gameRef.current.activeCol + delta));
    sfx.pop();
  };

  const dropNow = () => {
    if (showIntro || gameRef.current.toppled) return;
    gameRef.current.speed = 11;
  };

  useEffect(() => {
    if (showIntro) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') move(-1);
      if (e.key === 'ArrowRight') move(1);
      if (e.key === 'ArrowDown' || e.key === ' ') dropNow();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showIntro]);

  useEffect(() => {
    if (showIntro) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = COLS * BOX_W; // 280
    const H = 310;
    let raf = 0;

    const drawPresent = (col: number, y: number, colorIdx: number) => {
      const x = col * BOX_W + 2;
      ctx.fillStyle = COLORS[colorIdx % COLORS.length];
      ctx.fillRect(x, y, BOX_W - 4, BOX_H - 2);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(x + (BOX_W - 4) / 2 - 3, y, 6, BOX_H - 2);
      ctx.fillRect(x, y + (BOX_H - 2) / 2 - 2, BOX_W - 4, 4);
    };

    const loop = () => {
      const g = gameRef.current;
      ctx.clearRect(0, 0, W, H);

      // Subtle column grid
      ctx.fillStyle = '#091b16';
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      for (let c = 1; c < COLS; c++) {
        ctx.beginPath();
        ctx.moveTo(c * BOX_W, 0);
        ctx.lineTo(c * BOX_W, H);
        ctx.stroke();
      }

      // Camera offset when tower grows tall
      const visibleBase = Math.max(0, g.stackCols.length - 6);
      const visibleStack = g.stackCols.slice(visibleBase);

      visibleStack.forEach((col, i) => {
        const y = H - (i + 1) * BOX_H;
        drawPresent(col, y, visibleBase + i);
      });

      const targetY = H - (visibleStack.length + 1) * BOX_H;

      if (!g.toppled) {
        g.activeY += g.speed;
        drawPresent(g.activeCol, g.activeY, g.stackCols.length);

        if (g.activeY >= targetY) {
          const topCol = g.stackCols[g.stackCols.length - 1];
          if (g.activeCol === topCol) {
            // Perfect stack!
            g.stackCols.push(g.activeCol);
            g.score = (g.stackCols.length - 1) * 100;
            setHeight(g.stackCols.length - 1);
            g.activeY = 12;
            g.activeCol = Math.floor(Math.random() * COLS);
            g.speed = Math.min(5.5, 2.2 + g.stackCols.length * 0.28);
            sfx.jingleChime();
            onScore(g.score, false, false, `Stack: ${g.stackCols.length - 1}`);
          } else {
            // Toppled!
            g.toppled = true;
            setToppled(true);
            sfx.buzzer();
            onScore(g.score, true, false, `Toppled at ${g.stackCols.length - 1}!`);
          }
        }
      }

      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [showIntro, onScore]);

  if (showIntro) {
    return (
      <div className="glass-card rounded-3xl p-7 text-center border-2 border-amber-400 animate-pulse">
        <div className="text-4xl mb-3">🎁</div>
        <div className="font-display text-xl font-extrabold text-amber-200 leading-snug">
          TAP LEFT OR RIGHT TO MOVE BOX ONE SPACE LEFT OR RIGHT TO STACK IT.
        </div>
      </div>
    );
  }

  return (
    <div className="glass-card rounded-3xl p-4 text-center space-y-3">
      <div className="flex justify-between text-xs font-extrabold text-amber-200 px-1">
        <span>{toppled ? '💥 TOWER TOPPLED!' : 'Align with the top gift!'}</span>
        <span className="text-amber-300">Height: {height} ({height * 100} pts)</span>
      </div>

      <canvas
        ref={canvasRef}
        width={COLS * BOX_W}
        height={310}
        className="mx-auto rounded-2xl border-2 border-amber-300/40"
      />

      <div className="grid grid-cols-3 gap-2">
        <button
          disabled={toppled}
          onClick={() => move(-1)}
          className="flex items-center justify-center gap-1 rounded-2xl bg-emerald-500 py-4 text-base font-extrabold text-emerald-950 active:scale-95 disabled:opacity-40"
        >
          <ChevronLeft className="h-6 w-6" /> LEFT
        </button>
        <button
          disabled={toppled}
          onClick={dropNow}
          className="flex items-center justify-center gap-1 rounded-2xl bg-amber-400 py-4 text-sm font-extrabold text-amber-950 active:scale-95 disabled:opacity-40"
        >
          <ArrowDown className="h-5 w-5" /> DROP
        </button>
        <button
          disabled={toppled}
          onClick={() => move(1)}
          className="flex items-center justify-center gap-1 rounded-2xl bg-emerald-500 py-4 text-base font-extrabold text-emerald-950 active:scale-95 disabled:opacity-40"
        >
          RIGHT <ChevronRight className="h-6 w-6" />
        </button>
      </div>
    </div>
  );
}
