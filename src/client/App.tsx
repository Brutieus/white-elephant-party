import { useEffect, useState } from 'react';
import { Snowfall } from './components/Snowfall';
import { LandingPage } from './pages/LandingPage';
import { HostScreen } from './pages/HostScreen';
import { PlayerController } from './pages/PlayerController';
import { ArcadePracticePage } from './pages/ArcadePracticePage';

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
    return { view: 'arcade', roomCode: room, arcadeMode: params.get('friends') === '1' ? 'friends' : 'solo' };
  }
  return { view: 'landing' };
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(parseRoute);

  useEffect(() => {
    const onPop = () => setRoute(parseRoute());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = (next: AppRoute) => {
    const url = new URL(window.location.href);
    if (next.view === 'landing') {
      url.search = '';
    } else if (next.view === 'host') {
      url.search = `?mode=host&room=${next.roomCode}`;
    } else if (next.view === 'arcade') {
      url.search = `?mode=arcade&room=${next.roomCode}${next.arcadeMode === 'friends' ? '&friends=1' : ''}`;
    } else {
      url.search = `?mode=join${next.roomCode ? `&room=${next.roomCode}` : ''}`;
    }
    window.history.pushState({}, '', url.toString());
    setRoute(next);
  };

  return (
    <div className="relative min-h-[100dvh] w-full overflow-x-hidden">
      <Snowfall />
      <div className="relative z-10">
        {route.view === 'landing' && (
          <LandingPage
            onHost={(code) => navigate({ view: 'host', roomCode: code })}
            onJoin={(code) => navigate({ view: 'player', roomCode: code })}
            onArcade={(code, arcadeMode) => navigate({ view: 'arcade', roomCode: code, arcadeMode })}
          />
        )}
        {route.view === 'host' && (
          <HostScreen
            roomCode={route.roomCode}
            onExit={() => navigate({ view: 'landing' })}
          />
        )}
        {route.view === 'player' && (
          <PlayerController
            initialRoomCode={route.roomCode}
            onExit={() => navigate({ view: 'landing' })}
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
    </div>
  );
}
