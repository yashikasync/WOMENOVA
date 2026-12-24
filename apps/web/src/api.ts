export class ApiError extends Error {
  status: number;
  fields: string[];
  constructor(message: string, status: number, fields: string[] = []) { super(message); this.status = status; this.fields = fields; }
}
async function read<T>(response: Response): Promise<T> {
  const payload = await response.json().catch(() => undefined);
  if (!response.ok) throw new ApiError(payload?.error ?? 'The server could not complete the request.', response.status, payload?.fields);
  return payload as T;
}
async function send(path: string, init: RequestInit) {
  try { return await fetch('/api/v1' + path, { credentials: 'same-origin', ...init }); }
  catch { throw new ApiError('Womenova could not be reached. Check your connection and try again.', 0); }
}
export const api = async <T>(path: string, data?: object): Promise<T> => read<T>(await send(path, data
  ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) } : { method: 'GET' }));
export const upload = async <T>(path: string, file: Blob): Promise<T> => read<T>(await send(path, { method: 'POST', headers: { 'Content-Type': file.type }, body: file }));

export const err = (e: unknown) => e instanceof Error ? e.message : 'The request failed.';
export const currency = (data: FormData, name: string) => Math.round(Number(data.get(name) ?? 0) * 100);
export const string = (data: FormData, name: string) => String(data.get(name) ?? '');
export const num = (data: FormData, name: string) => Number(data.get(name) ?? 0);
export const list = (data: FormData, name: string) => string(data, name).split(',').map(x => x.trim()).filter(Boolean);
