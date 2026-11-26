import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, CheckCircle2, Clock, Dices, Sparkles, Trophy, X } from 'lucide-react';
import type {
  ClientMessage,
  MiniGameState,
  NaughtyMemoryBoxColor,
  NaughtyMemoryItem,
  RoomState,
} from '../../../shared/types';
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

export const MEMORY_ITEM_META: Record<
  NaughtyMemoryItem,
  { label: string; tokenSrc: string }
> = {
  nutcracker: {
    label: 'Nutcracker',
    tokenSrc: '/art/memory-token-nutcracker.png',
  },
  coal: {
    label: 'Coal',
    tokenSrc: '/art/memory-token-coal.png',
  },
  candy: {
    label: 'Candy Canes',
    tokenSrc: '/art/memory-token-candy.png',
  },
};

export function getLidSprite(color: NaughtyMemoryBoxColor): string {
  return `/art/memory-lid-${color}.png`;
}

export function getOpenBoxSprite(
  color: NaughtyMemoryBoxColor,
  item: NaughtyMemoryItem
): string {
  return `/art/memory-open-${color}-${item}.png`;
}

export function getDieSprite(face: number): string {
  const safe = Math.max(1, Math.min(6, Math.round(face || 1)));
  return `/art/memory-die-${safe}.png`;
}

const MEMORY_RULES = [
  {
    icon: '',
    iconSrc: '/art/memory-token-nutcracker.png',
    extraIconSrc: '/art/memory-token-candy.png',
    title: '10s Peek Inside All 16 Boxes',
    desc: 'Every box lifts its lid for 10 seconds to reveal Candy Canes, Coal, or a Nutcracker inside!',
  },
  {
    icon: '',
    iconSrc: '/art/memory-token-coal.png',
    title: 'Drag or Tap the 2 Target Symbols',
    desc: 'After lids close, 2 target symbols appear! Drag them onto boxes (or tap a symbol then tap boxes) in 20s!',
  },
  {
    icon: '',
    iconSrc: '/art/memory-die-6.png',
    title: 'All 16 Boxes Graded · 2-Dice Tiebreaker',
    desc: 'Get all 16 right: label matching boxes & leave the 3rd item’s boxes blank! Ties roll 2 dice!',
  },
];

