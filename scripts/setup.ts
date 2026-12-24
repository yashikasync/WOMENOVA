// Prepares this computer: `npm run setup` writes .env once. `npm run setup -- --fresh` also sets the old demo database aside.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { resolve } from 'node:path';
import { parseEnv } from 'node:util';

if (existsSync('.env')) console.log('.env already exists and was not changed.');
else {
  // A live database inside a synced folder such as OneDrive can be damaged, so it goes to the user's local app data.
  const home = process.env.LOCALAPPDATA ?? resolve(homedir(), '.local/share');
  const values = readFileSync('.env.example', 'utf8')
    .replace('# WOMENOVA_DEMO_PASSWORD=', 'WOMENOVA_DEMO_PASSWORD=demo-' + randomBytes(6).toString('hex'))
    .replace('# LOCAL_DB_PATH=', 'LOCAL_DB_PATH=' + resolve(home, 'Womenova/postgres').replaceAll('\\', '/'));
  writeFileSync('.env', values);
  console.log('.env was created with a private demo password. Open the file to see it.');
}
const path = resolve(parseEnv(readFileSync('.env', 'utf8')).LOCAL_DB_PATH ?? '.data/postgres');
if (process.argv.includes('--fresh') && existsSync(path)) {
  const lock = path + '.lock', owner = existsSync(lock) ? Number(readFileSync(lock, 'utf8')) : 0;
  let running = false;
  try { running = owner > 0 && process.kill(owner, 0); } catch {}
  if (running) { console.error('Stop Womenova first (Ctrl+C in its window), then try again.'); process.exit(1); }
  const kept = path + '-' + new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  renameSync(path, kept);
  console.log('The old database was kept at ' + kept + '. The next start creates a new one with fresh demo records.');
}
