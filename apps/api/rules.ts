import { randomUUID } from 'node:crypto';
import { allocationReason, indiaDay, inDays } from '../../packages/shared/model.ts';
import type { Allocation, Candidate, Cost, Feasibility, Group, Order, Pace, Payment, Profile, PublicGroup, PublicProduct, Stage, State, User } from '../../packages/shared/model.ts';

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
export const leaderOf = (s: State, o: Pick<Order,'groupId'>) => s.groups.find(g => g.id === o.groupId)!.leaderId;
export function canOpen(s: State, actor: Profile, order: Order) {
  return (
    (actor.role === 'buyer' && order.buyerId === actor.id) ||
    (actor.role === 'leader' && order.groupId === actor.groupId) ||
    (actor.role === 'member' && actor.groupId === order.groupId &&
      (order.invitations.some(i => i.memberId === actor.id) || order.tasks.some(t=>t.memberId===actor.id) || order.payouts.some(p => p.voters.includes(actor.id)) ||
      order.contributions.some(c => c.memberId === actor.id || (!c.verified && c.memberId === leaderOf(s, order))) || s.groups.find(g=>g.id===actor.groupId)?.qcDelegates.includes(actor.id)))
  );
}
export function orderFor(s: State, actor: Profile, key: string) {
  const order = s.orders.find(x => x.id === key);
  requireThat(order && canOpen(s,actor,order), 'Order not found.', 404);
  return order;
}
export function profile({password: _password, emailVerified: _verified, ...publicFields}: User): Profile { return publicFields; }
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
/** Goods have left the group, so its stock, equipment and people are free again. */
export const shipped = (o: Order) => ['dispatched','delivered'].includes(o.status);
export const closed = (o: Order) => ['declined','cancelled','completed'].includes(o.status);
export function heldQuote(o: Order) {
  const q = quoteOf(o);
  if (!closed(o) && !shipped(o) && q && ['accepted','offered'].includes(q.state) &&
      (o.payments.some(p=>p.paid&&!p.review) || q.expires > now())) return q;
}
export function reservedCapital(s: State, groupId: string, exclude?: string) {
  return s.orders.filter(o=>o.groupId===groupId&&o.id!==exclude).reduce((total,o)=>{
    const q=heldQuote(o);
    if (!q) return total;
    const preDispatch=q.cost.procurement+q.cost.direct+q.cost.support+q.cost.other;
    return total+(q.method==='full'||!q.cost.partial
      ? q.cost.fullCapital??Math.max(0,preDispatch-q.cost.sellerProceeds)
      : q.cost.advanceCapital??Math.max(0,q.cost.procurement-q.cost.raw)+q.cost.direct+q.cost.support+q.cost.other);
  },0);
}
export function equipmentBookings(orders:Order[],equipment:string,day:string) {
  return orders.reduce((booked,o)=>{
    if(closed(o)||shipped(o))return booked;
    const onDay=(work:{stage:number;start:string;end:string})=>work.start<=day&&day<=work.end&&o.product.stages[work.stage].equipment===equipment;
    if(o.tasks.length)return booked+o.tasks.filter(t=>t.done<t.units&&onDay(t)).length;
    const q=heldQuote(o);
    return booked+(q?o.invitations.filter(i=>q.invitations.includes(i.id)&&onDay(i)).length:0);
  },0);
}
export const inventory = (s: State, groupId: string, exclude?: string) => s.materials.filter(m=>m.groupId===groupId).map(m => {
  const reserved = s.orders.filter(o=>o.id!==exclude && o.groupId===groupId && !closed(o)).reduce((total,o)=>{
    const q = heldQuote(o);
    if (!q) return total;
    return total + Math.max(0,(q.materialHold[m.id] || 0) - (o.materialIssued[m.id] || 0));
  },0);
  return {...m,reserved,unallocated:m.stock-reserved,available:Math.max(0,m.stock-reserved)};
});
const sum = (values: number[]) => values.reduce((a,b)=>a+b,0);
const pct = (n: number, p: number) => Math.floor((n*p+50)/100);
export const netPaid = (o: Order) => sum(o.payments.filter(p=>p.paid&&!p.review).map(p=>p.amount))-sum(o.refunds.filter(r=>r.state==='processed'&&!r.reviewPaymentId).map(r=>r.amount??0));
/** Everything captured for the order, before refunds. */
export const captured = (o: Order) => sum(o.payments.filter(p=>p.paid&&!p.review).map(p=>p.amount));
/** Agreed refunds lower the final price, so the balance is what was never captured. */
export const balanceDue = (o: Order) => Math.max(0,(quoteOf(o)?.cost.buyerTotal??0)-captured(o));
export const payable = (o: Order) => captured(o)?netPaid(o)+balanceDue(o):quoteOf(o)?.cost.buyerTotal??0;
export const activePending = (o: Order) => o.refunds.some(r=>['requested','approved','submitted'].includes(r.state)||(!!r.reviewPaymentId&&r.state==='declined'));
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
  const availableCapital = Math.max(0,(s.groups.find(g=>g.id===o.groupId)?.capital??0)-reservedCapital(s,o.groupId,o.id));
  const advanceCapital = Math.max(0,procurement-raw)+direct+support+other;
  const fullCapital = Math.max(0,procurement+direct+support+other-sellerProceeds);
  const otherCash = Math.max(0,advanceCapital-availableCapital);
  const balance = buyerTotal-raw;
  return {base,raw,direct,support,other,totalCost,buyerFee,sellerFee,buyerTotal,sellerProceeds,surplus:sellerProceeds-totalCost,
    minimum:Math.ceil(totalCost*100/97),recommended:Math.ceil(totalCost*100/(97-margin)),advance:raw,balance,
    partial:raw>0 && balance>=buyerFee+sellerFee && balance>0 && otherCash===0,
    cashGap:otherCash,procurement,advanceCapital,fullCapital,availableCapital,fullFunding:availableCapital>=fullCapital};
}