export function NaughtyListMemory({
  state,
  mg,
  myPlayerId,
  send,
  saboteurClass = '',
  embedded = false,
}: Props) {
  const sendRef = useRef(send);
  sendRef.current = send;

  const boxRefs = useRef<Array<HTMLDivElement | null>>([]);
  const placementsRef = useRef<Record<number, NaughtyMemoryItem>>({});
  const doneRef = useRef(false);

  const [placements, setPlacements] = useState<Record<number, NaughtyMemoryItem>>({});
  const [selectedSymbol, setSelectedSymbol] = useState<NaughtyMemoryItem | null>(null);
  const [doneSubmitted, setDoneSubmitted] = useState(false);
  const [phaseSecsLeft, setPhaseSecsLeft] = useState(10);
  const [resultsSecsLeft, setResultsSecsLeft] = useState(10);

  // Drag-and-drop ghost state (top symbol stays in tray and duplicates onto the box!)
  const [dragSymbol, setDragSymbol] = useState<NaughtyMemoryItem | null>(null);
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);
  const [hoverBoxIdx, setHoverBoxIdx] = useState<number | null>(null);

  // 3D Dice tumble animation state
  const [rollingAnimFaces, setRollingAnimFaces] = useState<[number, number] | null>(null);
  const [tappedRollRound, setTappedRollRound] = useState<number>(0);

  const isAnnounceLock = state.phase === 'game-announce';
  const introStage = isAnnounceLock ? 'ready' : mg?.introStage || 'active';
  const isResults = !isAnnounceLock && mg?.stage === 'results';
  const mem = mg?.memory || null;
  const memPhase = mem?.phase || 'closed-intro';

  // Preload all 3D box, lid, token, and dice sprites on mount so transitions are 0ms instant!
  useEffect(() => {
    const colors: NaughtyMemoryBoxColor[] = ['red', 'green', 'white', 'blue'];
    const items: NaughtyMemoryItem[] = ['nutcracker', 'coal', 'candy'];
    const srcs: string[] = ['/art/naughty-memory-bg.jpg'];
    for (const c of colors) {
      srcs.push(getLidSprite(c));
      for (const it of items) srcs.push(getOpenBoxSprite(c, it));
    }
    for (const it of items) srcs.push(MEMORY_ITEM_META[it].tokenSrc);
    for (let d = 1; d <= 6; d++) srcs.push(getDieSprite(d));
    srcs.forEach((s) => {
      const im = new Image();
      im.src = s;
    });
  }, []);

  // Reset local state on new match seed
  useEffect(() => {
    placementsRef.current = {};
    doneRef.current = false;
    setPlacements({});
    setSelectedSymbol(null);
    setDoneSubmitted(false);
    setDragSymbol(null);
    setDragPos(null);
    setHoverBoxIdx(null);
    setRollingAnimFaces(null);
    setTappedRollRound(0);
  }, [mg?.seed]);

  // Pre-highlight the first target symbol as soon as the 2 target symbols appear!
  useEffect(() => {
    if (mem?.phase === 'guessing' && mem.targetItems?.length === 2) {
      setSelectedSymbol((prev) =>
        prev && mem.targetItems.includes(prev) ? prev : mem.targetItems[0]
      );
    }
  }, [mem?.phase, mem?.targetItems]);

  // Sound effects & clock-skew-proof phase timers (NO timer shown during the 3s lids-closing pause!)
  const prevPhaseRef = useRef<string>('');
  useEffect(() => {
    if (!mg || introStage !== 'active' || !mem) return;

    if (prevPhaseRef.current !== mem.phase) {
      prevPhaseRef.current = mem.phase;
      if (mem.phase === 'memorize') {
        sfx.boxLidsOpen();
      } else if (mem.phase === 'lids-closing') {
        sfx.boxLidsClose();
      } else if (mem.phase === 'guessing') {
        sfx.countdownGo();
      } else if (mem.phase === 'reveal-placed') {
        setDragSymbol(null);
        setDragPos(null);
        setHoverBoxIdx(null);
        sfx.pop();
      } else if (mem.phase === 'reveal-graded') {
        const myPct = mem.percentages[myPlayerId] ?? 0;
        if (myPct >= 60) sfx.jingleChime();
        else sfx.binSortWrong();
      }
    }

    if (mem.phase === 'memorize' || mem.phase === 'guessing') {
      const totalMs = mem.phaseDurationMs || (mem.phase === 'memorize' ? 10000 : 20000);
      const startedPerf = performance.now();
      setPhaseSecsLeft(Math.ceil(totalMs / 1000));
      const id = setInterval(() => {
        const rem = Math.max(0, totalMs - (performance.now() - startedPerf));
        setPhaseSecsLeft(Math.ceil(rem / 1000));
        if (mem.phase === 'guessing' && rem <= 0 && !doneRef.current) {
          doneRef.current = true;
          setDoneSubmitted(true);
          setDragSymbol(null);
          setDragPos(null);
          sendRef.current({
            type: 'mg-memory-update',
            placements: placementsRef.current,
            done: true,
          });
        }
      }, 100);
      return () => clearInterval(id);
    }
  }, [mg, introStage, mem?.phase, mem?.phaseDurationMs, myPlayerId]);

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

  const applyBoxPlacement = useCallback(
    (boxIdx: number, symbol: NaughtyMemoryItem, toggleIfSame: boolean) => {
      if (doneRef.current || memPhase !== 'guessing') return;
      const next = { ...placementsRef.current };
      if (toggleIfSame && next[boxIdx] === symbol) {
        delete next[boxIdx];
        sfx.pop();
      } else {
        next[boxIdx] = symbol;
        sfx.stickerPlace();
      }
      placementsRef.current = next;
      setPlacements(next);
      sendRef.current({
        type: 'mg-memory-update',
        placements: next,
        done: false,
      });
    },
    [memPhase]
  );

  const findBoxIndexAtPoint = (clientX: number, clientY: number): number | null => {
    for (let i = 0; i < 16; i++) {
      const el = boxRefs.current[i];
      if (!el) continue;
      const r = el.getBoundingClientRect();
      if (clientX >= r.left - 3 && clientX <= r.right + 3 && clientY >= r.top - 3 && clientY <= r.bottom + 3) {
        return i;
      }
    }
    return null;
  };

  // Global window pointer listeners while dragging a duplicated symbol token from the top tray!
  useEffect(() => {
    if (!dragSymbol) return;
    const onMove = (e: PointerEvent) => {
      setDragPos({ x: e.clientX, y: e.clientY });
      setHoverBoxIdx(findBoxIndexAtPoint(e.clientX, e.clientY));
    };
    const onUp = (e: PointerEvent) => {
      const hitIdx = findBoxIndexAtPoint(e.clientX, e.clientY);
      if (hitIdx !== null) {
        // Dragging & dropping always sticks the symbol onto that box!
        applyBoxPlacement(hitIdx, dragSymbol, false);
      }
      setDragSymbol(null);
      setDragPos(null);
      setHoverBoxIdx(null);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [dragSymbol, applyBoxPlacement]);

  const handleTapDone = () => {
    if (doneRef.current || memPhase !== 'guessing') return;
    doneRef.current = true;
    setDoneSubmitted(true);
    sfx.jingleChime();
    sendRef.current({
      type: 'mg-memory-update',
      placements: placementsRef.current,
      done: true,
    });
  };

  // 3D Dice Tiebreaker Roll Handler
  const myDiceRoll = mem?.diceRolls?.[myPlayerId];
  const currentDiceRound = mem?.diceRound || 1;
  const amTied = Boolean(mem?.tiedPlayerIds?.includes(myPlayerId));

  const handleTapRollDice = () => {
    if (!mem || mem.phase !== 'dice-tiebreak' || !amTied || myDiceRoll) return;
    if (tappedRollRound === currentDiceRound) return;
    setTappedRollRound(currentDiceRound);
    sfx.diceRoll();

    // Tumble 3D dice faces rapidly for 520ms while server records authoritative roll
    let ticks = 0;
    setRollingAnimFaces([
      1 + Math.floor(Math.random() * 6),
      1 + Math.floor(Math.random() * 6),
    ]);
    const id = setInterval(() => {
      ticks += 1;
      setRollingAnimFaces([
        1 + Math.floor(Math.random() * 6),
        1 + Math.floor(Math.random() * 6),
      ]);
      if (ticks >= 7) {
        clearInterval(id);
        setRollingAnimFaces(null);
      }
    }, 75);

    sendRef.current({ type: 'mg-memory-roll-dice' });
  };

  const defaultColors: NaughtyMemoryBoxColor[] = [
    'red', 'green', 'white', 'blue',
    'green', 'white', 'red', 'green',
    'white', 'red', 'white', 'blue',
    'red', 'white', 'green', 'red',
  ];
  const boxColors = mem?.boxColors?.length === 16 ? mem.boxColors : defaultColors;
  const boxItems = mem?.items || [];
  const lidsAreOpen = !isAnnounceLock && introStage === 'active' && memPhase === 'memorize';
  const showPlacedSymbols =
    memPhase === 'guessing' ||
    memPhase === 'reveal-placed' ||
    memPhase === 'reveal-graded' ||
    isResults;
  const isGradedGlow = memPhase === 'reveal-graded' || isResults;
  const displayedPlacements =
    memPhase === 'guessing' ? placements : mem?.placements?.[myPlayerId] || placements;

  const containerClass = embedded
    ? `relative w-full h-full rounded-3xl overflow-hidden select-none touch-none overscroll-none border-2 border-amber-300/40 shadow-2xl flex flex-col justify-between p-2.5 ${saboteurClass}`
    : `fixed inset-0 z-50 h-[100dvh] w-screen overflow-hidden select-none touch-none overscroll-none flex flex-col justify-between px-3 py-2.5 ${saboteurClass}`;

  return (
    <div className={containerClass}>
      {/* COZY 3D CHRISTMAS FIREPLACE & GREEN RUG BACKGROUND */}
      <img
        src="/art/naughty-memory-bg.jpg"
        alt="Naughty List Memory Rug"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/45 via-transparent to-black/55" />

      {/* ==================== TOP HEADER / 2-TARGET SYMBOL TRAY ==================== */}
      <div className="relative z-20 shrink-0 space-y-1.5">
        {/* Status & Timer Strip (NO timer during the 3-second lids-closing pause!) */}
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="rounded-xl bg-[#3d2210]/92 border border-amber-300/55 px-3 py-1 text-[11px] font-extrabold text-amber-100 shadow-lg flex items-center gap-1.5">
            <img
              src="/art/icon-naughty-memory.jpg"
              alt=""
              className="h-4 w-4 rounded object-cover border border-amber-200/60"
            />
            <span>
              {memPhase === 'closed-intro'
                ? 'Watch the Boxes!'
                : memPhase === 'memorize'
                  ? 'Memorize Inside Every Box!'
                  : memPhase === 'lids-closing'
                    ? 'Lids Closing… Get Ready!'
                    : memPhase === 'guessing'
                      ? doneSubmitted
                        ? 'Guesses Locked In!'
                        : 'Drag or Tap Symbols onto Matching Boxes!'
                      : memPhase === 'reveal-placed'
                        ? 'Checking Your Board…'
                        : memPhase === 'reveal-graded'
                          ? `Accuracy: ${mem?.percentages?.[myPlayerId] ?? 0}%!`
                          : memPhase === 'dice-tiebreak'
                            ? 'Tiebreaker Dice Roll!'
                            : 'Match Complete!'}
            </span>
          </div>

          {(memPhase === 'memorize' || memPhase === 'guessing') && (
            <div
              className={`rounded-xl border-2 px-3 py-1 text-xs font-extrabold tabular-nums shadow-lg flex items-center gap-1 ${
                phaseSecsLeft <= 4
                  ? 'bg-rose-800/95 border-amber-200 text-white animate-pulse'
                  : 'bg-[#4e2b14]/95 border-amber-300/70 text-amber-200'
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              <span>{phaseSecsLeft}s</span>
            </div>
          )}
        </div>

        {/* TOP 2 RANDOM TARGET SYMBOLS TRAY (Appears ONLY once the 3s post-lid pause finishes!) */}
        {mem &&
          (memPhase === 'guessing' || memPhase === 'reveal-placed' || memPhase === 'reveal-graded') && (
            <motion.div
              initial={{ opacity: 0, y: -12, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              className="rounded-2xl bg-gradient-to-b from-[#5c3419]/96 to-[#3b1f0d]/96 border-2 border-amber-300/80 px-3 py-2 shadow-[0_10px_25px_rgba(0,0,0,0.7)] flex items-center justify-between gap-2"
            >
              <div className="text-left pl-1 min-w-0">
                <div className="text-[9px] font-extrabold uppercase tracking-[0.18em] text-amber-300">
                  Find &amp; Label Only:
                </div>
                <div className="text-[11px] font-bold text-amber-100/85 leading-tight">
                  {memPhase === 'guessing'
                    ? 'Drag to box, or tap symbol then tap box!'
                    : `${MEMORY_ITEM_META[mem.targetItems[0]].label} & ${MEMORY_ITEM_META[mem.targetItems[1]].label}`}
                </div>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                {mem.targetItems.map((sym) => {
                  const active = memPhase === 'guessing' && selectedSymbol === sym && !doneSubmitted;
                  const info = MEMORY_ITEM_META[sym];
                  return (
                    <button
                      key={sym}
                      type="button"
                      disabled={memPhase !== 'guessing' || doneSubmitted}
                      onPointerDown={(e) => {
                        if (memPhase !== 'guessing' || doneSubmitted) return;
                        e.preventDefault();
                        sfx.pop();
                        setSelectedSymbol(sym);
                        setDragSymbol(sym);
                        setDragPos({ x: e.clientX, y: e.clientY });
                      }}
                      className={`relative flex items-center gap-1.5 rounded-2xl px-2.5 py-1.5 border-2 transition touch-none ${
                        active
                          ? 'bg-amber-400/30 border-amber-300 ring-2 ring-amber-200/80 scale-105 shadow-[0_0_16px_rgba(251,191,36,0.65)]'
                          : 'bg-black/35 border-amber-200/35 hover:border-amber-200/70'
                      }`}
                    >
                      <img
                        src={info.tokenSrc}
                        alt={info.label}
                        draggable={false}
                        className="h-10 w-10 sm:h-11 sm:w-11 object-contain pointer-events-none drop-shadow"
                      />
                      <span className="text-[11px] font-extrabold text-white pr-0.5 hidden xs:inline">
                        {info.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </motion.div>
          )}
      </div>

      {/* ==================== CENTER 4x4 3D HOLIDAY GIFT BOXES ON THE GREEN RUG ==================== */}
      <div className="relative z-10 flex-1 min-h-0 flex items-center justify-center my-1">
        <div className="w-full max-w-[390px] aspect-square rounded-3xl bg-[#274719]/55 border-2 border-[#9e2620]/75 p-2.5 shadow-[0_18px_40px_rgba(0,0,0,0.68)] grid grid-cols-4 grid-rows-4 gap-2">
          {Array.from({ length: 16 }, (_, idx) => {
            const bColor = boxColors[idx] || 'red';
            const actualItem = boxItems[idx] || 'nutcracker';
            const placedSym = showPlacedSymbols ? displayedPlacements[idx] : undefined;
            const isHovered = hoverBoxIdx === idx && Boolean(dragSymbol);

            const shouldBeBlank = mem ? !mem.targetItems.includes(actualItem) : false;
            const isBoxRight = placedSym
              ? !shouldBeBlank && actualItem === placedSym
              : shouldBeBlank;

            return (
              <div
                key={idx}
                ref={(el) => {
                  boxRefs.current[idx] = el;
                }}
                onClick={() => {
                  if (memPhase !== 'guessing' || doneSubmitted || !selectedSymbol) return;
                  applyBoxPlacement(idx, selectedSymbol, true);
                }}
                className={`relative w-full h-full rounded-2xl select-none transition-transform ${
                  memPhase === 'guessing' && !doneSubmitted
                    ? 'cursor-pointer active:scale-95'
                    : ''
                } ${isHovered ? 'scale-106 ring-3 ring-amber-300 z-20' : ''}`}
              >
                {/* Open Box Base + 3D Item Inside (Visible when lids lift off!) */}
                {boxItems.length === 16 && (
                  <img
                    src={getOpenBoxSprite(bColor, actualItem)}
                    alt=""
                    draggable={false}
                    className="pointer-events-none absolute inset-0 h-full w-full object-contain drop-shadow-[0_6px_10px_rgba(0,0,0,0.55)]"
                  />
                )}

                {/* Animated 3D Gift Box Lid (Starts closed -> lifts off for 10s -> places back down!) */}
                <motion.img
                  src={getLidSprite(bColor)}
                  alt=""
                  draggable={false}
                  initial={false}
                  animate={
                    lidsAreOpen
                      ? { y: '-82%', scale: 0.78, opacity: 0, rotate: -6 }
                      : { y: '0%', scale: 1, opacity: 1, rotate: 0 }
                  }
                  transition={{
                    duration: 0.55,
                    ease: [0.22, 1, 0.36, 1],
                    delay: (idx % 4) * 0.03 + Math.floor(idx / 4) * 0.03,
                  }}
                  className="pointer-events-none absolute inset-0 h-full w-full object-contain drop-shadow-[0_6px_10px_rgba(0,0,0,0.55)]"
                />

                {/* Corner Grade Badge on Unplaced Boxes (✓ if rightly left blank, ✕ if missed target!) */}
                {isGradedGlow && !placedSym && !lidsAreOpen && (
                  <span
                    className={`pointer-events-none absolute top-1 right-1 z-10 h-5 w-5 rounded-full flex items-center justify-center text-white shadow-md ${
                      isBoxRight
                        ? 'bg-emerald-500/90 ring-2 ring-emerald-200'
                        : 'bg-rose-600/90 ring-2 ring-rose-200'
                    }`}
                  >
                    {isBoxRight ? (
                      <Check className="h-3 w-3 stroke-[3]" />
                    ) : (
                      <X className="h-3 w-3 stroke-[3]" />
                    )}
                  </span>
                )}

                {/* Duplicated Symbol Sticker Stuck onto the Top of the Closed Box! */}
                <AnimatePresence>
                  {placedSym && !lidsAreOpen && (
                    <motion.div
                      key={`stk-${idx}-${placedSym}`}
                      initial={{ scale: 0.35, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ scale: 0.3, opacity: 0 }}
                      transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                      className="pointer-events-none absolute inset-0 flex items-center justify-center z-10 p-1.5"
                    >
                      <div
                        className={`relative h-[76%] w-[76%] rounded-2xl flex items-center justify-center transition-all duration-300 ${
                          isGradedGlow
                            ? isBoxRight
                              ? 'ring-4 ring-emerald-400 bg-emerald-500/35 shadow-[0_0_24px_rgba(52,211,153,0.95)]'
                              : 'ring-4 ring-rose-500 bg-rose-600/40 shadow-[0_0_24px_rgba(244,63,94,0.95)]'
                            : 'shadow-[0_6px_14px_rgba(0,0,0,0.65)]'
                        }`}
                      >
                        <img
                          src={MEMORY_ITEM_META[placedSym].tokenSrc}
                          alt={MEMORY_ITEM_META[placedSym].label}
                          draggable={false}
                          className="h-full w-full object-contain"
                        />
                        {isGradedGlow && (
                          <span
                            className={`absolute -top-1.5 -right-1.5 h-5 w-5 rounded-full flex items-center justify-center text-white shadow-md ${
                              isBoxRight ? 'bg-emerald-500' : 'bg-rose-600'
                            }`}
                          >
                            {isBoxRight ? (
                              <Check className="h-3.5 w-3.5 stroke-[3]" />
                            ) : (
                              <X className="h-3.5 w-3.5 stroke-[3]" />
                            )}
                          </span>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </div>

      {/* ==================== BOTTOM ACTION BAR (DONE BUTTON OR ACCURACY CALLOUT) ==================== */}
      <div className="relative z-20 shrink-0">
        {memPhase === 'guessing' ? (
          doneSubmitted ? (
            <div className="rounded-2xl bg-[#13331e]/95 border-2 border-emerald-400/75 px-4 py-2.5 text-center shadow-xl flex items-center justify-center gap-2 text-sm font-extrabold text-emerald-100">
              <CheckCircle2 className="h-5 w-5 text-emerald-300" />
              <span>Board Locked In! Waiting for reveal…</span>
            </div>
          ) : (
            <div className="flex items-center gap-2.5">
              <div className="flex-1 rounded-2xl bg-[#3b1f0d]/92 border border-amber-300/45 px-3 py-2 text-[11px] font-bold text-amber-100/90 leading-tight">
                Placed: <strong className="text-amber-300">{Object.keys(placements).length}</strong>
                <span className="block text-[10px] text-amber-200/70">
                  Tap a placed box again to clear it
                </span>
              </div>
              <button
                type="button"
                onClick={handleTapDone}
                className="h-12 px-7 rounded-2xl bg-gradient-to-b from-[#43a854] via-[#2f8c3f] to-[#1e632a] border-2 border-[#86efac]/70 shadow-[0_4px_0_#123d1a] active:translate-y-0.5 font-display text-lg font-extrabold text-white tracking-wide"
              >
                Done
              </button>
            </div>
          )
        ) : memPhase === 'reveal-graded' && mem ? (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-2xl bg-gradient-to-r from-[#4e2b14]/95 via-[#6b3c1c]/95 to-[#4e2b14]/95 border-2 border-amber-300 px-4 py-2 text-center shadow-xl flex items-center justify-between"
          >
            <span className="text-xs font-extrabold uppercase tracking-wider text-amber-200">
              Your Score:
            </span>
            <span className="font-display text-2xl font-extrabold text-emerald-300">
              {mem.percentages[myPlayerId] ?? 0}% Right
            </span>
            <span className="text-xs font-bold text-amber-100/85">
              {mem.correctCounts[myPlayerId] ?? 0}/16 Boxes
            </span>
          </motion.div>
        ) : (
          <div className="h-2" />
        )}
      </div>

      {/* FLOATING DRAGGED DUPLICATE SYMBOL UNDER FINGER */}
      {dragSymbol && dragPos && (
        <div
          style={{ left: dragPos.x - 34, top: dragPos.y - 34 }}
          className="pointer-events-none fixed z-50 h-[68px] w-[68px] drop-shadow-[0_12px_20px_rgba(0,0,0,0.75)] scale-110"
        >
          <img
            src={MEMORY_ITEM_META[dragSymbol].tokenSrc}
            alt=""
            className="h-full w-full object-contain"
          />
        </div>
      )}

      {/* ==================== 2-DICE TIEBREAKER OVERLAY (3D PIXAR HOLIDAY DICE!) ==================== */}
      <AnimatePresence>
        {memPhase === 'dice-tiebreak' && mem && !isResults && (
          <motion.div
            key="memory-dice-tiebreak"
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            onClick={handleTapRollDice}
            className={`absolute inset-0 z-30 flex flex-col items-center justify-center p-5 bg-[#0e1a12]/88 backdrop-blur-md text-center ${
              amTied && !myDiceRoll ? 'cursor-pointer' : ''
            }`}
          >
            <div className="w-full max-w-xs rounded-3xl bg-gradient-to-b from-[#693f22] via-[#4c2b15] to-[#341c0d] border-[3px] border-amber-300 px-6 py-6 shadow-[0_24px_55px_rgba(0,0,0,0.85)] space-y-4">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 border border-amber-300/60 px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-widest text-amber-200">
                <Dices className="h-4 w-4 text-amber-300" />
                Tiebreaker Roll {mem.diceRound > 1 ? `(Round ${mem.diceRound})` : ''}
              </div>

              <h2 className="font-display text-2xl font-extrabold text-white leading-tight">
                {amTied
                  ? myDiceRoll
                    ? `You Rolled ${myDiceRoll[0] + myDiceRoll[1]}!`
                    : 'Tap Screen to Roll!'
                  : 'Tiebreaker Roll-Off!'}
              </h2>

              <p className="text-xs font-bold text-amber-100/85">
                {amTied
                  ? myDiceRoll
                    ? 'Waiting for opponent’s dice…'
                    : 'Tied on accuracy! Tap anywhere to roll your two holiday dice — highest total wins!'
                  : 'Watch the tied players roll for the win!'}
              </p>

              {/* Two 3D Pixar Holiday Dice */}
              {amTied && (
                <div className="flex items-center justify-center gap-4 py-2">
                  {[0, 1].map((dIdx) => {
                    const face = rollingAnimFaces
                      ? rollingAnimFaces[dIdx]
                      : myDiceRoll
                        ? myDiceRoll[dIdx]
                        : dIdx === 0
                          ? 5
                          : 6;
                    return (
                      <motion.img
                        key={dIdx}
                        src={getDieSprite(face)}
                        alt={`Die ${face}`}
                        animate={
                          rollingAnimFaces
                            ? { rotate: [0, -16, 18, -12, 0], scale: [1, 1.12, 0.96, 1.08, 1] }
                            : myDiceRoll
                              ? { scale: [0.85, 1.12, 1], rotate: 0 }
                              : { y: [0, -5, 0] }
                        }
                        transition={{
                          duration: rollingAnimFaces ? 0.25 : 1.4,
                          repeat: !myDiceRoll && !rollingAnimFaces ? Infinity : 0,
                        }}
                        className="h-24 w-24 object-contain drop-shadow-[0_12px_20px_rgba(0,0,0,0.65)]"
                      />
                    );
                  })}
                </div>
              )}

              {amTied && !myDiceRoll && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleTapRollDice();
                  }}
                  className="w-full rounded-2xl btn-3d-gold py-3.5 font-display text-lg font-extrabold text-amber-950 shadow-xl flex items-center justify-center gap-2"
                >
                  <Sparkles className="h-5 w-5" /> TAP TO ROLL DICE!
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ==================== FINAL RESULTS OVERLAY ON PHONE ==================== */}
      <AnimatePresence>
        {isResults && mg && (
          <motion.div
            key="memory-results"
            initial={{ opacity: 0, scale: 0.88 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            className="pointer-events-none absolute inset-x-5 top-[22%] z-30 flex justify-center"
          >
            <div className="w-full max-w-xs rounded-3xl bg-gradient-to-b from-[#693f22] via-[#4c2b15] to-[#341c0d] border-[3px] border-amber-300/90 px-6 py-5 text-center shadow-[0_24px_55px_rgba(0,0,0,0.85)]">
              <img
                src="/art/icon-naughty-memory.jpg"
                alt="Naughty List Memory"
                className="mx-auto mb-2 h-14 w-14 rounded-2xl object-cover border-2 border-amber-300 shadow-lg"
              />
              <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 border border-amber-300/60 px-3 py-0.5 text-[10px] font-extrabold uppercase tracking-widest text-amber-200 mb-1.5">
                <Trophy className="h-3.5 w-3.5" />
                {mg.winnerId === myPlayerId
                  ? 'MEMORY MASTER!'
                  : `${state.players[mg.winnerId || '']?.name || 'Opponent'} Wins!`}
              </div>

              <div className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-amber-200/85">
                YOUR ACCURACY
              </div>
              <div className="font-display text-5xl font-extrabold text-amber-300 tabular-nums my-1">
                {mem?.percentages?.[myPlayerId] ?? mg.scores[myPlayerId] ?? 0}%
              </div>

              {mem && (
                <div className="mt-1.5 flex items-center justify-center gap-2.5 text-xs font-extrabold">
                  <span className="rounded-lg bg-emerald-500/25 border border-emerald-400/50 px-2.5 py-0.5 text-emerald-200">
                    ✓ {mem.correctCounts[myPlayerId] ?? 0}/16 Right
                  </span>
                  <span className="rounded-lg bg-rose-500/25 border border-rose-400/50 px-2.5 py-0.5 text-rose-200">
                    ✕ {mem.wrongCounts[myPlayerId] ?? 0} Wrong
                  </span>
                </div>
              )}

              {mem?.diceRolls?.[myPlayerId] && (
                <div className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-black/30 border border-amber-300/40 px-3 py-1 text-xs font-extrabold text-amber-200">
                  <img
                    src={getDieSprite(mem.diceRolls[myPlayerId][0])}
                    alt=""
                    className="h-5 w-5 object-contain"
                  />
                  <img
                    src={getDieSprite(mem.diceRolls[myPlayerId][1])}
                    alt=""
                    className="h-5 w-5 object-contain"
                  />
                  <span>
                    Tiebreaker Roll: {mem.diceRolls[myPlayerId][0] + mem.diceRolls[myPlayerId][1]}
                  </span>
                </div>
              )}

              {!state.practiceMode && resultsSecsLeft > 0 && (
                <div className="mt-2.5 text-[10px] font-bold text-amber-200/80">
                  Next screen in {resultsSecsLeft}s…
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* UNIFIED IMMEDIATE START SCREEN (7s Greyed-Out Bonus Card Lock -> Ready -> 3-2-1!) */}
      <MiniGameStartModal
        state={state}
        myPlayerId={myPlayerId}
        gameId="naughty-memory"
        send={send}
        customRules={MEMORY_RULES}
      />
    </div>
  );
}
