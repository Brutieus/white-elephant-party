import { GameRoom } from './GameRoom';

export { GameRoom };

export interface Env {
  GAME_ROOMS: DurableObjectNamespace<GameRoom>;
  ASSETS?: Fetcher;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // Health check endpoint
    if (url.pathname === '/api/health') {
      return Response.json({ ok: true, service: 'white-elephant-party' });
    }

    // Generate a random 4-digit room code
    if (url.pathname === '/api/new-room' && request.method === 'POST') {
      const code = String(Math.floor(1000 + Math.random() * 9000));
      return Response.json({ roomCode: code });
    }

    // Route WebSocket connections for room `/ws/:code` -> Durable Object
    const wsMatch = url.pathname.match(/^\/ws\/([0-9A-Za-z]{4,8})$/);
    if (wsMatch) {
      const roomCode = wsMatch[1].toUpperCase();
      const id = env.GAME_ROOMS.idFromName(roomCode);
      const stub = env.GAME_ROOMS.get(id);
      const forwardUrl = new URL(request.url);
      forwardUrl.searchParams.set('roomCode', roomCode);
      return stub.fetch(new Request(forwardUrl.toString(), request));
    }

    // Serve static SPA assets if available (Cloudflare Workers Assets handles this automatically too)
    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response('White Elephant Party Worker Active', { status: 200 });
  },
};
