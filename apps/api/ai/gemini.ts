import { ApiError, GoogleGenAI } from '@google/genai';
import type { GenerateContentParameters, GenerateContentResponse } from '@google/genai';
import type { AiReason } from '../../../packages/shared/model.ts';

export type Call = { id?: string; name: string; args?: Record<string, unknown> };
export type Part = { text?: string; thought?: boolean; functionCall?: Call; thoughtSignature?: string; functionResponse?: { id?: string; name: string; response: object } };
export type Content = { role: 'user'|'model'; parts: Part[] };
export type Declaration = { name: string; description: string; parameters?: object };
export type Request = { system: string; contents: Content[]; tools: Declaration[]; mode: 'AUTO'|'ANY'; only?: string[]; maxTokens?: number };

/** `detail` is for the server window only. The browser gets just the reason. */
export class GeminiError extends Error {
  reason: AiReason;
  constructor(reason: AiReason, detail: string) { super(detail); this.reason = reason; }
}
const apiKey = () => process.env.GEMINI_API_KEY?.trim() ?? '';
export const geminiModel = () => process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
export const geminiReady = () => !!apiKey();
export const missingKey = 'GEMINI_API_KEY is missing. Add it to the .env file in the project folder, then restart the server.';

const pause = (ms: number) => new Promise(done => setTimeout(done, ms));
/** Google's own explanation, and how many milliseconds it asks callers to wait before trying again. */
function advice(error: ApiError) {
  try {
    const { message, details } = JSON.parse(error.message).error as { message: string; details?: { retryDelay?: string }[] };
    return { message, wait: 1000 * (Number.parseFloat(details?.find(d => d.retryDelay)?.retryDelay ?? '') || 0) };
  } catch { return { message: error.message, wait: 0 }; }
}
function failure(error: unknown): GeminiError {
  if (error instanceof ApiError) {
    const { status, message } = error;
    return new GeminiError([401, 403].includes(status) || message.includes('API_KEY_INVALID') ? 'invalid_key' : status === 429 ? 'rate_limited' : status === 504 ? 'timeout' : 'unavailable',
      'Google answered with HTTP ' + status + ': ' + advice(error).message);
  }
  if (error instanceof Error && ['AbortError', 'TimeoutError'].includes(error.name)) return new GeminiError('timeout', 'Google did not answer in time.');
  const cause = error instanceof Error ? error.cause as { code?: string } | undefined : undefined;
  return new GeminiError('unavailable', 'Google could not be reached' + (cause?.code ? ' (' + cause.code + ').' : '.'));
}
/** One generateContent call. Retries only temporary failures and always stops at the deadline. */
export async function generate(request: Request, deadline: number): Promise<Part[]> {
  const model = geminiModel();
  if (!geminiReady()) throw new GeminiError('not_configured', missingKey);
  if (!/^[a-z0-9.-]+$/.test(model)) throw new GeminiError('unavailable', 'GEMINI_MODEL is not a valid model name.');
  const ai = new GoogleGenAI({ apiKey: apiKey(), vertexai: false });
  const params = {
    model, contents: request.contents,
    config: {
      systemInstruction: { parts: [{ text: request.system }] }, tools: [{ functionDeclarations: request.tools }],
      toolConfig: { functionCallingConfig: { mode: request.mode, ...(request.only && { allowedFunctionNames: request.only }) } },
      maxOutputTokens: request.maxTokens ?? 1500,
    },
  } as GenerateContentParameters;
  for (let attempt = 0; ; attempt++) {
    const left = deadline - Date.now();
    if (left < 500) throw new GeminiError('timeout', 'There was no time left for another request.');
    let result: GenerateContentResponse;
    try { result = await ai.models.generateContent({ ...params, config: { ...params.config, abortSignal: AbortSignal.timeout(Math.min(left, 12000)) } }); }
    catch (error) {
      const problem = failure(error), asked = error instanceof ApiError ? advice(error).wait : 0;
      const wait = (asked ? asked + 1000 : 400 * 2 ** attempt) + Math.random() * 250;
      const lasting = error instanceof ApiError && ![408, 429].includes(error.status) && error.status < 500;
      if (lasting || attempt === 2 || Date.now() + wait > deadline - 1000) throw problem;
      await pause(wait); continue;
    }
    return usable(result);
  }
}
function usable(result: GenerateContentResponse): Part[] {
  const candidate = result.candidates?.[0], parts = candidate?.content?.parts, finish = candidate?.finishReason ?? '';
  const blocked = result.promptFeedback?.blockReason ?? (['SAFETY','PROHIBITED_CONTENT','BLOCKLIST','SPII','RECITATION'].includes(finish) ? finish : '');
  if (blocked) throw new GeminiError('blocked', 'Gemini declined to answer (' + blocked + ').');
  if (!parts?.length || (finish && finish !== 'STOP')) throw new GeminiError('invalid_answer', 'The answer was empty or incomplete (' + (finish || 'no finish reason') + ').');
  return parts as Part[];
}
/** Writes to the server window why Gemini was not used. Never the key, the question or the answer. */
export function explainFailure(topic: string, error: unknown): AiReason {
  const known = error instanceof GeminiError, reason = known ? error.reason : 'unavailable';
  const detail = known ? error.message : 'Unexpected ' + (error instanceof Error ? error.name + ': ' + error.message : 'error');
  const safe = (apiKey() ? detail.replaceAll(apiKey(), '[hidden]') : detail).replace(/\s+/g, ' ').slice(0, 700);
  console.error('Gemini was not used for "' + topic + '" (' + reason + ', ' + geminiModel() + '). ' + safe);
  return reason;
}
/** A real, very small request that uses a tool, as the assistant does. */
export async function geminiStatus() {
  const started = Date.now();
  let reason: AiReason | undefined;
  try {
    await generate({ system: 'This is a connection check.', contents: [{ role: 'user', parts: [{ text: 'Confirm the connection.' }] }],
      tools: [{ name: 'confirm_connection', description: 'Confirms that the connection works.' }], mode: 'ANY' }, started + 15000);
  } catch (error) { reason = explainFailure('connection check', error); }
  return { configured: geminiReady(), connected: !reason, model: geminiModel(), reason, ms: Date.now() - started, checkedAt: new Date(started).toISOString() };
}