export const attempted = (o:Order,stage:number) => sum(o.batches.filter(b=>b.stage===stage).map(b=>b.quantity));

export function weightedUnitCost(stock:number,price:number,incoming:number,unitCost:number) {
  const total=BigInt(stock+incoming);
  return total===0n?0:Number((BigInt(stock)*BigInt(price)+BigInt(incoming)*BigInt(unitCost)+total/2n)/total);
}

export function actualRawCost(s:State,o:Order) {
  const moves=s.movements.filter(m=>m.orderId===o.id&&m.kind==='consume');
  const used=attempted(o,0);
  return sum(o.product.materials.map(b=>{
    const records=moves.filter(m=>m.materialId===b.materialId);
    const recorded=sum(records.map(m=>m.quantity));
    const price=s.materials.find(m=>m.id===b.materialId&&m.groupId===o.groupId)?.price??0;
    return sum(records.map(m=>m.quantity*(m.unitCost??price)))+Math.max(0,used*b.quantity-recorded)*price;
  }));
}

/** A rejected unit in a later stage used up one accepted unit from every stage before it. */
export const rejectedAfter = (o: Pick<Order,'batches'>, stage: number) => sum(o.batches.filter(b=>b.stage>stage).map(b=>b.rejected));
export const stageRequirement = (o: Pick<Order,'batches'|'quantity'>, stage: number, quantity = o.quantity) => quantity+rejectedAfter(o,stage);
/** Units a stage still needs that no task covers, after later stages rejected finished work. */
export const recoveryNeeded = (o: Order, stage: number) => o.tasks.length?Math.max(0,stageRequirement(o,stage)-sum(o.tasks.filter(t=>t.stage===stage).map(t=>t.units))):0;
export const openRecovery = (o: Order, stage: number) => sum(o.invitations.filter(i=>i.recovery&&!i.activatedTaskId&&i.stage===stage&&i.expires>now()&&['pending','accepted'].includes(i.state)).map(i=>i.units));

