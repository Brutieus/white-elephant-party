import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Bot,
  Clock,
  ExternalLink,
  Home,
  Mic,
  MicOff,
  Minus,
  Music,
  Plus,
  Sparkles,
  VolumeX,
} from 'lucide-react';
import type { ClientMessage, RoomState } from '../../shared/types';
import { estimateGameMinutes } from '../../shared/logic';
import { AVATAR_3D_MAP } from './PlayerAvatar';
import { AutoFitText } from './MayhemWoodUI';
import { FullscreenToggleButton } from './FullscreenPrompt';
import { homeMusic } from '../lib/homeMusic';
import { sfx } from '../lib/sound';

interface HostLobbyOverlayProps {
  state: RoomState;
  qrUrl: string;
  joinUrl: string;
  connected: boolean;
  santaEnabled: boolean;
  onToggleSanta: () => void;
  send: (msg: ClientMessage) => void;
  onExit: () => void;
}

/**
 * Exact 3D Glowing Golden Player Nameplate built directly on `/art/ui/player-badge-frame.png` (`454 x 128`)
 * extracted from the Host Lobby reference artwork:
 * - Circular 3D Pixar character portrait sits cleanly behind the brushed 3D gold medallion bezel (`cx=17.0%, cy=49.8%`)
 * - Outer golden sun-ray sparkle ticks & warm golden rim glow
 * - Bold deep crimson player name on the warm ivory bar + 3D green `✓ Joined!` pill
 */
export function MayhemPlayerNameplate({
  avatar,
  name,
  compact = false,
  isBot = false,
  isCaptain = false,
}: {
  avatar: string;
  name: string;
  compact?: boolean;
  isBot?: boolean;
  isCaptain?: boolean;
}) {
  const info = AVATAR_3D_MAP[avatar];

  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.9, y: 8 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 360, damping: 24 }}
      className="relative w-full aspect-[454/128] select-none drop-shadow-[0_8px_18px_rgba(0,0,0,0.42)]"
    >
      {/* Circular 3D Avatar Portrait Aligned Inside the Brushed Gold Medallion Hole (`mcx=77.2/454=17.0%, mcy=63.8/128=49.8%`) */}
      <div
        className="absolute z-0 -translate-x-1/2 -translate-y-1/2 rounded-full overflow-hidden bg-[#1e64c8]"
        style={{
          left: '17.0%',
          top: '49.8%',
          width: '22.8%',
          aspectRatio: '1 / 1',
        }}
      >
        {info ? (
          <img
            src={info.src}
            alt={info.label}
            draggable={false}
            className="w-full h-full object-cover block"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-lg sm:text-2xl">
            {avatar}
          </div>
        )}
      </div>

      {/* Exact 3D Reference Golden Medallion + Glowing Ivory Bar + 3D Green "✓ Joined!" Pill */}
      <img
        src="/art/ui/player-badge-frame.png"
        alt=""
        draggable={false}
        className="relative z-10 w-full h-full object-contain pointer-events-none block"
      />

      {/* Player Name Inside Ivory Bar (`x=136..310` -> `left: 30.0%, right: 32.0%`) */}
      <div
        className="pointer-events-none absolute z-20 flex flex-col justify-center text-left overflow-hidden"
        style={{
          left: '30.2%',
          right: '31.8%',
          top: '21%',
          bottom: '22%',
        }}
      >
        <AutoFitText
          maxPx={compact ? 16 : 26}
          minPx={10}
          maxLines={1}
          className="font-display font-black text-[#651515] leading-none text-left w-full"
        >
          {name}
        </AutoFitText>
        {(isCaptain || isBot) && (
          <div className="mt-0.5 text-[8px] sm:text-[9px] font-extrabold uppercase tracking-wider text-amber-900/80 leading-none truncate">
            {isCaptain ? 'Room Captain' : 'Elf Bot'}
          </div>
        )}
      </div>
    </motion.div>
  );
}

