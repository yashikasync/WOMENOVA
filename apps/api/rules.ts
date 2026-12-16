import { randomUUID } from 'node:crypto';
import { indiaDay, inDays } from '../../packages/shared/model.ts';
import type { Candidate, Cost, Feasibility, Group, Order, Payment, Profile, PublicGroup, PublicProduct, State, User } from '../../packages/shared/model.ts';

export const id = randomUUID;
export const now = () => new Date().toISOString();
export class Problem extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}
export function requireThat(value: unknown, message: string, status = 409): asserts value {
  if (!value) throw new Problem(status, message);
}
export function ownGroup(s: State, actor: Profile) {
  const group = s.groups.find(x => x.id === actor.groupId);
  requireThat(actor.role === 'leader' && group?.leaderId === actor.id, 'Leader access required.', 403);
  return group;
}
export function orderFor(s: State, actor: Profile, key: string) {
  const order = s.orders.find(x => x.id === key);
  const authorized = order && (
    (actor.role === 'buyer' && order.buyerId === actor.id) ||
    (actor.role === 'leader' && order.groupId === actor.groupId) ||
    (actor.role === 'member' && actor.groupId === order.groupId &&
      (order.invitations.some(i => i.memberId === actor.id) || order.payouts.some(p => p.voters.includes(actor.id)) ||
      order.contributions.some(c => c.memberId === actor.id) || s.groups.find(g=>g.id===actor.groupId)?.qcDelegates.includes(actor.id)))
  );
  requireThat(authorized, 'Order not found.', 404);
  return order;
}
export function profile({password: _password, ...publicFields}: User): Profile { return publicFields; }
export function publicGroup(g: Group): PublicGroup {
  const {id,name,location,description,category,open,requiredSkills,fictional} = g;
  return {id,name,location,description,category,open,requiredSkills,fictional};
}
export function catalog(s: State): PublicProduct[] {
  return s.products.filter(p => p.published).map(({materials:_bom, stages:_stages, checklist:_check, supportPerUnit:_support, otherPerUnit:_other,...p}) =>
    ({...p,group:publicGroup(s.groups.find(g=>g.id===p.groupId)!)}));
}
export function log(s: State, actor: string, event: string, detail: string, groupId?: string, orderId?: string) {
  const correlation = id();
  s.audit.push({id:correlation,actor,event,detail,groupId,orderId,time:now(),correlation});
}
export function tell(s: State, to: string, label: string, link: string) {
  s.notifications.push({id:id(),to,label,link,time:now(),read:false});
}
export function event(s: State, o: Order, actor: string, name: string, detail = '', recipient?: string) {
  o.timeline.push({event:name,time:now(),note:detail || undefined});
  log(s,actor,name,detail,o.groupId,o.id);
  if (recipient) tell(s,recipient,name,'/workspace/orders/'+o.id);
}
export const quoteOf = (o: Order) => o.quotes.at(-1);
export const closed = (o: Order) => ['declined','cancelled','completed'].includes(o.status);
export const inventory = (s: State, groupId: string, exclude?: string) => s.materials.filter(m=>m.groupId===groupId).map(m => {
  const reserved = s.orders.filter(o=>o.id!==exclude && o.groupId===groupId && !closed(o)).reduce((total,o)=>{
    const q = quoteOf(o);
    if (!q || !['accepted','offered'].includes(q.state) || (!o.payments.some(p=>p.paid) && q.expires < now())) return total;
    return total + Math.max(0,(q.materialHold[m.id] || 0) - (o.materialIssued[m.id] || 0));
  },0);
  return {...m,reserved,unallocated:m.stock-reserved,available:Math.max(0,m.stock-reserved)};
});
const sum = (values: number[]) => values.reduce((a,b)=>a+b,0);
const pct = (n: number, p: number) => Math.floor((n*p+50)/100);
export const netPaid = (o: Order) => sum(o.payments.filter(p=>p.paid).map(p=>p.amount))-sum(o.refunds.filter(r=>r.state==='processed').map(r=>r.amount??0));
export const activePending = (o: Order) => o.refunds.some(r=>['requested','approved','submitted'].includes(r.state));
export const currentPayout = (o: Order) => o.payouts.at(-1);
export const finalCollected = (o: Order) => sum(o.batches.filter(b=>b.stage===o.product.stages.length-1).map(b=>b.collected));
export const finalAccepted = (o: Order) => sum(o.batches.filter(b=>b.stage===o.product.stages.length-1).map(b=>b.accepted));
export const isReady = (o: Order) => finalCollected(o) === o.quantity && finalAccepted(o) === o.quantity && o.batches.every(b=>b.pending===0&&b.rework===0);
export const paidTotal = (p: Payment[]) => sum(p.filter(x=>x.paid).map(x=>x.amount));

