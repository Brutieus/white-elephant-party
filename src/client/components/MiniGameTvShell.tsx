import { useEffect, useRef, useState, type ReactNode } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, Clock, Flame, Megaphone, Users } from 'lucide-react';
import type { MiniGameState, RoomState } from '../../shared/types';
import { MINI_GAMES } from '../../shared/catalog';
import { sfx } from '../lib/sound';
import { AutoFitText, HollyAccent, MayhemGroovedPlaque } from './MayhemWoodUI';
import { PlayerAvatar } from './PlayerAvatar';
import { PhoneGestureIcon, getMiniGameBriefing } from './PhoneGestureIcon';
import { MiniGameDemoStage } from './MiniGameDemoStage';
import { MiniGamePodiumOverlay } from './MiniGamePodiumOverlay';

/**
 * Formats an accurate player-count-aware match mode label (fixing 4-player games saying "1v1").
 */
export function formatMiniGameMatchMode(
  mg: MiniGameState,
  practiceMode = false
): string {
  const mainPod = mg.pods?.find((p) => p.isMainEvent) || null;
  const mainCount = (mainPod ? mainPod.participantIds : mg.participantIds).length;
  const totalCount = mg.participantIds.length;

  if (practiceMode) {
    return totalCount <= 1 ? 'Solo Arcade' : `${totalCount}-Player Arcade`;
  }
  if (mg.playMode === 'parallel-pods' && (mg.pods?.length || 0) > 1) {
    return `${totalCount}-Player Multi-Pod (${mainCount}P Main)`;
  }
  if (mg.playMode === 'bounty-all-play') {
    return `${totalCount}-Player Bounty All-Play`;
  }
  if (mg.playMode === 'spotlight-vote') {
    return `${totalCount}-Player Spotlight · All Vote`;
  }
  if (mainCount <= 1) return 'Solo Challenge';
  if (mainCount === 2) return '1v1 Steal Duel';
  if (mainCount === 3) return '3-Player Showdown';
  if (mainCount === 4) return '4-Player Showdown';
  return `${mainCount}-Player Group Brawl`;
}

interface MiniGameTvShellProps {
  state: RoomState;
  mg: MiniGameState;
  /** Live stage content rendered during countdown / playing / voting / results backdrop */
  children: ReactNode;
  /** Hide default top wooden marquee when the child stage renders its own full header (e.g. Reindeer Derby) */
  hideLiveMarquee?: boolean;
  /** Hide default unified podium when the child renders a specialized ceremony */
  hideDefaultPodium?: boolean;
  /** Optional custom timer seconds override for multi-phase games */
  liveSecsLeftOverride?: number;
  /** Optional status subtitle shown in live marquee */
  liveSubtitle?: string;
}

/**
 * Unified 16:9 3D North Pole TV Shell for ALL 14 Active Mini-Games:
 * 1. `introStage === 'ready'` -> Single-Stage 3D Pre-Game Briefing (Giant 3-word goal, 62% Animated Demo, 38% 3D Phone Icon + 2 rules + Live Ready Badges)
 * 2. `introStage === 'countdown'` -> Glowing 3-2-1 Countdown w/ accurate per-game `countdownHint`
 * 3. `stage === 'playing' | 'voting'` -> Full-bleed live arena + Optional Top Carved Walnut Marquee + Top-Right Side-Pod Live Leader Ticker + Bottom 16% Non-Occluding Spectator Bleachers Layer
 * 4. `stage === 'results'` -> Unified Reindeer-Derby-grade 3D Wreath Podium (`MiniGamePodiumOverlay`)
 */
