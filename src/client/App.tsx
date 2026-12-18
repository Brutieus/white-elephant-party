import { useEffect, useState } from 'react';
import { Snowfall } from './components/Snowfall';
import { NorthPoleVillageStage } from './components/NorthPoleVillageStage';
import { LandscapeViewportShell } from './components/LandscapeViewportShell';
import { LandingPage } from './pages/LandingPage';
import { HostScreen } from './pages/HostScreen';
import { PlayerController } from './pages/PlayerController';
import { ArcadePracticePage } from './pages/ArcadePracticePage';
import { homeMusic } from './lib/homeMusic';

type AppRoute =
  | { view: 'landing' }
  | { view: 'host'; roomCode: string }
  | { view: 'player'; roomCode: string }
  | { view: 'arcade'; roomCode: string; arcadeMode: 'solo' | 'friends' };

function parseRoute(): AppRoute {
  const params = new URLSearchParams(window.location.search);
  const mode = params.get('mode');
  const room = (params.get('room') || '').toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 6);
  if (mode === 'host' && room.length >= 4) {
    return { view: 'host', roomCode: room };
  }
  if (mode === 'join') {
    return { view: 'player', roomCode: room };
  }
  if (mode === 'arcade' && room.length >= 4) {
    return {
      view: 'arcade',
      roomCode: room,
      arcadeMode: params.get('friends') === '1' ? 'friends' : 'solo',
    };
  }
  return { view: 'landing' };
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(parseRoute);
  const [hostInLobby, setHostInLobby] = useState(true);
  const [playerInLobby, setPlayerInLobby] = useState(true);

  useEffect(() => {
    const onPop = () => setRoute(parseRoute());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = (next: AppRoute) => {
    const url = new URL(window.location.href);
    if (next.view === 'landing') {
      url.search = '';
      setHostInLobby(true);
      setPlayerInLobby(true);
    } else if (next.view === 'host') {
      url.search = `?mode=host&room=${next.roomCode}`;
      setHostInLobby(true);
    } else if (next.view === 'arcade') {
      url.search = `?mode=arcade&room=${next.roomCode}${next.arcadeMode === 'friends' ? '&friends=1' : ''}`;
    } else {
      url.search = `?mode=join${next.roomCode ? `&room=${next.roomCode}` : ''}`;
      setPlayerInLobby(true);
    }
    window.history.pushState({}, '', url.toString());
    setRoute(next);
  };

  // Animated North Pole Village canvas stays mounted across Home, Host Lobby & Phone Lobby.
  // Once Host enters the Main Game, HostScreen renders its own full-bleed Cozy Indoor Lodge Hearth inside the same persistent LandscapeViewportShell!
  const showVillageBackdrop =
    route.view === 'landing' ||
    (route.view === 'host' && hostInLobby) ||
    (route.view === 'player' && playerInLobby);

  const useLandscapeShell =
    route.view === 'landing' ||
    route.view === 'host' ||
    (route.view === 'player' && playerInLobby);

  // Continuous 3-track holiday music plays across Home, Host Lobby, Host Main Game (auto-ducked during Santa/mini-games), and Arcade!
  const shouldPlayHomeMusic =
    route.view === 'landing' || route.view === 'host' || route.view === 'arcade';

  useEffect(() => {
    homeMusic.setActive(shouldPlayHomeMusic);
  }, [shouldPlayHomeMusic]);

  return (
    <LandscapeViewportShell active={useLandscapeShell}>
      {showVillageBackdrop ? <NorthPoleVillageStage /> : route.view === 'host' ? null : <Snowfall />}
      <div className={useLandscapeShell ? 'relative z-10 h-full w-full' : 'relative z-10'}>
        {route.view === 'landing' && (
          <LandingPage
            onHost={(code) => navigate({ view: 'host', roomCode: code })}
            onJoin={(code) => navigate({ view: 'player', roomCode: code })}
            onArcade={(code, arcadeMode) =>
              navigate({ view: 'arcade', roomCode: code, arcadeMode })
            }
          />
        )}
        {route.view === 'host' && (
          <HostScreen
            roomCode={route.roomCode}
            onExit={() => navigate({ view: 'landing' })}
            onLobbyStateChange={setHostInLobby}
          />
        )}
        {route.view === 'player' && (
          <PlayerController
            initialRoomCode={route.roomCode}
            onExit={() => navigate({ view: 'landing' })}
            onLobbyStateChange={setPlayerInLobby}
          />
        )}
        {route.view === 'arcade' && (
          <ArcadePracticePage
            roomCode={route.roomCode}
            initialMode={route.arcadeMode}
            onExit={() => navigate({ view: 'landing' })}
          />
        )}
      </div>
    </LandscapeViewportShell>
  );
}