export const paceOf = (g: Group, memberId: string, skill: string): Pace => g.pace?.[memberId]?.[skill]??100;
/** Units one member makes in an hour at a stage. Pay stays per unit and does not depend on pace. */
export const unitsPerHour = (g: Group, memberId: string, stage: Stage) => Math.max(1,Math.floor(stage.perHour*paceOf(g,memberId,stage.skill)/100));
export function daysWorked(worker: Profile, start: string, end: string) {
  let days=0;
  for (let day=start;day<=end;day=inDays(day,1)) if (worker.days.includes(new Date(day+'T00:00:00Z').getUTCDay())) days++;
  return days;
}
/** Hours of accepted, unfinished work across every open order of the group. */
export function openHours(s: State, g: Group, memberId: string) {
  return Math.round(sum(s.orders.filter(o=>o.groupId===g.id&&!closed(o)&&!shipped(o)).flatMap(o=>o.tasks.filter(t=>t.memberId===memberId)
    .map(t=>(t.units-t.done)/unitsPerHour(g,memberId,o.product.stages[t.stage])))));
}
export function recentPaid(s: State, groupId: string, days = 90) {
  const since=new Date(Date.now()-days*86400000).toISOString(), paid=new Map<string,number>();
  for (const order of s.orders.filter(x=>x.groupId===groupId)) {
    const payout=currentPayout(order);
    if (payout?.state!=='paid'||!payout.settledAt||payout.settledAt<since) continue;
    for (const [worker,amount] of Object.entries(payout.lines)) paid.set(worker,(paid.get(worker)??0)+amount);
  }
  return paid;
}
/** Facts used to recommend work. Fair share comes first, then workload, then pace. */
function allocationFacts(s: State, g: Group, peers: Profile[]) {
  const paid=recentPaid(s,g.id), open=new Map(peers.map(p=>[p.id,openHours(s,g,p.id)]));
  const averagePaid=peers.length?sum(peers.map(p=>paid.get(p.id)??0))/peers.length:0;
  const averageOpen=peers.length?sum([...open.values()])/peers.length:0;
  const orders=s.orders.filter(o=>o.groupId===g.id);
  return (worker: Profile, stage: Stage): Allocation => {
    const record=quality(orders,worker.id);
    return {skill:stage.skill,pace:paceOf(g,worker.id,stage.skill),hours:worker.hours,openHours:open.get(worker.id)??0,recentPaid:paid.get(worker.id)??0,
      lowerPaid:(paid.get(worker.id)??0)<averagePaid,lighterLoad:(open.get(worker.id)??0)<averageOpen,
      pastTasks:record.completedTasks,onTime:record.completedTasks?record.onTimeTasks:null,perDay:worker.hours*unitsPerHour(g,worker.id,stage)};
  };
}

type PlanningOrder = Pick<Order,'id'|'groupId'|'product'|'quantity'|'date'|'materialIssued'|'invitations'|'tasks'|'batches'>;
/** Members' agreement still counts after a buyer asks for a change or a quote expires, so the leader can quote again. */
export const planPhase = (o: Order): Feasibility['phase'] => o.status==='production' ? 'rolling'
  : o.status==='inviting' || ['planning','quoted','accepted'].includes(o.status) && o.invitations.some(i=>i.state==='accepted'&&i.expires>now()) ? 'confirmed' : 'preliminary';