export function price(s: State, o: Order, base: number, margin = 15): Cost {
  const materials = inventory(s,o.groupId,o.id);
  const raw = sum(o.product.materials.map(b=>b.quantity * o.quantity * (materials.find(m=>m.id===b.materialId)?.price??0)));
  const procurement = sum(o.product.materials.map(b=>{
    const m = materials.find(m=>m.id===b.materialId);
    return m ? Math.max(0, b.quantity*o.quantity-m.available)*m.price : 0;
  }));
  const direct = sum(o.product.stages.map(s=>s.rate*o.quantity));
  const support = o.product.supportPerUnit*o.quantity;
  const other = o.product.otherPerUnit*o.quantity;
  const totalCost = raw+direct+support+other;
  requireThat(Number.isSafeInteger(totalCost*100)&&Number.isSafeInteger(base*100),'Order values exceed supported pricing limits.',400); const buyerFee = pct(base,2), sellerFee = pct(base,3);
  const buyerTotal = base+buyerFee, sellerProceeds = base-sellerFee;
  const capital = s.groups.find(g=>g.id===o.groupId)?.capital??0;
  const otherCash = Math.max(0,procurement+direct+support+other-(capital+raw));
  const balance = buyerTotal-raw;
  return {base,raw,direct,support,other,totalCost,buyerFee,sellerFee,buyerTotal,sellerProceeds,surplus:sellerProceeds-totalCost,
    minimum:Math.ceil(totalCost*100/97),recommended:Math.ceil(totalCost*100/(97-margin)),advance:raw,balance,
    partial:raw>0 && balance>=buyerFee+sellerFee && balance>0 && otherCash===0,
    cashGap:otherCash,procurement,fullFunding:capital+sellerProceeds>=procurement+direct+support+other};
}

export function plan(s: State, o: Order, phase: Feasibility['phase'], options: {quantity?:number; absent?:string; delay?:number} = {}): Feasibility {
  const group = s.groups.find(g=>g.id===o.groupId)!;
  const quantity = options.quantity ?? o.quantity;
  const materials = inventory(s,o.groupId,o.id);
  const today = indiaDay();
  let supplyDate=today;
  const shortage = o.product.materials.flatMap(b=>{
    const material = materials.find(m=>m.id===b.materialId);
    let available = (material?.unallocated??0) + (o.materialIssued[b.materialId]??0);
    const demand=b.quantity*quantity;
    const outstanding=s.movements.filter(m=>m.groupId===o.groupId&&m.materialId===b.materialId&&m.kind==='planned'&&m.expected&&m.expected>=today)
      .sort((a,b)=>a.expected!.localeCompare(b.expected!));
    for(const delivery of outstanding) {
      if(available>=demand) break;
      const received=sum(s.movements.filter(m=>m.procurementId===delivery.id&&m.kind==='receipt').map(m=>m.quantity));
      available+=Math.max(0,delivery.quantity-received);
      if(delivery.expected!>supplyDate)supplyDate=delivery.expected!;
    }
    return available < demand ? [{name:material?.name??'Unknown material',needed:demand,available:Math.max(0,available),unit:material?.unit??'units'}] : [];
  });
  const bottlenecks = shortage.map(m=>m.name+' needs replenishment.');
  const candidates: Candidate[] = [];
  const peers = s.users.filter(u=>u.role==='member' && u.groupId===o.groupId && u.id!==options.absent);
  const otherOrders = s.orders.filter(x=>x.id!==o.id && x.groupId===o.groupId && !closed(x));
  let cursor = inDays(supplyDate,1+(options.delay??0));
  let alternativeQuantity = quantity;
  const current = now();
  const stages = o.product.stages.map((stage,index)=>{
    const actual = sum(o.tasks.filter(t=>t.stage===index).map(t=>t.done));
    const accepted = o.invitations.filter(inv=>inv.stage===index && inv.state==='accepted' && (phase==='rolling'||inv.expires>current) && inv.memberId!==options.absent);
    const consented = sum(accepted.map(a=>a.units));
    const relevant = phase==='rolling' ? o.tasks.filter(t=>t.stage===index && t.memberId!==options.absent) : accepted;
    const stops = new Map<string,number>();
    const eligible = peers.filter(u=>group.verified[u.id]?.includes(stage.skill) && u.skills.includes(stage.skill) && u.hours>0 && u.days.length &&
      (!stage.equipment || group.equipment.includes(stage.equipment))).sort((a,b)=>{
        const opportunities = (key:string) => sum(s.orders.filter(x=>x.groupId===o.groupId).flatMap(x=>x.contributions.filter(c=>c.memberId===key&&c.verified).map(c=>c.units*c.rate)));
        return opportunities(a.id)-opportunities(b.id) || a.name.localeCompare(b.name);
    });
    let remaining = Math.max(0,quantity-(phase==='preliminary'?0:actual));
    let availableByDeadline = 0;
    const capacity = sum(eligible.map(u=>u.hours*stage.perHour));
    const start = cursor;
    const scheduled = new Map<string,Candidate>();
    for (let elapsed=0; elapsed<90 && (remaining>0 || cursor<=o.date); elapsed++,cursor=inDays(cursor,1)) {
      const weekday = new Date(cursor+'T00:00:00Z').getUTCDay();
      const canWork = eligible.filter(u=>u.days.includes(weekday) && !otherOrders.some(x=>
        x.tasks.some(t=>t.memberId===u.id && t.done<t.units && t.start<=cursor&&t.end>=cursor) ||
        (!!quoteOf(x) && quoteOf(x)!.expires>current && ['offered','accepted'].includes(quoteOf(x)!.state) &&
          x.invitations.some(inv=>quoteOf(x)!.invitations.includes(inv.id)&&inv.memberId===u.id&&inv.start<=cursor&&inv.end>=cursor))));
      const firstWorkingDay = scheduled.size===0; for (const worker of canWork) {
        const commitment = relevant.find(a=>a.memberId===worker.id && (phase!=='confirmed' || (a.start<=cursor && a.end>=cursor)));
        const cap = worker.hours*stage.perHour;
        const prior = stops.get(worker.id) ?? 0;
        const available = phase==='preliminary' ? cap : Math.max(0,Math.min(cap,(commitment?.units??0)-('done' in (commitment??{}) ? (commitment as import('../../packages/shared/model.ts').Task).done : 0)-prior));
        if (cursor<o.date) availableByDeadline+=available;
        let limit = available;
        if (phase==='preliminary' && firstWorkingDay) limit=Math.min(available,Math.ceil(quantity/Math.max(1,canWork.length)));
        const allot = Math.min(remaining,limit);
        if (allot<=0) continue;
        remaining-=allot;
        stops.set(worker.id,prior+allot);
        const item = scheduled.get(worker.id);
        if (item) { item.units+=allot; item.end=cursor; }
        else scheduled.set(worker.id,{memberId:worker.id,name:worker.name,stage:index,units:allot,rate:stage.rate,start:cursor,end:cursor,reason:'Verified skill, available calendar and fewer paid opportunities first.'});
      }
      if (!remaining) break;
    }
    if (remaining) bottlenecks.push(stage.name+': '+(capacity ? remaining+' units lack scheduled capacity or consent.' : 'No verified compatible capacity.'));
    if (phase==='confirmed' && consented!==quantity) bottlenecks.push(stage.name+': consent covers '+consented+' of '+quantity+' units.');
    alternativeQuantity=Math.min(alternativeQuantity,remaining?Math.min(quantity,actual+availableByDeadline):quantity);
    candidates.push(...scheduled.values());
    const days = Math.max(1,Math.round((Date.parse(cursor)-Date.parse(start))/86400000)+1);
    cursor=inDays(cursor,1);
    return {name:stage.name,required:quantity,capacity,consented,done:actual,days};
  });
  const date = inDays(cursor,2);
  if (date>o.date) bottlenecks.push('Allow time for quality checks, packing and delivery. Suggested '+date+'.');
  return {phase,feasible:!!stages.length && bottlenecks.length===0,date,bottlenecks,candidates,shortage,stages,alternativeQuantity,timestamp:current};
}

