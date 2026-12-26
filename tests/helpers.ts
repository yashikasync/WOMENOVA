import type { CodeEmail } from '../apps/api/email.ts';
import { profile, id, now, price } from '../apps/api/rules.ts';
import { seed } from '../apps/api/seed.ts';
import type { Store } from '../apps/api/store.ts';
import { mutateOrder } from '../apps/api/workflow.ts';
import { indiaDay, inDays } from '../packages/shared/model.ts';
import type { Order, Profile, State } from '../packages/shared/model.ts';

export type Actors = Record<string, Profile>;
export const actors = (s: State): Actors => Object.fromEntries(s.users.map(u => [u.id, profile(u)]));
/** A small funded order with one task per stage: `member` makes stage 0 and `gul-member-2` makes stage 1. */
export function funded(options: { quantity?: number; stages?: 1|2; method?: 'full'|'advance' } = {}) {
  const s = seed(true), o = s.orders[0], a = actors(s), quantity = options.quantity ?? 20;
  o.product = structuredClone(o.product);
  o.product.minimum = 1;
  if (options.stages === 2) o.product.stages = [{ name: 'Cut', skill: 'Cutting', perHour: 10, rate: 600, equipment: '' }, { name: 'Sew', skill: 'Stitching', perHour: 10, rate: 2000, equipment: '' }];
  o.quantity = quantity;
  const cost = price(s, o, 10000 * quantity), method = options.method ?? 'advance';
  o.quotes.push({ id: 'quote-1', version: 1, cost, terms: 'Test', date: o.date, expires: new Date(Date.now() + 86400000).toISOString(), state: 'accepted', method, materialHold: { 'mat-gulmohar': quantity }, invitations: [] });
  o.payments.push({ id: id(), quoteId: 'quote-1', step: method, amount: method === 'full' ? cost.buyerTotal : cost.advance, adapter: 'mock', paid: now(), externalPayment: 'mock-first' });
  o.status = 'production';
  const people = ['member', 'gul-member-2'];
  o.product.stages.forEach((stage, i) => o.tasks.push({ id: 'task-' + i, stage: i, memberId: people[i], units: quantity, done: 0, version: 0, rate: stage.rate, start: indiaDay(), end: inDays(indiaDay(), 7), blocker: '' }));
  mutateOrder(s, a.leader, o.id, { action: 'issue', materialId: 'mat-gulmohar', quantity, note: '' });
  return { s, o, a };
}
export function make(s: State, o: Order, a: Actors, taskId: string, units: number) {
  const task = o.tasks.find(t => t.id === taskId)!;
  mutateOrder(s, a[task.memberId], o.id, { action: 'progress', taskId, units, note: '', blocker: '', version: task.version, syncKey: id() });
  return o.batches.at(-1)!;
}
export function inspect(s: State, o: Order, a: Actors, batchId: string, accepted: number, rejected = 0, rework = 0, source: 'initial'|'rework' = 'initial') {
  mutateOrder(s, a.leader, o.id, { action: 'inspect', batchId, source, accepted, rework, rejected, defect: rejected || rework ? 'Loose stitch' : '', checks: o.product.checklist });
}
/** Collects the codes that the site would email. Pass `send` to `buildApp` and set EMAIL_MODE=console. */
export function mailbox() {
  const sent: CodeEmail[] = [];
  return { sent, send: async (mail: CodeEmail) => { sent.push(mail); }, code: (to: string) => sent.findLast(mail => mail.to === to)!.code };
}
/** Runs store functions on plain state, for tests that do not need a database. */
export const memoryStore = (s: State): Store => ({
  read: async fn => fn(s), write: async fn => fn(s), saveImage: async () => {}, image: async () => undefined, close: async () => {},
});
