// Contacts the real Gemini API and Razorpay Test Mode. Run with: npm run check:providers
import { assistant, brief } from '../apps/api/ai/orchestrator.ts';
import { checkout } from '../apps/api/payments.ts';
import { id, price, profile } from '../apps/api/rules.ts';
import { createStore } from '../apps/api/store.ts';

const store = await createStore({ seedDemo: true });
let blocked = false, failed = false;
const report = (name: string, ok: boolean, detail: string) => { if (!ok) failed = true; console.log((ok ? 'PASSED  ' : 'FAILED  ') + name + ' — ' + detail); };
try {
  if (process.env.GEMINI_API_KEY) {
    const state = await store.read(s => s), person = (key: string) => profile(state.users.find(u => u.id === key)!);
    const found = await assistant(state, person('buyer'), { language: 'en', query: 'Find a jute tote listing for 500 units.' });
    report('Gemini buyer discovery', found.source === 'gemini' && found.evidence.includes('prod-gulmohar'), found.source === 'gemini' ? 'tools used: ' + found.tools.join(', ') : 'reason: ' + found.reason);
    const hindi = await assistant(state, person('member'), { language: 'hi', query: 'मेरा बाकी भुगतान कितना है?' });
    report('Gemini member answer in Hindi', hindi.source === 'gemini' && /[\u0900-\u097f]/.test(hindi.answer), hindi.source === 'gemini' ? 'tools used: ' + hindi.tools.join(', ') : 'reason: ' + hindi.reason);
    const summary = await brief(state, person('leader'), { topic: 'operations', language: 'en' });
    report('Gemini leader brief', summary.source === 'gemini', summary.source === 'gemini' ? summary.points.length + ' grounded points' : 'reason: ' + summary.reason);
  } else { blocked = true; console.log('BLOCKED  Gemini — GEMINI_API_KEY is missing.'); }
  if (process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET) {
    process.env.PAYMENT_ADAPTER = 'razorpay_test';
    const orderId = await store.write(s => {
      const order = s.orders[0], cost = price(s, order, 5000000);
      order.status = 'accepted';
      order.quotes.push({ id: id(), version: 1, cost, expires: new Date(Date.now() + 600000).toISOString(), terms: 'Local test', date: order.date, state: 'accepted', materialHold: {}, invitations: [], method: 'advance' });
      return order.id;
    });
    try {
      const result = await checkout(store, s => ({ order: s.orders.find(o => o.id === orderId)! }));
      report('Razorpay Test Mode order', result.adapter === 'razorpay_test' && result.amount === 2000000 && !!result.orderId, 'created ' + result.orderId + '. Paying, refunding and webhooks are checked in the browser.');
    } catch (error) { report('Razorpay Test Mode order', false, error instanceof Error ? error.message : 'unknown error'); }
  } else { blocked = true; console.log('BLOCKED  Razorpay — RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are missing.'); }
} finally { await store.close(); }
process.exitCode = failed ? 1 : blocked ? 2 : 0;
