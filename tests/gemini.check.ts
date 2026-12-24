// Sends one small request to the real Gemini API, then asks whether the running site has the key too.
// Run with: npm run check:gemini
import { resolve } from 'node:path';
import { geminiStatus } from '../apps/api/ai/gemini.ts';

const status = await geminiStatus(), site = 'http://localhost:' + (process.env.PORT ?? 4173);
if (!status.configured) {
  console.log('BLOCKED  Gemini — add GEMINI_API_KEY to ' + resolve('.env'));
  process.exitCode = 2;
} else if (!status.connected) {
  console.log('FAILED   Gemini — reason: ' + status.reason + '. The line above has the details.');
  process.exitCode = 1;
} else console.log('PASSED   Gemini — ' + status.model + ' answered in ' + status.ms + ' ms.');

const running = await fetch(site + '/api/v1/health', { signal: AbortSignal.timeout(5000) }).then(r => r.json() as Promise<{ gemini?: string }>).catch(() => undefined);
if (!running) console.log('NOTE     Womenova is not running at ' + site + '. Start it with npm.cmd start');
else if (running.gemini === 'configured') console.log('PASSED   The site at ' + site + ' has a Gemini key.');
else {
  console.log('FAILED   The site at ' + site + ' started without a Gemini key. Stop it with Ctrl+C, then run npm.cmd start');
  process.exitCode ||= 1;
}