export function plan(s: State, o: PlanningOrder, phase: Feasibility['phase'], options: {quantity?:number; absent?:string; delay?:number; remaining?:boolean; fromProgress?:boolean} = {}): Feasibility {
  const group = s.groups.find(g=>g.id===o.groupId)!;
  const quantity = options.quantity ?? o.quantity;
  const materials = inventory(s,o.groupId,o.id);
  const today = indiaDay();
  let supplyDate=today;
  const shortage = o.product.materials.flatMap(b=>{
    const material = materials.find(m=>m.id===b.materialId);
    let available = (material?.unallocated??0) + (o.materialIssued[b.materialId]??0);
    const demand=b.quantity*(stageRequirement(o,0,quantity)+sum(o.batches.filter(x=>x.stage===0).map(x=>x.rejected)));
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
  const factsFor=allocationFacts(s,group,peers);
  let unscheduled=0;
  let cursor = inDays(supplyDate,1+(options.delay??0));
  let alternativeQuantity = quantity;
  const current = now();
  const stages = o.product.stages.map((stage,index)=>{
    const required = stageRequirement(o,index,quantity);
    const actual = sum(o.tasks.filter(t=>t.stage===index).map(t=>t.done));
    const accepted = o.invitations.filter(inv=>inv.stage===index && inv.state==='accepted' && (phase==='rolling'||inv.expires>current) && inv.memberId!==options.absent);
    const protectedWork = options.remaining ? o.invitations.filter(inv=>inv.stage===index&&inv.expires>current&&['accepted','pending'].includes(inv.state)) : [];
    const consented = phase==='rolling'?sum(o.tasks.filter(t=>t.stage===index&&t.memberId!==options.absent).map(t=>t.units)):sum(accepted.map(a=>a.units));
    const relevant = phase==='rolling' ? o.tasks.filter(t=>t.stage===index && t.memberId!==options.absent) : accepted;
    const stops = new Map<string,number>();
    const eligible = peers.filter(u=>group.verified[u.id]?.includes(stage.skill) && u.skills.includes(stage.skill) && u.hours>0 && u.days.length &&
      (!stage.equipment || group.equipment.includes(stage.equipment)) &&
      (!options.remaining || !o.invitations.some(i=>i.memberId===u.id&&i.stage===index&&i.expires>current&&i.state!=='withdrawn')))
      .map(u=>({...u,facts:factsFor(u,stage)}))
      .sort((a,b)=>a.facts.recentPaid-b.facts.recentPaid||a.facts.openHours-b.facts.openHours||b.facts.pace-a.facts.pace||a.name.localeCompare(b.name));
    const protectedUnits=sum(protectedWork.map(i=>i.units));
    let remaining = Math.max(0,required-(phase==='preliminary'&&!options.fromProgress?protectedUnits:actual));
    const target = remaining;
    let availableByDeadline = 0;
    const equipmentLimit=stage.equipment?group.equipmentCapacity?.[stage.equipment]??Infinity:Infinity;
    const capacity = sum(eligible.map(u=>u.facts.perDay).sort((a,b)=>b-a).slice(0,equipmentLimit));
    const start = cursor;
    const scheduled = new Map<string,Candidate>();
    for (let elapsed=0; elapsed<90 && (remaining>0 || cursor<=o.date); elapsed++,cursor=inDays(cursor,1)) {
      const weekday = new Date(cursor+'T00:00:00Z').getUTCDay();
      const committedFor=(worker:string)=>sum(relevant.filter(a=>a.memberId===worker && (phase!=='confirmed' || (a.start<=cursor && a.end>=cursor))).map(a=>a.units-('done' in a?a.done:0)));
      const protectedEquipment=options.remaining&&stage.equipment ? o.invitations.filter(i=>o.product.stages[i.stage].equipment===stage.equipment&&
        i.expires>current&&['accepted','pending'].includes(i.state)&&i.start<=cursor&&i.end>=cursor).length : 0;
      const openEquipment=stage.equipment?Math.max(0,equipmentLimit-equipmentBookings(otherOrders,stage.equipment,cursor)-protectedEquipment):Infinity;
      const canWork = eligible.filter(u=>u.days.includes(weekday) &&
        (phase==='preliminary'||committedFor(u.id)>(stops.get(u.id)??0)) &&
        (!options.remaining||!o.invitations.some(i=>i.stage!==index&&i.memberId===u.id&&i.expires>current&&['accepted','pending'].includes(i.state)&&i.start<=cursor&&i.end>=cursor)) &&
        !otherOrders.some(x=>
        x.tasks.some(t=>t.memberId===u.id && t.done<t.units && t.start<=cursor&&t.end>=cursor) ||
        (!!quoteOf(x) && quoteOf(x)!.expires>current && ['offered','accepted'].includes(quoteOf(x)!.state) &&
          x.invitations.some(inv=>quoteOf(x)!.invitations.includes(inv.id)&&inv.memberId===u.id&&inv.start<=cursor&&inv.end>=cursor)))).slice(0,openEquipment);
      const firstWorkingDay = scheduled.size===0;
      for (const worker of canWork) {
        const committed = committedFor(worker.id);
        const cap = worker.facts.perDay;
        const prior = stops.get(worker.id) ?? 0;
        const available = phase==='preliminary' ? cap : Math.max(0,Math.min(cap,committed-prior));
        if (cursor<o.date) availableByDeadline+=available;
        let limit = available;
        if (phase==='preliminary' && firstWorkingDay) limit=Math.min(available,Math.ceil(target/Math.max(1,canWork.length)));
        const allot = Math.min(remaining,limit);
        if (allot<=0) continue;
        remaining-=allot;
        stops.set(worker.id,prior+allot);
        const item = scheduled.get(worker.id);
        if (item) { item.units+=allot; item.end=cursor; }
        else scheduled.set(worker.id,{memberId:worker.id,name:worker.name,stage:index,units:allot,rate:stage.rate,start:cursor,end:cursor,reason:allocationReason(worker.name,worker.facts),facts:worker.facts});
      }
      if (!remaining) break;
    }
    unscheduled+=remaining;
    if (remaining) bottlenecks.push(stage.name+': '+(capacity ? remaining+' units lack scheduled capacity or consent.' : 'No verified compatible capacity.'));
    if (remaining&&Number.isFinite(equipmentLimit))bottlenecks.push(stage.equipment+': '+equipmentLimit+' shared equipment slots per day.');
    if (phase==='confirmed' && consented!==quantity) bottlenecks.push(stage.name+': consent covers '+consented+' of '+quantity+' units.');
    if (phase==='rolling'&&consented<required) bottlenecks.push(stage.name+': '+(required-consented)+' replacement units need a member after later rejections.');
    if (phase==='rolling'&&o.tasks.some(t=>t.stage===index&&t.done<t.units&&t.blocker)) bottlenecks.push(stage.name+': an active worker reported a blocker.');
    alternativeQuantity=Math.min(alternativeQuantity,remaining?Math.max(0,Math.min(quantity,actual+availableByDeadline-rejectedAfter(o,index))):quantity);
    candidates.push(...scheduled.values());
    for (const assigned of protectedWork) if(assigned.end>cursor)cursor=assigned.end;
    const days = Math.max(1,Math.round((Date.parse(cursor)-Date.parse(start))/86400000)+1);
    cursor=inDays(cursor,1);
    return {name:stage.name,required,capacity,consented,done:actual,days};
  });
  const date = inDays(cursor,2);
  if (date>o.date) bottlenecks.push('Allow time for quality checks, packing and delivery. Suggested '+date+'.');
  return {phase,feasible:!!stages.length && bottlenecks.length===0,date,bottlenecks,candidates,shortage,stages,alternativeQuantity,unscheduled,timestamp:current};
}
/** Compares today's plan with one change. Both sides use the same calculation on the work that is still left. */
export function simulate(s: State, o: Order, change: {quantity?:number; absent?:string; delay?:number}) {
  const running=o.status==='production', base={fromProgress:running};
  return {started:running,current:plan(s,o,'preliminary',base),proposed:plan(s,o,'preliminary',{...change,...base})};
}

export function quality(orders: Order[], memberId?:string) {
  const subjects=orders.map(o=>{
    const tasks=o.tasks.filter(t=>!memberId||t.memberId===memberId);
    const own=new Set(tasks.map(t=>t.id));
    return {tasks,batches:memberId?o.batches.filter(b=>own.has(b.taskId)):o.batches};
  });
  const records=subjects.flatMap(o=>o.batches.flatMap(b=>b.inspections));
  let measured=0, completed=0, onTime=0;
  for(const o of subjects) {
    for(const t of o.tasks.filter(t=>t.units>0)) {
      measured++;
      const accepted=o.batches.filter(b=>b.taskId===t.id).flatMap(b=>b.inspections)
        .filter(i=>i.accepted>0).sort((a,b)=>a.time.localeCompare(b.time));
      let units=0;
      for(const i of accepted) {
        units+=i.accepted;
        if(units<t.units)continue;
        completed++;
        if(indiaDay(new Date(i.time))<=t.end)onTime++;
        break;
      }
    }
  }
  const units = sum(records.map(r=>r.accepted+r.rework+r.rejected));
  const first = records.filter(r=>r.source==='initial');
  const firstUnits = sum(first.map(r=>r.accepted+r.rework+r.rejected));
  const defects = new Map<string,number>();
  for (const record of records) if (record.defect) defects.set(record.defect,(defects.get(record.defect)??0)+record.rework+record.rejected);
  const top = [...defects].sort((a,b)=>b[1]-a[1]);
  const timeline=new Map<string,{date:string;inspected:number;accepted:number;rework:number;rejected:number}>();
  for(const i of records) {
    const date=indiaDay(new Date(i.time));
    const day=timeline.get(date)??{date,inspected:0,accepted:0,rework:0,rejected:0};
    day.inspected+=i.accepted+i.rework+i.rejected;
    day.accepted+=i.accepted;day.rework+=i.rework;day.rejected+=i.rejected;
    timeline.set(date,day);
  }
  return {observations:records.length,units,firstUnits,firstPass:firstUnits?sum(first.map(r=>r.accepted))/firstUnits:null,
    measuredTasks:measured,completedTasks:completed,onTimeTasks:onTime,
    history:[...timeline.values()].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,30),
    rework:sum(records.map(r=>r.rework)),defects:top, suggestion:top.length ? 'Review the checklist and run a process refresher for “'+top[0][0]+'”.' : 'Record inspections to establish a defect baseline.'};
}
export function feeOnNetCapture(o:Order) {
  const available = netPaid(o), cost = quoteOf(o)?.cost;
  if(!available||!cost||balanceDue(o)>0)return 0;
  const prorate=(amount:number)=>Number(BigInt(amount)*BigInt(available)/BigInt(cost.buyerTotal));
  return Math.min(cost.buyerFee,prorate(cost.buyerFee))+Math.min(cost.sellerFee,prorate(cost.sellerFee));
}
/** Actual costs replace the quoted estimate as soon as one is recorded. */
export const otherCost = (o: Order) => o.expenses.length?{amount:sum(o.expenses.map(e=>e.amount)),actual:true}:{amount:quoteOf(o)?.cost.other??0,actual:false};
export function settlements(o: Order) {
  const available=netPaid(o), fees=feeOnNetCapture(o);
  const collected=paidTotal(o.payments),refunded=sum(o.refunds.filter(r=>r.state==='processed').map(r=>r.amount??0));
  return {collected,refunded,net:available,inReconciliation:collected-refunded-available,feeReserve:o.status==='completed'?0:fees,recognized:o.revenue,shgAllocation:available-fees};
}