/**
 * High-Polish 3D Host Lobby Screen matching `screen after host game is hit.jpg` and
 * `host screen after someone picks avatar and enters name. settings page as well.jpg`:
 * - Left: Exact 3D bow-topped walnut QR + 4-digit Join Code frame (`/art/ui/host-qr-frame.png`)
 * - Center: Exact 3D glossy tubular candy-cane `Players` box (`/art/ui/host-players-frame.png`) with frosted glass + adaptive/auto-scrolling 3D nameplates
 * - Right: Exact 3D snow-capped `Settings` bells banner (`/art/ui/host-settings-header.png`), `❄ Rounds ❄` pill, and 3D snow-capped green `Start Game` button
 */
export function HostLobbyOverlay({
  state,
  qrUrl,
  joinUrl,
  connected,
  santaEnabled,
  onToggleSanta,
  send,
  onExit,
}: HostLobbyOverlayProps) {
  const [musicMuted, setMusicMuted] = useState(() => homeMusic.isMuted());
  const scrollBoxRef = useRef<HTMLDivElement | null>(null);
  const hoverPauseRef = useRef(false);

  useEffect(() => {
    return homeMusic.subscribe(() => setMusicMuted(homeMusic.isMuted()));
  }, []);

  const playerCount = state.seatOrder.length;
  // 1–3 players: large single-column 3D golden bars;
  // 4+ players: adaptive 2-column grid + smooth ping-pong auto-scroll so 4P fits cleanly without clipping!
  const useTwoCols = playerCount >= 4;

  useEffect(() => {
    const el = scrollBoxRef.current;
    if (!el) return;
    let dir = 1;
    let pauseSec = 1.2;
    let last = performance.now();
    let rafId = 0;

    const step = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.008, (now - last) / 1000));
      last = now;
      const maxScroll = el.scrollHeight - el.clientHeight;
      if (maxScroll > 6 && !hoverPauseRef.current) {
        if (pauseSec > 0) {
          pauseSec -= dt;
        } else {
          el.scrollTop += dir * 28 * dt;
          if (el.scrollTop >= maxScroll - 1) {
            el.scrollTop = maxScroll;
            dir = -1;
            pauseSec = 1.4;
          } else if (el.scrollTop <= 1) {
            el.scrollTop = 0;
            dir = 1;
            pauseSec = 1.4;
          }
        }
      }
      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [playerCount]);

  const adjustRounds = (delta: number) => {
    const next = Math.max(1, Math.min(10, state.totalRounds + delta));
    if (next !== state.totalRounds) {
      sfx.pop();
      send({ type: 'set-total-rounds', totalRounds: next });
    }
  };

  return (
    <div className="relative z-10 h-full w-full flex flex-col justify-between px-3 sm:px-6 lg:px-10 pt-2.5 pb-3 sm:pb-4 overflow-hidden select-none">
      {/* Discreet Top Corner Controls (Leaves Top-Center 3D "White Elephant Gift Mayhem" Wood Sign Completely Clear!) */}
      <div className="flex items-start justify-between gap-2 shrink-0 h-[23%]">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2a1409]/82 border border-amber-300/45 px-3 py-1.5 text-xs font-extrabold text-amber-100 shadow-lg hover:bg-[#3f1e0e] backdrop-blur-xs cursor-pointer"
          >
            <Home className="h-3.5 w-3.5" /> Home
          </button>
          <span
            className={`h-2.5 w-2.5 rounded-full border border-white/60 shadow ${
              connected ? 'bg-emerald-400' : 'bg-rose-500'
            }`}
            title={connected ? 'Connected' : 'Reconnecting'}
          />
        </div>

        <div className="flex flex-wrap items-center justify-end gap-1.5 max-w-[36%]">
          <button
            type="button"
            data-music-toggle="true"
            onClick={() => homeMusic.toggleMute()}
            className="inline-flex items-center gap-1.5 rounded-2xl bg-gradient-to-b from-[#4e240e]/95 to-[#281105]/95 border-2 border-amber-300/80 px-3 py-1.5 text-xs sm:text-sm font-extrabold text-amber-50 shadow-lg hover:from-[#632e12] hover:to-[#361707] active:scale-95 transition cursor-pointer backdrop-blur-xs"
            title={musicMuted ? 'Play Holiday Music' : 'Stop Holiday Music'}
          >
            {musicMuted ? (
              <VolumeX className="h-4 w-4 text-rose-300 shrink-0" />
            ) : (
              <Music className="h-4 w-4 text-emerald-300 shrink-0" />
            )}
            <span>{musicMuted ? 'Play Music' : 'Stop Music'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleSanta}
            className="inline-flex items-center gap-1 rounded-xl bg-[#2a1409]/82 border border-amber-300/45 px-2.5 py-1.5 text-xs font-extrabold text-amber-100 shadow-lg hover:bg-[#3f1e0e] backdrop-blur-xs cursor-pointer"
            title="Toggle Santa Voice"
          >
            {santaEnabled ? (
              <Mic className="h-3.5 w-3.5 text-amber-300" />
            ) : (
              <MicOff className="h-3.5 w-3.5 text-rose-300" />
            )}
            <span className="hidden xl:inline">{santaEnabled ? 'Santa' : 'Muted'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              sfx.pop();
              send({ type: 'add-bot' });
            }}
            className="inline-flex items-center gap-1 rounded-xl bg-[#2a1409]/82 border border-amber-300/45 px-2.5 py-1.5 text-xs font-extrabold text-emerald-200 shadow-lg hover:bg-[#3f1e0e] backdrop-blur-xs cursor-pointer"
            title="Add Demo Bot"
          >
            <Bot className="h-3.5 w-3.5" /> +Bot
          </button>

          <button
            type="button"
            onClick={() => {
              const needed = Math.max(1, 6 - state.seatOrder.length);
              for (let i = 0; i < needed; i++) send({ type: 'add-bot' });
              sfx.pop();
            }}
            className="hidden sm:inline-flex items-center gap-1 rounded-xl bg-emerald-900/82 border border-emerald-300/45 px-2.5 py-1.5 text-xs font-extrabold text-emerald-100 shadow-lg hover:bg-emerald-800/90 backdrop-blur-xs cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" /> Fill 6
          </button>

          <a
            href={joinUrl}
            target="_blank"
            rel="noreferrer"
            className="hidden lg:inline-flex items-center gap-1 rounded-xl bg-[#2a1409]/82 border border-amber-300/45 px-2.5 py-1.5 text-xs font-extrabold text-amber-200 shadow-lg hover:bg-[#3f1e0e] backdrop-blur-xs"
          >
            <ExternalLink className="h-3.5 w-3.5" /> Phone Tab
          </a>

          <FullscreenToggleButton />
        </div>
      </div>

      {/* MAIN 3-COLUMN 3D REFERENCE LOBBY LAYOUT (Strictly Bounded Row Height -> Zero Bottom Clipping!) */}
      <div className="flex-1 min-h-0 grid grid-cols-12 grid-rows-[minmax(0,1fr)] items-end gap-2 sm:gap-4 lg:gap-6 pb-1">
        {/* LEFT COLUMN: PRISTINE UNIFIED SVG 3D WALNUT BOW-TOPPED QR + JOIN CODE FRAME (`380 x 438`) */}
        <div className="col-span-3 min-h-0 h-full flex items-end justify-center pb-1">
          <svg
            viewBox="0 0 380 438"
            className="max-h-[96%] max-w-full h-auto w-auto block drop-shadow-[0_18px_32px_rgba(0,0,0,0.68)]"
            role="img"
            aria-label={`Scan QR or enter Join Code ${state.roomCode}`}
          >
            {/* Pristine Complete 3D Carved Walnut + Snow + Bow + Holly + "Join Code:" Frame */}
            <image
              href="/art/ui/host-qr-frame.png"
              x="0"
              y="0"
              width="380"
              height="438"
              preserveAspectRatio="xMidYMid meet"
            />

            {/* Live QR Code Locked Directly Inside Upper Cream Recessed Window (`box=(94,70..286,261)`) */}
            {qrUrl ? (
              <image
                href={qrUrl}
                x="104"
                y="82"
                width="172"
                height="170"
                preserveAspectRatio="xMidYMid meet"
                style={{ mixBlendMode: 'multiply' }}
              />
            ) : (
              <text
                x="190"
                y="166"
                textAnchor="middle"
                dominantBaseline="central"
                fontSize="16"
                fontWeight="800"
                fill="#78350f"
              >
                Loading QR…
              </text>
            )}

            {/* Live 4-Digit Room Code Locked Directly Inside Lower "Join Code:" Cream Slot (`box=(81,366..298,405)`) */}
            <text
              x="194"
              y="386"
              textAnchor="middle"
              dominantBaseline="central"
              fontSize="33"
              fontWeight="900"
              letterSpacing="7"
              fill="#661414"
              className="font-display"
            >
              {state.roomCode}
            </text>
          </svg>
        </div>

        {/* CENTER COLUMN: EXACT 3D CANDY-CANE BORDERED "PLAYERS" FROSTED GLASS BOX (`518 x 486`) */}
        <div className="col-span-6 min-h-0 h-full flex items-end justify-center pb-1">
          <div className="relative max-h-[98%] max-w-full aspect-[518/486] h-auto w-auto flex drop-shadow-[0_20px_42px_rgba(0,0,0,0.68)]">
            {/* Soft Frosted Glass Backdrop Blur Behind the Inner Courtyard Window */}
            <div
              className="pointer-events-none absolute z-0 backdrop-blur-[5px] bg-white/14"
              style={{
                left: '6.8%',
                right: '6.8%',
                top: '13.2%',
                bottom: '7.6%',
                borderRadius: '9%',
              }}
            />

            {/* Exact 3D Glossy Tubular Candy-Cane Frame + Snow-Capped Crimson "Players" Plaque */}
            <img
              src="/art/ui/host-players-frame.png"
              alt="Players"
              draggable={false}
              className="relative z-10 max-h-full max-w-full w-auto h-auto object-contain pointer-events-none block"
            />

            {/* Adaptive + Auto-Scrolling Player Nameplates Inside the Frosted Window */}
            <div
              ref={scrollBoxRef}
              onMouseEnter={() => {
                hoverPauseRef.current = true;
              }}
              onMouseLeave={() => {
                hoverPauseRef.current = false;
              }}
              className="absolute z-20 overflow-y-auto scrollbar-none px-1.5 sm:px-2.5 py-1"
              style={{
                left: '6.6%',
                right: '6.6%',
                top: '22.8%',
                bottom: '8.4%',
              }}
            >
              {playerCount === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center px-3">
                  <div
                    className="font-display text-lg sm:text-2xl font-extrabold text-white"
                    style={{ textShadow: '0 2px 10px rgba(15,23,42,0.9)' }}
                  >
                    Waiting for Players to Join…
                  </div>
                  <p
                    className="mt-1 text-xs sm:text-sm font-bold text-amber-100"
                    style={{ textShadow: '0 2px 6px rgba(15,23,42,0.9)' }}
                  >
                    Scan the QR code or enter code{' '}
                    <span className="text-amber-200 font-black tracking-wider">{state.roomCode}</span>
                  </p>
                </div>
              ) : (
                <div
                  className={`grid items-start ${
                    useTwoCols ? 'grid-cols-2 gap-1.5 sm:gap-2' : 'grid-cols-1 gap-1 sm:gap-1.5 px-1 sm:px-2'
                  }`}
                >
                  {state.seatOrder.map((pid) => {
                    const p = state.players[pid];
                    if (!p) return null;
                    return (
                      <MayhemPlayerNameplate
                        key={pid}
                        avatar={p.avatar}
                        name={p.name}
                        compact={useTwoCols}
                        isBot={p.isBot}
                        isCaptain={state.vipPlayerId === pid}
                      />
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: EXACT 3D "SETTINGS" BELLS BANNER + "❄ Rounds ❄" PILL + 3D "START GAME" BUTTON */}
        <div className="col-span-3 min-h-0 h-full flex flex-col items-center justify-center gap-2 sm:gap-3 pb-2">
          {/* Exact 3D Snow-Capped Crimson "Settings" Banner With Golden Bells (`328 x 146`) */}
          <img
            src="/art/ui/host-settings-header.png"
            alt="Settings"
            draggable={false}
            className="w-full max-w-[265px] aspect-[328/146] object-contain pointer-events-none drop-shadow-[0_12px_22px_rgba(0,0,0,0.62)]"
          />

          {/* "❄ Rounds ❄" + Gold-Rimmed Frosted Cream Pill Matching Reference Screen */}
          <div className="flex flex-col items-center gap-1.5 w-full max-w-[195px]">
            <div
              className="font-display text-base sm:text-2xl font-extrabold text-white tracking-wide flex items-center gap-2"
              style={{ textShadow: '0 3px 8px rgba(0,0,0,0.88)' }}
            >
              <span>❄</span>
              <span>Rounds</span>
              <span>❄</span>
            </div>

            <div className="w-full flex items-center justify-between gap-1.5 rounded-[1.35rem] bg-gradient-to-b from-[#f3ebe4]/94 to-[#e2d5ca]/94 border-[2.5px] border-[#fde68a] px-2.5 py-1.5 sm:py-2 shadow-[0_0_16px_rgba(253,224,71,0.42),0_10px_22px_rgba(0,0,0,0.52),inset_0_2px_0_rgba(255,255,255,0.9)]">
              <button
                type="button"
                onClick={() => adjustRounds(-1)}
                disabled={state.totalRounds <= 1}
                aria-label="Decrease rounds"
                className="h-8 w-8 sm:h-9 sm:w-9 rounded-xl bg-[#7f1d1d]/15 hover:bg-[#7f1d1d]/28 text-[#661414] flex items-center justify-center transition active:scale-90 disabled:opacity-25 cursor-pointer"
              >
                <Minus className="h-4 w-4 stroke-[3]" />
              </button>
              <span className="font-display text-3xl sm:text-5xl font-black text-[#661414] leading-none">
                {state.totalRounds}
              </span>
              <button
                type="button"
                onClick={() => adjustRounds(1)}
                disabled={state.totalRounds >= 10}
                aria-label="Increase rounds"
                className="h-8 w-8 sm:h-9 sm:w-9 rounded-xl bg-[#14532d]/15 hover:bg-[#14532d]/28 text-[#14532d] flex items-center justify-center transition active:scale-90 disabled:opacity-25 cursor-pointer"
              >
                <Plus className="h-4 w-4 stroke-[3]" />
              </button>
            </div>

            {/* Live Estimated Playtime Pill */}
            <div className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-b from-[#4f260f]/95 to-[#2b1206]/95 border border-amber-300/75 px-3 py-0.5 text-[11px] sm:text-xs font-extrabold text-amber-100 shadow-[0_6px_14px_rgba(0,0,0,0.55)]">
              <Clock className="h-3 w-3 text-amber-300 shrink-0" />
              <span>~{estimateGameMinutes(Math.max(2, playerCount), state.totalRounds)} min</span>
              <span className="text-amber-300/80 font-bold">Est. Playtime</span>
            </div>
          </div>

          {/* 3D Snow-Capped Green "Start Game" Button (`/art/ui/btn-green-blank.png`) */}
          <div className="w-full max-w-[235px] flex flex-col items-center gap-1 pt-0.5">
            <motion.button
              type="button"
              disabled={playerCount < 2}
              onClick={() => {
                sfx.jingleChime();
                send({ type: 'start-game' });
              }}
              whileHover={playerCount >= 2 ? { scale: 1.04, y: -2 } : {}}
              whileTap={playerCount >= 2 ? { scale: 0.96, y: 2 } : {}}
              className="relative w-full aspect-[424/146] cursor-pointer focus:outline-none disabled:opacity-45 disabled:saturate-50 drop-shadow-[0_12px_22px_rgba(0,0,0,0.65)]"
            >
              <img
                src="/art/ui/btn-green-blank.png"
                alt=""
                draggable={false}
                className="w-full h-full object-contain pointer-events-none"
              />
              <span
                className="pointer-events-none absolute inset-0 pt-[10%] flex items-center justify-center font-display text-lg sm:text-2xl lg:text-[26px] font-black text-[#fff8eb] tracking-wide"
                style={{
                  textShadow: '0 2px 0 #0c3b1c, 0 4px 8px rgba(0,0,0,0.65)',
                }}
              >
                Start Game
              </span>
            </motion.button>

            {playerCount < 2 && (
              <span
                className="text-[11px] font-extrabold text-amber-100 text-center"
                style={{ textShadow: '0 2px 6px rgba(0,0,0,0.92)' }}
              >
                Need at least 2 players
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
