import { indiaDay, inDays } from '../../packages/shared/model.ts';
import type { Order, Pace, Product, State } from '../../packages/shared/model.ts';
import type { OrderAction } from './contracts.ts';
import { event, id, leaderOf, profile, quoteOf } from './rules.ts';
import { capture, mutateOrder } from './workflow.ts';

const dayMs = 86400000;
/** Dates in fictional records are moved into the past so that charts and histories have something to show. */
function redate(value: unknown, move: (iso: string) => string, days: number): unknown {
  if (Array.isArray(value)) return value.map(v => redate(v, move, days));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, redate(v, move, days)]));
  if (typeof value !== 'string') return value;
  if (/^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(value)) return move(value);
  return days && /^\d{4}-\d\d-\d\d$/.test(value) ? inDays(value, days) : value;
}
/** Runs one fictional order through the real workflow, so every balance and count in it is calculated, not typed in. */
class Story {
  s: State; o: Order; private started = Date.now(); private marks: number[] = []; private seen: { audit: number; movements: number; notifications: number };
  constructor(s: State, product: Product, quantity: number, due: number, custom: string) {
    this.s = s;
    this.seen = { audit: s.audit.length, movements: s.movements.length, notifications: s.notifications.length };
    const buyer = s.users.find(u => u.role === 'buyer')!;
    this.o = { id: id(), groupId: product.groupId, buyerId: buyer.id, productId: product.id, product: structuredClone(product), quantity, date: inDays(indiaDay(), due), address: 'Fictional Event Studio, Jaipur, Rajasthan', custom, budget: 0, note: '',
      created: new Date().toISOString(), status: 'requested', invitations: [], quotes: [], payments: [], refunds: [], tasks: [], batches: [], contributions: [], payouts: [], expenses: [], timeline: [], materialIssued: {}, revenue: 0 };
    s.orders.push(this.o);
    event(s, this.o, buyer.id, 'Request received', '', leaderOf(s, this.o));
  }
  private tick() { const at = Date.now(); while (Date.now() === at); this.marks.push(Date.now()); }
  do(who: string, action: OrderAction) { this.tick(); mutateOrder(this.s, profile(this.s.users.find(u => u.id === who)!), this.o.id, action); return this; }
  get leader() { return leaderOf(this.s, this.o); }
  agree(work: [member: string, stage: number, units: number][], until: number, base: number) {
    for (const [memberId, stage, units] of work) this.do(this.leader, { action: 'inviteOne', memberId, stage, units, start: inDays(indiaDay(), 1), end: inDays(indiaDay(), until) });
    for (const i of [...this.o.invitations]) this.do(i.memberId, { action: 'respond', invitationId: i.id, response: 'accepted' });
    return this.do(this.leader, { action: 'quote', base, margin: 15, terms: 'Delivery and payment follow this quote. Small variations are normal in handmade goods.' });
  }
  pay(method: 'full'|'advance') {
    const quote = quoteOf(this.o)!;
    this.do(this.o.buyerId, { action: 'accept', quoteId: quote.id, method });
    this.capture(method, method === 'full' ? quote.cost.buyerTotal : quote.cost.advance);
    for (const m of this.o.product.materials) this.do(this.leader, { action: 'issue', materialId: m.materialId, quantity: m.quantity * this.o.quantity, note: '' });
    return this;
  }
  capture(step: 'full'|'advance'|'balance', amount: number) {
    this.tick();
    const p = { id: id(), quoteId: quoteOf(this.o)!.id, step, amount, adapter: 'mock' as const, created: new Date().toISOString() };
    this.o.payments.push(p);
    capture(this.s, this.o, p, 'mock-' + p.id);
    return this;
  }
  make(member: string, stage: number, units: number, blocker = '') {
    const task = this.o.tasks.find(t => t.memberId === member && t.stage === stage)!;
    return this.do(member, { action: 'progress', taskId: task.id, units, note: '', blocker, version: task.version, syncKey: id() });
  }
  check(accepted: number, rework = 0, rejected = 0, defect = '', source: 'initial'|'rework' = 'initial', batch = this.o.batches.at(-1)!) {
    return this.do(this.leader, { action: 'inspect', batchId: batch.id, source, accepted, rework, rejected, defect, checks: this.o.product.checklist });
  }
  finish(courier: string, code: string) {
    for (const b of this.o.batches.filter(b => b.stage === this.o.product.stages.length - 1)) this.do(this.leader, { action: 'collect', batchId: b.id, units: b.accepted });
    return this.do(this.leader, { action: 'dispatch', carrier: courier, code }).do(this.o.buyerId, { action: 'delivery' });
  }
  /** Spreads the steps between `from` and `to` days ago. Finished work moves its calendar dates as well. */
  spread(from: number, to: number, moveDates: boolean) {
    const last = Math.max(1, this.marks.length - 1), finished = Date.now();
    const move = (iso: string) => {
      const at = Date.parse(iso);
      if (at > finished) return moveDates ? new Date(at - from * dayMs).toISOString() : iso;
      const step = Math.max(0, this.marks.findLastIndex(mark => mark <= at));
      return new Date(this.started - (from - (from - to) * step / last) * dayMs - (last - step) * 1000).toISOString();
    };
    const days = moveDates ? -from : 0;
    Object.assign(this.o, redate({ ...this.o }, move, days));
    for (const list of ['audit', 'movements', 'notifications'] as const) this.s[list].splice(this.seen[list], Infinity, ...redate(this.s[list].slice(this.seen[list]), move, days) as never[]);
    if (moveDates) for (const n of this.s.notifications.slice(this.seen.notifications)) n.read = true;
    this.s.audit.sort((a, b) => a.time.localeCompare(b.time)); this.s.movements.sort((a, b) => a.time.localeCompare(b.time)); this.s.notifications.sort((a, b) => a.time.localeCompare(b.time));
  }
}
/** Fictional activity for the local demo: two finished orders, one in production and one quote waiting for the buyer. */
export function addDemoHistory(s: State) {
  const group = s.groups.find(g => g.id === 'gulmohar')!, totes = s.products.find(p => p.id === 'prod-gulmohar')!, candles = s.products.find(p => p.id === 'prod-roshni')!;
  const hours: Record<string, number> = { member: 5, 'gul-member-3': 4, 'gul-member-5': 7, 'gul-member-8': 4 }, paces: [string, string, Pace][] = [['member', 'Stitching', 120], ['gul-member-3', 'Stitching', 70], ['gul-member-6', 'Cutting', 120], ['gul-member-9', 'Stitching', 70]];
  for (const u of s.users) if (hours[u.id]) u.hours = hours[u.id];
  for (const [member, skill, pace] of paces) ((group.pace ??= {})[member] ??= {})[skill] = pace;
  group.qcDelegates = ['gul-member-5'];
  s.materials.push({ id: 'mat-thread', groupId: group.id, name: 'Waxed thread', unit: 'spool', stock: 40, price: 9000 }, { id: 'mat-labels', groupId: group.id, name: 'Woven labels', unit: 'piece', stock: 900, price: 300 });
  const bags: Product = { id: 'prod-conference', groupId: group.id, name: 'Jute conference bags', category: 'Textiles', description: 'Flat jute bags with a document pocket and a woven label, made for events and training programmes.', customization: 'Label text, strap colour and pocket size', specs: '38 × 34 cm, 250 g jute, cotton lining', minimum: 40, price: 18000, image: '/images/totes.webp', published: true,
    materials: [{ materialId: 'mat-gulmohar', quantity: 1 }, { materialId: 'mat-labels', quantity: 1 }], stages: [{ name: 'Cutting', skill: 'Cutting', perHour: 20, rate: 900, equipment: '' }, { name: 'Stitching', skill: 'Stitching', perHour: 6, rate: 4500, equipment: 'Sewing machine' }, { name: 'Packing', skill: 'Packing', perHour: 30, rate: 500, equipment: '' }],
    checklist: ['Size matches the sample', 'Seams are strong and even', 'Label is straight'], supportPerUnit: 700, otherPerUnit: 900 };
  s.products.push(bags);

  const first = new Story(s, totes, 60, 16, 'Natural jute, no label').agree([['member', 0, 30], ['gul-member-2', 0, 30]], 12, 640000).pay('full');
  first.make('member', 0, 30).check(28, 2, 0, 'Loose handle stitch').make('gul-member-2', 0, 30).check(27, 3, 0, 'Loose handle stitch');
  for (const [i, member] of ['member', 'gul-member-2'].entries()) { const b = first.o.batches[i]; first.do(member, { action: 'submitRework', batchId: b.id, units: b.rework, note: 'Handles stitched again', syncKey: id() }).check(b.rework, 0, 0, '', 'rework', b); }
  first.do(first.leader, { action: 'expense', category: 'transport', amount: 45000, note: 'Local courier to Jaipur' }).do(first.leader, { action: 'support', memberId: 'gul-member-3', description: 'Sorting and packing', units: 6, rate: 6000, source: 'packing-60' });
  first.do(first.leader, { action: 'verifyContribution', contributionId: first.o.contributions.at(-1)!.id }).finish('Fictional Express', 'DEMO-1060').do(first.leader, { action: 'payout' });
  const voters = ['leader', 'member', 'gul-member-2', 'gul-member-3', 'gul-member-4', 'gul-member-5'];
  for (const who of voters) first.do(who, { action: 'vote', payoutId: first.o.payouts.at(-1)!.id, approve: true });
  first.do(first.leader, { action: 'settle', payoutId: first.o.payouts.at(-1)!.id }).spread(42, 31, true);

  const second = new Story(s, bags, 80, 16, 'Plum strap, label “Learning Week”').agree([['gul-member-6', 0, 80], ['member', 1, 40], ['gul-member-4', 1, 40], ['gul-member-7', 2, 80]], 12, 1440000).pay('advance');
  second.make('gul-member-6', 0, 80).check(80).make('member', 1, 40).check(39, 1, 0, 'Uneven seam').make('gul-member-4', 1, 40).check(37, 3, 0, 'Label not straight');
  for (const [member, at] of [['member', 1], ['gul-member-4', 2]] as const) { const b = second.o.batches[at]; second.do(member, { action: 'submitRework', batchId: b.id, units: b.rework, note: '', syncKey: id() }).check(b.rework, 0, 0, '', 'rework', b); }
  second.make('gul-member-7', 2, 80).check(80).do(second.leader, { action: 'expense', category: 'packaging', amount: 38000, note: 'Cartons and tape' });
  for (const b of second.o.batches.filter(b => b.stage === 2)) second.do(second.leader, { action: 'collect', batchId: b.id, units: b.accepted });
  second.capture('balance', quoteOf(second.o)!.cost.balance).do(second.leader, { action: 'dispatch', carrier: 'Fictional Express', code: 'DEMO-2080' }).do('buyer', { action: 'delivery' }).do(second.leader, { action: 'payout' });
  second.do('leader', { action: 'vote', payoutId: second.o.payouts.at(-1)!.id, approve: true }).do('gul-member-4', { action: 'vote', payoutId: second.o.payouts.at(-1)!.id, approve: true }).spread(17, 1, true);

  const live = new Story(s, bags, 120, 14, 'Indigo strap, label “Annual Meet”').agree([['gul-member-6', 0, 120], ['member', 1, 60], ['gul-member-2', 1, 60], ['gul-member-7', 2, 120]], 11, 2160000).pay('advance');
  live.make('gul-member-6', 0, 90).check(88, 0, 2, 'Panel cut too short').make('member', 1, 30).check(29, 1, 0, 'Uneven seam').make('gul-member-2', 1, 24).check(24).make('gul-member-7', 2, 20).check(20).make('member', 1, 14).make('gul-member-2', 1, 0, 'The sewing machine needs a new belt');
  live.do('buyer', { action: 'message', text: 'Could you share a photo of the first finished bag?' }).do('leader', { action: 'message', text: 'Yes, we will photograph one tomorrow morning.' }).spread(5, 0, false);

  new Story(s, candles, 60, 18, 'Sandalwood fragrance, plain kraft sleeve').agree([['roshni-member', 0, 60]], 10, 1320000).spread(1, 0, false);
}
