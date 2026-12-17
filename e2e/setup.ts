import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildApp } from '../apps/api/main.ts';
import { createStore } from '../apps/api/store.ts';

export default async function setup() {
  if (!existsSync(resolve('dist/index.html'))) throw new Error('Run npm run build before the browser suite.');
  const port = Number(process.env.WOMENOVA_E2E_PORT ?? 4326);
  process.env.APP_ORIGIN = 'http://localhost:' + port;
  process.env.PAYMENT_ADAPTER = 'mock';
  process.env.WOMENOVA_DEMO_PASSWORD = randomUUID();
  delete process.env.GEMINI_API_KEY;
  const store = await createStore({ seedDemo: true });
  const server = buildApp(store, { demo: true, static: true }).listen(port, '127.0.0.1');
  try {
    await once(server, 'listening');
  } catch (error) {
    await store.close();
    throw error;
  }
  return async () => {
    await new Promise<void>(resolve => {
      server.close(() => resolve());
      server.closeAllConnections();
    });
    await store.close();
  };
}
