export type SaddleColorKey = 'red' | 'green' | 'blue' | 'purple';

export const SADDLE_PALETTE: Array<{
  key: SaddleColorKey;
  hex: string;
  badgeBg: string;
  label: string;
}> = [
  { key: 'red', hex: '#dc2626', badgeBg: '#991b1b', label: 'Red' },
  { key: 'green', hex: '#16a34a', badgeBg: '#166534', label: 'Green' },
  { key: 'blue', hex: '#2563eb', badgeBg: '#1e40af', label: 'Blue' },
  { key: 'purple', hex: '#9333ea', badgeBg: '#6b21a8', label: 'Purple' },
];

export function formatOrdinal(rank: number): string {
  if (rank === 1) return '1st';
  if (rank === 2) return '2nd';
  if (rank === 3) return '3rd';
  return `${rank}th`;
}

/** Each sprite sheet (`reindeer-sheet-<color>.png`) has 7 cells of 440x380:
 *  Cell 0 = Poised Starting-Gate Stance
 *  Cells 1..6 = 6-Frame 3D Pixar Rotary Gallop Cycle (synchronized legs + head/antler bob)
 */
const SHEET_CELL_W = 440;
const SHEET_CELL_H = 380;
const GALLOP_FRAME_COUNT = 6;

/** Duration (seconds) for HUD & keypad to fade out cleanly BEFORE the slow-motion finish arch scene begins */
export const UI_FADEOUT_LEAD_SEC = 0.46;

export interface ReindeerAssets {
  bg: HTMLImageElement;
  sheets: Record<SaddleColorKey, HTMLImageElement>;
  startArchBack: HTMLImageElement;
  startArchFront: HTMLImageElement;
  finishArchBack: HTMLImageElement;
  finishArchFront: HTMLImageElement;
  fencePost: HTMLImageElement;
  fenceRail: HTMLImageElement;
  decorBow: HTMLImageElement;
  decorGarland: HTMLImageElement;
  decorRibbon: HTMLImageElement;
  decorLantern: HTMLImageElement;
  decorWreath: HTMLImageElement;
}

let cachedAssets: ReindeerAssets | null = null;

export function loadReindeerRaceAssets(): ReindeerAssets {
  if (cachedAssets) return cachedAssets;
  const makeImg = (src: string) => {
    const img = new Image();
    img.src = src;
    return img;
  };
  cachedAssets = {
    bg: makeImg('/art/reindeer-track-bg.jpg'),
    sheets: {
      red: makeImg('/art/reindeer-sheet-red.png'),
      green: makeImg('/art/reindeer-sheet-green.png'),
      blue: makeImg('/art/reindeer-sheet-blue.png'),
      purple: makeImg('/art/reindeer-sheet-purple.png'),
    },
    startArchBack: makeImg('/art/reindeer-start-arch-back.png'),
    startArchFront: makeImg('/art/reindeer-start-arch-front.png'),
    finishArchBack: makeImg('/art/reindeer-finish-arch-back.png'),
    finishArchFront: makeImg('/art/reindeer-finish-arch-front.png'),
    fencePost: makeImg('/art/reindeer-fence-post.png'),
    fenceRail: makeImg('/art/reindeer-fence-rail.png'),
    decorBow: makeImg('/art/reindeer-decor-bow.png'),
    decorGarland: makeImg('/art/reindeer-decor-garland.png'),
    decorRibbon: makeImg('/art/reindeer-decor-ribbon.png'),
    decorLantern: makeImg('/art/reindeer-decor-lantern.png'),
    decorWreath: makeImg('/art/reindeer-winner-wreath.png'),
  };
  return cachedAssets;
}

export interface RacerAnimState {
  playerId: string;
  saddleNumber: number; // 1..4
  saddleKey: SaddleColorKey;
  laneIndex: number; // 0 (upper lane) .. N-1 (lower lane)
  name: string;
  isMe: boolean;
  count: number; // 0..targetPresses
  sharedRank: number; // Tie-aware shared rank during active race
  finishOrderIdx: number; // Strict 0..N-1 order locked for crystal-clear slow-mo finish crossing
  prevStrictAheadCount: number;
  screenX: number; // Normalized horizontal position on screen
  velX: number; // Normalized screen-widths per second
  gallopFrameCursor: number; // Continuous 0..6 cursor through the 6-frame 3D gallop cycle
  stumbleSec: number; // > 0 on wrong button press (0.45s)
  crossedFinishLine: boolean;
  lastDustStride: number;
}

export interface SnowParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  alpha: number;
  golden?: boolean;
}

export interface RaceWorldSim {
  racers: RacerAnimState[];
  particles: SnowParticle[];
  scrollPx: number;
  currentTrackSpeed: number;
  gateWorldOffsetPx: number;
  gateDoorOpen01: number;
  goFlashSec: number;
  wasActive: boolean;
  /** Activated the exact instant 1st place hits their final button */
  finishCrossStarted: boolean;
  finishElapsedSec: number;
  finishArchNormX: number;
  /** True as soon as the 1st-place reindeer's chest crosses the 3D Finish Line plane */
  leaderCrossedFinishLine: boolean;
}

export function createRaceWorldSim(
  participantIds: string[],
  namesById: Record<string, string>,
  myPlayerId?: string,
  wideTvLayout = false
): RaceWorldSim {
  const startPackX = wideTvLayout ? 0.31 : 0.28;
  const centerRank = (participantIds.length - 1) * 0.5;

  const racers: RacerAnimState[] = participantIds.map((pid, idx) => ({
    playerId: pid,
    saddleNumber: idx + 1,
    saddleKey: SADDLE_PALETTE[idx % SADDLE_PALETTE.length].key,
    laneIndex: idx,
    name: namesById[pid] || `Racer ${idx + 1}`,
    isMe: pid === myPlayerId,
    count: 0,
    sharedRank: centerRank,
    finishOrderIdx: idx,
    prevStrictAheadCount: 0,
    // Slight diagonal stagger matching the 3/4 starting gate line so all 4 deer stand evenly behind the START line!
    screenX: startPackX + (idx / Math.max(1, participantIds.length - 1)) * 0.055,
    velX: 0,
    gallopFrameCursor: (idx * 0.45) % GALLOP_FRAME_COUNT,
    stumbleSec: 0,
    crossedFinishLine: false,
    lastDustStride: 0,
  }));

  return {
    racers,
    particles: [],
    scrollPx: 0,
    currentTrackSpeed: 0,
    gateWorldOffsetPx: 0,
    gateDoorOpen01: 0,
    goFlashSec: 0,
    wasActive: false,
    finishCrossStarted: false,
    finishElapsedSec: 0,
    finishArchNormX: 1.32,
    leaderCrossedFinishLine: false,
  };
}

