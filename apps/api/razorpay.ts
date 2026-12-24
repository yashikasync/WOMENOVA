import { z } from 'zod';
import { Problem, requireThat } from './rules.ts';

/** Thin client for the Razorpay Test Mode API. It never logs request bodies, keys or responses. */
const text = (max: number) => z.string().max(max).nullish();
export const paymentShape = z.object({
  id: z.string().regex(/^pay_[a-zA-Z0-9]+$/), order_id: z.string().nullish(), amount: z.number().int(), currency: z.string(), status: z.string(),
  error_code: text(200), error_description: text(1000), error_reason: text(200),
});
export type GatewayPayment = z.infer<typeof paymentShape>;
export const refundShape = z.object({
  id: z.string().regex(/^rfnd_[a-zA-Z0-9]+$/), payment_id: z.string().nullish(), amount: z.number().int(), status: z.string(),
  notes: z.union([z.record(z.string(), z.unknown()), z.array(z.unknown())]).nullish(),
});
export type GatewayRefund = z.infer<typeof refundShape>;
const orderShape = z.object({ id: z.string().regex(/^order_[a-zA-Z0-9]+$/), amount: z.number().int(), currency: z.literal('INR') });
const list = <T extends z.ZodType>(item: T) => z.object({ items: z.array(item) }).transform(page => page.items);

async function call<T extends z.ZodType>(shape: T, path: string, body?: object, headers: Record<string, string> = {}): Promise<z.output<T>> {
  const credential = Buffer.from(process.env.RAZORPAY_KEY_ID + ':' + process.env.RAZORPAY_KEY_SECRET).toString('base64');
  let response: Response;
  try {
    response = await fetch('https://api.razorpay.com/v1/' + path, {
      method: body ? 'POST' : 'GET', signal: AbortSignal.timeout(9000), body: body ? JSON.stringify(body) : undefined,
      headers: { Authorization: 'Basic ' + credential, 'Content-Type': 'application/json', ...headers },
    });
  } catch { throw new Problem(502, 'Razorpay could not be reached. Nothing was charged by this step. Try again in a moment.'); }
  requireThat(response.status !== 401, 'Razorpay rejected the Test Mode keys. Check the key ID and secret on the server.', 502);
  requireThat(response.status !== 429, 'Razorpay is receiving too many requests. Try again in a minute.', 502);
  requireThat(response.ok, 'Razorpay Test Mode did not confirm the request.', 502);
  const parsed = shape.safeParse(await response.json().catch(() => undefined));
  requireThat(parsed.success, 'Razorpay sent an unexpected answer. Nothing was changed.', 502);
  return parsed.data;
}
export const razorpay = {
  createOrder: (amount: number, receipt: string) => call(orderShape, 'orders', { amount, currency: 'INR', receipt }),
  payment: (id: string) => call(paymentShape, 'payments/' + id),
  payments: (orderId: string) => call(list(paymentShape), 'orders/' + orderId + '/payments'),
  capture: (id: string, amount: number) => call(paymentShape, 'payments/' + id + '/capture', { amount, currency: 'INR' }),
  refunds: (paymentId: string) => call(list(refundShape), 'payments/' + paymentId + '/refunds?count=100'),
  refund: (paymentId: string, amount: number, refundId: string, key: string) => call(refundShape, 'payments/' + paymentId + '/refund',
    { amount, speed: 'normal', notes: { womenova_refund: refundId } }, { 'X-Refund-Idempotency': key }),
};
