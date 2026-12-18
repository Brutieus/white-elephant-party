import { useEffect, useRef } from 'react';

const BASE_W = 1376;
const BASE_H = 768;

interface SpriteStripSpec {
  img: HTMLImageElement;
  frames: number;
  cellW: number;
  cellH: number;
  padBottom?: number;
}

interface VillageSprites {
  bg: HTMLImageElement;
  fgOccluders: HTMLImageElement;
  // Seamless 20-frame (24 FPS!) 2-bone skinned 3D Pixar marching sheets + 6-frame Polar Bear Rider
  snowmanMarch20: SpriteStripSpec; // 20 x 260x280
  elfMarchGreen20: SpriteStripSpec; // 20 x 240x260
  elfMarchBlue20: SpriteStripSpec; // 20 x 240x260
  elfMarchRed20: SpriteStripSpec; // 20 x 240x260
  bearRider6: SpriteStripSpec; // 6 x 360x280
  // Seamless 6-frame 3D Pixar doorway peek-and-wave sheets (vertical jamb aligned at x = cellW - 20)
  doorPeekGreen6: SpriteStripSpec; // 6 x 240x260
  doorPeekBlue6: SpriteStripSpec; // 6 x 240x260
  // Proven 6-frame 3D Pixar cantering Reindeer sheets (440x380 cells 1..6)
  reindeerRedSheet: HTMLImageElement;
  reindeerGreenSheet: HTMLImageElement;
  // Interactive 8-frame 3D courtyard snowball duel + 4-frame ground-anchored gift pop
  snowballBlue: SpriteStripSpec;
  snowballGreen: SpriteStripSpec;
  giftPop: SpriteStripSpec;
}

let cachedSprites: VillageSprites | null = null;

function loadVillageSprites(): VillageSprites {
  if (cachedSprites) return cachedSprites;
  const img = (src: string) => {
    const el = new Image();
    el.src = src;
    return el;
  };

  cachedSprites = {
    bg: img('/art/home-village-bg.jpg'),
    fgOccluders: img('/art/ui/village-fg-occluders.png'),
    snowmanMarch20: {
      img: img('/art/village/sheet-snowman-march-20.png'),
      frames: 20,
      cellW: 260,
      cellH: 280,
      padBottom: 10,
    },
    elfMarchGreen20: {
      img: img('/art/village/sheet-elf-march-green-20.png'),
      frames: 20,
      cellW: 240,
      cellH: 260,
      padBottom: 10,
    },
    elfMarchBlue20: {
      img: img('/art/village/sheet-elf-march-blue-20.png'),
      frames: 20,
      cellW: 240,
      cellH: 260,
      padBottom: 10,
    },
    elfMarchRed20: {
      img: img('/art/village/sheet-elf-march-red-20.png'),
      frames: 20,
      cellW: 240,
      cellH: 260,
      padBottom: 10,
    },
    bearRider6: {
      img: img('/art/village/sheet-bear-rider-6.png'),
      frames: 6,
      cellW: 360,
      cellH: 280,
      padBottom: 14,
    },
    doorPeekGreen6: {
      img: img('/art/village/sheet-door-peek-6.png'),
      frames: 6,
      cellW: 240,
      cellH: 260,
    },
    doorPeekBlue6: {
      img: img('/art/village/sheet-door-peek-blue-6.png'),
      frames: 6,
      cellW: 240,
      cellH: 260,
    },
    reindeerRedSheet: img('/art/reindeer-sheet-red.png'),
    reindeerGreenSheet: img('/art/reindeer-sheet-green.png'),
    snowballBlue: {
      img: img('/art/village/sheet-snowball-blue.png'),
      frames: 8,
      cellW: 240,
      cellH: 250,
      padBottom: 6,
    },
    snowballGreen: {
      img: img('/art/village/sheet-snowball-green.png'),
      frames: 8,
      cellW: 240,
      cellH: 250,
      padBottom: 6,
    },
    giftPop: {
      img: img('/art/village/sheet-gift-pop.png'),
      frames: 4,
      cellW: 240,
      cellH: 260,
      padBottom: 6,
    },
  };
  return cachedSprites;
}

type WalkerKind = 'snowman-elf-parade' | 'bear-rider' | 'reindeer-canter';

interface WalkerActor {
  kind: WalkerKind;
  x: number;
  y: number;
  dir: 1 | -1;
  speed: number;
  scale: number;
  animTime: number;
  variant: number;
}

interface DoorPeekActor {
  spot: 'cookie-door' | 'left-cottage';
  elapsed: number;
  duration: number;
}