function hashBay(bayIndex: number, salt = 0): number {
  let x = (bayIndex * 374761393 + salt * 668265263) | 0;
  x = ((x ^ (x >>> 13)) * 1274126177) | 0;
  return (x ^ (x >>> 16)) >>> 0;
}

function computeArchLayout(centerX: number, H: number) {
  // Positioned so far-left post snow mound (`y=0.755`) sits at upper track edge (`0.675*H`)
  // and near-right foreground post snow mound (`y=0.915`) sits at lower track edge (`0.815*H`)!
  const archH = H * 0.86;
  const archW = H * 0.78;
  const archLeft = centerX - archW * 0.49;
  const archTop = H * 0.03;

  const farPostBaseX = archLeft + archW * 0.175;
  const farPostBaseY = archTop + archH * 0.755;
  const nearPostBaseX = archLeft + archW * 0.805;
  const nearPostBaseY = archTop + archH * 0.915;

  return {
    archLeft,
    archTop,
    archW,
    archH,
    farPostBaseX,
    farPostBaseY,
    nearPostBaseX,
    nearPostBaseY,
  };
}

function getArchLineXAtY(layout: ReturnType<typeof computeArchLayout>, y: number): number {
  const denom = Math.max(1, layout.nearPostBaseY - layout.farPostBaseY);
  const t = Math.max(0, Math.min(1, (y - layout.farPostBaseY) / denom));
  return layout.farPostBaseX + (layout.nearPostBaseX - layout.farPostBaseX) * t;
}

