import { useEffect, useRef, useState } from 'react';
import { Trash2, Send } from 'lucide-react';
import type { ClientMessage, MiniGameState } from '../../../shared/types';
import { sfx } from '../../lib/sound';

interface Props {
  mg: MiniGameState;
  myPlayerId: string;
  send: (msg: ClientMessage) => void;
}

const COLORS = ['#111827', '#dc2626', '#16a34a', '#2563eb', '#d97706', '#9333ea'];

export function DrawingChallenge({ mg, myPlayerId, send }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const [color, setColor] = useState(COLORS[0]);
  const [submitted, setSubmitted] = useState(Boolean(mg.finished[myPlayerId]));

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
  }, []);

  const getPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * e.currentTarget.width,
      y: ((e.clientY - r.top) / r.height) * e.currentTarget.height,
    };
  };

  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (submitted) return;
    const c = canvasRef.current;
    const ctx = c?.getContext('2d');
    if (!ctx) return;
    drawingRef.current = true;
    const p = getPos(e);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.strokeStyle = color;
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  };

  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || submitted) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const p = getPos(e);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  };

  const onUp = () => {
    drawingRef.current = false;
  };

  const clearCanvas = () => {
    const c = canvasRef.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
  };

  const submitDrawing = () => {
    const c = canvasRef.current;
    if (!c) return;
    const dataUrl = c.toDataURL('image/jpeg', 0.6);
    setSubmitted(true);
    sfx.jingleChime();
    send({ type: 'mg-submit', value: dataUrl });
  };

  return (
    <div className="glass-card rounded-3xl p-4 space-y-3 text-center">
      <div>
        <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">Draw This Word:</div>
        <div className="font-display text-xl font-extrabold text-white">{mg.prompt}</div>
      </div>

      {submitted ? (
        <div className="rounded-2xl bg-emerald-500/20 border border-emerald-400 p-6 font-extrabold text-emerald-100">
          🎨 Drawing Sent to the Host TV! Get ready for the room vote!
        </div>
      ) : (
        <>
          <canvas
            ref={canvasRef}
            width={300}
            height={250}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerLeave={onUp}
            className="mx-auto w-full max-w-[300px] rounded-2xl bg-white border-2 border-amber-300/50 touch-none cursor-crosshair"
          />

          <div className="flex items-center justify-between gap-2">
            <div className="flex gap-1.5">
              {COLORS.map((col) => (
                <button
                  key={col}
                  onClick={() => setColor(col)}
                  style={{ backgroundColor: col }}
                  className={`h-7 w-7 rounded-full border-2 ${
                    color === col ? 'border-amber-300 scale-115' : 'border-white/40'
                  }`}
                />
              ))}
            </div>
            <button
              onClick={clearCanvas}
              className="rounded-xl bg-white/10 p-2 text-amber-100 hover:bg-white/20"
              title="Clear"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>

          <button
            onClick={submitDrawing}
            className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-3.5 font-extrabold text-emerald-950 shadow-lg"
          >
            <Send className="h-4 w-4" /> Send Drawing to TV!
          </button>
        </>
      )}
    </div>
  );
}
