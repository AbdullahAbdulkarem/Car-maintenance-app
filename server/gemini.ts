import { GoogleGenAI } from '@google/genai';

let cachedClient: GoogleGenAI | null = null;
let cachedKey: string | undefined;

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    const err = new Error(
      'GEMINI_API_KEY is not configured on the server. Add a valid key in Settings > Secrets to enable AI features.',
    );
    (err as Error & { statusCode?: number; code?: string }).statusCode = 503;
    (err as Error & { statusCode?: number; code?: string }).code = 'API_KEY_MISSING';
    throw err;
  }

  if (!cachedClient || cachedKey !== apiKey) {
    cachedKey = apiKey;
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedClient;
}

export function classifyGeminiError(err: unknown): {
  status: number;
  message: string;
  hint?: string;
} {
  if (err && typeof err === 'object') {
    const typed = err as { statusCode?: number; status?: number; message?: string; code?: string };
    const msg = typed.message || 'Unexpected Gemini API error.';
    const status = typed.statusCode || typed.status || 500;

    if (typed.code === 'API_KEY_MISSING') {
      return {
        status: 503,
        message: msg,
        hint: 'Open Settings > Secrets and attach a Gemini API key.',
      };
    }

    if (
      status === 403 ||
      /PERMISSION_DENIED|API_KEY_INVALID|API key not valid/i.test(msg)
    ) {
      return {
        status: 403,
        message: 'Gemini API authentication or model permission denied.',
        hint: 'Verify your API key (or attach a billing-enabled key for Pro Image / Carbon / Neon models) in Settings > Secrets.',
      };
    }

    if (status === 429 || /RESOURCE_EXHAUSTED|quota|rate limit/i.test(msg)) {
      return {
        status: 429,
        message: 'Gemini API quota or rate limit reached for this model.',
        hint: 'Try again shortly, switch to Gemini 4 Hydrogen / Flash-Lite, or attach a billing-enabled API key in Settings > Secrets.',
      };
    }

    if (status === 404 || /NOT_FOUND|not found/i.test(msg)) {
      return {
        status: 404,
        message: `Requested model was unavailable: ${msg}`,
        hint: 'Check model availability for your configured API key.',
      };
    }

    return {
      status: status >= 400 && status < 600 ? status : 500,
      message: msg,
    };
  }

  return { status: 500, message: 'Unexpected server error while contacting Gemini.' };
}
