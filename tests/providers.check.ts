import { assistant } from '../apps/api/assistant.ts';
import { checkout, paymentConfig } from '../apps/api/payments.ts';
import { seed } from '../apps/api/seed.ts';
import { id, price } from '../apps/api/rules.ts';

const state = seed(true);
let blocked = false;
if (process.env.GEMINI_API_KEY) {
  const result = await assistant(state, undefined, { language: 'en', query: 'Find a published jute tote listing for 500 units.' });
  if (result.source !== 'gemini' || !result.evidence.includes('prod-gulmohar')) throw new Error('Gemini did not complete a grounded discovery call.');
  console.log('Gemini authenticated and returned evidence from the catalog tool.');
} else {
  blocked = true;
  console.log('Gemini blocked: GEMINI_API_KEY is missing.');
}
if (process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET && process.env.RAZORPAY_WEBHOOK_SECRET) {
  process.env.PAYMENT_ADAPTER = 'razorpay_test';
  paymentConfig();
  const order = state.orders[0];
  const cost = price(state, order, 5000000);
  order.status = 'accepted';
  order.quotes.push({
    id: id(), version: 1, cost, expires: new Date(Date.now() + 60000).toISOString(), terms: 'Local sandbox test',
    date: order.date, state: 'accepted', materialHold: {}, invitations: [], method: 'advance',
  });
  const response = await checkout(order);
  if (response.adapter !== 'razorpay_test' || response.amount !== 2000000 || !response.orderId) throw new Error('Razorpay did not create the exact Test Mode installment.');
  console.log('Razorpay Test Mode created the exact advance order. Checkout capture, webhook delivery and refund remain separate checks.');
} else {
  blocked = true;
  console.log('Razorpay blocked: Test Mode ID, secret and webhook secret are required.');
}
if (blocked) process.exitCode = 2;
