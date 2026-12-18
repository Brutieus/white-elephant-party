import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Clock, Mountain, RotateCw, Smartphone, Trophy } from 'lucide-react';
import type { ClientMessage, MiniGameState, RoomState } from '../../../shared/types';
import { sfx } from '../../lib/sound';
import { MiniGameStartModal } from '../../components/MiniGameStartModal';

interface Props {
  state: RoomState;
  mg: MiniGameState | null; // null during 7s 'game-announce' Bonus Card window!
  myPlayerId: string;
  send: (msg: ClientMessage) => void;
  saboteurClass?: string;
  embedded?: boolean;
}

const SLALOM_RULES = [
  {
    icon: '',
    iconSrc: '/art/slalom-snowman.png',
    title: 'Landscape Tilt Steering',
    desc: 'Hold your phone sideways and tilt left & right to carve your Snowman down the hill!',
  },
  {
    icon: '',
    iconSrc: '/art/slalom-bell.png',
    title: 'Distance + Gold Bells',
    desc: '30s endless downhill run! Score +1 pt per meter traveled and +35 pts for every floating bell!',
  },
  {
    icon: '',
    iconSrc: '/art/slalom-tree.png',
    extraIconSrc: '/art/slalom-rock.png',
    title: '70% Slowdown Penalty',
    desc: 'No lives lost — hitting a tree or rock flashes you ghost-transparent for 1s and slows speed by 70%!',
  },
];

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function SleighRideSlalom({
  state,
  mg,
  myPlayerId,
  send,
  saboteurClass = '',
  embedded = false,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sendRef = useRef(send);
  sendRef.current = send;

  const [score, setScore] = useState(0);
  const [meters, setMeters] = useState(0);
  const [bells, setBells] = useState(0);
  const [secsLeft, setSecsLeft] = useState(30);
  const [resultsSecsLeft, setResultsSecsLeft] = useState(10);
  const [needsIosPermission, setNeedsIosPermission] = useState(false);

  // Viewport dimensions to enforce true 16:9 Landscape on phones even when iOS Portrait Lock is ON!
  const [vp, setVp] = useState<{ w: number; h: number }>(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 844,
    h: typeof window !== 'undefined' ? window.innerHeight : 390,
  }));
  // When phone is Portrait-Locked (`vp.w < vp.h`), track whether user turned phone CCW (`1` -> rotate(90deg)) or CW (`-1` -> rotate(-90deg))
  const [portraitLockDir, setPortraitLockDir] = useState<1 | -1>(1);
  const portraitLockDirRef = useRef<1 | -1>(1);
  portraitLockDirRef.current = portraitLockDir;

  // Live normalized steering input: -1.0 (full left) .. 0.0 (straight) .. +1.0 (full right)
  const tiltSteerRef = useRef<number>(0);
  const hasTiltSignalRef = useRef<boolean>(false);
  const keySteerRef = useRef<number>(0);
  const touchSteerRef = useRef<number>(0);

  const isAnnounceLock = state.phase === 'game-announce';
  const introStage = isAnnounceLock ? 'ready' : mg?.introStage || 'active';
  const isPlayingActive = !isAnnounceLock && mg?.stage === 'playing' && introStage === 'active';
  const isResults = !isAnnounceLock && mg?.stage === 'results';

  const forceCssLandscape = !embedded && vp.w < vp.h;

  useEffect(() => {
    sfx.preloadBellSamples();
    setScore(0);
    setMeters(0);
    setBells(0);
    setSecsLeft(30);
  }, [mg?.seed]);

  // Track viewport resize & orientation changes
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const updateVp = () => {
      setVp({ w: window.innerWidth, h: window.innerHeight });
    };
    window.addEventListener('resize', updateVp);
    window.addEventListener('orientationchange', updateVp);
    return () => {
      window.removeEventListener('resize', updateVp);
      window.removeEventListener('orientationchange', updateVp);
    };
  }, []);

  // Detect iOS permission gate & attempt landscape lock when supported
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const dor = window.DeviceOrientationEvent as unknown as
      | { requestPermission?: () => Promise<string> }
      | undefined;
    const dm = window.DeviceMotionEvent as unknown as
      | { requestPermission?: () => Promise<string> }
      | undefined;
    if (
      typeof dor?.requestPermission === 'function' ||
      typeof dm?.requestPermission === 'function'
    ) {
      setNeedsIosPermission(true);
    }
  }, []);

  const unlockSensorsAndLandscape = useCallback(async () => {
    if (typeof window === 'undefined') return;
    try {
      const scrOrient = (screen as unknown as { orientation?: { lock?: (m: string) => Promise<void> } })
        .orientation;
      if (scrOrient?.lock) {
        scrOrient.lock('landscape').catch(() => {});
      }
    } catch {
      // iOS Safari ignores screen.orientation.lock; our CSS auto-landscape handles it seamlessly!
    }

    const dor = window.DeviceOrientationEvent as unknown as
      | { requestPermission?: () => Promise<string> }
      | undefined;
    const dm = window.DeviceMotionEvent as unknown as
      | { requestPermission?: () => Promise<string> }
      | undefined;
    try {
      if (typeof dor?.requestPermission === 'function') {
        const res = await dor.requestPermission();
        if (res === 'granted') setNeedsIosPermission(false);
      }
      if (typeof dm?.requestPermission === 'function') {
        const res = await dm.requestPermission();
        if (res === 'granted') setNeedsIosPermission(false);
      }
    } catch {
      // Touch fallback remains active if user declined permission
    }
  }, []);

  // Attach landscape-aware DeviceOrientation + Keyboard listeners immediately on mount
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const getScreenAngle = (): number => {
      if (typeof screen !== 'undefined' && screen.orientation && typeof screen.orientation.angle === 'number') {
        return screen.orientation.angle;
      }
      const winOrient = (window as unknown as { orientation?: number }).orientation;
      return typeof winOrient === 'number' ? winOrient : 0;
    };

    const onDeviceOrientation = (e: DeviceOrientationEvent) => {
      if (e.beta === null && e.gamma === null) return;
      setNeedsIosPermission(false);
      hasTiltSignalRef.current = true;

      const beta = e.beta ?? 0; // -180..180 (roll around portrait X-axis -> primary steering in landscape!)
      const gamma = e.gamma ?? 0; // -90..90
      const angle = ((getScreenAngle() % 360) + 360) % 360;

      let tiltDeg = 0;
      if (window.innerWidth > window.innerHeight) {
        tiltDeg = angle === 270 ? -beta : beta;
      } else {
        if (gamma > 22 && portraitLockDirRef.current !== -1) {
          portraitLockDirRef.current = -1;
          setPortraitLockDir(-1);
        } else if (gamma < -22 && portraitLockDirRef.current !== 1) {
          portraitLockDirRef.current = 1;
          setPortraitLockDir(1);
        }

        if (Math.abs(gamma) > 15 || Math.abs(beta) < 55) {
          tiltDeg = portraitLockDirRef.current === 1 ? beta : -beta;
        } else {
          tiltDeg = gamma;
        }
      }

      // Small 1.6° deadzone around level; full crisp steering at ±21° tilt!
      const absDeg = Math.abs(tiltDeg);
      if (absDeg < 1.6) {
        tiltSteerRef.current = 0;
      } else {
        const sign = tiltDeg >= 0 ? 1 : -1;
        const norm = Math.min(1, (absDeg - 1.6) / 19.5);
        tiltSteerRef.current = sign * norm;
      }
    };

    const downKeys = new Set<string>();
    const syncKeys = () => {
      const left = downKeys.has('ArrowLeft') || downKeys.has('a') || downKeys.has('A');
      const right = downKeys.has('ArrowRight') || downKeys.has('d') || downKeys.has('D');
      keySteerRef.current = (right ? 1 : 0) - (left ? 1 : 0);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (['ArrowLeft', 'ArrowRight', 'a', 'A', 'd', 'D'].includes(e.key)) {
        downKeys.add(e.key);
        syncKeys();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (downKeys.delete(e.key)) {
        syncKeys();
      }
    };

    window.addEventListener('deviceorientation', onDeviceOrientation, true);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('deviceorientation', onDeviceOrientation, true);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  // Clock-skew-proof 30s countdown
  useEffect(() => {
    if (!isPlayingActive) return;
    sfx.countdownGo();
    const totalMs = mg?.gameDurationMs || 30000;
    const startedPerf = performance.now();
    setSecsLeft(Math.ceil(totalMs / 1000));
    const id = setInterval(() => {
      const rem = Math.max(0, totalMs - (performance.now() - startedPerf));
      setSecsLeft(Math.ceil(rem / 1000));
    }, 100);
    return () => clearInterval(id);
  }, [isPlayingActive, mg?.gameDurationMs]);

  // 10s results countdown
  useEffect(() => {
    if (!isResults) return;
    if (mg?.winnerId === myPlayerId) sfx.fanfare();
    const totalMs = mg?.resultsDurationMs || 10000;
    const startedPerf = performance.now();
    setResultsSecsLeft(Math.ceil(totalMs / 1000));
    const id = setInterval(() => {
      const rem = Math.max(0, totalMs - (performance.now() - startedPerf));
      setResultsSecsLeft(Math.ceil(rem / 1000));
    }, 150);
    return () => clearInterval(id);
  }, [isResults, mg?.winnerId, mg?.resultsDurationMs, myPlayerId]);

  // ==================== 60FPS 3D PERSPECTIVE DOWNHILL SNOWMAN SLED ENGINE ====================
  useEffect(() => {
    if (!isPlayingActive) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const W = Math.max(360, Math.round(canvas.clientWidth || rect.width || 800));
    const H = Math.max(220, Math.round(canvas.clientHeight || rect.height || 450));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = W * dpr;
    canvas.height = H * dpr;

    const bgImg = new Image();
    bgImg.src = '/art/slalom-valley-bg.jpg';
    const snowmanImg = new Image();
    snowmanImg.src = '/art/slalom-snowman.png';
    const treeImg = new Image();
    treeImg.src = '/art/slalom-tree.png';
    const rockImg = new Image();
    rockImg.src = '/art/slalom-rock.png';
    const bellImg = new Image();
    bellImg.src = '/art/slalom-bell.png';

    const rng = mulberry32((mg?.seed || 42424) ^ 0x51a10ce5);

    interface SlopeEntity {
      id: number;
      kind: 'tree' | 'rock' | 'bell' | 'scenery-tree';
      /** Lateral slope position: playable run is -1.06..+1.06; outer alpine snowbanks sit at ±1.20..±1.95 */
      laneX: number;
      /** Normalized depth along hill: 0.0 = upper snow ridge crest, 0.84 = snowman sled plane, 1.15 = past camera */
      z: number;
      collected?: boolean;
      bobPhase: number;
    }

    /** 3D surface snow mounds, powder drifts & snow streaks locked 1:1 to `z` so the snow ground visibly glides! */
    interface GroundPatch {
      kind: 'mogul' | 'streak' | 'sparkle';
      laneX: number;
      z: number;
      widthScale: number;
    }

    /** Live twin sled-runner ruts carved into the moving snow behind the snowman! */
    interface CarvedRutPoint {
      laneX: number;
      z: number;
    }

    interface SnowSpray {
      x: number;
      y: number;
      vx: number;
      vy: number;
      r: number;
      alpha: number;
      color: string;
    }

    interface FloatingPopup {
      x: number;
      y: number;
      text: string;
      color: string;
      alpha: number;
      vy: number;
    }

    const entities: SlopeEntity[] = [];
    const groundPatches: GroundPatch[] = [];
    const carvedRuts: CarvedRutPoint[] = [];
    const sprays: SnowSpray[] = [];
    const popups: FloatingPopup[] = [];
    let nextEntityId = 1;

    // Pre-populate moving snow ground patches from ridge (`z = 0.02`) to foreground (`z = 1.05`)
    for (let g = 0; g < 44; g++) {
      const zInit = 0.02 + (g / 44) * 1.04;
      groundPatches.push({
        kind: g % 3 === 0 ? 'mogul' : g % 3 === 1 ? 'streak' : 'sparkle',
        laneX: (rng() - 0.5) * 3.1,
        z: zInit,
        widthScale: 0.75 + rng() * 0.65,
      });
    }

    // Pre-populate the hill at GO so trees, rocks, and floating gold bells are immediately planted on the slope!
    for (let initStep = 0; initStep < 16; initStep++) {
      const zInit = 0.04 + (initStep / 16) * 0.64;
      // Both left & right alpine pine forest borders planted in the moving snowbanks
      entities.push({
        id: nextEntityId++,
        kind: 'scenery-tree',
        laneX: -1 * (1.22 + rng() * 0.58),
        z: zInit,
        bobPhase: 0,
      });
      entities.push({
        id: nextEntityId++,
        kind: 'scenery-tree',
        laneX: 1.22 + rng() * 0.58,
        z: Math.min(0.7, zInit + 0.025),
        bobPhase: 0,
      });
      if (initStep % 3 === 1 && zInit < 0.58) {
        entities.push({
          id: nextEntityId++,
          kind: 'bell',
          laneX: (rng() - 0.5) * 1.3,
          z: zInit,
          bobPhase: rng() * Math.PI * 2,
        });
      } else if (initStep % 2 === 0 && zInit < 0.54) {
        entities.push({
          id: nextEntityId++,
          kind: rng() < 0.55 ? 'tree' : 'rock',
          laneX: (rng() - 0.5) * 1.72,
          z: zInit,
          bobPhase: 0,
        });
      }
    }

    // Player & 30s Endless Run State
    let playerLaneX = 0; // -1.04 .. +1.04
    let smoothedSteer = 0;
    let ghostTimerSec = 0; // 1.0s flash + transparent pass-through + 70% speed penalty!
    let distMetersFloat = 0;
    let worldZScroll = 0; // Continuous z-scroll accumulator locked 1:1 with `ent.z += zAdvance`!
    let collectedBells = 0;
    let currentScore = 0;
    let spawnDistAccum = 0;
    let sceneryDistAccum = 0;
    let patchDistAccum = 0;
    let rutSampleAccum = 0;
    let bellArcLeft = 0;
    let bellArcBaseLane = 0;
    let bellArcStep = 0;

    let localFinished = false;
    let lastReportedScore = -1;
    let lastReportPerf = 0;

    const totalDurationMs = mg?.gameDurationMs || 30000;
    const matchStartPerf = performance.now();

    // Seed initial sled ruts behind the snowman (`z = 0.84 .. 1.08`)
    for (let r = 0; r <= 8; r++) {
      carvedRuts.push({ laneX: 0, z: 0.84 + r * 0.03 });
    }

    const reportScoreNow = (forceFinished = false) => {
      sendRef.current({
        type: 'mg-score',
        score: currentScore,
        finished: forceFinished,
        statusText: `${Math.floor(distMetersFloat)}m · ${collectedBells} bells`,
      });
      lastReportedScore = currentScore;
      lastReportPerf = performance.now();
    };

    const spawnWave = () => {
      if (bellArcLeft > 0) {
        bellArcLeft -= 1;
        const lane = Math.max(-0.92, Math.min(0.92, bellArcBaseLane + bellArcStep * (3 - bellArcLeft)));
        entities.push({
          id: nextEntityId++,
          kind: 'bell',
          laneX: lane,
          z: 0.01,
          bobPhase: rng() * Math.PI * 2,
        });
        return;
      }

      const roll = rng();
      if (roll < 0.36) {
        bellArcBaseLane = (rng() - 0.5) * 1.25;
        bellArcStep = (rng() < 0.5 ? -1 : 1) * (0.14 + rng() * 0.1);
        bellArcLeft = 2;
        entities.push({
          id: nextEntityId++,
          kind: 'bell',
          laneX: bellArcBaseLane,
          z: 0.01,
          bobPhase: rng() * Math.PI * 2,
        });
      } else {
        const firstLane = (rng() - 0.5) * 1.86;
        entities.push({
          id: nextEntityId++,
          kind: rng() < 0.54 ? 'tree' : 'rock',
          laneX: firstLane,
          z: 0.01,
          bobPhase: 0,
        });

        if (rng() < 0.45) {
          const offset = (firstLane > 0 ? -1 : 1) * (0.78 + rng() * 0.55);
          const secondLane = Math.max(-0.98, Math.min(0.98, firstLane + offset));
          entities.push({
            id: nextEntityId++,
            kind: rng() < 0.5 ? 'rock' : 'tree',
            laneX: secondLane,
            z: 0.01 + rng() * 0.02,
            bobPhase: 0,
          });
        }

        if (rng() < 0.35) {
          const bellLane = Math.max(-0.9, Math.min(0.9, firstLane + (firstLane > 0 ? -0.46 : 0.46)));
          entities.push({
            id: nextEntityId++,
            kind: 'bell',
            laneX: bellLane,
            z: 0.025,
            bobPhase: rng() * Math.PI * 2,
          });
        }
      }
    };

    // Steep Downhill Perspective Geometry:
    // Upper snow ridge sits at `horizonY = H * 0.34` (framing the distant sunset mountains & valley village above!),
    // and the slope drops steeply down to `groundYAtPlayer = H * 0.855` so both ground AND obstacles rush cleanly downhill!
    const horizonY = H * 0.34;
    const playerZ = 0.84;
    const groundYAtPlayer = H * 0.855;
    const halfWidthHorizon = W * 0.13;
    const halfWidthPlayer = W * 0.45;

    const projectSlope = (laneX: number, z: number) => {
      const p = Math.pow(Math.max(0, z) / playerZ, 1.72);
      // Natural U-shaped alpine chute: outer snowbanks (`|laneX| > 0.9`) rise gently on left & right!
      const absLane = Math.abs(laneX);
      const bankRise =
        absLane > 0.85
          ? Math.pow(Math.min(1.4, absLane - 0.85), 1.35) * H * 0.075 * (0.35 + 0.65 * Math.min(1.2, p))
          : 0;
      const y = horizonY + (groundYAtPlayer - horizonY) * p - bankRise;
      const halfW = halfWidthHorizon + (halfWidthPlayer - halfWidthHorizon) * p;
      const centerX = W * 0.5 - playerLaneX * W * 0.05 * (1 - Math.min(1, p * 0.85));
      const x = centerX + laneX * halfW;
      const scale = 0.12 + 0.88 * p;
      return { x, y, scale, p };
    };

    let lastPerf = matchStartPerf;
    let rafId = 0;
    let cancelled = false;

    const stepFrame = () => {
      if (cancelled) return;
      const nowPerf = performance.now();
      const dtSec = Math.min(0.035, Math.max(0.008, (nowPerf - lastPerf) / 1000));
      lastPerf = nowPerf;
      const elapsedMs = nowPerf - matchStartPerf;

      if (!localFinished && elapsedMs >= totalDurationMs) {
        localFinished = true;
        reportScoreNow(true);
      }

      if (!localFinished) {
        // 1. Combine Tilt + Touch + Keyboard Steering
        let rawTargetSteer = tiltSteerRef.current;
        if (Math.abs(touchSteerRef.current) > 0.05) {
          rawTargetSteer = touchSteerRef.current;
        } else if (Math.abs(keySteerRef.current) > 0.05) {
          rawTargetSteer = keySteerRef.current;
        }
        smoothedSteer += (rawTargetSteer - smoothedSteer) * Math.min(1, dtSec * 13);

        // 2. Downhill Speed & 1.0s 70% Hit Penalty (`speedMult = 0.30` while `ghostTimerSec > 0`!)
        if (ghostTimerSec > 0) {
          ghostTimerSec = Math.max(0, ghostTimerSec - dtSec);
        }
        const isSlowedGhost = ghostTimerSec > 0;
        const speedMult = isSlowedGhost ? 0.3 : 1.0;

        playerLaneX = Math.max(
          -1.04,
          Math.min(1.04, playerLaneX + smoothedSteer * 1.68 * dtSec)
        );

        const metersThisFrame = 28.5 * speedMult * dtSec;
        distMetersFloat += metersThisFrame;
        const newMetersInt = Math.floor(distMetersFloat);
        const computedScore = newMetersInt + collectedBells * 35;

        if (computedScore !== currentScore) {
          currentScore = computedScore;
          setMeters(newMetersInt);
          setScore(currentScore);
        }

        if (nowPerf - lastReportPerf >= 260 && currentScore !== lastReportedScore) {
          reportScoreNow(false);
        }

        // 3. Advance Ground + Obstacles + Bells + Ruts by the EXACT SAME `zAdvance`!
        const zAdvance = 0.46 * speedMult * dtSec;
        worldZScroll += zAdvance;
        spawnDistAccum += metersThisFrame;
        sceneryDistAccum += metersThisFrame;
        patchDistAccum += metersThisFrame;
        rutSampleAccum += zAdvance;

        if (spawnDistAccum >= 7.2) {
          spawnDistAccum -= 7.2;
          spawnWave();
        }
        if (sceneryDistAccum >= 4.2) {
          sceneryDistAccum -= 4.2;
          entities.push({
            id: nextEntityId++,
            kind: 'scenery-tree',
            laneX: -1 * (1.2 + rng() * 0.62),
            z: 0.008,
            bobPhase: 0,
          });
          entities.push({
            id: nextEntityId++,
            kind: 'scenery-tree',
            laneX: 1.2 + rng() * 0.62,
            z: 0.02,
            bobPhase: 0,
          });
        }
        if (patchDistAccum >= 1.35) {
          patchDistAccum -= 1.35;
          const rKind = rng();
          groundPatches.push({
            kind: rKind < 0.38 ? 'mogul' : rKind < 0.75 ? 'streak' : 'sparkle',
            laneX: (rng() - 0.5) * 3.2,
            z: 0.008,
            widthScale: 0.75 + rng() * 0.65,
          });
        }

        // Advance all ground surface features at 1:1 `zAdvance`!
        for (let i = groundPatches.length - 1; i >= 0; i--) {
          groundPatches[i].z += zAdvance;
          if (groundPatches[i].z > 1.18) {
            groundPatches.splice(i, 1);
          }
        }

        // Advance carved sled tracks in the snow behind the snowman!
        for (let i = carvedRuts.length - 1; i >= 0; i--) {
          carvedRuts[i].z += zAdvance;
          if (carvedRuts[i].z > 1.2) {
            carvedRuts.splice(i, 1);
          }
        }
        if (rutSampleAccum >= 0.022) {
          rutSampleAccum = 0;
          carvedRuts.unshift({ laneX: playerLaneX, z: playerZ });
        }

        const snowmanScreen = projectSlope(playerLaneX, playerZ);

        for (let i = entities.length - 1; i >= 0; i--) {
          const ent = entities[i];
          ent.z += zAdvance;

          if (!ent.collected && ent.kind !== 'scenery-tree' && ent.z >= 0.79 && ent.z <= 0.89) {
            const laneDiff = Math.abs(ent.laneX - playerLaneX);
            if (ent.kind === 'bell') {
              if (laneDiff <= 0.24) {
                ent.collected = true;
                collectedBells += 1;
                setBells(collectedBells);
                currentScore = Math.floor(distMetersFloat) + collectedBells * 35;
                setScore(currentScore);
                sfx.slalomBellCollect(collectedBells);
                reportScoreNow(false);

                const bPos = projectSlope(ent.laneX, ent.z);
                popups.push({
                  x: bPos.x,
                  y: bPos.y - H * 0.1,
                  text: '+35 BELL!',
                  color: '#fde047',
                  alpha: 1,
                  vy: -55,
                });
                for (let s = 0; s < 14; s++) {
                  const ang = rng() * Math.PI * 2;
                  const spd = 60 + rng() * 130;
                  sprays.push({
                    x: bPos.x,
                    y: bPos.y - H * 0.06,
                    vx: Math.cos(ang) * spd,
                    vy: Math.sin(ang) * spd - 30,
                    r: 2.5 + rng() * 3,
                    alpha: 1,
                    color: s % 2 === 0 ? '#fde047' : '#ffffff',
                  });
                }
                entities.splice(i, 1);
                continue;
              }
            } else {
              const hitHalfWidth = ent.kind === 'tree' ? 0.165 : 0.175;
              if (!isSlowedGhost && laneDiff <= hitHalfWidth) {
                ghostTimerSec = 1.0;
                sfx.slalomObstacleHit();
                popups.push({
                  x: snowmanScreen.x,
                  y: snowmanScreen.y - H * 0.18,
                  text: 'SLOWED -70%!',
                  color: '#fca5a5',
                  alpha: 1,
                  vy: -42,
                });
                for (let s = 0; s < 16; s++) {
                  const ang = -Math.PI * (0.1 + rng() * 0.8);
                  const spd = 70 + rng() * 140;
                  sprays.push({
                    x: snowmanScreen.x + (rng() - 0.5) * 30,
                    y: snowmanScreen.y - 18,
                    vx: Math.cos(ang) * spd,
                    vy: Math.sin(ang) * spd,
                    r: 3 + rng() * 4.5,
                    alpha: 0.95,
                    color: '#f8fafc',
                  });
                }
              }
            }
          }

          if (ent.z > 1.16) {
            entities.splice(i, 1);
          }
        }

        // 4. Twin Sled Runner Snow-Spray Roostertails
        if (rng() < (isSlowedGhost ? 0.35 : 0.92)) {
          const runnerSpread = H * 0.064;
          for (const side of [-1, 1]) {
            sprays.push({
              x: snowmanScreen.x + side * runnerSpread + (rng() - 0.5) * 8,
              y: snowmanScreen.y + 4,
              vx: side * (18 + rng() * 28) - smoothedSteer * 55,
              vy: 28 + rng() * 42,
              r: 3.2 + rng() * 4.2,
              alpha: 0.82,
              color: '#f1f5f9',
            });
          }
        }
      }

      // Advance snow sprays & floating popups
      for (let i = sprays.length - 1; i >= 0; i--) {
        const sp = sprays[i];
        sp.x += sp.vx * dtSec;
        sp.y += sp.vy * dtSec;
        sp.r += dtSec * 6;
        sp.alpha -= dtSec * 2.3;
        if (sp.alpha <= 0) sprays.splice(i, 1);
      }
      for (let i = popups.length - 1; i >= 0; i--) {
        const p = popups[i];
        p.y += p.vy * dtSec;
        p.alpha -= dtSec * 1.25;
        if (p.alpha <= 0) popups.splice(i, 1);
      }

      // ==================== RENDER 16:9 3D ALPINE SUNSET COURSE + MOVING SNOW GROUND ====================
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // 1. Distant Sunset Sky, Rugged Peaks & Cozy Valley Village Vista (Upper Horizon Window)
      ctx.fillStyle = '#dbeafe';
      ctx.fillRect(0, 0, W, H);
      if (bgImg.complete && bgImg.naturalWidth > 0) {
        const bgAspect = bgImg.naturalWidth / bgImg.naturalHeight;
        const dw = Math.max(W * 1.08, H * bgAspect * 1.08);
        const dh = dw / bgAspect;
        // Shift image slightly upward so the sunset mountains + glowing valley village sit right above our hill crest (`y = 0.34*H`)!
        const dx = (W - dw) * 0.5 - playerLaneX * W * 0.025;
        const dy = -dh * 0.17;
        ctx.drawImage(bgImg, dx, dy, dw, dh);
      }

      // 2. LIVE 3D MOVING SNOW MOUNTAIN SURFACE (Covers Static Foreground Snow & Moves 1:1 With Obstacles!)
      ctx.save();
      ctx.beginPath();
      const crestSamples = 18;
      for (let s = 0; s <= crestSamples; s++) {
        const lx = -2.4 + (s / crestSamples) * 4.8;
        const cp = projectSlope(lx, 0);
        if (s === 0) ctx.moveTo(-10, cp.y);
        ctx.lineTo(cp.x, cp.y);
      }
      ctx.lineTo(W + 10, H + 10);
      ctx.lineTo(-10, H + 10);
      ctx.closePath();

      const snowBaseGrad = ctx.createLinearGradient(0, horizonY - H * 0.04, 0, H);
      snowBaseGrad.addColorStop(0, '#f6efe9'); // Warm sunset-kissed alpine snow crest
      snowBaseGrad.addColorStop(0.22, '#eef5ff');
      snowBaseGrad.addColorStop(0.62, '#e2edfd');
      snowBaseGrad.addColorStop(1, '#d2e2fa');
      ctx.fillStyle = snowBaseGrad;
      ctx.fill();

      // Subtle cool alpine shadow tint on the outer banked snow walls (`|laneX| > 1.05`)
      const leftBankGrad = ctx.createLinearGradient(0, 0, W * 0.26, 0);
      leftBankGrad.addColorStop(0, 'rgba(130, 164, 218, 0.42)');
      leftBankGrad.addColorStop(1, 'rgba(130, 164, 218, 0)');
      ctx.fillStyle = leftBankGrad;
      ctx.fill();

      const rightBankGrad = ctx.createLinearGradient(W, 0, W * 0.74, 0);
      rightBankGrad.addColorStop(0, 'rgba(130, 164, 218, 0.38)');
      rightBankGrad.addColorStop(1, 'rgba(130, 164, 218, 0)');
      ctx.fillStyle = rightBankGrad;
      ctx.fill();

      // Clip ground contours & drifts cleanly inside our 3D snow mountain polygon
      ctx.clip();

      // 2A. Perspective-Scrolling Snow Contour Swells (Locked 1:1 to `worldZScroll`!)
      const bandSpacing = 0.085;
      const bandPhase = worldZScroll % bandSpacing;
      for (let b = -1; b <= 14; b++) {
        const zBand = b * bandSpacing + bandPhase;
        const zNext = zBand + bandSpacing * 0.52;
        if (zNext <= 0.005 || zBand >= 1.16) continue;
        const z0 = Math.max(0.004, zBand);
        const z1 = Math.min(1.18, zNext);
        const bandWorldIndex = Math.round((worldZScroll - zBand) / bandSpacing);
        const waveSeed = bandWorldIndex * 1.37;

        ctx.beginPath();
        const segs = 12;
        for (let s = 0; s <= segs; s++) {
          const lx = -2.2 + (s / segs) * 4.4;
          const mogulZ = z0 + Math.sin(lx * 2.4 + waveSeed) * 0.012;
          const pt = projectSlope(lx, Math.max(0.002, mogulZ));
          if (s === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        }
        for (let s = segs; s >= 0; s--) {
          const lx = -2.2 + (s / segs) * 4.4;
          const mogulZ = z1 + Math.sin(lx * 2.4 + waveSeed + 0.5) * 0.012;
          const pt = projectSlope(lx, Math.max(0.004, mogulZ));
          ctx.lineTo(pt.x, pt.y);
        }
        ctx.closePath();
        // Alternating sunlit snow swells & cool powder troughs rushing down the mountain!
        ctx.fillStyle =
          Math.abs(bandWorldIndex) % 2 === 0
            ? 'rgba(255, 255, 255, 0.52)'
            : 'rgba(165, 194, 238, 0.28)';
        ctx.fill();
      }

      // 2B. World-Locked 3D Snow Moguls, Downhill Powder Streaks & Sunlit Ice Sparkles
      for (const gp of groundPatches) {
        if (gp.z <= 0.01) continue;
        const pos = projectSlope(gp.laneX, gp.z);
        if (pos.x < -120 || pos.x > W + 120) continue;

        if (gp.kind === 'mogul') {
          const mw = W * 0.095 * pos.scale * gp.widthScale;
          const mh = H * 0.026 * pos.scale * gp.widthScale;
          // Cool blue snow shadow on downhill side
          ctx.fillStyle = 'rgba(138, 172, 224, 0.38)';
          ctx.beginPath();
          ctx.ellipse(pos.x, pos.y + mh * 0.35, mw, mh, 0, 0, Math.PI * 2);
          ctx.fill();
          // Crisp sunlit white snow cap on top
          ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
          ctx.beginPath();
          ctx.ellipse(pos.x - mw * 0.06, pos.y - mh * 0.15, mw * 0.92, mh * 0.78, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (gp.kind === 'streak') {
          const pNext = projectSlope(gp.laneX, Math.min(1.18, gp.z + 0.055 * gp.widthScale));
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.68)';
          ctx.lineWidth = Math.max(1.2, pos.scale * 3.6);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(pos.x, pos.y);
          ctx.lineTo(pNext.x, pNext.y);
          ctx.stroke();
        } else {
          const r = Math.max(1.2, pos.scale * 3.1);
          ctx.fillStyle = 'rgba(255, 253, 235, 0.9)';
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 2C. Carved Twin Sled-Runner Ruts Trailing Dynamically in the Snow Under the Snowman!
      if (carvedRuts.length >= 2) {
        const runnerLaneOffset = 0.082;
        for (const side of [-1, 1]) {
          // Recessed cool-blue snow groove
          ctx.strokeStyle = 'rgba(120, 156, 212, 0.55)';
          ctx.lineWidth = Math.max(2.5, H * 0.011);
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          carvedRuts.forEach((pt, idx) => {
            const p = projectSlope(pt.laneX + side * runnerLaneOffset, pt.z);
            if (idx === 0) ctx.moveTo(p.x, p.y);
            else ctx.lineTo(p.x, p.y);
          });
          ctx.stroke();

          // Crisp sunlit snow lip along the edge of each carved rut
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
          ctx.lineWidth = Math.max(1.5, H * 0.005);
          ctx.beginPath();
          carvedRuts.forEach((pt, idx) => {
            const p = projectSlope(pt.laneX + side * (runnerLaneOffset + 0.014), pt.z);
            if (idx === 0) ctx.moveTo(p.x, p.y);
            else ctx.lineTo(p.x, p.y);
          });
          ctx.stroke();
        }
      }

      // Soft warm sunlit crest rim along `z = 0` so the hill horizon blends seamlessly into the sunset mist
      ctx.strokeStyle = 'rgba(255, 250, 242, 0.85)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let s = 0; s <= crestSamples; s++) {
        const lx = -2.4 + (s / crestSamples) * 4.8;
        const cp = projectSlope(lx, 0);
        if (s === 0) ctx.moveTo(cp.x, cp.y);
        else ctx.lineTo(cp.x, cp.y);
      }
      ctx.stroke();
      ctx.restore();

      // 3. Depth-Sort All Entities + Snowman Rider from Ridge (`z=0`) to Foreground (`z=1.16`)!
      const sorted = [...entities].sort((a, b) => a.z - b.z);
      let snowmanDrawn = false;

      const drawSnowman = () => {
        snowmanDrawn = true;
        const pos = projectSlope(playerLaneX, playerZ);
        const smH = H * 0.33;
        const smW =
          snowmanImg.complete && snowmanImg.naturalHeight > 0
            ? smH * (snowmanImg.naturalWidth / snowmanImg.naturalHeight)
            : smH * 0.92;

        // Soft cool blue contact shadow under the sled on the moving snow
        ctx.save();
        ctx.fillStyle = 'rgba(30, 58, 138, 0.28)';
        ctx.beginPath();
        ctx.ellipse(pos.x, pos.y + 4, smW * 0.36, smH * 0.075, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Snow-spray roostertails behind runners
        for (const sp of sprays) {
          ctx.save();
          ctx.globalAlpha = Math.max(0, sp.alpha);
          ctx.fillStyle = sp.color;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // Flash & go transparent during 1.0s obstacle hit penalty!
        let smAlpha = 1;
        if (ghostTimerSec > 0) {
          const flash = Math.sin(nowPerf * 0.045) > 0;
          smAlpha = flash ? 0.62 : 0.26;
        }

        ctx.save();
        ctx.globalAlpha = smAlpha;
        ctx.translate(pos.x, pos.y);
        ctx.rotate(smoothedSteer * 0.22);
        if (snowmanImg.complete && snowmanImg.naturalWidth > 0) {
          ctx.drawImage(snowmanImg, -smW / 2, -smH * 0.94, smW, smH);
        }
        ctx.restore();
      };

      for (const ent of sorted) {
        if (!snowmanDrawn && ent.z >= playerZ) {
          drawSnowman();
        }

        const pos = projectSlope(ent.laneX, ent.z);
        if (pos.scale <= 0.04) continue;

        if (ent.kind === 'bell') {
          const hoverY = pos.y - H * 0.095 * pos.scale + Math.sin(nowPerf * 0.006 + ent.bobPhase) * (6 * pos.scale);
          const bSize = H * 0.2 * pos.scale;

          ctx.save();
          ctx.fillStyle = 'rgba(30, 58, 138, 0.18)';
          ctx.beginPath();
          ctx.ellipse(pos.x, pos.y, bSize * 0.34, bSize * 0.1, 0, 0, Math.PI * 2);
          ctx.fill();

          const grad = ctx.createRadialGradient(pos.x, hoverY, bSize * 0.08, pos.x, hoverY, bSize * 0.72);
          grad.addColorStop(0, 'rgba(253, 224, 71, 0.72)');
          grad.addColorStop(0.55, 'rgba(251, 191, 36, 0.26)');
          grad.addColorStop(1, 'rgba(251, 191, 36, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(pos.x, hoverY, bSize * 0.72, 0, Math.PI * 2);
          ctx.fill();

          if (bellImg.complete && bellImg.naturalWidth > 0) {
            const bw = bSize * (bellImg.naturalWidth / bellImg.naturalHeight);
            ctx.translate(pos.x, hoverY);
            ctx.rotate(Math.sin(nowPerf * 0.005 + ent.bobPhase) * 0.12);
            ctx.drawImage(bellImg, -bw / 2, -bSize / 2, bw, bSize);
          }
          ctx.restore();
        } else if (ent.kind === 'rock') {
          const rH = H * 0.21 * pos.scale;
          const rW =
            rockImg.complete && rockImg.naturalHeight > 0
              ? rH * (rockImg.naturalWidth / rockImg.naturalHeight)
              : rH * 1.15;

          ctx.save();
          ctx.fillStyle = 'rgba(30, 58, 138, 0.25)';
          ctx.beginPath();
          ctx.ellipse(pos.x, pos.y, rW * 0.44, rH * 0.13, 0, 0, Math.PI * 2);
          ctx.fill();
          if (rockImg.complete && rockImg.naturalWidth > 0) {
            ctx.drawImage(rockImg, pos.x - rW / 2, pos.y - rH * 0.9, rW, rH);
          }
          ctx.restore();
        } else {
          // 'tree' or 'scenery-tree'
          const tH = H * (ent.kind === 'scenery-tree' ? 0.46 : 0.4) * pos.scale;
          const tW =
            treeImg.complete && treeImg.naturalHeight > 0
              ? tH * (treeImg.naturalWidth / treeImg.naturalHeight)
              : tH * 0.82;

          ctx.save();
          ctx.fillStyle = 'rgba(30, 58, 138, 0.24)';
          ctx.beginPath();
          ctx.ellipse(pos.x, pos.y, tW * 0.34, tH * 0.07, 0, 0, Math.PI * 2);
          ctx.fill();
          if (treeImg.complete && treeImg.naturalWidth > 0) {
            ctx.drawImage(treeImg, pos.x - tW / 2, pos.y - tH * 0.94, tW, tH);
          }
          ctx.restore();
        }
      }

      if (!snowmanDrawn) {
        drawSnowman();
      }

      // 4. Floating Popups (+35 🔔 / SLOWED -70%!)
      for (const p of popups) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.textAlign = 'center';
        ctx.font = '900 20px "Plus Jakarta Sans", sans-serif';
        ctx.strokeStyle = 'rgba(0,0,0,0.85)';
        ctx.lineWidth = 4;
        ctx.strokeText(p.text, p.x, p.y);
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, p.x, p.y);
        ctx.restore();
      }

      ctx.restore();
      rafId = requestAnimationFrame(stepFrame);
    };

    rafId = requestAnimationFrame(stepFrame);

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      if (!localFinished) {
        localFinished = true;
        reportScoreNow(false);
      }
    };
  }, [isPlayingActive, mg?.seed, mg?.gameDurationMs, forceCssLandscape]);

  // Touch steering fallback along left/right halves of canvas
  const updatePointerSteer = (clientX: number, clientY: number) => {
    const el = canvasRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    let normX = 0.5;
    if (forceCssLandscape) {
      const fracY = (clientY - r.top) / Math.max(1, r.height);
      normX = portraitLockDir === 1 ? fracY : 1 - fracY;
    } else {
      normX = (clientX - r.left) / Math.max(1, r.width);
    }
    const centered = (normX - 0.5) * 2;
    touchSteerRef.current = Math.max(-1, Math.min(1, centered * 1.25));
  };

  const innerLandscapeContent = (
    <div
      className={`relative w-full h-full overflow-hidden select-none touch-none ${saboteurClass}`}
      style={{
        backgroundImage: 'url(/art/slalom-valley-bg.jpg)',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
    >
      {/* 60fps 16:9 3D Downhill Sledding Canvas */}
      <canvas
        ref={canvasRef}
        onPointerDown={(e) => updatePointerSteer(e.clientX, e.clientY)}
        onPointerMove={(e) => {
          if (e.buttons > 0 || e.pointerType === 'touch') {
            if (touchSteerRef.current !== 0) updatePointerSteer(e.clientX, e.clientY);
          }
        }}
        onPointerUp={() => {
          touchSteerRef.current = 0;
        }}
        onPointerCancel={() => {
          touchSteerRef.current = 0;
        }}
        className="absolute inset-0 h-full w-full touch-none z-10"
      />

      {/* TOP-LEFT HUD: 30s Timer & Total Score */}
      <div className="pointer-events-none absolute top-2.5 left-3 z-20 flex items-center gap-2">
        <div
          className={`rounded-full border-2 px-3 py-1 shadow-xl flex items-center gap-1.5 backdrop-blur-xs ${
            secsLeft <= 5
              ? 'bg-rose-900/90 border-amber-200 animate-pulse'
              : 'bg-black/60 border-white/35'
          }`}
        >
          <Clock className="h-4 w-4 text-amber-300" />
          <span className="font-display text-base sm:text-lg font-extrabold text-white tabular-nums">
            {secsLeft}s
          </span>
        </div>

        <div className="rounded-full bg-black/60 border-2 border-amber-300/70 px-3.5 py-1 shadow-xl backdrop-blur-xs flex items-center gap-1.5">
          <span className="text-[10px] font-black uppercase tracking-wider text-amber-200">
            SCORE
          </span>
          <span className="font-display text-base sm:text-lg font-extrabold text-amber-300 tabular-nums">
            {score}
          </span>
        </div>
      </div>

      {/* TOP-RIGHT HUD: BELLS & DISTANCE PILLS */}
      <div className="pointer-events-none absolute top-2.5 right-3 z-20 flex flex-col items-end gap-1.5">
        <div className="rounded-full bg-black/65 border border-white/30 px-3.5 py-1 shadow-xl backdrop-blur-xs flex items-center gap-2 min-w-[106px] justify-between">
          <img
            src="/art/slalom-bell.png"
            alt="Bells"
            className="h-5 w-5 object-contain drop-shadow"
          />
          <span className="font-display text-base font-extrabold text-white tabular-nums">
            {bells}
          </span>
        </div>

        <div className="rounded-full bg-black/65 border border-white/30 px-3.5 py-1 shadow-xl backdrop-blur-xs flex items-center gap-2 min-w-[106px] justify-between">
          <Mountain className="h-4 w-4 text-white fill-white" />
          <span className="font-display text-base font-extrabold text-white tabular-nums">
            {meters} m
          </span>
        </div>
      </div>

      {/* iOS Tilt Permission Quick-Unlock Pill */}
      {isPlayingActive && needsIosPermission && !hasTiltSignalRef.current && (
        <div className="absolute bottom-3 left-3 z-30">
          <button
            type="button"
            onClick={() => void unlockSensorsAndLandscape()}
            className="rounded-full bg-amber-400 text-amber-950 px-3.5 py-1.5 text-xs font-black shadow-xl flex items-center gap-1.5"
          >
            <Smartphone className="h-3.5 w-3.5" /> Enable Phone Tilt
          </button>
        </div>
      )}

      {/* Subtle Tilt Prompt at Start of Run */}
      {isPlayingActive && meters < 55 && (
        <div className="pointer-events-none absolute bottom-2.5 inset-x-0 z-20 flex justify-center">
          <div className="rounded-full bg-black/55 border border-white/25 px-4 py-1 text-xs font-extrabold text-white backdrop-blur-xs flex items-center gap-2">
            <RotateCw className="h-3.5 w-3.5 text-amber-300" />
            <span>Tilt your phone left &amp; right to steer!</span>
          </div>
        </div>
      )}

      {/* FINAL RESULTS OVERLAY IN LANDSCAPE */}
      <AnimatePresence>
        {isResults && mg && (
          <motion.div
            key="slalom-results"
            initial={{ opacity: 0, scale: 0.88 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center p-3 bg-black/35 backdrop-blur-[2px]"
          >
            <div className="w-full max-w-sm rounded-3xl bg-gradient-to-b from-[#7b4822] via-[#593216] to-[#3a1e0b] border-[3px] border-amber-300 px-6 py-4 text-center shadow-[0_24px_55px_rgba(0,0,0,0.88)]">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 border border-amber-300/60 px-3 py-0.5 text-[10px] font-extrabold uppercase tracking-widest text-amber-200 mb-1">
                <Trophy className="h-3.5 w-3.5" />
                {mg.winnerId === myPlayerId
                  ? 'ALPINE SLED CHAMPION!'
                  : `${state.players[mg.winnerId || '']?.name || 'Rival'} Wins!`}
              </div>

              <div className="font-display text-4xl font-extrabold text-amber-300 tabular-nums">
                {mg.scores[myPlayerId] ?? score} pts
              </div>
              <div className="text-xs font-bold text-amber-100/90 mt-0.5">
                {meters} m traveled · {bells} gold {bells === 1 ? 'bell' : 'bells'}
              </div>

              {!state.practiceMode && resultsSecsLeft > 0 && (
                <div className="mt-1.5 text-[10px] font-bold text-emerald-200">
                  {mg.winnerId === myPlayerId
                    ? `Choose to Steal or Force a Trade in ${resultsSecsLeft}s…`
                    : `Reward screen in ${resultsSecsLeft}s…`}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 16:9 LANDSCAPE START SCREEN (Zero scrolling on phone or PC Arcade!) */}
      <MiniGameStartModal
        state={state}
        myPlayerId={myPlayerId}
        gameId="sleigh-slalom"
        send={send}
        customRules={SLALOM_RULES}
        onBeforeReady={unlockSensorsAndLandscape}
        landscape
      />
    </div>
  );

  if (embedded) {
    return (
      <div className="relative w-full h-full rounded-3xl overflow-hidden border-2 border-amber-300/40 shadow-2xl">
        {innerLandscapeContent}
      </div>
    );
  }

  // On Mobile Phones: If OS is Portrait-Locked (`vp.w < vp.h`), auto-rotate 90° into full-screen Landscape!
  if (forceCssLandscape) {
    return (
      <div className="fixed inset-0 z-50 overflow-hidden bg-[#091526] flex items-center justify-center touch-none select-none">
        <div
          style={{
            width: `${vp.h}px`,
            height: `${vp.w}px`,
            transform: portraitLockDir === 1 ? 'rotate(90deg)' : 'rotate(-90deg)',
            transformOrigin: 'center center',
          }}
          className="relative shrink-0 overflow-hidden"
        >
          {innerLandscapeContent}
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 h-[100dvh] w-screen overflow-hidden bg-[#091526] touch-none select-none">
      {innerLandscapeContent}
    </div>
  );
}
