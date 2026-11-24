import { useEffect, useState } from 'react';
import { Maximize2, Minimize2, X } from 'lucide-react';

function detectIsFullscreen(): boolean {
  if (typeof window === 'undefined') return false;
  if (document.fullscreenElement) return true;
  if (window.matchMedia && window.matchMedia('(display-mode: fullscreen)').matches) return true;
  // Detect browser F11 fullscreen on desktop/TV
  const hDiff = Math.abs(window.screen.height - window.innerHeight);
  const wDiff = Math.abs(window.screen.width - window.innerWidth);
  return hDiff <= 32 && wDiff <= 32;
}

export function useFullscreenStatus() {
  const [isFullscreen, setIsFullscreen] = useState(detectIsFullscreen);

  useEffect(() => {
    const check = () => setIsFullscreen(detectIsFullscreen());
    document.addEventListener('fullscreenchange', check);
    window.addEventListener('resize', check);
    return () => {
      document.removeEventListener('fullscreenchange', check);
      window.removeEventListener('resize', check);
    };
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // If browser blocks programmatic fullscreen, user can still press F11
    }
  };

  return { isFullscreen, toggleFullscreen };
}

export function FullscreenPrompt() {
  const { isFullscreen, toggleFullscreen } = useFullscreenStatus();
  const [dismissed, setDismissed] = useState(false);

  if (isFullscreen || dismissed) return null;

  return (
    <div className="hidden md:flex fixed bottom-3 right-3 z-50 items-center gap-2 rounded-full bg-[#071923]/92 border border-amber-300/50 pl-3.5 pr-2 py-1.5 text-xs font-bold text-amber-100 shadow-[0_8px_24px_rgba(0,0,0,0.55)] backdrop-blur-md">
      <button
        onClick={toggleFullscreen}
        className="inline-flex items-center gap-1.5 hover:text-amber-300 transition"
      >
        <Maximize2 className="h-3.5 w-3.5 text-amber-300" />
        <span>
          Press <kbd className="rounded bg-amber-400/25 border border-amber-300/50 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-200">F11</kbd> for Fullscreen TV
        </span>
      </button>
      <button
        onClick={() => setDismissed(true)}
        aria-label="Dismiss fullscreen tip"
        className="rounded-full p-1 text-amber-200/60 hover:bg-white/10 hover:text-white"
      >
        <X className="h-3 w-3" />
      </button>
    </div>
  );
}

export function FullscreenToggleButton() {
  const { isFullscreen, toggleFullscreen } = useFullscreenStatus();
  return (
    <button
      onClick={toggleFullscreen}
      title={isFullscreen ? 'Exit Fullscreen (F11)' : 'Fullscreen TV Mode (F11)'}
      className="hidden md:inline-flex items-center gap-1.5 rounded-xl bg-white/10 border border-white/20 px-2.5 py-1.5 text-xs font-bold text-amber-100 hover:bg-white/15"
    >
      {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
      <span>{isFullscreen ? 'Exit Full' : 'F11 Full'}</span>
    </button>
  );
}
