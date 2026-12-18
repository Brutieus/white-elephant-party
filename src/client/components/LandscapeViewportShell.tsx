import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import {
  isNativeFullscreenActive,
  requestBestFullscreen,
  setScreenOrientationPreference,
} from './FullscreenPrompt';

let activeLandscapeShellCount = 0;

interface ViewportRect {
  w: number;
  h: number;
  top: number;
  left: number;
}

function readVisualViewport(): ViewportRect {
  if (typeof window === 'undefined') {
    return { w: 1280, h: 720, top: 0, left: 0 };
  }
  const vv = window.visualViewport;
  if (vv) {
    return {
      w: Math.round(vv.width),
      h: Math.round(vv.height),
      top: Math.round(vv.offsetTop),
      left: Math.round(vv.offsetLeft),
    };
  }
  return {
    w: window.innerWidth,
    h: window.innerHeight,
    top: 0,
    left: 0,
  };
}

/**
 * Full-bleed Landscape Viewport Shell that eliminates mobile URL-bar squishing & clipping:
 * - Tracks `window.visualViewport` (`width`, `height`, `offsetTop`, `offsetLeft`) in real time so
 *   even when iPhone Safari shows a landscape URL/tab bar across the top, the stage sits strictly
 *   inside the visible unobstructed viewport without being cut off at the top or bottom!
 * - Whenever the visible landscape height is shorter than `660px` (e.g. `290px..430px` on mobile phones),
 *   uniformly scales a spacious `680px`-tall virtual landscape stage so buttons, avatars, inputs, and
 *   the top "White Elephant Gift Mayhem" plaque NEVER squish together or overlap!
 */
export function LandscapeViewportShell({
  active = true,
  enableAutoFullscreen = true,
  children,
}: {
  active?: boolean;
  enableAutoFullscreen?: boolean;
  children: ReactNode;
}) {
  const [vp, setVp] = useState<ViewportRect>(readVisualViewport);
  const [portraitLockDir, setPortraitLockDir] = useState<1 | -1>(1);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const updateVp = () => setVp(readVisualViewport());
    const onOrient = (e: DeviceOrientationEvent) => {
      const gamma = e.gamma ?? 0;
      if (window.innerWidth < window.innerHeight) {
        if (gamma > 22) setPortraitLockDir(-1);
        else if (gamma < -22) setPortraitLockDir(1);
      }
    };

    window.addEventListener('resize', updateVp);
    window.addEventListener('orientationchange', updateVp);
    window.visualViewport?.addEventListener('resize', updateVp);
    window.visualViewport?.addEventListener('scroll', updateVp);
    window.addEventListener('deviceorientation', onOrient, true);
    return () => {
      window.removeEventListener('resize', updateVp);
      window.removeEventListener('orientationchange', updateVp);
      window.visualViewport?.removeEventListener('resize', updateVp);
      window.visualViewport?.removeEventListener('scroll', updateVp);
      window.removeEventListener('deviceorientation', onOrient, true);
    };
  }, []);

  // Manage Android fullscreen landscape lock strictly while at least one LandscapeViewportShell is active.
  // When active becomes false or unmounts (e.g. entering a portrait mini-game), immediately unlock orientation!
  useEffect(() => {
    if (!active || typeof window === 'undefined') return;
    activeLandscapeShellCount += 1;

    const syncLandscapeLock = () => {
      if (isNativeFullscreenActive()) {
        void setScreenOrientationPreference('landscape');
      } else {
        // Store preference so tapping Fullscreen button locks landscape cleanly
        void setScreenOrientationPreference('landscape');
      }
    };
    syncLandscapeLock();

    document.addEventListener('fullscreenchange', syncLandscapeLock);
    document.addEventListener('webkitfullscreenchange', syncLandscapeLock);
    return () => {
      document.removeEventListener('fullscreenchange', syncLandscapeLock);
      document.removeEventListener('webkitfullscreenchange', syncLandscapeLock);
      activeLandscapeShellCount = Math.max(0, activeLandscapeShellCount - 1);
      if (activeLandscapeShellCount === 0) {
        void setScreenOrientationPreference('unlock');
      }
    };
  }, [active]);

  useEffect(() => {
    if (!active || !enableAutoFullscreen || typeof window === 'undefined') return;
    let tried = false;
    const attemptOnFirstTap = (ev: Event) => {
      if (tried) return;
      // Don't double-toggle if the user's very first tap IS the Fullscreen button itself
      const target = ev.target as HTMLElement | null;
      if (target?.closest?.('button')) return;
      // Don't re-enter/exit if already in native fullscreen
      if (isNativeFullscreenActive()) {
        tried = true;
        return;
      }
      tried = true;
      requestBestFullscreen('landscape').catch(() => {});
    };

    window.addEventListener('pointerdown', attemptOnFirstTap, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', attemptOnFirstTap);
    };
  }, [active, enableAutoFullscreen]);

  if (!active) {
    return (
      <div className="relative min-h-[100dvh] w-full overflow-x-hidden">
        <div className="relative min-h-[100dvh] w-full">{children}</div>
      </div>
    );
  }

  const isPortrait = vp.w < vp.h;
  const landW = Math.max(320, isPortrait ? vp.h : vp.w);
  const landH = Math.max(220, isPortrait ? vp.w : vp.h);

  // Uniform proportional scaling when mobile landscape height is short (e.g. phone with Safari URL bar open!)
  const TARGET_STAGE_H = 680;
  const uiScale = landH < TARGET_STAGE_H ? landH / TARGET_STAGE_H : 1;
  const virtualW = Math.round(landW / uiScale);
  const virtualH = Math.round(landH / uiScale);

  const outerStyle: CSSProperties = {
    position: 'fixed',
    top: `${vp.top}px`,
    left: `${vp.left}px`,
    width: `${vp.w}px`,
    height: `${vp.h}px`,
  };

  const rotateTransform = isPortrait
    ? portraitLockDir === 1
      ? 'rotate(90deg) '
      : 'rotate(-90deg) '
    : '';
  const scaleTransform = uiScale < 0.999 ? `scale(${uiScale})` : '';

  const innerStyle: CSSProperties = {
    width: `${virtualW}px`,
    height: `${virtualH}px`,
    transform: `${rotateTransform}${scaleTransform}`.trim() || undefined,
    transformOrigin: 'center center',
  };

  return (
    <div
      style={outerStyle}
      className="z-40 overflow-hidden bg-[#061224] flex items-center justify-center select-none"
    >
      <div style={innerStyle} className="relative shrink-0 overflow-hidden">
        {children}
      </div>
    </div>
  );
}