export function MiniGameTvShell({
  state,
  mg,
  children,
  hideLiveMarquee = false,
  hideDefaultPodium = false,
  liveSecsLeftOverride,
  liveSubtitle,
}: MiniGameTvShellProps) {
  const meta = MINI_GAMES[mg.gameId];
  const briefing = getMiniGameBriefing(mg.gameId);

  const introStage = mg.introStage || 'active';
  const countdownStep = mg.introCountdownStep || 3;
  const isReadyBriefing = mg.stage === 'playing' && introStage === 'ready';
  const isCountdown = mg.stage === 'playing' && introStage === 'countdown';
  const isResults = mg.stage === 'results';

  const [secsLeft, setSecsLeft] = useState(meta.durationSec);
  const prevStepRef = useRef(-1);
  const goPlayedRef = useRef(false);
  const fanfarePlayedRef = useRef(false);
  const lastBleacherIdRef = useRef(0);

  useEffect(() => {
    setSecsLeft(meta.durationSec);
    prevStepRef.current = -1;
    goPlayedRef.current = false;
    fanfarePlayedRef.current = false;
    lastBleacherIdRef.current = 0;
  }, [mg.seed, meta.durationSec]);

  // Crisp 3-2-1 countdown ticks & GO chime (all child stages defer countdown & results to MiniGameTvShell!)
  useEffect(() => {
    if (isCountdown && countdownStep !== prevStepRef.current) {
      prevStepRef.current = countdownStep;
      sfx.countdownTick(countdownStep === 1);
    }
    if (mg.stage === 'playing' && introStage === 'active' && !goPlayedRef.current) {
      goPlayedRef.current = true;
      if (mg.gameId !== 'pass-defuse') {
        sfx.countdownGo();
      }
    }
  }, [isCountdown, countdownStep, mg.stage, introStage, mg.gameId]);

  // Victory fanfare on results
  useEffect(() => {
    if (hideDefaultPodium) return;
    if (isResults && !fanfarePlayedRef.current) {
      fanfarePlayedRef.current = true;
      sfx.fanfare();
    }
  }, [hideDefaultPodium, isResults]);

  // Gentle cheer chime on incoming Bleachers reactions
  useEffect(() => {
    const reactions = mg.bleachersReactions || [];
    const newest = reactions[reactions.length - 1];
    if (newest && newest.id > lastBleacherIdRef.current) {
      lastBleacherIdRef.current = newest.id;
      if (typeof (sfx as unknown as { bleacherCheer?: () => void }).bleacherCheer === 'function') {
        (sfx as unknown as { bleacherCheer: () => void }).bleacherCheer();
      } else {
        sfx.pop();
      }
    }
  }, [mg.bleachersReactions]);

  // Clock-skew-proof match timer for Top Marquee
  useEffect(() => {
    if (mg.stage !== 'playing' || introStage !== 'active') return;
    const totalMs = mg.gameDurationMs || meta.durationSec * 1000;
    const startPerf = performance.now();
    setSecsLeft(Math.ceil(totalMs / 1000));
    const id = setInterval(() => {
      const rem = Math.max(0, totalMs - (performance.now() - startPerf));
      setSecsLeft(Math.ceil(rem / 1000));
    }, 150);
    return () => clearInterval(id);
  }, [mg.stage, introStage, mg.gameDurationMs, meta.durationSec, mg.seed]);

  const displayedSecs = liveSecsLeftOverride !== undefined ? liveSecsLeftOverride : secsLeft;

  // Pods & Ready math
  const pods = mg.pods || [];
  const hasSidePods = pods.length > 1;
  const mainPod = pods.find((p) => p.isMainEvent) || null;
  const sidePods = pods.filter((p) => !p.isMainEvent);
  const readySet = new Set(mg.readyPlayerIds || []);
  const readyCount = mg.participantIds.filter((id) => readySet.has(id)).length;
  const totalParticipants = mg.participantIds.length;

  // Recent Bleachers reactions (last 6s)
  const [nowTs, setNowTs] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNowTs(Date.now()), 500);
    return () => clearInterval(id);
  }, []);
  const recentReactions = (mg.bleachersReactions || [])
    .filter((r) => nowTs - r.ts < 4500)
    .slice(-8);

  // Root-For fan groupings
  const fanMap: Record<string, string[]> = {};
  Object.entries(mg.rootingFor || {}).forEach(([specId, targetId]) => {
    if (!fanMap[targetId]) fanMap[targetId] = [];
    fanMap[targetId].push(specId);
  });
  const fanGroups = Object.entries(fanMap).filter(([tid]) => Boolean(state.players[tid]));

  const modeBadge = formatMiniGameMatchMode(mg, state.practiceMode);

  return (
    <div className="relative w-full h-full overflow-hidden rounded-3xl select-none">
      {/* 1. LIVE GAMEPLAY / ARENA STAGE (Hidden behind Briefing during `ready` so TV stays focused) */}
      <div className={`relative w-full h-full ${isReadyBriefing ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}>
        {children}
      </div>

      {/* 2. TOP 9-SLICED GROOVED WALNUT LIVE MARQUEE (during active play / voting) */}
      {!isReadyBriefing && !isResults && !hideLiveMarquee && (
        <div className="pointer-events-none absolute top-2.5 inset-x-3 z-30 flex items-start justify-between gap-3">
          <MayhemGroovedPlaque
            size="sm"
            className="inline-flex items-center gap-2.5 max-w-[min(58vw,460px)]"
          >
            {meta.iconSrc ? (
              <img
                src={meta.iconSrc}
                alt={meta.name}
                className="h-9 w-9 rounded-lg object-cover border-2 border-amber-300 shadow shrink-0"
              />
            ) : null}
            <div className="text-left min-w-0 flex-1">
              <div className="text-[10px] font-black uppercase tracking-[0.16em] text-amber-300 leading-none truncate">
                {modeBadge}
              </div>
              <AutoFitText
                maxPx={19}
                minPx={11}
                maxLines={1}
                className="font-display font-extrabold text-white leading-tight"
              >
                {meta.name}
              </AutoFitText>
              {liveSubtitle && (
                <div className="text-[10.5px] font-bold text-amber-100/90 truncate">{liveSubtitle}</div>
              )}
            </div>
          </MayhemGroovedPlaque>

          {/* Right Brass Timer Pill */}
          <div
            className={`inline-flex items-center gap-1.5 rounded-2xl border-2 px-4 py-2 shadow-xl backdrop-blur-xs ${
              displayedSecs <= 5 && mg.stage === 'playing'
                ? 'bg-gradient-to-b from-rose-600 to-rose-900 border-amber-200 animate-pulse'
                : 'bg-gradient-to-b from-[#5a2d12]/95 to-[#2e1507]/95 border-[#e6b164]'
            }`}
          >
            <Clock className="h-5 w-5 text-amber-300 shrink-0" />
            <span className="font-display text-2xl font-black text-white tabular-nums leading-none">
              {mg.stage === 'voting' ? 'VOTE' : `${displayedSecs}s`}
            </span>
          </div>
        </div>
      )}

      {/* 3. TOP-RIGHT COMPACT SIDE-POD LIVE LEADER TICKER (9-20P Parallel Multi-Pods) */}
      {!isReadyBriefing && !isResults && hasSidePods && (
        <div
          className={`pointer-events-none absolute right-3 z-30 flex flex-col gap-1.5 ${
            hideLiveMarquee ? 'top-14' : 'top-16'
          }`}
        >
          {sidePods.slice(0, 4).map((pod) => {
            const leaderId = [...pod.participantIds].sort(
              (a, b) => (mg.scores[b] ?? 0) - (mg.scores[a] ?? 0)
            )[0];
            const leader = leaderId ? state.players[leaderId] : null;
            const topScore = leaderId ? mg.scores[leaderId] ?? 0 : 0;
            return (
              <div
                key={pod.podId}
                className="inline-flex items-center gap-2 rounded-xl bg-[#2a1409]/92 border border-[#e6b164]/80 px-2.5 py-1 shadow-lg backdrop-blur-xs"
              >
                <span className="text-[10px] font-black uppercase text-amber-300 shrink-0">
                  {pod.label}
                </span>
                {leader && <PlayerAvatar avatar={leader.avatar} size="xs" />}
                <span className="text-xs font-extrabold text-white truncate max-w-[76px]">
                  {leader?.name || 'Live'}
                </span>
                <span className="rounded-full bg-emerald-500/25 border border-emerald-300/60 px-1.5 py-0.5 text-[10px] font-black text-emerald-200 tabular-nums">
                  {topScore}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {/* 4. BOTTOM 16% NON-OCCLUDING SPECTATOR BLEACHERS LAYER (Reactions + Root For Fans) */}
      {!isReadyBriefing && !isResults && (recentReactions.length > 0 || fanGroups.length > 0) && (
        <div className="pointer-events-none absolute bottom-2 inset-x-3 z-35 flex items-end justify-between gap-2 max-h-[16%]">
          {/* Root For Crowd Hype Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {fanGroups.slice(0, 4).map(([targetId, fans]) => {
              const target = state.players[targetId];
              if (!target) return null;
              return (
                <motion.div
                  key={targetId}
                  initial={{ scale: 0.85, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#2a1409]/88 border border-amber-300/75 px-2.5 py-1 shadow-lg backdrop-blur-xs"
                >
                  <PlayerAvatar avatar={target.avatar} size="xs" />
                  <span className="text-[11px] font-black text-amber-100 truncate max-w-[70px]">
                    {target.name}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/25 border border-amber-300/60 px-1.5 py-0.5 text-[10px] font-black text-amber-200">
                    <Megaphone className="h-3 w-3 text-amber-300 shrink-0" />
                    {fans.length}
                  </span>
                </motion.div>
              );
            })}
          </div>

          {/* Flying Bleachers Reactions (3D Sprites) */}
          <div className="flex items-end gap-1.5 overflow-hidden">
            <AnimatePresence>
              {recentReactions.map((r) => {
                const iconSrc =
                  r.kind === 'snowball'
                    ? '/art/ui/game-kit/prop-snowball-3d.png'
                    : r.kind === 'bell'
                      ? '/art/slalom-bell.png'
                      : '/art/ui/game-kit/trophy-superlative-3d.png';
                return (
                  <motion.div
                    key={r.id}
                    initial={{ opacity: 0, y: 24, scale: 0.65 }}
                    animate={{ opacity: 1, y: -4, scale: 1 }}
                    exit={{ opacity: 0, y: -28, scale: 0.8 }}
                    transition={{ type: 'spring', stiffness: 320, damping: 22 }}
                    className="inline-flex items-center gap-1 rounded-full bg-gradient-to-b from-[#4e260f]/95 to-[#261105]/95 border border-amber-300/80 px-2.5 py-1 shadow-xl"
                  >
                    <PlayerAvatar avatar={r.playerAvatar} size="xs" />
                    <img src={iconSrc} alt={r.kind} className="h-4 w-4 object-contain shrink-0" />
                    <span className="text-[10px] font-black text-amber-100 max-w-[60px] truncate">
                      {r.playerName}
                    </span>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        </div>
      )}

      {/* 5. SINGLE-STAGE 16:9 3D NORTH POLE PRE-GAME BRIEFING (`introStage === 'ready'`) */}
      <AnimatePresence>
        {isReadyBriefing && (
          <motion.div
            key={`briefing-${mg.gameId}-${mg.seed}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, scale: 0.97 }}
            className="absolute inset-0 z-40 flex flex-col justify-between p-4 lg:p-6 gap-3 overflow-hidden"
            style={{
              backgroundImage: 'url(/art/lodge-hearth-bg.jpg)',
              backgroundSize: 'cover',
              backgroundPosition: 'center',
            }}
          >
            <div className="pointer-events-none absolute inset-0 bg-[#120905]/68 backdrop-blur-[3px]" />

            {/* TOP 9-SLICED GROOVED WALNUT HEADER: Title + Dynamic Mode + GIANT 3-WORD GOAL */}
            <MayhemGroovedPlaque
              size="md"
              className="relative z-10 shrink-0 w-full flex items-center justify-between gap-4"
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <HollyAccent className="h-7 w-9 shrink-0 drop-shadow hidden sm:block" />
                {meta.iconSrc ? (
                  <img
                    src={meta.iconSrc}
                    alt={meta.name}
                    className="h-12 w-12 rounded-xl object-cover border-2 border-amber-300 shadow-xl shrink-0"
                  />
                ) : null}
                <div className="text-left min-w-0 flex-1">
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-red-800/90 border border-amber-300/70 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-widest text-amber-100 whitespace-nowrap shrink-0">
                    <Flame className="h-3 w-3 text-amber-300 shrink-0" />
                    <span>{modeBadge} · {meta.durationSec}s</span>
                  </div>
                  <AutoFitText
                    maxPx={26}
                    minPx={11}
                    maxLines={1}
                    className="w-full font-display font-black text-white drop-shadow leading-tight"
                  >
                    {meta.name}
                  </AutoFitText>
                </div>
              </div>

              {/* Giant 3-Word Goal Banner Fitted Inside Right Groove */}
              <div className="hidden sm:flex flex-col items-end text-right shrink-0 max-w-[38%]">
                <span className="text-[10px] font-black uppercase tracking-[0.22em] text-amber-300">
                  HOW TO WIN
                </span>
                <AutoFitText
                  maxPx={26}
                  minPx={9}
                  maxLines={1}
                  className="w-full font-display font-black text-[#fef08a] tracking-wide leading-none text-right whitespace-nowrap"
                  style={{ textShadow: '0 3px 0 #4a1c07, 0 6px 14px rgba(0,0,0,0.75)' }}
                >
                  {briefing.threeWordGoal}
                </AutoFitText>
              </div>
              <HollyAccent className="h-7 w-9 shrink-0 drop-shadow hidden sm:block" />
            </MayhemGroovedPlaque>

            {/* MAIN 12-COL BODY: LEFT 62% ANIMATED VISUAL DEMO + RIGHT 38% 3D PHONE ICON, 2 RULES & READY ROSTER */}
            <div className="relative z-10 flex-1 min-h-0 grid grid-cols-12 gap-4 items-stretch">
              {/* Left 62% (7.5 cols -> col-span-7 lg:col-span-7) */}
              <div className="col-span-12 md:col-span-7 h-full min-h-0">
                <MiniGameDemoStage gameId={mg.gameId} />
              </div>

              {/* Right 38% (col-span-5) */}
              <div className="col-span-12 md:col-span-5 h-full min-h-0 flex flex-col justify-between gap-1.5 rounded-[1.75rem] bg-gradient-to-b from-[#4f2810]/94 via-[#361a0a]/95 to-[#221006]/96 border-[3px] border-[#e6b164] p-2.5 lg:p-3 shadow-[0_18px_44px_rgba(0,0,0,0.78)] overflow-hidden">
                {/* 3D Stylized Phone Orientation & Control Card */}
                <div className="rounded-2xl bg-black/35 border border-amber-300/45 px-2 py-1.5 flex items-center justify-center shrink-0">
                  <PhoneGestureIcon gameId={mg.gameId} size="md" showBadge />
                </div>

                {/* 2 Ultra-Short Scannable Visual Rules */}
                <div className="space-y-1 shrink-0">
                  {briefing.shortRules.map((rule, idx) => (
                    <div
                      key={idx}
                      className="flex items-center gap-2 rounded-xl bg-[#fbf3e4]/95 border-2 border-[#d4a56a] px-2.5 py-1 shadow-md"
                    >
                      {rule.iconSrc ? (
                        <img
                          src={rule.iconSrc}
                          alt=""
                          className="h-7 w-7 lg:h-8 lg:w-8 rounded-lg object-contain bg-[#2a1409]/15 p-0.5 shrink-0"
                        />
                      ) : (
                        <span className="text-xl shrink-0">{rule.emoji}</span>
                      )}
                      <span className="font-display text-xs lg:text-sm font-extrabold text-[#361a08] leading-snug">
                        {rule.text}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Live Competitor / Pod Ready Status */}
                <div className="rounded-2xl bg-black/40 border border-amber-300/40 p-2 space-y-1 shrink-0">
                  <div className="flex items-center justify-between text-[11px] font-black uppercase tracking-wider text-amber-200">
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5 text-amber-300" />
                      {hasSidePods ? `Main Event + ${sidePods.length} Side Pods` : 'Tap READY on Phones'}
                    </span>
                    <span className="rounded-full bg-emerald-500/25 border border-emerald-300/60 px-2 py-0.5 text-emerald-200 tabular-nums">
                      {readyCount}/{totalParticipants} Ready
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-1 max-h-28 overflow-y-auto">
                    {(mainPod ? mainPod.participantIds : mg.participantIds).slice(0, 8).map((pid) => {
                      const p = state.players[pid];
                      if (!p) return null;
                      const rdy = readySet.has(pid);
                      return (
                        <span
                          key={pid}
                          className={`min-w-0 flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-extrabold transition ${
                            rdy
                              ? 'bg-emerald-500/30 border-emerald-300 text-emerald-100'
                              : 'bg-white/10 border-amber-200/30 text-amber-100/80'
                          }`}
                        >
                          <PlayerAvatar avatar={p.avatar} size="xs" />
                          <span className="truncate flex-1 min-w-0">{p.name}</span>
                          {rdy ? (
                            <Check className="h-3 w-3 text-emerald-300 shrink-0" />
                          ) : (
                            <span className="text-[10px] opacity-70 shrink-0">…</span>
                          )}
                        </span>
                      );
                    })}
                    {hasSidePods && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 border border-amber-300/50 px-2.5 py-0.5 text-[11px] font-black text-amber-200">
                        <img
                          src="/art/ui/game-kit/badge-peek-glass-3d.png"
                          alt=""
                          className="h-3.5 w-3.5 object-contain"
                        />
                        <span>+{sidePods.reduce((acc, s) => acc + s.participantIds.length, 0)} in Side Pods</span>
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 6. UNIFIED 3-2-1 COUNTDOWN OVERLAY WITH ACCURATE GAME-SPECIFIC HINT */}
      <AnimatePresence>
        {isCountdown && (
          <motion.div
            key="tv-countdown"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="pointer-events-none absolute inset-0 z-40 flex flex-col items-center justify-center bg-[#061121]/55 backdrop-blur-[2px] gap-3"
          >
            <div className="rounded-full bg-[#2a1409]/92 border-2 border-amber-300 px-5 py-1.5 font-display text-sm sm:text-lg font-extrabold text-amber-100 shadow-2xl">
              {briefing.countdownHint}
            </div>
            <motion.div
              key={`tv-cd-${countdownStep}`}
              initial={{ scale: 1.5, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.75, opacity: 0 }}
              transition={{ duration: 0.22 }}
              className="flex h-36 w-36 items-center justify-center rounded-full bg-gradient-to-b from-[#d62828] via-[#b5171c] to-[#7f0e14] border-[5px] border-[#fde047] shadow-[0_0_60px_rgba(251,191,36,0.75)]"
            >
              <span className="font-display text-8xl font-black text-white drop-shadow">
                {countdownStep}
              </span>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 7. UNIFIED 3D WREATH PODIUM (`stage === 'results'`) */}
      <AnimatePresence>
        {isResults && !hideDefaultPodium && (
          <MiniGamePodiumOverlay state={state} mg={mg} />
        )}
      </AnimatePresence>
    </div>
  );
}
