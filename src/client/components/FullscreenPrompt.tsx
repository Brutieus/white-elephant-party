import { useEffect, useState } from 'react';
import { Maximize2, Minimize2, Share, Smartphone, X } from 'lucide-react';

function isIOSPhoneOrPod(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /iPhone|iPod/i.test(ua);
}

function isStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = navigator as Navigator & { standalone?: boolean };
  if (nav.standalone === true) return true;
  if (window.matchMedia?.('(display-mode: fullscreen)').matches) return true;
  if (window.matchMedia?.('(display-mode: standalone)').matches) return true;
  return false;
}

function detectIsFullscreen(): boolean {
  if (typeof window === 'undefined') return false;
  const doc = document as Document & { webkitFullscreenElement?: Element | null };
  if (document.fullscreenElement || doc.webkitFullscreenElement) return true;
  if (isStandaloneMode()) return true;
  // Detect browser F11 fullscreen on desktop/TV (skip on mobile where screen.height differs by orientation)
  if (!isIOSPhoneOrPod() && window.innerWidth >= 1024) {
    const hDiff = Math.abs(window.screen.height - window.innerHeight);
    const wDiff = Math.abs(window.screen.width - window.innerWidth);
    return hDiff <= 32 && wDiff <= 32;
  }
  return false;
}

export type ScreenOrientationPreference = 'landscape' | 'portrait' | 'unlock';

let activeOrientationPreference: ScreenOrientationPreference = 'unlock';

export function isNativeFullscreenActive(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as Document & { webkitFullscreenElement?: Element | null };
  return Boolean(document.fullscreenElement || doc.webkitFullscreenElement);
}

export function getActiveOrientationPreference(): ScreenOrientationPreference {
  return activeOrientationPreference;
}

export async function setScreenOrientationPreference(
  pref: ScreenOrientationPreference
): Promise<void> {
  activeOrientationPreference = pref;
  if (typeof window === 'undefined') return;
  try {
    const scrOrient = (
      screen as unknown as {
        orientation?: {
          lock?: (m: string) => Promise<void>;
          unlock?: () => void;
        };
      }
    ).orientation;
    if (!scrOrient) return;

    if (pref === 'unlock') {
      scrOrient.unlock?.();
      return;
    }

    if (scrOrient.lock) {
      if (pref === 'portrait') {
        // Release any previous landscape lock first, then request portrait (fallback to unlock if browser blocks portrait lock)
        try {
          scrOrient.unlock?.();
        } catch {
          // Ignore unlock errors
        }
        await scrOrient.lock('portrait').catch(async () => {
          await scrOrient.lock?.('portrait-primary').catch(() => {
            try {
              scrOrient.unlock?.();
            } catch {
              // Ignore
            }
          });
        });
      } else {
        await scrOrient.lock('landscape').catch(() => {});
      }
    }
  } catch {
    // Ignore orientation lock restriction (e.g. iOS Safari or desktop browsers)
  }
}

export async function requestBestFullscreen(
  preferredOrientation?: ScreenOrientationPreference
): Promise<'entered' | 'exited' | 'ios-unsupported'> {
  if (typeof window === 'undefined') return 'ios-unsupported';
  const doc = document as Document & {
    webkitFullscreenElement?: Element | null;
    webkitExitFullscreen?: () => Promise<void> | void;
  };
  const docEl = document.documentElement as HTMLElement & {
    webkitRequestFullscreen?: () => Promise<void> | void;
  };

  try {
    if (document.fullscreenElement || doc.webkitFullscreenElement) {
      await setScreenOrientationPreference('unlock');
      if (document.exitFullscreen) await document.exitFullscreen();
      else if (doc.webkitExitFullscreen) await doc.webkitExitFullscreen();
      return 'exited';
    }

    if (docEl.requestFullscreen) {
      await docEl.requestFullscreen({ navigationUI: 'hide' });
      const targetOrientation = preferredOrientation ?? activeOrientationPreference;
      if (targetOrientation !== 'unlock') {
        await setScreenOrientationPreference(targetOrientation);
      }
      return 'entered';
    }

    if (docEl.webkitRequestFullscreen) {
      await docEl.webkitRequestFullscreen();
      return 'entered';
    }
  } catch {
    // Browser blocked or iPhone Safari lacks Fullscreen API on non-video elements
  }

  // Nudge scroll for iOS Safari toolbar collapse
  try {
    window.scrollTo(0, 1);
  } catch {
    // Ignore
  }
  return 'ios-unsupported';
}

export function useFullscreenStatus() {
  const [isFullscreen, setIsFullscreen] = useState(detectIsFullscreen);
  const [showIosGuide, setShowIosGuide] = useState(false);

  useEffect(() => {
    const check = () => setIsFullscreen(detectIsFullscreen());
    document.addEventListener('fullscreenchange', check);
    document.addEventListener('webkitfullscreenchange', check);
    window.addEventListener('resize', check);
    return () => {
      document.removeEventListener('fullscreenchange', check);
      document.removeEventListener('webkitfullscreenchange', check);
      window.removeEventListener('resize', check);
    };
  }, []);

  const toggleFullscreen = async () => {
    const result = await requestBestFullscreen();
    if (result === 'ios-unsupported' && !isStandaloneMode()) {
      setShowIosGuide(true);
    }
    setIsFullscreen(detectIsFullscreen());
  };

  return { isFullscreen, toggleFullscreen, showIosGuide, setShowIosGuide };
}

