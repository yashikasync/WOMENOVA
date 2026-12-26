import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { buildApp } from '../apps/api/main.ts';
import { createStore } from '../apps/api/store.ts';

export default async function setup() {
  if (!existsSync(resolve('dist/index.html'))) throw new Error('Run npm run build before the browser suite.');
  const port = Number(process.env.WOMENOVA_E2E_PORT ?? 4326);
  process.env.APP_ORIGIN = 'http://localhost:' + port;
  process.env.PAYMENT_ADAPTER = 'mock';
  process.env.WOMENOVA_DEMO_PASSWORD = randomUUID();
  process.env.EMAIL_MODE = 'console';
  delete process.env.GEMINI_API_KEY;
  // Stands in for people's inboxes: one file per address, which `emailedCode` in helpers.ts reads.
  const inbox = process.env.WOMENOVA_E2E_INBOX = mkdtempSync(join(tmpdir(), 'womenova-inbox-'));
  const store = await createStore({ seedDemo: true });
  // Demo accounts have no inbox, so the forgotten password test uses its own person in each browser.
  await store.write(s => { for (const name of ['chrome', 'edge']) s.users.push({ ...s.users[0], id: 'forgetful-' + name, name: 'Forgetful Person', email: 'forgetful-' + name + '@example.test' }); });
  const server = buildApp(store, { demo: true, static: true, sendEmail: async mail => writeFileSync(join(inbox, mail.to), mail.code) }).listen(port, '127.0.0.1');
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
    rmSync(inbox, { recursive: true, force: true });
  };
}