interface SnowballDuelState {
  phase: 'entering' | 'dueling' | 'exiting';
  elapsed: number;
  phaseTime: number;
  leftBaseX: number;
  rightBaseX: number;
  groundY: number;
  turnCount: number;
  maxTurns: number;
  attackerIsLeft: boolean;
  turnTimer: number;
  shotFiredThisTurn: boolean;
  nextOutcomeHit: boolean;
  leftPose: number;
  rightPose: number;
  leftRecoil: number;
  rightRecoil: number;
  leftReactionTimer: number;
  rightReactionTimer: number;
}

interface FlyingSnowball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetX: number;
  fromLeft: boolean;
  willHit: boolean;
  dodgeTriggered: boolean;
  trail: Array<{ x: number; y: number }>;
}

interface SnowPuff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  alpha: number;
}

interface SnowFlake {
  x: number;
  y: number;
  r: number;
  vy: number;
  drift: number;
  phase: number;
  alpha: number;
}

function drawWorldGroundShadow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  feetY: number,
  rx: number,
  ry: number,
  alpha = 1
) {
  ctx.save();
  ctx.globalAlpha = alpha;
  const warmG = ctx.createRadialGradient(cx, feetY, 1, cx, feetY, rx * 1.45);
  warmG.addColorStop(0, 'rgba(255, 194, 102, 0.24)');
  warmG.addColorStop(1, 'rgba(255, 180, 90, 0)');
  ctx.fillStyle = warmG;
  ctx.beginPath();
  ctx.ellipse(cx, feetY + 1, rx * 1.4, ry * 1.7, 0, 0, Math.PI * 2);
  ctx.fill();

  const aoG = ctx.createRadialGradient(cx, feetY - 1, 1, cx, feetY - 1, rx);
  aoG.addColorStop(0, 'rgba(12, 17, 34, 0.54)');
  aoG.addColorStop(0.7, 'rgba(16, 22, 42, 0.28)');
  aoG.addColorStop(1, 'rgba(16, 22, 42, 0)');
  ctx.fillStyle = aoG;
  ctx.beginPath();
  ctx.ellipse(cx, feetY - 1, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawStripFrameGrounded(
  ctx: CanvasRenderingContext2D,
  strip: SpriteStripSpec,
  frameIdx: number,
  cx: number,
  feetY: number,
  targetH: number,
  flipX: boolean,
  bobY = 0,
  tiltRad = 0,
  alpha = 1,
  shadowScale = 1
) {
  if (!strip.img.complete || strip.img.naturalWidth <= 0) return;
  const f = ((frameIdx % strip.frames) + strip.frames) % strip.frames;
  const sx = f * strip.cellW;
  const drawH = targetH;
  const drawW = drawH * (strip.cellW / strip.cellH);

  if (shadowScale > 0) {
    drawWorldGroundShadow(
      ctx,
      cx,
      feetY,
      drawW * 0.28 * shadowScale,
      Math.max(4.5, drawH * 0.055 * shadowScale),
      alpha
    );
  }

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx, feetY + bobY);
  if (flipX) ctx.scale(-1, 1);
  if (tiltRad !== 0) ctx.rotate(tiltRad);
  const padOffset = ((strip.padBottom ?? 6) / strip.cellH) * drawH;
  ctx.drawImage(
    strip.img,
    sx,
    0,
    strip.cellW,
    strip.cellH,
    -drawW * 0.5,
    -drawH + padOffset,
    drawW,
    drawH
  );
  ctx.restore();
}

function drawCanteringReindeer(
  ctx: CanvasRenderingContext2D,
  sheet: HTMLImageElement,
  cx: number,
  feetY: number,
  targetH: number,
  flipX: boolean,
  animTime: number
) {
  if (!sheet.complete || sheet.naturalWidth <= 0) return;
  const cellW = 440;
  const cellH = 380;
  const frameIdx = 1 + (Math.floor(animTime * 11.2) % 6);
  const drawH = targetH;
  const drawW = drawH * (cellW / cellH);

  drawWorldGroundShadow(ctx, cx, feetY - 4, drawW * 0.28, Math.max(5, drawH * 0.055), 1);

  ctx.save();
  ctx.translate(cx, feetY);
  if (flipX) ctx.scale(-1, 1);
  ctx.drawImage(
    sheet,
    frameIdx * cellW,
    0,
    cellW,
    cellH,
    -drawW * 0.5,
    -drawH + drawH * 0.08,
    drawW,
    drawH
  );
  ctx.restore();
}

export function NorthPoleVillageStage({ dimmed = false }: { dimmed?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const sprites = loadVillageSprites();

    // Seed immediate smooth 6-frame 3D village activity on frame 1!
    const walkers: WalkerActor[] = [
      {
        kind: 'snowman-elf-parade',
        x: 340,
        y: 676,
        dir: 1,
        speed: 78,
        scale: 1.0,
        animTime: 0.2,
        variant: 0,
      },
      {
        kind: 'bear-rider',
        x: 1180,
        y: 696,
        dir: -1,
        speed: 126,
        scale: 1.0,
        animTime: 0.6,
        variant: 0,
      },
    ];

    const doorPeekers: DoorPeekActor[] = [
      {
        spot: 'cookie-door',
        elapsed: 0.3,
        duration: 6.8,
      },
    ];
    let nextDoorCooldown = 2.8;
    let lastDoorSpot: 'cookie-door' | 'left-cottage' = 'cookie-door';

    // Grounded 3D Gift-Box Pop-Up Elf planted solidly on the snowy cobblestone courtyard floor (`x=648, y=615`)
    let treeGiftTimer = 2.8;

    let duel: SnowballDuelState | null = null;
    let nextDuelCooldown = 1.6;
    let hitToggleBag = 0;

    let nextWalkerCooldown = 4.5;
    let walkerCycleIdx = 0;

    const snowballs: FlyingSnowball[] = [];
    const puffs: SnowPuff[] = [];

    const flakes: SnowFlake[] = Array.from({ length: 64 }, () => ({
      x: Math.random() * BASE_W,
      y: Math.random() * BASE_H,
      r: 1.3 + Math.random() * 2.6,
      vy: 18 + Math.random() * 32,
      drift: 11 + Math.random() * 17,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.38 + Math.random() * 0.54,
    }));

    const spawnPuff = (x: number, y: number, count = 14, burstScale = 1) => {
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = (38 + Math.random() * 105) * burstScale;
        puffs.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 42 * burstScale,
          r: (2.2 + Math.random() * 4.4) * burstScale,
          alpha: 0.96,
        });
      }
    };

    const startSnowballDuel = () => {
      duel = {
        phase: 'entering',
        elapsed: 0,
        phaseTime: 0,
        leftBaseX: 472,
        rightBaseX: 958,
        groundY: 648,
        turnCount: 0,
        maxTurns: 5,
        attackerIsLeft: true,
        turnTimer: 0,
        shotFiredThisTurn: false,
        nextOutcomeHit: hitToggleBag % 2 === 0,
        leftPose: 0,
        rightPose: 0,
        leftRecoil: 0,
        rightRecoil: 0,
        leftReactionTimer: 0,
        rightReactionTimer: 0,
      };
      hitToggleBag += 1;
    };

    const spawnNextWalker = () => {
      const order: WalkerKind[] = [
        'bear-rider',
        'snowman-elf-parade',
        'reindeer-canter',
        'snowman-elf-parade',
        'bear-rider',
      ];
      const kind = order[walkerCycleIdx % order.length];
      walkerCycleIdx += 1;

      const goingRight = kind === 'snowman-elf-parade' ? Math.random() > 0.25 : Math.random() > 0.45;
      const margin = kind === 'snowman-elf-parade' ? 370 : 250;
      const startX = goingRight ? -margin : BASE_W + margin;
      const laneY =
        kind === 'snowman-elf-parade'
          ? 674 + (Math.random() * 12 - 6)
          : kind === 'bear-rider'
            ? 690
            : 698;
      const speed =
        kind === 'snowman-elf-parade'
          ? 78
          : kind === 'bear-rider'
            ? 126
            : 142;

      walkers.push({
        kind,
        x: startX,
        y: laneY,
        dir: goingRight ? 1 : -1,
        speed,
        scale: 0.96 + Math.random() * 0.08,
        animTime: Math.random() * 3.0,
        variant: walkerCycleIdx % 2,
      });
    };

    let lastPerf = performance.now();
    let rafId = 0;
    let cancelled = false;

    const tick = (nowPerf: number) => {
      if (cancelled) return;
      const dt = Math.min(0.04, Math.max(0.008, (nowPerf - lastPerf) / 1000));
      lastPerf = nowPerf;
      const tSec = nowPerf * 0.001;

      const cw = Math.max(320, Math.round(canvas.clientWidth || BASE_W));
      const ch = Math.max(200, Math.round(canvas.clientHeight || BASE_H));
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (canvas.width !== cw * dpr || canvas.height !== ch * dpr) {
        canvas.width = cw * dpr;
        canvas.height = ch * dpr;
      }

      // 1. Update Ground-Anchored Gift-Box Pop-Up Elf
      treeGiftTimer = (treeGiftTimer + dt) % 10.6;

      // 2. Update Doorway Peeking & Waving Elves (Right Cookie House & Left Cottage)
      nextDoorCooldown -= dt;
      if (nextDoorCooldown <= 0 && doorPeekers.length < 2) {
        const nextSpot: 'cookie-door' | 'left-cottage' =
          lastDoorSpot === 'cookie-door' ? 'left-cottage' : 'cookie-door';
        if (!doorPeekers.some((p) => p.spot === nextSpot)) {
          lastDoorSpot = nextSpot;
          doorPeekers.push({
            spot: nextSpot,
            elapsed: 0,
            duration: 6.6 + Math.random() * 1.2,
          });
          nextDoorCooldown = 2.6 + Math.random() * 2.0;
        }
      }
      for (let i = doorPeekers.length - 1; i >= 0; i--) {
        doorPeekers[i].elapsed += dt;
        if (doorPeekers[i].elapsed >= doorPeekers[i].duration) {
          doorPeekers.splice(i, 1);
        }
      }

      // 3. Update Smooth 6-Frame Courtyard Walkers
      nextWalkerCooldown -= dt;
      if (nextWalkerCooldown <= 0 && walkers.length < 2) {
        spawnNextWalker();
        nextWalkerCooldown = 4.6 + Math.random() * 2.6;
      }
      for (let i = walkers.length - 1; i >= 0; i--) {
        const w = walkers[i];
        w.x += w.dir * w.speed * dt;
        w.animTime += dt;
        const exitPad = w.kind === 'snowman-elf-parade' ? 420 : 290;
        if ((w.dir === 1 && w.x > BASE_W + exitPad) || (w.dir === -1 && w.x < -exitPad)) {
          walkers.splice(i, 1);
        }
      }

      // 4. Update Interactive 3D Snowball Fight Duel
      if (!duel) {
        nextDuelCooldown -= dt;
        if (nextDuelCooldown <= 0) {
          startSnowballDuel();
        }
      } else {
        duel.elapsed += dt;
        duel.phaseTime += dt;
        duel.leftRecoil *= Math.pow(0.06, dt);
        duel.rightRecoil *= Math.pow(0.06, dt);
        if (duel.leftReactionTimer > 0) duel.leftReactionTimer = Math.max(0, duel.leftReactionTimer - dt);
        if (duel.rightReactionTimer > 0) duel.rightReactionTimer = Math.max(0, duel.rightReactionTimer - dt);

        if (duel.phase === 'entering') {
          duel.leftPose = 0;
          duel.rightPose = 0;
          if (duel.phaseTime >= 1.1) {
            duel.phase = 'dueling';
            duel.phaseTime = 0;
            duel.turnTimer = 0;
            duel.shotFiredThisTurn = false;
          }
        } else if (duel.phase === 'dueling') {
          duel.turnTimer += dt;
          const atkLeft = duel.attackerIsLeft;

          let atkPose = 0;
          if (duel.turnTimer < 0.38) {
            atkPose = 0;
          } else if (duel.turnTimer < 0.72) {
            atkPose = 1;
          } else if (duel.turnTimer < 1.12) {
            atkPose = 2;
            if (!duel.shotFiredThisTurn) {
              duel.shotFiredThisTurn = true;
              const sx = atkLeft ? duel.leftBaseX + 34 : duel.rightBaseX - 34;
              const tx = atkLeft ? duel.rightBaseX - 6 : duel.leftBaseX + 6;
              const sy = duel.groundY - 66;
              const ty = duel.groundY - 68;
              const flightSec = 0.62;
              const willHit = (duel.turnCount + hitToggleBag) % 2 === 0;
              duel.nextOutcomeHit = willHit;
              snowballs.push({
                x: sx,
                y: sy,
                vx: (tx - sx) / flightSec,
                vy: (ty - sy - 0.5 * 440 * flightSec * flightSec) / flightSec,
                targetX: tx,
                fromLeft: atkLeft,
                willHit,
                dodgeTriggered: false,
                trail: [],
              });
            }
          } else {
            const oppHitActive = atkLeft ? duel.rightReactionTimer > 0.15 : duel.leftReactionTimer > 0.15;
            atkPose = oppHitActive && duel.nextOutcomeHit ? 3 : 0;
          }

          if (atkLeft) {
            if (duel.leftReactionTimer <= 0) duel.leftPose = atkPose;
          } else {
            if (duel.rightReactionTimer <= 0) duel.rightPose = atkPose;
          }

          if (atkLeft && duel.rightReactionTimer <= 0) {
            duel.rightPose = 0;
          } else if (!atkLeft && duel.leftReactionTimer <= 0) {
            duel.leftPose = 0;
          }

          if (duel.turnTimer >= 2.15) {
            duel.turnCount += 1;
            if (duel.turnCount >= duel.maxTurns) {
              duel.phase = 'exiting';
              duel.phaseTime = 0;
            } else {
              duel.attackerIsLeft = !duel.attackerIsLeft;
              duel.turnTimer = 0;
              duel.shotFiredThisTurn = false;
            }
          }
        } else if (duel.phase === 'exiting') {
          duel.leftPose = 3;
          duel.rightPose = 5;
          if (duel.phaseTime >= 1.15) {
            duel = null;
            nextDuelCooldown = 5.5 + Math.random() * 4.0;
          }
        }
      }

      // 5. Update Flying 3D Snowballs + Dodges & Face-Splat Hits
      for (let i = snowballs.length - 1; i >= 0; i--) {
        const sb = snowballs[i];
        sb.trail.push({ x: sb.x, y: sb.y });
        if (sb.trail.length > 6) sb.trail.shift();

        sb.x += sb.vx * dt;
        sb.vy += 440 * dt;
        sb.y += sb.vy * dt;

        const distRemaining = sb.fromLeft ? sb.targetX - sb.x : sb.x - sb.targetX;

        if (!sb.willHit && !sb.dodgeTriggered && distRemaining < 95 && duel) {
          sb.dodgeTriggered = true;
          if (sb.fromLeft) {
            duel.rightPose = 4;
            duel.rightReactionTimer = 0.85;
          } else {
            duel.leftPose = 4;
            duel.leftReactionTimer = 0.85;
          }
        }

        if (!sb.willHit && sb.dodgeTriggered && distRemaining < -28) {
          if (duel) {
            if (sb.fromLeft && duel.rightPose === 4) duel.rightPose = 5;
            if (!sb.fromLeft && duel.leftPose === 4) duel.leftPose = 5;
          }
          if (distRemaining < -95) {
            spawnPuff(sb.x, sb.y, 11, 0.85);
            snowballs.splice(i, 1);
            continue;
          }
        }

        if (sb.willHit && distRemaining <= 0) {
          spawnPuff(sb.x, sb.y, 20, 1.22);
          if (duel) {
            if (sb.fromLeft) {
              duel.rightPose = 6;
              duel.rightRecoil = 14;
              duel.rightReactionTimer = 1.15;
              duel.leftPose = 3;
            } else {
              duel.leftPose = 6;
              duel.leftRecoil = -14;
              duel.leftReactionTimer = 1.15;
              duel.rightPose = 3;
            }
          }
          snowballs.splice(i, 1);
          continue;
        }

        if (sb.y > BASE_H) {
          snowballs.splice(i, 1);
        }
      }

      if (duel) {
        if (duel.leftPose === 6 && duel.leftReactionTimer > 0 && duel.leftReactionTimer < 0.68) {
          duel.leftPose = 7;
          spawnPuff(duel.leftBaseX, duel.groundY - 58, 6, 0.6);
        }
        if (duel.rightPose === 6 && duel.rightReactionTimer > 0 && duel.rightReactionTimer < 0.68) {
          duel.rightPose = 7;
          spawnPuff(duel.rightBaseX, duel.groundY - 58, 6, 0.6);
        }
      }

      for (let i = puffs.length - 1; i >= 0; i--) {
        const pf = puffs[i];
        pf.x += pf.vx * dt;
        pf.y += pf.vy * dt;
        pf.vy += 240 * dt;
        pf.alpha -= dt * 1.95;
        if (pf.alpha <= 0) puffs.splice(i, 1);
      }

      for (const fl of flakes) {
        fl.y += fl.vy * dt;
        fl.x += Math.sin(tSec * 1.1 + fl.phase) * fl.drift * dt;
        if (fl.y > BASE_H + 10) {
          fl.y = -10;
          fl.x = Math.random() * BASE_W;
        }
      }

      // ==================== RENDER IN 1376x768 SPACE ====================
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const scaleCover = Math.max(cw / BASE_W, ch / BASE_H);
      const scaleContainH = ch / BASE_H;
      const useScale = cw / ch > 2.05 ? cw / BASE_W : scaleCover;
      const offsetX = (cw - BASE_W * useScale) * 0.5;
      const offsetY =
        cw / ch > 1.85
          ? (ch - BASE_H * useScale) * 0.28
          : (ch - BASE_H * scaleContainH) * 0.5;
      ctx.translate(offsetX, cw / ch > 1.79 ? offsetY : (ch - BASE_H * useScale) * 0.5);
      ctx.scale(useScale, useScale);

      // 1. Clean 3D North Pole Village Background
      if (sprites.bg.complete && sprites.bg.naturalWidth > 0) {
        ctx.drawImage(sprites.bg, 0, 0, BASE_W, BASE_H);
      } else {
        ctx.fillStyle = '#071832';
        ctx.fillRect(0, 0, BASE_W, BASE_H);
      }

      // 2. Twinkling Warm Christmas Tree & Village Lights
      const sparklePts: Array<[number, number, string]> = [
        [705, 345, '#fef08a'],
        [785, 375, '#fca5a5'],
        [635, 398, '#86efac'],
        [742, 415, '#fde047'],
        [818, 438, '#fef08a'],
        [670, 462, '#fca5a5'],
        [765, 480, '#fde047'],
        [1270, 145, '#fde047'],
        [98, 72, '#fde68a'],
      ];
      for (let i = 0; i < sparklePts.length; i++) {
        const [sx, sy, col] = sparklePts[i];
        const tw = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(tSec * 3.1 + i * 1.9), 2);
        const rad = 12 + tw * 14;
        const g = ctx.createRadialGradient(sx, sy, 1, sx, sy, rad);
        g.addColorStop(0, col);
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.save();
        ctx.globalAlpha = 0.5 * tw;
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(sx, sy, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 3. Seamless 6-Frame 3D Doorway Peeking & Waving Elves (Right Cookie House & Left Cottage!)
      for (const pk of doorPeekers) {
        const strip = pk.spot === 'cookie-door' ? sprites.doorPeekGreen6 : sprites.doorPeekBlue6;
        if (!strip.img.complete || strip.img.naturalWidth <= 0) continue;

        const p = pk.elapsed / pk.duration;
        // Smooth emerge & retreat curve
        let slide01 = 1;
        if (p < 0.14) slide01 = p / 0.14;
        else if (p > 0.86) slide01 = Math.max(0, (1 - p) / 0.14);
        const eased = 1 - Math.pow(1 - slide01, 3);

        // Smooth 6-frame sequential doorway story:
        // 0 (shy peek gripping jamb) -> 1 (lean head out looking around) -> 2 (raise hand)
        // -> 3 <-> 4 (joyful 2-pose wave + wink loop!) -> 5 (lower hand & lean back) -> 0 (retreat)
        let frameIdx = 0;
        if (p < 0.18) frameIdx = 0;
        else if (p < 0.31) frameIdx = 1;
        else if (p < 0.41) frameIdx = 2;
        else if (p < 0.74) {
          const waveTick = Math.floor(((p - 0.41) * pk.duration) / 0.32);
          frameIdx = waveTick % 2 === 0 ? 3 : 4;
        } else if (p < 0.87) {
          frameIdx = 5;
        } else {
          frameIdx = 0;
        }

        const sx = frameIdx * strip.cellW;

        ctx.save();
        if (pk.spot === 'cookie-door') {
          const drawH = 102;
          const drawW = drawH * (strip.cellW / strip.cellH);
          // In `sheet-door-peek-6.png`, `cellW - 20` is the straight vertical doorframe cut line,
          // and the rightmost 20px is the gripping green mitten wrapping around the outside brick jamb!
          const wrapPx = (20 / strip.cellW) * drawW;

          // Clip inside doorway opening + 12px outside right brick edge so gripping mitten wraps around brick jamb
          // while emerging/retreating body stays cleanly occluded behind the wall!
          ctx.beginPath();
          ctx.moveTo(1224, 486);
          ctx.lineTo(1224, 388);
          ctx.arc(1275, 388, 51, Math.PI, 0, false);
          ctx.lineTo(1326 + wrapPx * eased, 388);
          ctx.lineTo(1326 + wrapPx * eased, 486);
          ctx.closePath();
          ctx.clip();

          const hiddenShift = (1 - eased) * (drawW * 0.85);
          const jambX = 1326 + hiddenShift;
          const topY = 380;

          ctx.drawImage(
            strip.img,
            sx,
            0,
            strip.cellW,
            strip.cellH,
            jambX - (drawW - wrapPx),
            topY,
            drawW,
            drawH
          );

          const doorGlow = ctx.createRadialGradient(1280, 425, 8, 1280, 425, 72);
          doorGlow.addColorStop(0, 'rgba(255, 196, 98, 0.18)');
          doorGlow.addColorStop(1, 'rgba(255, 160, 60, 0)');
          ctx.globalCompositeOperation = 'screen';
          ctx.fillStyle = doorGlow;
          ctx.fillRect(1222, 335, 114, 152);
        } else {
          const drawH = 78;
          const drawW = drawH * (strip.cellW / strip.cellH);
          const wrapPx = (20 / strip.cellW) * drawW;

          // Mirrored on Left Cottage doorway (`left jamb at x = 185`)
          ctx.beginPath();
          ctx.moveTo(185 - wrapPx * eased, 456);
          ctx.lineTo(185 - wrapPx * eased, 376);
          ctx.lineTo(185, 376);
          ctx.arc(214.5, 376, 29.5, Math.PI, 0, false);
          ctx.lineTo(244, 456);
          ctx.closePath();
          ctx.clip();

          const hiddenShift = (1 - eased) * (drawW * 0.85);
          const leftJambX = 185 - hiddenShift;
          const topY = 374;

          ctx.save();
          ctx.translate(leftJambX, topY);
          ctx.scale(-1, 1);
          ctx.drawImage(
            strip.img,
            sx,
            0,
            strip.cellW,
            strip.cellH,
            -(drawW - wrapPx),
            0,
            drawW,
            drawH
          );
          ctx.restore();

          const cottageGlow = ctx.createRadialGradient(212, 412, 5, 212, 412, 46);
          cottageGlow.addColorStop(0, 'rgba(255, 190, 92, 0.18)');
          cottageGlow.addColorStop(1, 'rgba(255, 150, 55, 0)');
          ctx.globalCompositeOperation = 'screen';
          ctx.fillStyle = cottageGlow;
          ctx.fillRect(178, 345, 68, 112);
        }
        ctx.restore();
      }

      // 4. Depth-Sorted Courtyard 3D Characters
      type RenderCmd = { y: number; draw: () => void };
      const cmds: RenderCmd[] = [];

      // 4A. Ground-Anchored Gift-Box Pop-Up Elf (`x = 648, feetY = 615`)
      cmds.push({
        y: 615,
        draw: () => {
          const giftX = 648;
          const giftFeetY = 615;
          let giftFrame = 0;
          let giftTilt = 0;

          if (treeGiftTimer < 3.5) {
            giftFrame = 0;
          } else if (treeGiftTimer < 4.2) {
            giftFrame = 0;
            giftTilt = Math.sin((treeGiftTimer - 3.5) * 40) * 0.045;
          } else if (treeGiftTimer < 4.68) {
            giftFrame = 1;
          } else if (treeGiftTimer < 8.45) {
            const sub = treeGiftTimer - 4.68;
            giftFrame = Math.floor(sub / 0.72) % 2 === 0 ? 2 : 3;
          } else if (treeGiftTimer < 8.95) {
            giftFrame = 1;
          } else {
            giftFrame = 0;
          }

          drawStripFrameGrounded(
            ctx,
            sprites.giftPop,
            giftFrame,
            giftX,
            giftFeetY,
            96,
            false,
            0,
            giftTilt,
            1,
            1.18
          );
        },
      });

      // 4B. Interactive 3D Courtyard Snowball Fight
      if (duel) {
        const d = duel;
        let slide01 = 1;
        if (d.phase === 'entering') slide01 = Math.min(1, d.phaseTime / 1.1);
        else if (d.phase === 'exiting') slide01 = Math.max(0, 1 - d.phaseTime / 1.15);
        const eased = 1 - Math.pow(1 - slide01, 2.4);

        const lx = d.leftBaseX - (1 - eased) * 210 + d.leftRecoil;
        const rx = d.rightBaseX + (1 - eased) * 210 + d.rightRecoil;
        const trotBobL = slide01 < 0.99 ? -Math.abs(Math.sin(d.elapsed * 11)) * 6 : 0;
        const trotBobR = slide01 < 0.99 ? -Math.abs(Math.sin(d.elapsed * 11 + 1.3)) * 6 : 0;
        const dodgeCrouchL = d.leftPose === 4 ? 5 : d.leftPose === 5 ? -5 : 0;
        const dodgeCrouchR = d.rightPose === 4 ? 5 : d.rightPose === 5 ? -5 : 0;

        cmds.push({
          y: d.groundY,
          draw: () => {
            drawStripFrameGrounded(
              ctx,
              sprites.snowballBlue,
              d.leftPose,
              lx,
              d.groundY,
              112,
              d.phase === 'exiting',
              trotBobL + dodgeCrouchL,
              d.leftRecoil * 0.008,
              Math.min(1, eased * 1.35)
            );
            drawStripFrameGrounded(
              ctx,
              sprites.snowballGreen,
              d.rightPose,
              rx,
              d.groundY,
              112,
              d.phase !== 'exiting',
              trotBobR + dodgeCrouchR,
              d.rightRecoil * 0.008,
              Math.min(1, eased * 1.35)
            );
          },
        });
      }

      // 4C. Seamless Whole-Body 6-Frame 3D Courtyard Parades & Riders
      for (const w of walkers) {
        cmds.push({
          y: w.y,
          draw: () => {
            if (w.kind === 'snowman-elf-parade') {
              // Fluid 20-Frame (22.5 FPS) 2-Bone Skinned 3D Pixar Snowman Leader
              const smFrame = Math.floor(w.animTime * 22.5) % 20;
              drawStripFrameGrounded(
                ctx,
                sprites.snowmanMarch20,
                smFrame,
                w.x,
                w.y,
                148 * w.scale,
                w.dir === -1
              );

              // 3 Colorful Fluid 20-Frame (24 FPS) 2-Bone Skinned 3D Elves Marching Behind Snowman!
              const followerStrips = [
                sprites.elfMarchGreen20,
                sprites.elfMarchBlue20,
                sprites.elfMarchRed20,
              ];
              for (let idx = 0; idx < followerStrips.length; idx++) {
                const spacing = 84 * w.scale;
                const fx = w.x - w.dir * (idx + 1) * spacing;
                const fy = w.y + (idx % 2 === 0 ? 3 : -2);
                const elfFrame = Math.floor(w.animTime * 24.0 + (idx + 1) * 7) % 20;
                drawStripFrameGrounded(
                  ctx,
                  followerStrips[idx],
                  elfFrame,
                  fx,
                  fy,
                  118 * w.scale,
                  w.dir === -1
                );
              }
            } else if (w.kind === 'bear-rider') {
              // Seamless 6-Frame 3D Pixar Elf Riding Polar Bear Rotary Gallop!
              const bearFrame = Math.floor(w.animTime * 10.6) % 6;
              drawStripFrameGrounded(
                ctx,
                sprites.bearRider6,
                bearFrame,
                w.x,
                w.y,
                142 * w.scale,
                w.dir === -1,
                0,
                0,
                1,
                1.15
              );
            } else if (w.kind === 'reindeer-canter') {
              const sheet =
                w.variant % 2 === 0 ? sprites.reindeerRedSheet : sprites.reindeerGreenSheet;
              drawCanteringReindeer(
                ctx,
                sheet,
                w.x,
                w.y,
                148 * w.scale,
                w.dir === -1,
                w.animTime
              );
            }
          },
        });
      }

      cmds.sort((a, b) => a.y - b.y);
      for (const c of cmds) c.draw();

      // 5. Flying 3D Shaded Snowballs + Motion Trail + Snow Bursts
      for (const sb of snowballs) {
        for (let t = 0; t < sb.trail.length; t++) {
          const pt = sb.trail[t];
          const frac = (t + 1) / (sb.trail.length + 1);
          ctx.save();
          ctx.globalAlpha = frac * 0.38;
          ctx.fillStyle = '#e0f2fe';
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 3 + frac * 4.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        const g = ctx.createRadialGradient(sb.x - 3, sb.y - 3, 1.2, sb.x, sb.y, 10);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.65, '#dbeafe');
        g.addColorStop(1, '#60a5fa');
        ctx.save();
        ctx.shadowColor = 'rgba(15, 23, 42, 0.35)';
        ctx.shadowBlur = 6;
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(sb.x, sb.y, 9.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      for (const pf of puffs) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, pf.alpha);
        const pg = ctx.createRadialGradient(pf.x - 1, pf.y - 1, 0.5, pf.x, pf.y, pf.r);
        pg.addColorStop(0, '#ffffff');
        pg.addColorStop(1, '#bae6fd');
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.arc(pf.x, pf.y, pf.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 6. Foreground Architectural Occlusion (Bottom-Left Snowy Stone Wall)
      if (sprites.fgOccluders.complete && sprites.fgOccluders.naturalWidth > 0) {
        ctx.drawImage(sprites.fgOccluders, 0, 0, BASE_W, BASE_H);
      }

      // 7. Gentle Falling North Pole Snowflakes
      for (const fl of flakes) {
        ctx.save();
        ctx.globalAlpha = fl.alpha;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(fl.x, fl.y, fl.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      ctx.restore();
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden bg-[#061224]">
      <canvas ref={canvasRef} className="h-full w-full block" />
      {dimmed && <div className="absolute inset-0 bg-[#051020]/14" />}
    </div>
  );
}