export function FullscreenPrompt() {
  const { isFullscreen, toggleFullscreen } = useFullscreenStatus();
  const [dismissed, setDismissed] = useState(false);

  if (isFullscreen || dismissed) return null;

  return (
    <div className="hidden lg:flex fixed top-[96px] right-4 z-50 items-center gap-2 rounded-full bg-[#1a0c05]/92 border-2 border-amber-300/60 pl-3.5 pr-2 py-1 text-xs font-extrabold text-amber-100 shadow-[0_8px_24px_rgba(0,0,0,0.65)] backdrop-blur-md">
      <button
        type="button"
        onClick={toggleFullscreen}
        className="inline-flex items-center gap-1.5 hover:text-amber-300 transition cursor-pointer"
      >
        <Maximize2 className="h-4 w-4 text-amber-300" />
        <span>
          Click or Press{' '}
          <kbd className="rounded bg-amber-400/25 border border-amber-300/50 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-200">
            F11
          </kbd>{' '}
          for Fullscreen TV
        </span>
      </button>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="Dismiss fullscreen tip"
        className="rounded-full p-1 text-amber-200/70 hover:bg-white/10 hover:text-white cursor-pointer"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

/**
 * Prominent, Easy-to-See Fullscreen Button visible on ALL devices (Apple iPhones, Android, Tablets, & TVs)!
 * Includes an instant 1-step Apple iPhone Safari URL-Bar Hiding Guide whenever iOS blocks browser-tab Fullscreen.
 */
export function FullscreenToggleButton({ compact = false }: { compact?: boolean }) {
  const { isFullscreen, toggleFullscreen, showIosGuide, setShowIosGuide } = useFullscreenStatus();

  if (isStandaloneMode()) return null;

  return (
    <>
      <button
        type="button"
        onClick={toggleFullscreen}
        title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
        className={`inline-flex items-center gap-2 rounded-2xl bg-gradient-to-b from-[#4e240e]/95 to-[#281105]/95 border-2 border-amber-300/80 font-extrabold text-amber-50 shadow-[0_8px_20px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,235,190,0.4)] hover:from-[#632e12] hover:to-[#361707] active:scale-95 transition cursor-pointer backdrop-blur-xs ${
          compact ? 'px-3 py-1.5 text-xs sm:text-sm' : 'px-3.5 py-2 sm:px-4 sm:py-2.5 text-xs sm:text-sm lg:text-base'
        }`}
      >
        {isFullscreen ? (
          <Minimize2 className="h-4 w-4 sm:h-5 sm:w-5 text-amber-300 shrink-0" />
        ) : (
          <Maximize2 className="h-4 w-4 sm:h-5 sm:w-5 text-amber-300 shrink-0" />
        )}
        <span>{isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}</span>
      </button>

      {showIosGuide && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/72 backdrop-blur-xs p-4"
          onClick={() => setShowIosGuide(false)}
        >
          <div
            className="relative w-full max-w-[440px] rounded-3xl bg-gradient-to-b from-[#431e0c] to-[#230e04] border-[3px] border-amber-300/85 p-5 text-left text-amber-50 shadow-[0_24px_60px_rgba(0,0,0,0.85)]"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setShowIosGuide(false)}
              aria-label="Close"
              className="absolute top-3 right-3 rounded-full bg-white/10 p-1.5 text-amber-200 hover:bg-white/20 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-2.5 font-display text-xl font-black text-amber-200">
              <Smartphone className="h-5 w-5 text-amber-300 shrink-0" />
              <span>Hide URL Bar on iPhone</span>
            </div>

            <p className="mt-2 text-xs sm:text-sm text-amber-100/90 leading-snug">
              Apple blocks web buttons from hiding Safari’s address bar automatically, so use either quick iPhone step:
            </p>

            <div className="mt-3 space-y-2 text-xs sm:text-sm">
              <div className="rounded-2xl bg-black/35 border border-amber-300/35 px-3.5 py-2.5">
                <span className="font-black text-amber-300">Option 1 (Instant in Safari):</span> Tap{' '}
                <span className="inline-block rounded bg-white/15 px-1.5 py-0.5 font-black text-white">
                  aA
                </span>{' '}
                or the{' '}
                <span className="inline-block rounded bg-white/15 px-1.5 py-0.5 font-black text-white">
                  ⊞
                </span>{' '}
                icon in Safari’s address bar and tap{' '}
                <span className="font-black text-emerald-300">“Hide Toolbar”</span>.
              </div>

              <div className="rounded-2xl bg-black/35 border border-amber-300/35 px-3.5 py-2.5">
                <span className="font-black text-amber-300">Option 2 (100% Fullscreen App):</span> Tap{' '}
                <Share className="inline h-3.5 w-3.5 text-sky-300 -mt-0.5" />{' '}
                <span className="font-black text-white">Share</span> →{' '}
                <span className="font-black text-emerald-300">“Add to Home Screen”</span> to launch with zero URL bar!
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowIosGuide(false)}
              className="mt-4 w-full rounded-2xl bg-gradient-to-b from-emerald-400 to-emerald-600 py-2 text-sm font-black text-emerald-950 shadow cursor-pointer active:scale-98"
            >
              Got It!
            </button>
          </div>
        </div>
      )}
    </>
  );
}
