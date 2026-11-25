import { GameRoom } from './GameRoom';

export { GameRoom };

export interface Env {
  GAME_ROOMS: DurableObjectNamespace<GameRoom>;
  ASSETS?: Fetcher;
  GEMINI_API_KEY?: string;
  SANTA_VOICE_ID?: string;
}

const SANTA_VOICE_NAME = 'White Elephant Santa Claus';
let cachedDesignedSantaVoiceId: string | null = null;

function base64ToArrayBuffer(b64: string): ArrayBuffer {
  const bin = atob(b64);
  const buffer = new ArrayBuffer(bin.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return buffer;
}

async function resolveSantaVoice(apiKey: string, overrideVoiceId?: string): Promise<string> {
  if (overrideVoiceId && overrideVoiceId.trim()) return overrideVoiceId.trim();
  if (cachedDesignedSantaVoiceId) return cachedDesignedSantaVoiceId;

  // 1. Check if we already created our bespoke Santa Claus voice in this Google AI project
  try {
    const listRes = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/voices?type=prompted&page_size=50',
      {
        headers: { 'x-goog-api-key': apiKey },
      }
    );
    if (listRes.ok) {
      const listJson = (await listRes.json()) as {
        voices?: Array<{ id?: string; display_name?: string }>;
      };
      const existing = listJson.voices?.find(
        (v) => v.display_name?.toLowerCase() === SANTA_VOICE_NAME.toLowerCase() && v.id
      );
      if (existing?.id) {
        cachedDesignedSantaVoiceId = existing.id;
        return existing.id;
      }
    }
  } catch {
    // continue to voice creation or fallback
  }

  // 2. Design a bespoke Santa Claus voice once using Gemini 3.8 Voice Design
  try {
    const createRes = await fetch('https://generativelanguage.googleapis.com/v1beta/voices', {
      method: 'POST',
      headers: {
        'x-goog-api-key': apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        store: true,
        voice: {
          model: 'gemini-3.8-flash-tts',
          type: 'prompted',
          display_name: SANTA_VOICE_NAME,
          gender: 'male',
          language_code: 'en-US',
          prompted: {
            input:
              'A booming, jolly, deeply resonant Santa Claus in his late 60s with a rich grandfatherly baritone, twinkling warmth, playful theatrical Christmas game-show host energy, and a hearty infectious belly laugh.',
          },
        },
      }),
    });
    if (createRes.ok) {
      const created = (await createRes.json()) as { id?: string };
      if (created.id) {
        cachedDesignedSantaVoiceId = created.id;
        return created.id;
      }
    }
  } catch {
    // fallback below
  }

  // 3. Fallback to deep resonant prebuilt studio voice
  return 'Algenib';
}

function formatSantaTranscript(raw: string): string {
  // Replace "Ho ho ho!" with Gemini 3.8 TTS native laugh + short pause tags for authentic Santa warmth
  return raw
    .trim()
    .slice(0, 320)
    .replace(/ho\s+ho\s+ho[!,.\s]*/gi, '<laugh> Ho, ho, ho! <short pause> ');
}

function moodToStyle(mood: string): string {
  switch (mood) {
    case 'urgent':
      return 'booming jolly Santa Claus voice, thrilling urgent holiday game-show energy, playful excitement';
    case 'dramatic':
      return 'deep booming theatrical Santa Claus voice, dramatic suspenseful game-show host with a mischievous twinkle';
    case 'celebrate':
      return 'booming ecstatic jolly Santa Claus voice, warm hearty belly laugh, triumphant festive celebration';
    default:
      return 'booming warm theatrical jolly Santa Claus voice, deep cheerful grandfatherly baritone, lively Christmas party host';
  }
}

async function handleSantaTts(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  if (!env.GEMINI_API_KEY) {
    return Response.json(
      { error: 'GEMINI_API_KEY not configured on Cloudflare Worker.' },
      { status: 503 }
    );
  }

  let body: { text?: string; mood?: string };
  try {
    body = (await request.json()) as { text?: string; mood?: string };
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const rawText = (body.text || '').trim();
  if (!rawText) {
    return Response.json({ error: 'Missing text' }, { status: 400 });
  }
  const mood = body.mood || 'jolly';

  // Edge cache key based on text + mood so repeated lines play instantly with 0 API calls
  const cacheUrl = new URL(request.url);
  cacheUrl.searchParams.set('t', rawText.slice(0, 260));
  cacheUrl.searchParams.set('m', mood);
  const cacheKey = new Request(cacheUrl.toString(), { method: 'GET' });
  const cache = (caches as unknown as { default?: Cache }).default;

  if (cache) {
    const cached = await cache.match(cacheKey);
    if (cached) return cached;
  }

  const voice = await resolveSantaVoice(env.GEMINI_API_KEY, env.SANTA_VOICE_ID);
  const transcript = formatSantaTranscript(rawText);
  const style = moodToStyle(mood);

  const geminiRes = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
    method: 'POST',
    headers: {
      'x-goog-api-key': env.GEMINI_API_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'gemini-3.8-flash-tts',
      store: false,
      input: [
        {
          type: 'user_input',
          content: [
            {
              type: 'text',
              text: transcript,
              annotations: [
                {
                  type: 'speech_metadata',
                  style,
                },
              ],
            },
          ],
        },
      ],
      response_format: {
        type: 'audio',
        mime_type: 'audio/wav',
      },
      generation_config: {
        speech_config: [{ voice }],
      },
    }),
  });

  if (!geminiRes.ok) {
    const errText = await geminiRes.text().catch(() => '');
    return Response.json(
      { error: 'Gemini TTS request failed', status: geminiRes.status, detail: errText.slice(0, 300) },
      { status: 502 }
    );
  }

  const json = (await geminiRes.json()) as {
    steps?: Array<{
      type?: string;
      content?: Array<{ type?: string; data?: string; mime_type?: string }>;
    }>;
  };

  let audioB64: string | null = null;
  let mimeType = 'audio/wav';
  for (const step of json.steps || []) {
    if (step.type === 'model_output') {
      for (const part of step.content || []) {
        if (part.type === 'audio' && part.data) {
          audioB64 = part.data;
          if (part.mime_type) mimeType = part.mime_type;
        }
      }
    }
  }

  if (!audioB64) {
    return Response.json({ error: 'No audio returned from Gemini TTS' }, { status: 502 });
  }

  const wavBuffer = base64ToArrayBuffer(audioB64);
  const audioResponse = new Response(wavBuffer, {
    status: 200,
    headers: {
      'Content-Type': mimeType,
      'Cache-Control': 'public, max-age=86400',
      'X-Santa-Voice': voice,
    },
  });

  if (cache) {
    ctx.waitUntil(cache.put(cacheKey, audioResponse.clone()));
  }
  return audioResponse;
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    // Health check endpoint
    if (url.pathname === '/api/health') {
      return Response.json({ ok: true, service: 'white-elephant-party' });
    }

    // Santa AI TTS status check
    if (url.pathname === '/api/santa-status') {
      return Response.json({
        aiConfigured: Boolean(env.GEMINI_API_KEY),
        model: 'gemini-3.8-flash-tts',
      });
    }

    // Live AI Santa Voice endpoint (Gemini 3.8 Flash TTS)
    if (url.pathname === '/api/santa-tts' && request.method === 'POST') {
      return handleSantaTts(request, env, ctx);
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

    // Serve static SPA assets if available
    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response('White Elephant Party Worker Active', { status: 200 });
  },
};
