import { useEffect, useRef } from 'react';
import { Bomb, Scissors, Dices } from 'lucide-react';
import type { ClientMessage, RoomState } from '../../../shared/types';
import { sfx } from '../../lib/sound';

interface Props {
  state: RoomState;
  myPlayerId: string;
  send: (msg: ClientMessage) => void;
}

export function PassThePhoneDefuse({ state, myPlayerId, send }: Props) {
  const mg = state.miniGame;
  const def = mg?.defuse;
  const rolledRef = useRef(false);

  // Allow shaking phone to roll virtual dice during tiebreaker!
  useEffect(() => {
    if (!def || def.explosionStage !== 'dice-tiebreak') {
      rolledRef.current = false;
      return;
    }
    if (!def.tiedPlayerIds.includes(myPlayerId) || def.diceRolls[myPlayerId]) return;

    const onMotion = (e: DeviceMotionEvent) => {
      const acc = e.accelerationIncludingGravity || e.acceleration;
      if (!acc || rolledRef.current) return;
      const mag = Math.hypot(acc.x || 0, acc.y || 0, acc.z || 0);
      if (mag > 21) {
        rolledRef.current = true;
        sfx.diceRoll();
        send({ type: 'mg-defuse-roll-dice' });
      }
    };
    window.addEventListener('devicemotion', onMotion);
    return () => window.removeEventListener('devicemotion', onMotion);
  }, [def, myPlayerId, send]);

  if (!mg || !def) return null;

  // STAGE 1: ACTIVE 20s BOMB DEFUSAL
  if (def.defused === null) {
    const isHolder = def.holderId === myPlayerId;
    if (isHolder) {
      return (
        <div className="glass-card rounded-3xl p-5 text-center space-y-4 border-2 border-red-500">
          <Bomb className="h-12 w-12 mx-auto text-red-400 animate-bounce" />
          <h3 className="font-display text-2xl font-extrabold text-white">YOU HOLD THE BOMB!</h3>
          <p className="text-xs text-red-200">
            Listen to the two Manual Readers yelling instructions — snip the ONE safe wire!
          </p>
          <div className="space-y-2.5">
            {def.wireColors.map((color, idx) => (
              <button
                key={idx}
                onClick={() => {
                  sfx.pop();
                  send({ type: 'mg-defuse-cut', wireIndex: idx });
                }}
                className={`w-full flex items-center justify-between rounded-2xl px-5 py-4 font-extrabold text-lg shadow-lg active:scale-95 ${
                  color === 'RED'
                    ? 'bg-red-600 text-white'
                    : color === 'GREEN'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-amber-400 text-amber-950'
                }`}
              >
                <span>Wire #{idx + 1}: {color}</span>
                <Scissors className="h-5 w-5" />
              </button>
            ))}
          </div>
        </div>
      );
    }

    const myClues = def.manualClues[myPlayerId] || [];
    return (
      <div className="glass-card rounded-3xl p-5 text-center space-y-4 border-2 border-amber-400">
        <div className="text-4xl">📖📢</div>
        <h3 className="font-display text-2xl font-extrabold text-amber-200">DEFUSAL MANUAL READER!</h3>
        <p className="text-xs text-amber-100/80">
          YELL THESE RULES OUT LOUD to <strong>{state.players[def.holderId]?.name}</strong> right now!
        </p>
        <div className="space-y-2.5 text-left">
          {myClues.map((clue, i) => (
            <div
              key={i}
              className="rounded-2xl bg-[#071512] border border-amber-300/50 p-4 text-sm font-extrabold text-amber-100"
            >
              {clue}
            </div>
          ))}
        </div>
      </div>
    );
  }

  // STAGE 2: EXPLOSION RESOLUTION — SECRET TARGET PICK
  if (def.explosionStage === 'pick-target') {
    const myPick = def.targetPicks[myPlayerId];
    const others = mg.participantIds.filter((id) => id !== myPlayerId);
    return (
      <div className="glass-card rounded-3xl p-5 text-center space-y-4 border-2 border-red-400">
        <div className="text-4xl">💥🎁</div>
        <h3 className="font-display text-2xl font-extrabold text-red-200">BOMB EXPLODED!</h3>
        <p className="text-xs text-amber-100/85">
          Secretly tap which of the other two brawl players’ gifts you want to swap with!
        </p>

        {myPick ? (
          <div className="rounded-2xl bg-emerald-500/20 border border-emerald-400 p-4 font-bold text-emerald-100">
            ✅ Secretly picked {state.players[myPick]?.name}’s gift! Waiting on the others...
          </div>
        ) : (
          <div className="space-y-2.5">
            {others.map((pid) => {
              const p = state.players[pid];
              const g = state.gifts[p.giftId];
              return (
                <button
                  key={pid}
                  onClick={() => {
                    sfx.pop();
                    send({ type: 'mg-defuse-pick-target', targetId: pid });
                  }}
                  className="w-full flex items-center justify-between rounded-2xl border border-amber-300/50 bg-amber-400/15 hover:bg-amber-400/30 px-4 py-4 font-extrabold text-white"
                >
                  <span>{p.avatar} {p.name}</span>
                  {g && <span className="text-xs text-amber-200">#{g.labelNumber} "{g.clue}"</span>}
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // STAGE 3: EXPLOSION RESOLUTION — DICE ROLL TIEBREAKER & DRAFT CLAIM
  if (def.explosionStage === 'dice-tiebreak') {
    const isTied = def.tiedPlayerIds.includes(myPlayerId);
    const myRoll = def.diceRolls[myPlayerId];

    // If dice rolling is done and it's my turn to claim!
    if (def.activeClaimerId === myPlayerId) {
      return (
        <div className="glass-card rounded-3xl p-5 text-center space-y-4 border-2 border-emerald-400">
          <div className="text-4xl">👑🎁</div>
          <h3 className="font-display text-2xl font-extrabold text-emerald-200">YOUR PICK!</h3>
          <p className="text-xs text-amber-100/80">Tap whose gift you claim from the explosion pile:</p>
          <div className="space-y-2.5">
            {def.remainingTargets.map((pid) => {
              const p = state.players[pid];
              const g = state.gifts[p.giftId];
              return (
                <button
                  key={pid}
                  onClick={() => {
                    sfx.jingleChime();
                    send({ type: 'mg-defuse-claim', targetId: pid });
                  }}
                  className="w-full flex items-center justify-between rounded-2xl bg-emerald-500/20 border border-emerald-400 px-4 py-4 font-extrabold text-white"
                >
                  <span>
                    {p.avatar} {p.name} {pid === myPlayerId ? '(Keep Yours)' : ''}
                  </span>
                  {g && <span className="text-xs text-amber-200">#{g.labelNumber} "{g.clue}"</span>}
                </button>
              );
            })}
          </div>
        </div>
      );
    }

    if (def.activeClaimerId) {
      return (
        <div className="glass-card rounded-3xl p-6 text-center space-y-2">
          <div className="text-4xl">🎲</div>
          <div className="font-extrabold text-amber-200">
            Waiting for {state.players[def.activeClaimerId]?.name} to claim a gift...
          </div>
        </div>
      );
    }

    return (
      <div className="glass-card rounded-3xl p-5 text-center space-y-4 border-2 border-amber-400">
        <Dices className="h-12 w-12 mx-auto text-amber-300" />
        <h3 className="font-display text-2xl font-extrabold text-amber-200">GIFT TIEBREAKER!</h3>
        {isTied ? (
          myRoll ? (
            <div className="rounded-2xl bg-amber-400/20 border border-amber-300 p-5">
              <div className="text-4xl font-extrabold text-white">
                🎲 {myRoll[0]} + {myRoll[1]} = {myRoll[0] + myRoll[1]}
              </div>
              <div className="text-xs text-amber-100/80 mt-1">Waiting for other tied players to roll...</div>
            </div>
          ) : (
            <button
              onClick={() => {
                sfx.diceRoll();
                send({ type: 'mg-defuse-roll-dice' });
              }}
              className="w-full rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 py-6 text-xl font-extrabold text-amber-950 shadow-xl active:scale-95"
            >
              🎲 SHAKE PHONE / TAP TO ROLL 2 DICE!
            </button>
          )
        ) : (
          <p className="text-xs text-amber-100/80">
            Tied players are rolling virtual dice to decide first pick!
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="glass-card rounded-3xl p-6 text-center font-extrabold text-emerald-200">
      ✅ Explosion swaps complete!
    </div>
  );
}
