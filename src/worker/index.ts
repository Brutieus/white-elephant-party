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
let voiceDesignAttemptedFailed = false;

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
  if (voiceDesignAttemptedFailed) return 'Algenib';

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
    } else {
      voiceDesignAttemptedFailed = true;
    }
  } catch {
    voiceDesignAttemptedFailed = true;
  }

  // 3. Fallback to deep gravelly/resonant prebuilt studio voice
  return 'Algenib';
}

function formatSantaTranscript(raw: string): string {
  return raw
    .trim()
    .slice(0, 320)
    .replace(/ho\s+ho\s+ho[!,.\s]*/gi, '<laugh> Ho, ho, ho! <short pause> ');
}

function moodToStyle(mood: string, isDesignedVoice: boolean): string {
  // Per Gemini 3.8 TTS guide: when using a designed voice, keep per-turn style short & expressive.
  if (isDesignedVoice) {
    switch (mood) {
      case 'urgent':
        return 'thrilling, urgent game-show host excitement';
      case 'dramatic':
        return 'dramatic, suspenseful, mischievous theatrical delivery';
      case 'celebrate':
        return 'ecstatic, warm hearty celebration with a joyful chuckle';
      default:
        return 'warm, jolly, lively holiday party host';
    }
  }
  switch (mood) {
    case 'urgent':
      return 'booming jolly Santa Claus, urgent game-show excitement';
    case 'dramatic':
      return 'deep theatrical Santa Claus, suspenseful mischievous host';
    case 'celebrate':
      return 'booming ecstatic jolly Santa Claus, hearty festive celebration';
    default:
      return 'booming warm jolly Santa Claus, deep cheerful grandfatherly host';
  }
}

interface TtsAttemptResult {
  ok: boolean;
  audioB64?: string;
  mimeType?: string;
  status: number;
  errorDetail?: string;
  model: string;
  voice: string;
}

async function callGeminiTts(
  apiKey: string,
  model: string,
  voice: string,
  transcript: string,
  style: string
): Promise<TtsAttemptResult> {
  const res = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
    method: 'POST',
    headers: {
      'x-goog-api-key': apiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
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
      },
      generation_config: {
        speech_config: [{ voice }],
      },
    }),
  });

  if (!res.ok) {
    const rawErr = await res.text().catch(() => '');
    let compactErr = rawErr.slice(0, 260);
    try {
      const parsed = JSON.parse(rawErr) as { error?: { message?: string; status?: string } };
      if (parsed?.error?.message) {
        compactErr = `${parsed.error.status || res.status}: ${parsed.error.message}`.slice(0, 260);
      }
    } catch {
      // keep raw snippet
    }
    return { ok: false, status: res.status, errorDetail: compactErr, model, voice };
  }

  const json = (await res.json()) as {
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
    return {
      ok: false,
      status: 502,
      errorDetail: 'Gemini returned 200 OK but no audio bytes in steps[].content[]',
      model,
      voice,
    };
  }

  return { ok: true, audioB64, mimeType, status: 200, model, voice };
}

async function handleSantaTts(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const apiKey = env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return Response.json(
      { error: 'GEMINI_API_KEY not configured as a Runtime Secret on this Cloudflare Worker.' },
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

  // Edge cache key (v2) based on text + mood so repeated lines play instantly with 0 API calls
  const cacheUrl = new URL(request.url);
  cacheUrl.searchParams.set('v', '2');
  cacheUrl.searchParams.set('t', rawText.slice(0, 260));
  cacheUrl.searchParams.set('m', mood);
  const cacheKey = new Request(cacheUrl.toString(), { method: 'GET' });
  const cache = (caches as unknown as { default?: Cache }).default;

  if (cache) {
    const cached = await cache.match(cacheKey);
    if (cached) return cached;
  }

  const primaryVoice = await resolveSantaVoice(apiKey, env.SANTA_VOICE_ID);
  const transcript = formatSantaTranscript(rawText);

  // Resilient attempt chain:
  // 1. Designed Santa voice on gemini-3.8-flash-tts
  // 2. Prebuilt deep studio voice (Algenib) on gemini-3.8-flash-tts
  // 3. Prebuilt deep studio voice (Algenib) on gemini-3.8-flash-lite-tts
  const attempts: Array<{ model: string; voice: string }> = [
    { model: 'gemini-3.8-flash-tts', voice: primaryVoice },
  ];
  if (primaryVoice !== 'Algenib') {
    attempts.push({ model: 'gemini-3.8-flash-tts', voice: 'Algenib' });
  }
  attempts.push({ model: 'gemini-3.8-flash-lite-tts', voice: 'Algenib' });

  let lastResult: TtsAttemptResult | null = null;
  for (const plan of attempts) {
    const isDesigned = plan.voice.startsWith('voice_');
    const style = moodToStyle(mood, isDesigned);
    const result = await callGeminiTts(apiKey, plan.model, plan.voice, transcript, style);
    lastResult = result;

    if (result.ok && result.audioB64) {
      const wavBuffer = base64ToArrayBuffer(result.audioB64);
      const audioResponse = new Response(wavBuffer, {
        status: 200,
        headers: {
          'Content-Type': result.mimeType || 'audio/wav',
          'Cache-Control': 'public, max-age=86400',
          'X-Santa-Model': result.model,
          'X-Santa-Voice': result.voice,
        },
      });

      if (cache) {
        ctx.waitUntil(cache.put(cacheKey, audioResponse.clone()));
      }
      return audioResponse;
    }

    // If our cached designed voice was rejected (e.g. 400/404), clear it so future requests don't reuse it
    if (isDesigned && (result.status === 400 || result.status === 404)) {
      cachedDesignedSantaVoiceId = null;
      voiceDesignAttemptedFailed = true;
    }

    // Don't burn extra retries on invalid API key (401/403)
    if (result.status === 401) {
      break;
    }
  }

  return Response.json(
    {
      error: 'Gemini TTS request failed',
      status: lastResult?.status || 502,
      detail: lastResult?.errorDetail || 'Unknown Gemini TTS error',
      modelTried: lastResult?.model,
      voiceTried: lastResult?.voice,
    },
    { status: 502 }
  );
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    // Health check endpoint
    if (url.pathname === '/api/health') {
      return Response.json({ ok: true, service: 'white-elephant-party' });
    }

    // Santa AI TTS status check (never exposes the key!)
    if (url.pathname === '/api/santa-status') {
      const hasKey = Boolean(env.GEMINI_API_KEY?.trim());
      return Response.json({
        aiConfigured: hasKey,
        model: 'gemini-3.8-flash-tts',
        voiceDesignReady: Boolean(cachedDesignedSantaVoiceId),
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
