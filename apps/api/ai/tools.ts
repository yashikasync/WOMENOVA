import { z } from 'zod';
import { money } from '../../../packages/shared/model.ts';
import type { AssistantProposal, Order, Profile, State } from '../../../packages/shared/model.ts';
import { attention, buyerTotals, digitalTwin, groupKpis, memberQuality } from '../insights.ts';
import { balanceDue, currentPayout, inventory, netPaid, orderFor, plan, planPhase, price, quality, quoteOf, simulate } from '../rules.ts';
import { earnings, findListings, workspace } from '../views.ts';
import type { Declaration } from './gemini.ts';
import { draft } from './proposals.ts';

export type Session = { state: State; actor?: Profile; order?: Order; matches: ReturnType<typeof findListings>; evidence: string[]; proposal?: AssistantProposal };
type Tool = Declaration & { roles: Profile['role'][]; run: (session: Session, args: unknown) => unknown };

const orderArg = { orderId: { type: 'STRING', description: 'An order ID from another tool. Leave empty for the order that is open on screen.' } };
const withOrder = z.object({ orderId: z.string().max(100).optional() });
/** Every tool that touches an order repeats the ownership check of the ordinary API. */
function select(session: Session, args: unknown) {
  const { orderId } = withOrder.parse(args ?? {});
  const order = orderId && session.actor ? orderFor(session.state, session.actor, orderId) : session.order;
  if (order) session.evidence.push(order.id);
  return order;
}
const choose = { message: 'No order is selected. Ask the user to open an order, or use an ID from the overview.' };
const rupees = (value: number) => money(value);
const report = (r: ReturnType<typeof plan>) => ({ feasible: r.feasible, estimatedReady: r.date, bottlenecks: r.bottlenecks, materialShortage: r.shortage,
  stages: r.stages, unitsThatFitTheDate: r.alternativeQuantity, unscheduledUnits: r.unscheduled });
const payment = (o: Order) => ({ total: quoteOf(o) ? rupees(quoteOf(o)!.cost.buyerTotal) : 'not quoted yet', paid: rupees(netPaid(o)), balance: rupees(balanceDue(o)) });