export function quality(orders: Order[]) {
  const records = orders.flatMap(o=>o.batches.flatMap(b=>b.inspections));
  const units = sum(records.map(r=>r.accepted+r.rework+r.rejected));
  const first = records.filter(r=>r.source==='initial');
  const firstUnits = sum(first.map(r=>r.accepted+r.rework+r.rejected));
  const defects: Record<string,number> = {};
  for (const record of records) if (record.defect) defects[record.defect]=(defects[record.defect]??0)+record.rework+record.rejected;
  const top = Object.entries(defects).sort((a,b)=>b[1]-a[1]);
  return {observations:records.length,units,firstUnits,firstPass:firstUnits?sum(first.map(r=>r.accepted))/firstUnits:null,
    rework:sum(records.map(r=>r.rework)),defects:top, suggestion:top.length ? 'Review the checklist and run a process refresher for “'+top[0][0]+'”.' : 'Record inspections to establish a defect baseline.'};
}
export function settlements(o: Order) {
  const available = netPaid(o), cost = quoteOf(o)?.cost;
  const buyerFee = available && cost ? Math.min(cost.buyerFee,Math.floor(cost.buyerFee*available/cost.buyerTotal)) : 0;
  const sellerFee = available && cost ? Math.min(cost.sellerFee,Math.floor(cost.sellerFee*available/cost.buyerTotal)) : 0;
  const fees = o.payments.some(p=>p.paid && ['balance','full'].includes(p.step)) ? buyerFee+sellerFee : 0;
  return {collected:paidTotal(o.payments),refunded:paidTotal(o.payments)-available,net:available,feeReserve:o.status==='completed'?0:fees,recognized:o.revenue,shgAllocation:available-fees};
}