function draw3DArchGroundAndBack(
  ctx: CanvasRenderingContext2D,
  backImg: HTMLImageElement,
  layout: ReturnType<typeof computeArchLayout>,
  kind: 'start' | 'finish',
  doorOpen01: number
) {
  const {
    archLeft,
    archTop,
    archW,
    archH,
    farPostBaseX,
    farPostBaseY,
    nearPostBaseX,
    nearPostBaseY,
  } = layout;

  ctx.save();

  // 1. Cohesive Snow-Bank Shadow Cast Across the Sunlit Snow Track (matches cabin/fence shadow hue in bg!)
  ctx.save();
  ctx.strokeStyle = 'rgba(108, 140, 196, 0.24)';
  ctx.lineWidth = Math.max(14, archW * 0.075);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(farPostBaseX - archW * 0.03, farPostBaseY + 2);
  ctx.lineTo(nearPostBaseX - archW * 0.03, nearPostBaseY + 2);
  ctx.stroke();

  // Soft snow-contact shadow ellipses beneath both post snow mounds
  ctx.fillStyle = 'rgba(95, 128, 188, 0.28)';
  ctx.beginPath();
  ctx.ellipse(farPostBaseX, farPostBaseY + 3, archW * 0.13, archH * 0.028, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(nearPostBaseX, nearPostBaseY + 4, archW * 0.16, archH * 0.034, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 2. Snow-Blended Ground Line Between the Two Timber Posts
  const dx = nearPostBaseX - farPostBaseX;
  const dy = nearPostBaseY - farPostBaseY;
  const lineLen = Math.hypot(dx, dy);
  const angle = Math.atan2(dy, dx);

  ctx.save();
  ctx.translate(farPostBaseX, farPostBaseY);
  ctx.rotate(angle);

  if (kind === 'finish') {
    // Perspective snow-dusted checkered finish ribbon painted into the packed snow!
    const cols = 16;
    const cellLen = lineLen / cols;
    const stripW = Math.max(10, archW * 0.055);
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < 2; r++) {
        const isLight = (c + r) % 2 === 0;
        ctx.fillStyle = isLight ? 'rgba(255, 255, 255, 0.78)' : 'rgba(30, 41, 59, 0.52)';
        ctx.fillRect(c * cellLen, -stripW * 0.5 + r * (stripW * 0.5), cellLen + 0.6, stripW * 0.5);
      }
    }
    // Soft snow-powder frost edge along checkered strip so it sits inside the snow
    ctx.strokeStyle = 'rgba(226, 240, 255, 0.65)';
    ctx.lineWidth = 2;
    ctx.strokeRect(0, -stripW * 0.5, lineLen, stripW);
  } else {
    // Festive crimson & pine-gold starting line painted into the snow
    const stripW = Math.max(7, archW * 0.036);
    ctx.fillStyle = 'rgba(185, 28, 28, 0.48)';
    ctx.fillRect(0, -stripW * 0.5, lineLen, stripW);
    ctx.fillStyle = 'rgba(253, 224, 71, 0.55)';
    ctx.fillRect(0, -1.5, lineLen, 3);
  }
  ctx.restore();

  // 3. Warm Golden Lantern Light Spill Onto the Snow Around Far Post
  const farGlow = ctx.createRadialGradient(
    farPostBaseX - archW * 0.04,
    farPostBaseY - archH * 0.04,
    2,
    farPostBaseX - archW * 0.04,
    farPostBaseY - archH * 0.04,
    archW * 0.22
  );
  farGlow.addColorStop(0, 'rgba(254, 215, 102, 0.26)');
  farGlow.addColorStop(1, 'rgba(254, 215, 102, 0)');
  ctx.fillStyle = farGlow;
  ctx.beginPath();
  ctx.arc(farPostBaseX - archW * 0.04, farPostBaseY - archH * 0.04, archW * 0.22, 0, Math.PI * 2);
  ctx.fill();

  // 4. 3D Back Arch Sprite (Far Timber Post + Overhead Banner + Snow Caps + Far Lantern)
  if (backImg.complete && backImg.naturalWidth > 0) {
    ctx.drawImage(backImg, archLeft, archTop, archW, archH);
  }

  // 5. Starting Gate Wooden Swing-Bar (Swings Open Smoothly at GO!)
  if (kind === 'start' && doorOpen01 < 0.99) {
    ctx.save();
    const swingAngle = angle - doorOpen01 * 0.85;
    const gateLen = lineLen * (1 - doorOpen01 * 0.35);
    const railLiftY = archH * 0.13;
    ctx.translate(farPostBaseX + archW * 0.02, farPostBaseY - railLiftY);
    ctx.rotate(swingAngle);
    const barGrad = ctx.createLinearGradient(0, -5, 0, 5);
    barGrad.addColorStop(0, '#fde68a');
    barGrad.addColorStop(0.35, '#b45309');
    barGrad.addColorStop(1, '#5c2d0c');
    ctx.fillStyle = barGrad;
    ctx.globalAlpha = 1 - doorOpen01 * 0.45;
    ctx.beginPath();
    ctx.roundRect(0, -4.5, gateLen, 9, 4);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}

function draw3DArchFront(
  ctx: CanvasRenderingContext2D,
  frontImg: HTMLImageElement,
  layout: ReturnType<typeof computeArchLayout>
) {
  const { archLeft, archTop, archW, archH, nearPostBaseX, nearPostBaseY } = layout;
  ctx.save();

  // Warm golden lantern light spill onto foreground snow + subtle warm halo on foreground brass lantern
  const nearSnowGlow = ctx.createRadialGradient(
    nearPostBaseX - archW * 0.05,
    nearPostBaseY - archH * 0.03,
    4,
    nearPostBaseX - archW * 0.05,
    nearPostBaseY - archH * 0.03,
    archW * 0.26
  );
  nearSnowGlow.addColorStop(0, 'rgba(254, 215, 102, 0.28)');
  nearSnowGlow.addColorStop(1, 'rgba(254, 215, 102, 0)');
  ctx.fillStyle = nearSnowGlow;
  ctx.beginPath();
  ctx.arc(nearPostBaseX - archW * 0.05, nearPostBaseY - archH * 0.03, archW * 0.26, 0, Math.PI * 2);
  ctx.fill();

  if (frontImg.complete && frontImg.naturalWidth > 0) {
    ctx.drawImage(frontImg, archLeft, archTop, archW, archH);
  }

  // Soft pulsing warm lantern bloom on the foreground brass lantern
  const pulse = 0.88 + 0.12 * Math.sin(performance.now() * 0.005);
  const lanternX = archLeft + archW * 0.74;
  const lanternY = archTop + archH * 0.355;
  const lanternGlow = ctx.createRadialGradient(
    lanternX,
    lanternY,
    2,
    lanternX,
    lanternY,
    archW * 0.14 * pulse
  );
  lanternGlow.addColorStop(0, 'rgba(255, 244, 180, 0.55)');
  lanternGlow.addColorStop(0.5, 'rgba(251, 191, 36, 0.22)');
  lanternGlow.addColorStop(1, 'rgba(251, 191, 36, 0)');
  ctx.fillStyle = lanternGlow;
  ctx.beginPath();
  ctx.arc(lanternX, lanternY, archW * 0.14 * pulse, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function draw3DForegroundHolidayFence(
  ctx: CanvasRenderingContext2D,
  assets: ReindeerAssets,
  W: number,
  H: number,
  scrollPx: number
) {
  const postReady = assets.fencePost.complete && assets.fencePost.naturalWidth > 0;
  const railReady = assets.fenceRail.complete && assets.fenceRail.naturalWidth > 0;
  if (!postReady || !railReady) return;

  const fenceScroll = scrollPx * 1.38;
  const baySpan = Math.max(155, Math.round(H * 0.42));
  const postH = H * 0.235;
  const postW = postH * (assets.fencePost.naturalWidth / assets.fencePost.naturalHeight);
  const postTopY = H - postH + H * 0.022;

  const railW = baySpan + postW * 0.36;
  const railH = Math.max(18, H * 0.064);
  const upperRailY = postTopY + postH * 0.26;
  const lowerRailY = postTopY + postH * 0.56;

  const firstBay = Math.floor(fenceScroll / baySpan) - 1;
  const numBays = Math.ceil(W / baySpan) + 3;
  const nowMs = performance.now();

  ctx.save();

  // Soft snowy foreground verge along bottom edge so posts ground into plush snow
  const vergeGrad = ctx.createLinearGradient(0, H * 0.89, 0, H);
  vergeGrad.addColorStop(0, 'rgba(226, 238, 255, 0)');
  vergeGrad.addColorStop(0.55, 'rgba(219, 234, 254, 0.55)');
  vergeGrad.addColorStop(1, 'rgba(203, 223, 250, 0.85)');
  ctx.fillStyle = vergeGrad;
  ctx.fillRect(0, H * 0.89, W, H * 0.11);

  // PASS 1: 3D Snow-Topped Horizontal Wooden Rails + Rail-Mounted Holiday Garlands, Ribbons & Fairy Lights!
  for (let i = 0; i < numBays; i++) {
    const bayIdx = firstBay + i;
    const postLeftX = bayIdx * baySpan - fenceScroll;
    const railLeftX = postLeftX + postW * 0.34;

    ctx.drawImage(assets.fenceRail, railLeftX, lowerRailY, railW, railH);
    ctx.drawImage(assets.fenceRail, railLeftX, upperRailY, railW, railH);

    const railDecorRoll = hashBay(bayIdx, 11) % 5;
    if (
      (railDecorRoll === 0 || railDecorRoll === 3) &&
      assets.decorGarland.complete &&
      assets.decorGarland.naturalWidth > 0
    ) {
      // 3D Pine Garland Swag with Twinkling Fairy Lights slung between posts!
      const garW = baySpan * 0.84;
      const garH = garW * (assets.decorGarland.naturalHeight / assets.decorGarland.naturalWidth);
      const garX = postLeftX + postW * 0.5 + (baySpan - garW) * 0.5;
      const garY = upperRailY + railH * 0.12;
      ctx.drawImage(assets.decorGarland, garX, garY, garW, garH);

      // Animated twinkling warm fairy-light glints along the garland!
      for (let b = 0; b < 4; b++) {
        const u = (b + 0.5) / 4;
        const bx = garX + garW * (0.14 + u * 0.72);
        const sag = Math.sin(u * Math.PI) * garH * 0.44;
        const by = garY + garH * 0.24 + sag;
        const twinkle = 0.55 + 0.45 * Math.sin(nowMs * 0.007 + bayIdx * 1.7 + b * 2.1);
        const lg = ctx.createRadialGradient(bx, by, 1, bx, by, H * 0.028);
        lg.addColorStop(0, `rgba(255, 250, 195, ${0.85 * twinkle})`);
        lg.addColorStop(0.5, `rgba(251, 191, 36, ${0.38 * twinkle})`);
        lg.addColorStop(1, 'rgba(251, 191, 36, 0)');
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.arc(bx, by, H * 0.028, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (
      railDecorRoll === 1 &&
      assets.decorRibbon.complete &&
      assets.decorRibbon.naturalWidth > 0
    ) {
      // 3D Swirling Red & Gold Holiday Ribbon Streamer along the rail!
      const ribW = baySpan * 0.66;
      const ribH = ribW * (assets.decorRibbon.naturalHeight / assets.decorRibbon.naturalWidth);
      const ribX = postLeftX + postW * 0.5 + (baySpan - ribW) * 0.5;
      const ribY = upperRailY + railH * 0.16;
      ctx.drawImage(assets.decorRibbon, ribX, ribY, ribW, ribH);
    } else if (railDecorRoll === 2) {
      // Colorful Christmas String Lights draped gracefully across the top rail!
      const colors = ['#fde047', '#f87171', '#4ade80', '#60a5fa'];
      const x0 = postLeftX + postW * 0.55;
      const x1 = postLeftX + baySpan + postW * 0.45;
      ctx.save();
      ctx.strokeStyle = 'rgba(30, 58, 38, 0.75)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(x0, upperRailY + railH * 0.35);
      ctx.quadraticCurveTo(
        (x0 + x1) * 0.5,
        upperRailY + railH * 1.15,
        x1,
        upperRailY + railH * 0.35
      );
      ctx.stroke();

      for (let b = 1; b <= 5; b++) {
        const t = b / 6;
        const lx = x0 + (x1 - x0) * t;
        const ly =
          upperRailY + railH * 0.35 + 4 * t * (1 - t) * (railH * 0.8);
        const col = colors[(bayIdx + b) & 3];
        const pulse = 0.7 + 0.3 * Math.sin(nowMs * 0.008 + b * 1.5 + bayIdx);
        ctx.fillStyle = col;
        ctx.globalAlpha = pulse;
        ctx.beginPath();
        ctx.arc(lx, ly + 2, Math.max(2.6, H * 0.008), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // PASS 2: 3D Snow-Capped Vertical Wooden Posts + Post-Mounted Wreaths, Bows & Brass Lanterns!
  for (let i = 0; i < numBays; i++) {
    const bayIdx = firstBay + i;
    const postLeftX = bayIdx * baySpan - fenceScroll;
    const postCenterX = postLeftX + postW * 0.5;

    ctx.drawImage(assets.fencePost, postLeftX, postTopY, postW, postH);

    const postDecorRoll = hashBay(bayIdx, 29) % 5;
    if (
      postDecorRoll === 0 &&
      assets.decorWreath.complete &&
      assets.decorWreath.naturalWidth > 0
    ) {
      // 3D Holiday Wreath hung proudly on the wooden post!
      const wrSize = postW * 0.96;
      ctx.drawImage(
        assets.decorWreath,
        postCenterX - wrSize * 0.5,
        postTopY + postH * 0.22,
        wrSize,
        wrSize
      );
    } else if (
      (postDecorRoll === 1 || postDecorRoll === 4) &&
      assets.decorBow.complete &&
      assets.decorBow.naturalWidth > 0
    ) {
      // 3D Plush Red Velvet Bow pinned to the wooden post!
      const bowSize = postW * 0.92;
      ctx.drawImage(
        assets.decorBow,
        postCenterX - bowSize * 0.5,
        postTopY + postH * 0.23,
        bowSize,
        bowSize
      );
    } else if (
      postDecorRoll === 2 &&
      assets.decorLantern.complete &&
      assets.decorLantern.naturalWidth > 0
    ) {
      // 3D Snow-Capped Glowing Brass Lantern perched atop the fence post!
      const lanW = postW * 0.72;
      const lanH = lanW * (assets.decorLantern.naturalHeight / assets.decorLantern.naturalWidth);
      const lanX = postCenterX - lanW * 0.5;
      const lanY = postTopY - lanH * 0.74;
      ctx.drawImage(assets.decorLantern, lanX, lanY, lanW, lanH);

      const lg = ctx.createRadialGradient(
        postCenterX,
        lanY + lanH * 0.58,
        2,
        postCenterX,
        lanY + lanH * 0.58,
        lanW * 1.15
      );
      lg.addColorStop(0, 'rgba(255, 240, 170, 0.58)');
      lg.addColorStop(0.55, 'rgba(251, 191, 36, 0.22)');
      lg.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(postCenterX, lanY + lanH * 0.58, lanW * 1.15, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

function drawSpriteSheetReindeer(
  ctx: CanvasRenderingContext2D,
  sheet: HTMLImageElement,
  racer: RacerAnimState,
  cx: number,
  groundY: number,
  deerH: number,
  isRunning: boolean,
  showNameTag: boolean,
  passSpeedRatio: number
) {
  const drawW = deerH * (SHEET_CELL_W / SHEET_CELL_H);
  const drawH = deerH;

  const wrappedCursor =
    ((racer.gallopFrameCursor % GALLOP_FRAME_COUNT) + GALLOP_FRAME_COUNT) % GALLOP_FRAME_COUNT;
  const frameIndex = isRunning ? 1 + Math.floor(wrappedCursor) : 0;

  const idleBobY = !isRunning ? Math.sin(performance.now() * 0.004 + racer.laneIndex) * 2.0 : 0;
  const leanRad =
    racer.stumbleSec > 0
      ? -0.08
      : passSpeedRatio > 0.08
        ? Math.min(0.055, passSpeedRatio * 0.055)
        : 0;
  const shakeX = racer.stumbleSec > 0 ? Math.sin(racer.stumbleSec * 52) * 3.5 : 0;

  const isAirborneFrame = isRunning && (frameIndex === 1 || frameIndex === 4);
  const shadowScale = isAirborneFrame ? 0.84 : 1.0;

  // 1. Snow contact shadow
  ctx.save();
  ctx.fillStyle = isAirborneFrame ? 'rgba(65, 98, 162, 0.22)' : 'rgba(65, 98, 162, 0.31)';
  ctx.beginPath();
  ctx.ellipse(
    cx + shakeX,
    groundY - deerH * 0.04,
    drawW * 0.28 * shadowScale,
    deerH * 0.052 * shadowScale,
    0,
    0,
    Math.PI * 2
  );
  ctx.fill();
  ctx.restore();

  if (passSpeedRatio > 0.28) {
    ctx.save();
    ctx.strokeStyle = `rgba(253, 224, 71, ${Math.min(0.75, passSpeedRatio * 0.85)})`;
    ctx.lineWidth = Math.max(2, deerH * 0.018);
    ctx.lineCap = 'round';
    for (let i = 0; i < 2; i++) {
      const ly = groundY - deerH * (0.44 + i * 0.14);
      const lx = cx - drawW * 0.32 - i * 10;
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.lineTo(lx - drawW * 0.2, ly);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 2. 3D Pixar Reindeer Sprite Cell
  ctx.save();
  ctx.translate(cx + shakeX, groundY - drawH * 0.45 + idleBobY);
  if (leanRad !== 0) ctx.rotate(leanRad);

  if (sheet.complete && sheet.naturalWidth > 0) {
    ctx.drawImage(
      sheet,
      frameIndex * SHEET_CELL_W,
      0,
      SHEET_CELL_W,
      SHEET_CELL_H,
      -drawW * 0.5,
      -drawH * 0.5,
      drawW,
      drawH
    );
  }

  if (racer.stumbleSec > 0) {
    ctx.fillStyle = '#fca5a5';
    ctx.strokeStyle = 'rgba(0,0,0,0.75)';
    ctx.lineWidth = 3;
    ctx.font = `900 ${Math.max(11, Math.round(deerH * 0.11))}px "Plus Jakarta Sans", sans-serif`;
    ctx.textAlign = 'center';
    ctx.strokeText('STUMBLE!', 0, -drawH * 0.42);
    ctx.fillText('STUMBLE!', 0, -drawH * 0.42);
  }
  ctx.restore();

  // 3. Compact Floating Racer Badge
  if (showNameTag || racer.isMe) {
    const tagY = groundY - drawH * 0.88 + idleBobY;
    const labelText = showNameTag ? `#${racer.saddleNumber} ${racer.name}` : `#${racer.saddleNumber} YOU`;
    const pal = SADDLE_PALETTE[(racer.saddleNumber - 1) % SADDLE_PALETTE.length];
    ctx.save();
    ctx.font = `800 ${Math.max(10, Math.round(deerH * 0.088))}px "Plus Jakarta Sans", sans-serif`;
    const textW = ctx.measureText(labelText).width;
    const pillW = textW + 14;
    const pillH = Math.max(16, Math.round(deerH * 0.125));
    ctx.fillStyle = racer.isMe ? 'rgba(20, 83, 45, 0.9)' : 'rgba(15, 23, 42, 0.82)';
    ctx.strokeStyle = racer.isMe ? '#fde047' : pal.hex;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(cx - pillW / 2, tagY - pillH / 2, pillW, pillH, pillH / 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(labelText, cx, tagY + 0.5);
    ctx.restore();
  }

  return {
    hoofContactFrame: isRunning && (frameIndex === 2 || frameIndex === 5),
    hoofX: cx + (frameIndex === 2 ? drawW * 0.18 : -drawW * 0.14),
    hoofY: groundY - deerH * 0.04,
    chestX: cx + drawW * 0.22,
  };
}

/**
 * Steps simulation physics & renders a 60fps frame of Frost Peaks Reindeer Derby:
 * - Matching 3D Starting Arch & 3D Finish Arch split into Back + Front depth layers so reindeer run right between the timber posts!
 * - Finish line stays hidden until 1st place hits their final button:
 *   1. UI fades out first (`0..0.46s`) while deer hold steady gallop.
 *   2. Once UI has faded out (`t >= 0.46s`), the 3D Finish Arch glides onto the snowy track and time smoothly slows into dramatic slow-motion so you clearly see 1st, 2nd, 3rd, and 4th cross in order!
 *   3. The exact moment 1st place crosses the diagonal Finish Line plane, `leaderCrossedFinishLine` fires so the 3D Christmas "WINNER!" banner appears at the top of the screen!
 */
export function stepAndRenderReindeerRace(opts: {
  ctx: CanvasRenderingContext2D;
  W: number;
  H: number;
  dpr: number;
  dtSec: number;
  sim: RaceWorldSim;
  assets: ReindeerAssets;
  countsByPlayer: Record<string, number>;
  targetPresses: number;
  isRaceActive: boolean;
  isFinishRunout: boolean;
  isResults: boolean;
  wideTvLayout?: boolean;
  showAllNameTags?: boolean;
}): { myPlayerOvertook: boolean; leaderCrossedFinishLine: boolean } {
  const {
    ctx,
    W,
    H,
    dpr,
    dtSec,
    sim,
    assets,
    countsByPlayer,
    targetPresses,
    isRaceActive,
    isFinishRunout,
    isResults,
    wideTvLayout = false,
    showAllNameTags = false,
  } = opts;

  let myPlayerOvertook = false;

  if (isRaceActive && !sim.wasActive) {
    sim.wasActive = true;
    sim.goFlashSec = 1.0;
  }

  if (sim.goFlashSec > 0) {
    sim.goFlashSec = Math.max(0, sim.goFlashSec - dtSec);
  }

  const numRacers = sim.racers.length;
  for (const r of sim.racers) {
    r.count = countsByPlayer[r.playerId] ?? 0;
  }

  const maxCount = Math.max(0, ...sim.racers.map((r) => r.count));
  const avgCount =
    sim.racers.reduce((acc, r) => acc + r.count, 0) / Math.max(1, numRacers);
  const centerRank = (numRacers - 1) * 0.5;

  // Tie-Aware Shared Rank during active play
  for (const r of sim.racers) {
    let strictlyAhead = 0;
    let sameCount = 0;
    for (const other of sim.racers) {
      if (other.count > r.count) strictlyAhead++;
      else if (other.count === r.count) sameCount++;
    }
    if (
      isRaceActive &&
      !isFinishRunout &&
      r.count > 0 &&
      strictlyAhead < r.prevStrictAheadCount &&
      r.isMe
    ) {
      myPlayerOvertook = true;
    }
    r.prevStrictAheadCount = strictlyAhead;
    r.sharedRank = strictlyAhead + (sameCount - 1) * 0.5;
  }

  // Trigger Staged Cinematic Finish-Line Sequence once 1st place hits their final button!
  if ((isFinishRunout || isResults) && !sim.finishCrossStarted) {
    sim.finishCrossStarted = true;
    sim.finishElapsedSec = 0;
    sim.finishArchNormX = 1.32;
    sim.leaderCrossedFinishLine = false;

    // Lock strict finishing order (`0 = 1st`, `1 = 2nd`, `2 = 3rd`, `3 = 4th`) so slow-mo crossing order is crystal clear!
    const ordered = [...sim.racers].sort(
      (a, b) => b.count - a.count || b.screenX - a.screenX || a.laneIndex - b.laneIndex
    );
    ordered.forEach((r, orderIdx) => {
      r.finishOrderIdx = orderIdx;
    });
  }

  const settleFinishNormX = wideTvLayout ? 0.62 : 0.6;
  let slowMoFactor = 1.0;

  if (sim.finishCrossStarted) {
    sim.finishElapsedSec += dtSec;

    if (sim.finishElapsedSec > UI_FADEOUT_LEAD_SEC) {
      // Phase B (`t >= 0.46s`, AFTER UI has faded out): glide 3D Finish Arch onto the snow track & ramp smoothly into slow-motion!
      const cineSec = sim.finishElapsedSec - UI_FADEOUT_LEAD_SEC;
      const tArch = Math.min(1, cineSec / 1.35);
      const easedArch = 1 - Math.pow(1 - tArch, 3);
      sim.finishArchNormX = 1.28 + (settleFinishNormX - 1.28) * easedArch;

      // Smooth ramp from 1.0x speed down to 0.36x dramatic slow-motion as deer approach the Finish Arch!
      const slowRamp = Math.min(1, Math.max(0, (cineSec - 0.25) / 0.85));
      slowMoFactor = 1.0 - slowRamp * 0.64; // Settles at 0.36x!
    }
  }

  // Track scrolling speed: full speed during race & UI fadeout, then eases gently to a slow-mo drift as Finish Arch settles!
  const cineSecForScroll = Math.max(0, sim.finishElapsedSec - UI_FADEOUT_LEAD_SEC);
  const desiredTrackSpeed = sim.finishCrossStarted
    ? sim.finishElapsedSec <= UI_FADEOUT_LEAD_SEC
      ? W * 0.52
      : W * 0.52 * Math.max(0.06, Math.pow(Math.max(0, 1 - cineSecForScroll / 1.45), 1.4))
    : isRaceActive
      ? W * 0.44 + (maxCount / Math.max(1, targetPresses)) * W * 0.12
      : 0;

  sim.currentTrackSpeed +=
    (desiredTrackSpeed - sim.currentTrackSpeed) * Math.min(1, dtSec * 4.8);

  sim.scrollPx += sim.currentTrackSpeed * dtSec;
  if (isRaceActive || sim.finishCrossStarted) {
    sim.gateDoorOpen01 = Math.min(1, sim.gateDoorOpen01 + dtSec * 5.2);
    sim.gateWorldOffsetPx -= Math.max(sim.currentTrackSpeed, W * 0.36 * slowMoFactor) * dtSec;
  }

  // Sunlit snow track lanes aligned cleanly between the far post base (`0.678*H`) and near foreground post base (`0.816*H`)!
  const trackTopY = H * 0.665;
  const trackBottomY = H * 0.825;
  const laneYs = sim.racers.map((_, idx) => {
    const t = numRacers <= 1 ? 0.5 : idx / (numRacers - 1);
    return trackTopY + t * (trackBottomY - trackTopY);
  });

  const basePackX = wideTvLayout ? 0.35 : 0.31;
  const startPackX = wideTvLayout ? 0.31 : 0.28;
  const rankSlotSpacing = wideTvLayout ? 0.115 : 0.088;
  const minPackX = wideTvLayout ? 0.16 : 0.14;
  const maxPackX = wideTvLayout ? 0.62 : 0.51;

  const maxPassSpeed = wideTvLayout ? 0.145 : 0.125;
  const brakeDist = 0.052;
  const maxPassAccel = 0.38;

  const finishLayout = computeArchLayout(sim.finishArchNormX * W, H);

  for (const r of sim.racers) {
    if (r.stumbleSec > 0) r.stumbleSec = Math.max(0, r.stumbleSec - dtSec);

    if (sim.finishCrossStarted) {
      r.stumbleSec = 0;

      if (sim.finishElapsedSec <= UI_FADEOUT_LEAD_SEC) {
        // Phase A (0..0.46s): Hold steady formation while UI fades cleanly out, gently organizing into clear 1st..4th spacing!
        const prepSpacing = wideTvLayout ? 0.115 : 0.105;
        const prepLeaderX = wideTvLayout ? 0.42 : 0.38;
        const prepTargetX = prepLeaderX - r.finishOrderIdx * prepSpacing;
        r.screenX += (prepTargetX - r.screenX) * Math.min(1, dtSec * 5.5);
        r.gallopFrameCursor = (r.gallopFrameCursor + 12.6 * dtSec) % GALLOP_FRAME_COUNT;
      } else {
        // Phase B (after UI fades out): Graceful slow-motion sprint across the 3D Finish Line in clear 1st -> 2nd -> 3rd -> 4th order!
        const orderGap = wideTvLayout ? 0.125 : 0.115;
        const leaderBaseX = wideTvLayout ? 0.42 : 0.38;
        const desiredSlotOffset = -r.finishOrderIdx * orderGap;
        const leaderRef =
          sim.racers.find((o) => o.finishOrderIdx === 0)?.screenX ?? leaderBaseX;
        const idealFollowX =
          r.finishOrderIdx === 0 ? r.screenX : leaderRef + desiredSlotOffset;

        // Smooth slow-mo forward velocity (~0.175 screen-widths/sec -> crosses arch around ~1.9s and glides all 4 deer across over ~4.6s!)
        const baseSlowVel = wideTvLayout ? 0.175 : 0.172;
        const spacingCorrection =
          r.finishOrderIdx === 0
            ? 0
            : Math.max(-0.06, Math.min(0.06, (idealFollowX - r.screenX) * 1.8));
        const targetVel = baseSlowVel + spacingCorrection;

        r.velX += (targetVel - r.velX) * Math.min(1, dtSec * 4.5);
        r.screenX += r.velX * dtSec;

        const slowGallopFps = 13.0 * slowMoFactor; // Smooth ~4.7 fps slow-mo rotary gallop stride!
        r.gallopFrameCursor =
          (r.gallopFrameCursor + slowGallopFps * dtSec) % GALLOP_FRAME_COUNT;
      }
      continue;
    }

    let targetX =
      startPackX + (r.laneIndex / Math.max(1, numRacers - 1)) * 0.055;
    if (isRaceActive) {
      const rankOffset = (centerRank - r.sharedRank) * rankSlotSpacing;
      const leadOffset = Math.max(-5, Math.min(5, r.count - avgCount)) * 0.011;
      targetX = Math.max(minPackX, Math.min(maxPackX, basePackX + rankOffset + leadOffset));
    }

    const diff = targetX - r.screenX;
    const absDiff = Math.abs(diff);

    if (absDiff < 0.00035) {
      r.screenX = targetX;
      r.velX = 0;
    } else {
      const desiredSpeed =
        absDiff >= brakeDist
          ? maxPassSpeed
          : maxPassSpeed * Math.pow(absDiff / brakeDist, 0.85);
      const desiredVel = Math.sign(diff) * desiredSpeed;

      const maxDv = maxPassAccel * dtSec;
      const dv = Math.max(-maxDv, Math.min(maxDv, desiredVel - r.velX));
      r.velX += dv;

      let nextX = r.screenX + r.velX * dtSec;
      if ((targetX - nextX) * diff <= 0) {
        nextX = targetX;
        r.velX = 0;
      }
      r.screenX = nextX;
    }

    const passSpeedRatio = Math.max(-1, Math.min(1, r.velX / maxPassSpeed));
    let fps = isRaceActive ? 12.2 : 0;
    if (passSpeedRatio > 0) {
      fps *= 1 + passSpeedRatio * 0.32;
    } else if (passSpeedRatio < 0) {
      fps *= 1 + passSpeedRatio * 0.22;
    }
    if (r.stumbleSec > 0) {
      fps *= 0.45;
    }

    r.gallopFrameCursor = (r.gallopFrameCursor + fps * dtSec) % GALLOP_FRAME_COUNT;
  }

  for (let i = sim.particles.length - 1; i >= 0; i--) {
    const p = sim.particles[i];
    p.x += p.vx * dtSec * slowMoFactor;
    p.y += p.vy * dtSec * slowMoFactor;
    p.vy += 180 * dtSec * slowMoFactor;
    p.r += dtSec * 3.5 * slowMoFactor;
    p.alpha -= dtSec * 1.8 * slowMoFactor;
    if (p.alpha <= 0) sim.particles.splice(i, 1);
  }

  // ==================== RENDER FRAME ====================
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // 1. Horizontally Seamless Scrolling Frost Peaks Backdrop
  ctx.fillStyle = '#dbeafe';
  ctx.fillRect(0, 0, W, H);
  if (assets.bg.complete && assets.bg.naturalWidth > 0) {
    const bgAspect = assets.bg.naturalWidth / assets.bg.naturalHeight;
    const tileH = H;
    const tileW = Math.max(W, Math.round(tileH * bgAspect));
    const offset = ((sim.scrollPx * 0.62) % tileW + tileW) % tileW;
    ctx.drawImage(assets.bg, -offset, 0, tileW + 1, tileH);
    ctx.drawImage(assets.bg, tileW - offset, 0, tileW + 1, tileH);
    if (tileW * 2 - offset < W) {
      ctx.drawImage(assets.bg, tileW * 2 - offset, 0, tileW + 1, tileH);
    }
  }

  // 2. Subtle Groomed Snow Track Furrows & Motion Streaks
  const stripeSpacing = 115;
  const stripeShift = ((sim.scrollPx * 1.16) % stripeSpacing + stripeSpacing) % stripeSpacing;
  ctx.save();
  for (let li = 0; li < laneYs.length; li++) {
    const ly = laneYs[li];
    ctx.strokeStyle = 'rgba(148, 184, 232, 0.28)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, ly);
    ctx.lineTo(W, ly);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.62)';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    for (let sx = -stripeShift + (li % 2) * 45; sx < W + stripeSpacing; sx += stripeSpacing) {
      ctx.beginPath();
      ctx.moveTo(sx, ly - 3);
      ctx.lineTo(sx + 32, ly - 3);
      ctx.stroke();
    }
  }
  ctx.restore();

  // 3. 3D Starting Arch (BACK LAYER: Far Timber Post + "START" Banner + Snow Starting Line)
  const startArchCenterX = W * (startPackX + 0.115) + sim.gateWorldOffsetPx;
  const showStartArch = startArchCenterX > -W * 0.45;
  const startLayout = computeArchLayout(startArchCenterX, H);
  if (showStartArch) {
    draw3DArchGroundAndBack(
      ctx,
      assets.startArchBack,
      startLayout,
      'start',
      sim.gateDoorOpen01
    );
  }

  // 4. 3D Finish Arch (BACK LAYER: Far Timber Post + "FINISH" Checkered Banner + Snow Checkered Line)
  const showFinishArch =
    sim.finishCrossStarted && sim.finishElapsedSec > UI_FADEOUT_LEAD_SEC;
  if (showFinishArch) {
    draw3DArchGroundAndBack(ctx, assets.finishArchBack, finishLayout, 'finish', 1);
  }

  // 5. Snow Spray & Golden Finish Sparkle Particles
  for (const p of sim.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.alpha);
    ctx.fillStyle = p.golden ? '#fde047' : '#ffffff';
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 6. Render All 3–4 3D Pixar Reindeer (passing BETWEEN the back & front timber posts of Start & Finish Arches!)
  const sortedByLane = [...sim.racers].sort((a, b) => a.laneIndex - b.laneIndex);
  const isRunningAnim = isRaceActive || sim.finishCrossStarted;
  for (const r of sortedByLane) {
    if (r.screenX > 1.28) continue;
    const depthScale = 0.88 + (r.laneIndex / Math.max(1, numRacers - 1)) * 0.15;
    const deerH = H * (wideTvLayout ? 0.34 : 0.325) * depthScale;
    const deerX = r.screenX * W;
    const deerGroundY = laneYs[r.laneIndex];
    const passSpeedRatio = sim.finishCrossStarted
      ? r.finishOrderIdx === 0
        ? 0.36
        : 0.18
      : Math.max(-1, Math.min(1, r.velX / maxPassSpeed));

    const hoof = drawSpriteSheetReindeer(
      ctx,
      assets.sheets[r.saddleKey],
      r,
      deerX,
      deerGroundY,
      deerH,
      isRunningAnim,
      showAllNameTags && !sim.finishCrossStarted,
      passSpeedRatio
    );

    // Check exact diagonal 3D Finish Line crossing for each reindeer!
    if (showFinishArch && !r.crossedFinishLine) {
      const lineXForLane = getArchLineXAtY(finishLayout, deerGroundY);
      if (hoof.chestX >= lineXForLane) {
        r.crossedFinishLine = true;
        if (r.finishOrderIdx === 0) {
          sim.leaderCrossedFinishLine = true;
        }
        const burstCount = r.finishOrderIdx === 0 ? 24 : 10;
        const burstY = deerGroundY - deerH * 0.45;
        for (let s = 0; s < burstCount; s++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 65 + Math.random() * 145;
          sim.particles.push({
            x: lineXForLane,
            y: burstY,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd - 55,
            r: 2.6 + Math.random() * 3.6,
            alpha: 1,
            golden: s % 2 === 0 || r.finishOrderIdx === 0,
          });
        }
      }
    }

    if ((isRaceActive || (sim.finishCrossStarted && !isResults)) && hoof.hoofContactFrame) {
      const strideBeat = Math.floor(r.gallopFrameCursor * 2);
      if (strideBeat !== r.lastDustStride) {
        r.lastDustStride = strideBeat;
        const count = passSpeedRatio > 0.2 ? 3 : 2;
        for (let b = 0; b < count; b++) {
          sim.particles.push({
            x: hoof.hoofX + (Math.random() - 0.5) * 10,
            y: hoof.hoofY,
            vx: -Math.max(W * 0.15, sim.currentTrackSpeed * 0.52),
            vy: -(22 + Math.random() * 46),
            r: 2.0 + Math.random() * 2.8,
            alpha: 0.84,
            golden: passSpeedRatio > 0.3 && b === 0,
          });
        }
      }
    }
  }

  // 7. 3D Starting & Finish Arches (FRONT LAYER: Near Foreground Timber Post + Glowing Brass Lantern + Snow Mound!)
  if (showStartArch) {
    draw3DArchFront(ctx, assets.startArchFront, startLayout);
  }
  if (showFinishArch) {
    draw3DArchFront(ctx, assets.finishArchFront, finishLayout);
  }

  // 8. 3D Parallax Foreground Snow-Capped Wooden Fence + Procedural Christmas Wreaths, Bows, Ribbons, Garlands & Lights!
  draw3DForegroundHolidayFence(ctx, assets, W, H, sim.scrollPx);

  // 9. "GO!" Banner Burst When Starting Gate Opens
  if (sim.goFlashSec > 0 && !sim.finishCrossStarted) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, sim.goFlashSec * 1.5);
    const scale = 1 + (1.0 - sim.goFlashSec) * 0.22;
    ctx.translate(W * 0.5, H * 0.44);
    ctx.scale(scale, scale);
    ctx.font = `900 ${Math.round(H * 0.18)}px "Fredoka", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = '#14532d';
    ctx.lineWidth = 10;
    ctx.strokeText('GO!', 0, 0);
    ctx.fillStyle = '#4ade80';
    ctx.fillText('GO!', 0, 0);
    ctx.restore();
  }

  ctx.restore();
  return {
    myPlayerOvertook,
    leaderCrossedFinishLine: sim.leaderCrossedFinishLine,
  };
}