export const tools: Tool[] = [
  { name: 'find_public_shgs', roles: ['buyer'], description: 'Search the marketplace. Use short product keywords and take quantity, budget, place and date from the request.',
    parameters: { type: 'OBJECT', properties: { query: { type: 'STRING' }, quantity: { type: 'INTEGER' }, location: { type: 'STRING' }, budgetRupees: { type: 'INTEGER' },
      requiredBy: { type: 'STRING', description: 'Requested delivery date as YYYY-MM-DD, if known' }, customization: { type: 'STRING', description: 'Short customization keyword, if requested' } }, required: ['query'] },
    run(session, args) {
      const q = z.object({ query: z.string().max(200), quantity: z.number().int().min(0).max(10000).default(0), location: z.string().max(100).default(''),
        budgetRupees: z.number().int().min(0).max(10000000).default(0), requiredBy: z.iso.date().optional().catch(undefined), customization: z.string().max(100).default('') }).parse(args);
      session.matches = findListings(session.state, q.query, q.quantity, q.location, q.budgetRupees * 100, q.requiredBy, q.customization);
      session.evidence.push(...session.matches.map(x => x.product.id));
      return session.matches.map(({ product, reason, estimate, availability }) => ({ id: product.id, name: product.name, group: product.group.name, place: product.group.location, minimum: product.minimum,
        unitPrice: rupees(product.price), estimateWithFee: rupees(estimate), reason, availability }));
    } },
  { name: 'get_my_orders', roles: ['buyer'], description: 'List the buyer’s own orders with status, progress and payments.',
    run: ({ state, actor }) => ({ totals: (({ toPay, spent, ...t }) => ({ ...t, toPay: rupees(toPay), spent: rupees(spent) }))(buyerTotals(state, actor!)),
      orders: state.orders.filter(o => o.buyerId === actor!.id).slice(-20).map(o => ({ id: o.id, product: o.product.name, quantity: o.quantity, status: o.status, due: o.date, ...payment(o) })),
      needsYou: attention(state, actor!).slice(0, 8).map(a => a.text.en) }) },
  { name: 'get_order_progress', roles: ['buyer'], description: 'Read status, accepted units, dates, payment and courier details of one own order.', parameters: { type: 'OBJECT', properties: orderArg },
    run(session, args) {
      const o = select(session, args); if (!o) return choose;
      const last = o.product.stages.length - 1;
      return { product: o.product.name, quantity: o.quantity, status: o.status, promisedDate: o.date, checkedAndAccepted: o.batches.filter(b => b.stage === last).reduce((n, b) => n + b.accepted, 0),
        ...payment(o), courier: o.tracking ?? 'not dispatched yet', recentSteps: o.timeline.slice(-6).map(t => ({ step: t.event, day: t.time.slice(0, 10) })) };
    } },
  { name: 'get_group_overview', roles: ['leader'], description: 'Read the group’s key numbers, what needs attention now, and all open orders with their IDs.',
    run({ state, actor }) {
      const group = state.groups.find(g => g.id === actor!.groupId)!, twin = digitalTwin(state, group), k = groupKpis(state, group, twin);
      return { openOrders: k.openOrders, openValue: rupees(k.openValue), unitsInProduction: k.unitsInProduction, unitsAccepted: k.unitsDone, awaitingInspection: k.awaitingInspection, balancesDue: rupees(k.balancesDue),
        firstPassPercent: k.firstPass === null ? 'no inspections yet' : Math.round(k.firstPass * 100), bookedPercentNext7Days: k.load === null ? 'no capacity set' : Math.round(k.load * 100),
        attention: attention(state, actor!).slice(0, 12).map(a => ({ level: a.level, text: a.text.en, orderId: a.orderId })),
        orders: state.orders.filter(o => o.groupId === group.id && !['completed','cancelled','declined'].includes(o.status)).map(o => ({ id: o.id, product: o.product.name, quantity: o.quantity, status: o.status, due: o.date })) };
    } },
  { name: 'get_order_assessment', roles: ['leader'], description: 'Read the calculated delivery estimate, bottlenecks, stage capacity and pricing for one order.', parameters: { type: 'OBJECT', properties: orderArg },
    run(session, args) {
      const o = select(session, args); if (!o) return choose;
      const cost = price(session.state, o, quoteOf(o)?.cost.base ?? o.product.price * o.quantity);
      return { product: o.product.name, quantity: o.quantity, status: o.status, due: o.date, plan: report(plan(session.state, o, planPhase(o))),
        blockers: o.tasks.filter(t => t.blocker).map(t => t.blocker), pricing: { price: rupees(cost.base), totalCost: rupees(cost.totalCost), breakEven: rupees(cost.minimum), recommended: rupees(cost.recommended), surplus: rupees(cost.surplus), fundingGap: rupees(cost.cashGap) } };
    } },
  { name: 'compare_order_scenario', roles: ['leader'], description: 'Compare one order as planned with a changed quantity, a supply delay or one absent member. Nothing is saved.',
    parameters: { type: 'OBJECT', properties: { ...orderArg, quantity: { type: 'INTEGER' }, delayDays: { type: 'INTEGER' }, absentMemberId: { type: 'STRING' } } },
    run(session, args) {
      const o = select(session, args); if (!o) return choose;
      const q = z.object({ quantity: z.number().int().min(1).max(10000).optional(), delayDays: z.number().int().min(0).max(30).default(0), absentMemberId: z.string().max(100).optional() }).parse(args ?? {});
      const result = simulate(session.state, o, { quantity: q.quantity, delay: q.delayDays, absent: q.absentMemberId });
      return { due: o.date, now: report(result.current), changed: report(result.proposed), note: 'Calculated comparison. No record was changed.' };
    } },
  { name: 'get_inventory', roles: ['leader'], description: 'Read stock, reserved and free quantities of raw materials.',
    run: ({ state, actor }) => inventory(state, actor!.groupId!).map(m => ({ name: m.name, unit: m.unit, stock: m.stock, reserved: m.reserved, free: m.available, unitCost: rupees(m.price) })) },
  { name: 'get_quality_metrics', roles: ['leader'], description: 'Read first-pass rate, recurring defects and per-member training needs from recorded human inspections.',
    run({ state, actor }) {
      const q = quality(state.orders.filter(o => o.groupId === actor!.groupId)), group = state.groups.find(g => g.id === actor!.groupId)!;
      return { inspectedUnits: q.firstUnits, firstPassPercent: q.firstPass === null ? 'no inspections yet' : Math.round(q.firstPass * 100), reworkUnits: q.rework, defects: q.defects.slice(0, 5).map(([defect, units]) => ({ defect, units })),
        members: memberQuality(state, group).map(m => ({ name: m.name, inspected: m.units, firstPassPercent: m.firstPass === null ? null : Math.round(m.firstPass * 100), topDefect: m.topDefect })) };
    } },
  { name: 'get_member_workload', roles: ['leader'], description: 'Read each member’s verified skills, availability, open work and recent paid work.',
    run({ state, actor }) {
      return digitalTwin(state, state.groups.find(g => g.id === actor!.groupId)!).members.map(m => ({ id: m.id, name: m.name, skills: m.skills.map(x => x.skill), hoursPerDay: m.hours, daysPerWeek: m.days.length, openHours: m.openHours, paidInLast90Days: rupees(m.recentPaid) }));
    } },
  { name: 'get_own_tasks', roles: ['member'], description: 'Read own tasks, deadlines, invitations and availability.',
    run({ state, actor }) {
      const info = workspace(state, actor!);
      return { tasks: info.member?.tasks.map(t => ({ id: t.id, product: t.product, stage: t.stageName, units: t.units, done: t.done, left: t.units - t.done, due: t.end })) ?? [],
        invitations: info.member?.invitations.map(i => ({ id: i.id, product: i.product, stage: i.stageName, units: i.units, payPerUnit: rupees(i.rate), start: i.start, end: i.end })) ?? [],
        availability: { hoursPerDay: actor!.hours, daysPerWeek: actor!.days.length } };
    } },
  { name: 'get_own_earnings', roles: ['member'], description: 'Read own earned, paid and pending amounts for each order.',
    run({ state, actor }) {
      const rows = earnings(state, actor!), sum = (pick: (r: typeof rows[number]) => number) => rows.reduce((n, r) => n + pick(r), 0);
      return { earned: rupees(sum(r => r.earned)), paid: rupees(sum(r => r.paid)), pending: rupees(sum(r => r.earned - r.paid)),
        orders: rows.map(r => ({ product: r.product, earned: rupees(r.earned), paid: rupees(r.paid), pending: rupees(r.earned - r.paid), payout: payoutStep(state, r.orderId) })) };
    } },
  { name: 'draft_member_action', roles: ['member'], description: 'Prepare one action for the member to check and confirm on screen: progress, a problem, an invitation reply, or new availability. This does not save anything.',
    parameters: { type: 'OBJECT', properties: { action: { type: 'STRING', enum: ['progress','problem','accept','decline','availability'] }, units: { type: 'INTEGER' }, problem: { type: 'STRING' },
      hoursPerDay: { type: 'INTEGER' }, weekdays: { type: 'ARRAY', items: { type: 'INTEGER' }, description: '0 is Sunday, 6 is Saturday' } }, required: ['action'] },
    run(session, args) {
      const q = z.object({ action: z.enum(['progress','problem','accept','decline','availability']), units: z.number().int().min(1).max(10000).optional(), problem: z.string().max(400).optional(),
        hoursPerDay: z.number().int().min(0).max(12).optional(), weekdays: z.array(z.number().int().min(0).max(6)).max(7).optional() }).parse(args);
      session.proposal = draft(session.actor!, session.order, q);
      return session.proposal ? { ready: true, note: 'Shown to the member. Nothing is saved until they confirm.' } : { ready: false, note: 'It could not be prepared. Ask the member to open the order or give the missing detail.' };
    } },
];
export function payoutStep(state: State, orderId: string) {
  const o = state.orders.find(o => o.id === orderId)!, p = currentPayout(o);
  return p?.state === 'paid' ? 'paid' : p?.state === 'approved' ? 'approved by the group, waiting to be recorded as paid' : p ? 'under group review' : o.status === 'completed' ? 'order complete, payout not opened yet' : 'order still in progress';
}
export const toolsFor = (actor?: Profile) => tools.filter(t => t.roles.includes(actor?.role ?? 'buyer') && (actor || t.name === 'find_public_shgs'));
