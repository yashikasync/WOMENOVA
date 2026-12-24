import { canAnswer, expenseNames, indiaDay, inDays, money } from '../../packages/shared/model.ts';
import type { Batch, Invitation, Material, Order, Payment, Profile, State } from '../../packages/shared/model.ts';
import type { OrderAction } from './contracts.ts';
import { activePending, actualRawCost, attempted, balanceDue, captured, closed, currentPayout, daysWorked, equipmentBookings, event, heldQuote, id, inventory, isReady, log, netPaid,
  now, openRecovery, orderFor, otherCost, plan, price, quoteOf, recoveryNeeded, requireThat, settlements, stageRequirement, tell, unitsPerHour, weightedUnitCost } from './rules.ts';

/** The buyer gets this long to confirm a recorded delivery before the leader may close the order. */
const confirmHours = () => Math.max(1,Number(process.env.DELIVERY_CONFIRM_HOURS)||48);

function issuedCosts(s:State,o:Order,material:Material,quantity:number) {
  const lots:{quantity:number;unitCost:number}[]=[];
  function take(units:number) {
    const parts:{quantity:number;unitCost:number}[]=[];
    for(const lot of lots){
      if(units===0)break;
      const count=Math.min(lot.quantity,units);
      if(count===0)continue;
      parts.push({quantity:count,unitCost:lot.unitCost});
      lot.quantity-=count;units-=count;
    }
    return parts;
  }
  for(const movement of s.movements.filter(v=>v.orderId===o.id&&v.materialId===material.id)){
    if(movement.kind==='issue')lots.push({quantity:movement.quantity,unitCost:movement.unitCost??material.price});
    if(movement.kind==='consume'||movement.kind==='return')take(movement.quantity);
  }
  const materialPerUnit=o.product.materials.find(b=>b.materialId===material.id)!.quantity;
  const remaining=(o.materialIssued[material.id]??0)-materialPerUnit*attempted(o,0);
  const recorded=lots.reduce((units,lot)=>units+lot.quantity,0);
  if(recorded>remaining)take(recorded-remaining);
  if(recorded<remaining)lots.push({quantity:remaining-recorded,unitCost:material.price});
  return take(quantity);
}

function ready(s: State, o: Order, actor: string) {
  if (o.status === 'production' && isReady(o)) {
    o.status = 'ready';
    event(s,o,actor,'Quality checked and ready','',o.buyerId);
  }
}
function assertPlanning(o: Order) {
  requireThat(['requested','planning','inviting','quoted'].includes(o.status) ||
    (o.status==='accepted' && quoteOf(o)!.expires<now() && !o.payments.some(p=>p.paid&&!p.review)), 'Order has moved beyond planning.');
}
const batchFor = (o: Order, id: string): Batch => {
  const b=o.batches.find(x=>x.id===id);
  requireThat(b,'Batch not found.',404);
  return b;
};
const room = (o: Order, stage: number) => o.quantity-o.invitations.filter(i=>i.stage===stage && i.expires>now() && ['accepted','pending'].includes(i.state)).reduce((a,i)=>a+i.units,0);
const newInvitation = (s: State, o: Order, invite: Omit<Invitation,'id'|'state'|'expires'>) => {
  const hours=s.groups.find(g=>g.id===o.groupId)?.inviteHours??48;
  const value:Invitation = {...invite,id:id(),state:'pending',expires:new Date(Date.now()+hours*3600000).toISOString()};
  o.invitations.push(value);
  tell(s,value.memberId,'New work invitation','/workspace/orders/'+o.id);
};

export function mutateOrder(s: State, actor: Profile, key: string, a: OrderAction) {
  const o = orderFor(s,actor,key);
  const group = s.groups.find(g=>g.id===o.groupId)!;
  const leader = actor.role==='leader', buyer = actor.role==='buyer', member = actor.role==='member';
  const leaderOnly = () => requireThat(leader,'Leader access required.',403);
  const buyerOnly = () => requireThat(buyer,'Buyer access required.',403);
  const memberOnly = () => requireThat(member,'Member access required.',403);
  const record = (name:string,detail='',recipient?:string) => event(s,o,actor.id,name,detail,recipient);
  const internal = (name:string,detail='') => log(s,actor.id,name,detail,o.groupId,o.id);
  const changePlan = () => {
    assertPlanning(o);
    const q=quoteOf(o);
    if (q && ['offered','accepted'].includes(q.state)) q.state='superseded';
    o.status='inviting';
  };
  const publishPayout = (voters:string[],disputes:Record<string,string> = {}) => {
    const lines:Record<string,number>={};
    for (const c of o.contributions) if(c.verified)lines[c.memberId]=(lines[c.memberId]??0)+c.units*c.rate;
    const total=Object.values(lines).reduce((n,x)=>n+x,0);
    o.payouts.push({id:id(),version:o.payouts.length+1,state:'review',voters,votes:{},lines,disputes,total,
      surplus:settlements(o).shgAllocation-actualRawCost(s,o)-otherCost(o).amount-total});
    for (const voter of voters) tell(s,voter,'Payout proposal open for review','/workspace/orders/'+o.id);
    internal('Payout proposal published',String(o.payouts.length));
  };
  /** Replacement and recovery work follow the same checks: skill, dates, other commitments, hours and equipment. */
  const assertAssignable = (stageIndex:number,memberId:string,units:number,start:string,end:string,releases?:(day:string)=>boolean) => {
    const worker=s.users.find(u=>u.id===memberId&&u.role==='member'&&u.groupId===o.groupId);
    const stage=o.product.stages[stageIndex];
    requireThat(worker&&stage&&worker.skills.includes(stage.skill)&&group.verified[memberId]?.includes(stage.skill)&&(!stage.equipment||group.equipment.includes(stage.equipment)),'Choose a qualified member with required resources.');
    requireThat(start>=indiaDay()&&start<=end&&end<=o.date&&end<=inDays(start,90),'Keep replacement dates within the delivery window.');
    const overlaps=(entry:{memberId:string;start:string;end:string})=>entry.memberId===memberId&&entry.start<=end&&entry.end>=start;
    const competing=s.orders.filter(x=>x.groupId===o.groupId&&!closed(x));
    requireThat(!competing.some(x=>x.tasks.some(t=>t.done<t.units&&overlaps(t))||
      (x.id!==o.id&&x.invitations.some(i=>heldQuote(x)?.invitations.includes(i.id)&&overlaps(i)))),
      'The proposed member has other work during these dates.');
    requireThat(units<=daysWorked(worker,start,end)*worker.hours*unitsPerHour(group,memberId,stage),'Replacement work exceeds available capacity.');
    const limit=stage.equipment?group.equipmentCapacity?.[stage.equipment]:undefined;
    if(limit)for(let day=start;day<=end;day=inDays(day,1))
      requireThat(equipmentBookings(competing,stage.equipment,day)+(releases?.(day)?0:1)<=limit,'The proposed replacement exceeds shared equipment availability.');
    return stage;
  };
  const complete = (name:string) => {
    o.revenue=settlements(o).feeReserve;
    o.status='completed'; record(name,'',buyer?group.leaderId:o.buyerId);
    internal('Platform fee recognized',money(o.revenue));
  };
  switch (a.action) {
    case 'invite': {
      leaderOnly();
      changePlan();
      const report=plan(s,o,'preliminary',{remaining:true});
      let sent=0;
      for (const c of report.candidates) {
        const units=Math.min(c.units,room(o,c.stage));
        if (units<=0 || o.invitations.some(i=>i.memberId===c.memberId&&i.stage===c.stage&&i.expires>now()&&
          ['accepted','declined','counter','pending'].includes(i.state))) continue;
        newInvitation(s,o,{memberId:c.memberId,stage:c.stage,units,rate:c.rate,start:c.start,end:c.end});
        sent++;
      }
      requireThat(sent,'No additional verified capacity found. Review the plan or send a targeted invitation.');
      internal('Work invitations sent',String(sent));
      break;
    }
    case 'inviteOne': {
      leaderOnly();
      changePlan();
      const stage=o.product.stages[a.stage], worker=s.users.find(u=>u.id===a.memberId&&u.groupId===o.groupId&&u.role==='member');
      requireThat(stage&&worker&&group.verified[worker.id]?.includes(stage.skill)&&worker.skills.includes(stage.skill),'Choose a member with the verified stage skill.');
      requireThat(!stage.equipment||group.equipment.includes(stage.equipment),'Required equipment is unavailable.');
      requireThat(a.start>=indiaDay()&&a.end>=a.start&&a.end<=o.date&&a.end<=inDays(a.start,90),'Use a valid period within the delivery window.');
      const old=o.invitations.find(i=>i.memberId===a.memberId&&i.stage===a.stage&&i.expires>now()&&i.state==='counter');
      requireThat(!old || a.units<=old.counter!,'Respect the member’s counteroffer.');
      requireThat(!o.invitations.some(i=>i.memberId===a.memberId&&i.stage===a.stage&&i.expires>now()&&['pending','accepted'].includes(i.state)), 'This member already has live work for this stage.');
      const capacity=daysWorked(worker,a.start,a.end)*worker.hours*unitsPerHour(group,worker.id,stage);
      requireThat(a.units<=capacity&&a.units<=room(o,a.stage),'Quantity exceeds availability or the remaining demand.');
      if (old) old.state='withdrawn';
      newInvitation(s,o,{...a,rate:stage.rate});
      internal('Targeted invitation sent',String(a.units));
      break;
    }
    case 'respond': {
      memberOnly();
      const i=o.invitations.find(x=>x.id===a.invitationId&&x.memberId===actor.id);
      requireThat(i&&canAnswer(i,o.status)&&!(o.status==='production'&&activePending(o)),'Invitation unavailable.',404);
      if (a.response==='counter') requireThat(a.units&&a.units<i.units,'Counteroffer must be smaller than the invitation.');
      i.state=a.response;
      i.counter=a.response==='counter'?a.units:undefined;
      internal('Work invitation '+a.response,i.id);
      tell(s,group.leaderId,'Work invitation '+a.response,'/workspace/orders/'+o.id);
      break;
    }
    case 'quote': {
      leaderOnly(); assertPlanning(o);
      const live = o.invitations.filter(i=>i.state==='accepted'&&i.expires>now());
      const assessment=plan(s,o,'confirmed');
      requireThat(assessment.feasible,assessment.bottlenecks.join(' ')||'Confirm capacity and materials first.');
      const competing=s.orders.filter(x=>x.id!==o.id&&x.groupId===o.groupId&&!closed(x));
      for (const i of live) {
        requireThat(!competing.some(x=>
          x.tasks.some(t=>t.memberId===i.memberId&&t.done<t.units&&t.start<=i.end&&t.end>=i.start) ||
          (quoteOf(x)&&quoteOf(x)!.expires>now()&&['offered','accepted'].includes(quoteOf(x)!.state)&&
            x.invitations.some(j=>quoteOf(x)!.invitations.includes(j.id)&&j.memberId===i.memberId&&j.start<=i.end&&j.end>=i.start))),
          'Accepted member capacity overlaps another held order.');
        const equipment=o.product.stages[i.stage].equipment;
        const limit=equipment?group.equipmentCapacity?.[equipment]:undefined;
        if(limit)for(let day=i.start;day<=i.end;day=inDays(day,1)) {
          const held=equipmentBookings(competing,equipment,day);
          const current=live.filter(j=>o.product.stages[j.stage].equipment===equipment&&j.start<=day&&day<=j.end).length;
          requireThat(held+current<=limit,'Accepted work exceeds shared equipment availability. Review invitation dates.');
        }
      }
      const cost=price(s,o,a.base,a.margin);
      requireThat(cost.base>=cost.minimum,'This quote is below the break-even price.');
      requireThat(cost.fullFunding,'Full prepayment and working capital cannot support production.');
      const old=quoteOf(o);
      if (old && ['offered','accepted'].includes(old.state)) old.state='superseded';
      const expires=new Date(Math.min(Date.now()+(group.quoteHours??24)*3600000,...live.map(i=>Date.parse(i.expires)))).toISOString();
      o.quotes.push({id:id(),version:o.quotes.length+1,cost,terms:a.terms,expires,date:o.date,state:'offered',
        invitations:live.map(i=>i.id),materialHold:Object.fromEntries(o.product.materials.map(m=>[m.materialId,m.quantity*o.quantity]))});
      o.status='quoted'; record('Quote offered','Version '+o.quotes.length,o.buyerId);
      break;
    }
    case 'accept': {
      buyerOnly();
      const q=quoteOf(o);
      requireThat(o.status==='quoted'&&q?.id===a.quoteId&&q.state==='offered'&&q.expires>now(),'This quote is no longer available.');
      requireThat(a.method==='full'||q.cost.partial,'The material advance is unavailable for this quote.');
      q.state='accepted'; q.method=a.method; o.status='accepted';
      record('Quote accepted','Version '+q.version,group.leaderId);
      break;
    }
    case 'revise': {
      buyerOnly(); assertPlanning(o);
      const q=quoteOf(o);
      requireThat(q?.state==='offered','No open quote to revise.');
      q.state='rejected'; o.status='planning';
      record('Buyer requested changes',a.message,group.leaderId);
      break;
    }
    case 'changeRequest': {
      leaderOnly(); assertPlanning(o);
      const q=quoteOf(o); if (q?.state==='offered') q.state='superseded';
      o.status='planning'; record('Group requested changes',a.message,o.buyerId);
      break;
    }
    case 'amendRequest': {
      buyerOnly(); assertPlanning(o);
      requireThat(a.date>indiaDay(),'Choose a future delivery date.');
      requireThat(!a.quantity||a.quantity>=o.product.minimum,'Quantity is below the minimum for this product.',400);
      const before=o.quantity;
      const q=quoteOf(o); if (q?.state==='offered') q.state='superseded';
      for (const i of o.invitations) if (['pending','accepted','counter'].includes(i.state)) i.state='withdrawn';
      Object.assign(o,{date:a.date,address:a.address,custom:a.custom,note:a.note,status:'planning',quantity:a.quantity??o.quantity,budget:a.budget??o.budget});
      record('Buyer updated order specifications',before===o.quantity?'':before+' → '+o.quantity,group.leaderId);
      break;
    }
    case 'close': {
      requireThat((buyer||leader)&&!closed(o)&&!o.payments.some(p=>p.paid),'Only an unpaid order can be closed. Use a refund request after payment.');
      requireThat(!o.payments.some(p=>p.externalOrder&&(!p.checkedAt||Date.parse(p.checkedAt)<Date.now()-60000)),'Check the Razorpay payment status before closing this order.');
      const q=quoteOf(o); if(q) q.state='rejected';
      for (const i of o.invitations) if (['pending','accepted','counter'].includes(i.state)) i.state='withdrawn';
      o.status=buyer?'cancelled':'declined'; record(buyer?'Request cancelled':'Request declined',a.reason,buyer?group.leaderId:o.buyerId);
      break;
    }
    case 'issue':
    case 'returnMaterial': {
      leaderOnly();
      requireThat(o.status==='production'&&!activePending(o),'Production must be funded, active and outside refund review.');
      const bom=o.product.materials.find(m=>m.materialId===a.materialId), material=s.materials.find(m=>m.id===a.materialId&&m.groupId===o.groupId);
      requireThat(bom&&material,'Material is absent from this order.',404);
      const used=o.materialIssued[a.materialId]??0;
      const delta=a.action==='issue'?a.quantity:-a.quantity;
      const available=inventory(s,o.groupId,o.id).find(m=>m.id===material.id)!.available;
      const scrapped=o.batches.filter(b=>b.stage===0).reduce((n,b)=>n+b.rejected,0);
      const consumed=bom.quantity*attempted(o,0);
      requireThat(used+delta>=consumed&&used+delta<=bom.quantity*(stageRequirement(o,0)+scrapped)&&available>=delta,'Only unconsumed stock can be returned, and issues must cover documented order demand.');
      if(delta>0) {
        material.stock-=delta;
        s.movements.push({id:id(),materialId:material.id,groupId:o.groupId,orderId:o.id,quantity:a.quantity,kind:'issue',time:now(),note:a.note,unitCost:material.price});
      } else {
        for(const part of issuedCosts(s,o,material,a.quantity)){
          material.price=weightedUnitCost(material.stock,material.price,part.quantity,part.unitCost);
          material.stock+=part.quantity;
          s.movements.push({...part,id:id(),materialId:material.id,groupId:o.groupId,orderId:o.id,kind:'return',time:now(),note:a.note});
        }
      }
      o.materialIssued[material.id]=used+delta;
      internal(delta>0?'Materials issued':'Materials returned',material.name+' · '+a.quantity);
      break;
    }
    case 'progress': {
      memberOnly();
      if(s.sync.some(x=>x.actor===actor.id&&x.key===a.syncKey)) return {duplicate:true};
      requireThat(o.status==='production'&&!activePending(o),'The production window is closed or under refund review.');
      const t=o.tasks.find(t=>t.id===a.taskId&&t.memberId===actor.id);
      requireThat(t,'Task not found.',404);
      requireThat(t.version===a.version,'This task changed. Refresh and review your draft before sending it again.');
      requireThat((a.units>0||a.blocker.length>0)&&t.done+a.units<=t.units,'Enter a progress quantity within the task or a blocker.');
      if(a.units) {
        const worked=attempted(o,t.stage);
        if(t.stage>0) {
          const prior=o.batches.filter(b=>b.stage===t.stage-1).reduce((n,b)=>n+b.accepted,0);
          requireThat(worked+a.units<=prior,'The prior stage has insufficient unused accepted output. Review the shortage with the leader.');
        } else {
          requireThat(o.product.materials.every(b=>(o.materialIssued[b.materialId]??0)>=b.quantity*(worked+a.units)),'Ask the leader to issue enough materials for these units.');
          for (const b of o.product.materials) {
            const material=s.materials.find(m=>m.id===b.materialId&&m.groupId===o.groupId)!;
            for(const part of issuedCosts(s,o,material,b.quantity*a.units)) {
              s.movements.push({...part,id:id(),materialId:b.materialId,groupId:o.groupId,orderId:o.id,kind:'consume',time:now(),note:t.id});
            }
          }
        }
        o.batches.push({id:id(),taskId:t.id,stage:t.stage,quantity:a.units,accepted:0,pending:a.units,rework:0,rejected:0,collected:0,inspections:[],time:now(),note:a.note});
      }
      t.done+=a.units; t.version++; t.blocker=a.blocker;
      s.sync.push({actor:actor.id,key:a.syncKey});
      internal(a.blocker?'Production blocker reported':'Progress recorded',String(a.units));
      if(a.blocker) tell(s,group.leaderId,'Production blocker reported','/workspace/orders/'+o.id);
      break;
    }
    case 'submitRework': {
      memberOnly();
      if(s.sync.some(x=>x.actor===actor.id&&x.key===a.syncKey)) return {duplicate:true};
      const b=batchFor(o,a.batchId);
      requireThat(o.status==='production'&&!activePending(o)&&o.tasks.some(t=>t.id===b.taskId&&t.memberId===actor.id),'Rework batch unavailable.',404);
      requireThat(a.units<=b.rework-(b.reworkSubmitted??0),'Quantity exceeds the rework still due.');
      b.reworkSubmitted=(b.reworkSubmitted??0)+a.units;
      (b.reworkLog??=[]).push({id:id(),time:now(),units:a.units,note:a.note});
      s.sync.push({actor:actor.id,key:a.syncKey});
      internal('Member submitted physical rework',b.id+' · '+a.units);
      tell(s,group.leaderId,'Reworked batch ready for inspection','/workspace/orders/'+o.id);
      break;
    }
    case 'requestHandoff': {
      memberOnly();
      const task=o.tasks.find(t=>t.id===a.taskId&&t.memberId===actor.id);
      requireThat(o.status==='production'&&!activePending(o)&&task,'Active task unavailable.',404);
      requireThat(a.units<=task.units-task.done,'Only unstarted units can be offered for handoff.');
      for(const i of o.invitations) if(i.fromTaskId===task.id&&!i.activatedTaskId&&['pending','accepted','counter'].includes(i.state))i.state='withdrawn';
      task.handoff={units:a.units,reason:a.reason};
      internal('Member requested a work handoff',task.id+' · '+a.units);
      tell(s,group.leaderId,'Work handoff needs review','/workspace/orders/'+o.id);
      break;
    }
    case 'inviteReplacement':
    case 'approveReplacement': {
      leaderOnly();
      requireThat(o.status==='production'&&!activePending(o),'A funded production order is required.');
      const prior=a.action==='approveReplacement'?o.invitations.find(i=>i.id===a.invitationId&&i.fromTaskId&&i.state==='accepted'&&i.expires>now()&&!i.activatedTaskId):undefined;
      requireThat(a.action==='inviteReplacement'||prior,'A replacement must consent before assignment.');
      const task=o.tasks.find(t=>t.id===(a.action==='inviteReplacement'?a.taskId:prior!.fromTaskId));
      const {memberId,units,start,end}=a.action==='inviteReplacement'?a:prior!;
      requireThat(task?.handoff&&units<=task.handoff.units&&units<=task.units-task.done&&memberId!==task.memberId,'The original handoff is unavailable or the work is already started.');
      assertAssignable(task.stage,memberId,units,start,end,day=>task.done+units===task.units&&task.start<=day&&day<=task.end);
      if(a.action==='inviteReplacement') {
        const counter=o.invitations.find(i=>i.fromTaskId===task.id&&i.memberId===memberId&&i.state==='counter'&&i.expires>now());
        requireThat(!counter||units<=counter.counter!,'Respect the member’s counteroffer.');
        requireThat(!o.invitations.some(i=>i.fromTaskId===task.id&&i.expires>now()&&!i.activatedTaskId&&['accepted','pending'].includes(i.state)),'A replacement invitation is already active for this task.');
        if(counter)counter.state='withdrawn';
        newInvitation(s,o,{memberId,stage:task.stage,units,start,end,rate:task.rate,fromTaskId:task.id});
        internal('Replacement invitation sent',task.id+' · '+units);
      } else {
        const replacement={id:id(),stage:task.stage,memberId,units,done:0,version:0,rate:task.rate,start,end,blocker:''};
        o.tasks.push(replacement);
        prior!.activatedTaskId=replacement.id;
        task.units-=units;task.version++;
        task.handoff.units-=units;
        if(task.handoff.units===0)delete task.handoff;
        internal('Consented work replacement activated',task.id+' → '+replacement.id+' · '+units);
        tell(s,memberId,'Replacement work is active','/workspace/orders/'+o.id);
        tell(s,task.memberId,'Your requested work handoff was approved','/workspace/orders/'+o.id);
      }
      break;
    }
    case 'inviteRecovery': {
      leaderOnly();
      requireThat(o.status==='production'&&!activePending(o),'A funded production order is required.');
      requireThat(a.units<=recoveryNeeded(o,a.stage)-openRecovery(o,a.stage),'This stage does not need that many replacement units.');
      const stage=assertAssignable(a.stage,a.memberId,a.units,a.start,a.end);
      const counter=o.invitations.find(i=>i.recovery&&i.stage===a.stage&&i.memberId===a.memberId&&i.state==='counter'&&i.expires>now());
      requireThat(!counter||a.units<=counter.counter!,'Respect the member’s counteroffer.');
      if(counter)counter.state='withdrawn';
      newInvitation(s,o,{memberId:a.memberId,stage:a.stage,units:a.units,start:a.start,end:a.end,rate:stage.rate,recovery:true});
      internal('Recovery work invitation sent',stage.name+' · '+a.units);
      break;
    }
    case 'approveRecovery': {
      leaderOnly();
      requireThat(o.status==='production'&&!activePending(o),'A funded production order is required.');
      const i=o.invitations.find(x=>x.id===a.invitationId&&x.recovery&&x.state==='accepted'&&x.expires>now()&&!x.activatedTaskId);
      requireThat(i,'The member must accept the recovery work before it is assigned.');
      requireThat(i.units<=recoveryNeeded(o,i.stage),'This stage no longer needs these units.');
      assertAssignable(i.stage,i.memberId,i.units,i.start,i.end);
      const task={id:id(),stage:i.stage,memberId:i.memberId,units:i.units,done:0,version:0,rate:i.rate,start:i.start,end:i.end,blocker:''};
      o.tasks.push(task);i.activatedTaskId=task.id;
      internal('Consented recovery work activated',task.id+' · '+i.units);
      tell(s,i.memberId,'Your task is ready to start','/workspace/orders/'+o.id);
      break;
    }
    case 'inspect': {
      requireThat(leader||(member&&group.qcDelegates.includes(actor.id)),'Quality review requires delegation.',403);
      requireThat(o.status==='production'&&!activePending(o),'Only active production outside refund review is eligible for inspection.');
      const b=batchFor(o,a.batchId);
      requireThat(o.tasks.find(t=>t.id===b.taskId)?.memberId!==actor.id,'A separate reviewer must inspect the batch.');
      const total=a.accepted+a.rework+a.rejected, source = a.source==='initial'?'pending':'rework';
      requireThat(total>0&&total<=b[source],'Inspection totals exceed the available units.');
      if(a.source==='rework') {
        requireThat(total<=(b.reworkSubmitted??0),'Wait for the assigned member to submit the reworked units.');
        b.reworkSubmitted=(b.reworkSubmitted??0)-total;
      }
      requireThat((a.rework+a.rejected===0||a.defect.length>0)&&o.product.checklist.every(c=>a.checks.includes(c)),'Complete the physical checklist and describe defects when present.');
      b[source]-=total; b.accepted+=a.accepted; b.rework+=a.rework; b.rejected+=a.rejected;
      b.inspections.push({...a,id:id(),reviewer:actor.id,time:now()});
      const t=o.tasks.find(t=>t.id===b.taskId)!;
      if (a.rejected) { t.done-=a.rejected; t.version++; }
      if (a.accepted) o.contributions.push({id:id(),memberId:t.memberId,description:o.product.stages[b.stage].name,units:a.accepted,rate:t.rate,source:b.inspections.at(-1)!.id,verified:true});
      internal('Physical quality inspection',b.id+' · '+a.accepted+' accepted');
      if (a.rework || a.rejected) tell(s,t.memberId,'A batch needs rework or replacement','/workspace/orders/'+o.id);
      if (a.rejected && b.stage>0) tell(s,group.leaderId,'Earlier stages need replacement units','/workspace/orders/'+o.id);
      ready(s,o,actor.id); break;
    }
    case 'correctInspection': {
      leaderOnly();
      requireThat(o.status==='production'&&!activePending(o),'Inspection corrections require an active order outside refund review.');
      const b=batchFor(o,a.batchId), inspection=b.inspections.at(-1);
      requireThat(inspection?.id===a.inspectionId,'Only the most recent inspection of the batch can be corrected.');
      const lastChange=inspection.corrections?.at(-1)?.time??inspection.time;
      requireThat(b.collected===0&&!o.batches.some(batch=>batch.stage>b.stage)&&
        !(b.reworkLog??[]).some(r=>r.time>=lastChange),'This inspection has been used for rework, downstream production or consolidation. Resolve it through order support.');
      const {accepted,rework,rejected,defect}=inspection;
      const counts=(i:{accepted:number;rework:number;rejected:number})=>i.accepted+' accepted, '+i.rework+' rework, '+i.rejected+' rejected';
      const before={accepted,rework,rejected,defect};
      const after={accepted:a.accepted,rework:a.rework,rejected:a.rejected,defect:a.defect};
      requireThat(accepted+rework+rejected===a.accepted+a.rework+a.rejected&&
        (a.rework+a.rejected===0||a.defect.length>0),'Keep the inspected sample size and describe any defects.');
      const task=o.tasks.find(t=>t.id===b.taskId)!;
      const revisedDone=task.done+rejected-a.rejected;
      requireThat(revisedDone>=0&&revisedDone<=task.units,'This correction conflicts with replacement work already recorded.');
      b.accepted+=a.accepted-accepted;b.rework+=a.rework-rework;b.rejected+=a.rejected-rejected;
      if(revisedDone!==task.done){task.done=revisedDone;task.version++}
      (inspection.corrections??=[]).push({id:id(),time:now(),reason:a.reason,before,after});
      Object.assign(inspection,after);
      const contribution=o.contributions.find(c=>c.source===inspection.id);
      if(contribution)contribution.units=a.accepted;
      else if(a.accepted>0)o.contributions.push({id:id(),memberId:task.memberId,description:o.product.stages[b.stage].name,
        units:a.accepted,rate:task.rate,source:inspection.id,verified:true});
      internal('Physical inspection corrected',b.id+' · '+counts(before)+' → '+counts(after)+(a.defect?' · '+a.defect:'')+' · '+a.reason);
      tell(s,task.memberId,'Inspection record corrected','/workspace/orders/'+o.id);
      break;
    }
    case 'collect': {
      leaderOnly(); requireThat(o.status==='production','Collection requires active production.');
      const b=batchFor(o,a.batchId);
      requireThat(b.stage===o.product.stages.length-1&&b.collected+a.units<=b.accepted,'Collect available accepted units from the final stage.');
      b.collected+=a.units; internal('Accepted units consolidated',b.id+' · '+a.units); ready(s,o,actor.id); break;
    }
    case 'dispatch': {
      leaderOnly(); const q=quoteOf(o);
      requireThat(o.status==='ready'&&isReady(o)&&q&&captured(o)>0&&balanceDue(o)===0&&!activePending(o),'Dispatch requires exact accepted and collected units, full verified payment and no refund review.');
      requireThat(!o.deliveryProposals?.some(d=>d.state==='pending'),'Resolve the proposed delivery change before dispatch.');
      o.tracking={carrier:a.carrier,code:a.code}; o.status='dispatched'; record('Dispatched via external courier','',o.buyerId); break;
    }
    case 'proposeDelivery': {
      leaderOnly();
      requireThat(['production','ready'].includes(o.status)&&!activePending(o)&&a.date>o.date&&a.date>indiaDay(),'Choose a later delivery date for an active order.');
      for(const d of o.deliveryProposals??[]) if(d.state==='pending') d.state='superseded';
      (o.deliveryProposals??=[]).push({id:id(),date:a.date,reason:a.reason,state:'pending'});
      record('Delivery change proposed',a.date,o.buyerId); break;
    }
    case 'respondDelivery': {
      buyerOnly();
      const d=o.deliveryProposals?.find(p=>p.id===a.proposalId&&p.state==='pending');
      requireThat(d&&['production','ready'].includes(o.status)&&!activePending(o),'Delivery proposal unavailable.');
      d.state=a.approve?'accepted':'declined';
      const before=o.date;
      if(a.approve) {requireThat(d.date>indiaDay(),'The proposed date has passed. Request a new date.');o.date=d.date;}
      record(a.approve?'Delivery change accepted':'Delivery change declined',before+' → '+o.date,group.leaderId);break;
    }
    case 'recordDelivery': {
      leaderOnly();
      requireThat(o.status==='dispatched','Record delivery after dispatch.');
      o.delivery={recorded:now(),note:a.note,confirmBy:new Date(Date.now()+confirmHours()*3600000).toISOString()};
      o.status='delivered'; record('Delivery recorded by the group',a.note,o.buyerId); break;
    }
    case 'delivery': {
      requireThat(buyer||leader,'Buyer access required.',403);
      requireThat(['dispatched','delivered'].includes(o.status)&&!activePending(o),'Delivery can be confirmed after dispatch and reconciliation.');
      if(buyer){complete('Buyer confirmed delivery');break}
      requireThat(o.status==='delivered'&&o.delivery&&o.delivery.confirmBy<=now(),'The buyer still has time to confirm this delivery.');
      complete('Order closed after the confirmation period'); break;
    }
    case 'expense': {
      leaderOnly();
      requireThat(['production','ready','dispatched','delivered','completed'].includes(o.status)&&!currentPayout(o),'Record actual costs after funding and before the payout review.');
      o.expenses.push({id:id(),category:a.category,amount:a.amount,note:a.note,time:now(),by:actor.id});
      internal('Actual cost recorded',expenseNames[a.category]+' · '+money(a.amount)+' · '+a.note); break;
    }
    case 'removeExpense': {
      leaderOnly();
      const cost=o.expenses.find(e=>e.id===a.expenseId);
      requireThat(cost&&!currentPayout(o),'This cost can no longer be changed.');
      o.expenses=o.expenses.filter(e=>e!==cost);
      internal('Actual cost removed',expenseNames[cost.category]+' · '+money(cost.amount)+' · '+a.reason); break;
    }
    case 'message': {
      requireThat(buyer||leader,'Messages are between the buyer and the group leader.',403);
      requireThat((o.messages?.length??0)<200,'This conversation is full. Contact the other party by phone.');
      (o.messages??=[]).push({id:id(),from:buyer?'buyer':'leader',text:a.text,time:now()});
      log(s,actor.id,'Order message sent','',o.groupId,o.id);
      tell(s,buyer?group.leaderId:o.buyerId,'New message about your order','/workspace/orders/'+o.id); break;
    }
    case 'support': {
      requireThat(leader||member,'Group access required.',403);
      const worker=s.users.find(u=>u.id===(member?actor.id:a.memberId)&&(u.role==='member'||u.id===actor.id)&&u.groupId===o.groupId);
      requireThat(worker,'Group member unavailable.');
      const previous=o.contributions.find(c=>c.source===a.source);
      if(previous&&previous.memberId===worker.id&&previous.description===a.description&&previous.units===a.units&&previous.rate===a.rate) return {duplicate:true};
      requireThat(['production','ready','dispatched','delivered','completed'].includes(o.status)&&!currentPayout(o),'Contributions must be recorded before payout review.');
      requireThat(!o.contributions.some(c=>c.source===a.source),'This contribution reference already exists.');
      o.contributions.push({id:id(),memberId:worker.id,description:a.description,units:a.units,rate:a.rate,source:a.source,verified:false});
      internal('Support contribution recorded',a.description);
      if(worker.id===group.leaderId) for(const u of s.users.filter(u=>u.groupId===o.groupId&&u.role==='member')) tell(s,u.id,'Leader’s work needs a member to verify it','/workspace/orders/'+o.id);
      else tell(s,leader?worker.id:group.leaderId,'Support contribution awaiting verification','/workspace/orders/'+o.id);
      break;
    }
    case 'verifyContribution': {
      const c=o.contributions.find(c=>c.id===a.contributionId);
      if(c?.memberId===group.leaderId) requireThat(member,'Another group member must verify the leader’s own work.',403);
      else leaderOnly();
      requireThat(c&&!c.verified&&!currentPayout(o),'Contribution unavailable for verification.');
      c.verified=true; internal('Contribution verified',c.id); tell(s,c.memberId,'Your support work was verified','/workspace/orders/'+o.id); break;
    }
    case 'correctContribution': {
      leaderOnly();
      const c=o.contributions.find(c=>c.id===a.contributionId);
      const p=currentPayout(o);
      requireThat(c&&!o.batches.some(b=>b.inspections.some(i=>i.id===c.source))&&(!p||p.state==='review'),'Only support contributions before approval can be corrected here.');
      const before=c.units+' × '+money(c.rate);
      c.units=a.units;c.rate=a.rate;
      // The leader cannot raise their own pay after a member checked it.
      if(c.memberId===group.leaderId){requireThat(!p,'Close the payout review before changing the leader’s own work.');c.verified=false}
      internal('Support contribution corrected',c.id+' · '+before+' → '+c.units+' × '+money(c.rate)+' · '+a.reason);
      tell(s,c.memberId,'Support contribution corrected','/workspace/orders/'+o.id);
      if(p)publishPayout(p.voters,{...p.disputes});
      break;
    }
    case 'payout': {
      leaderOnly(); requireThat(o.status==='completed'&&!activePending(o),'Complete and reconcile the order first.');
      const old=currentPayout(o);
      requireThat(!old||old.state==='review','Approved proposals cannot be revised.');
      requireThat(!old||Object.keys(old.disputes).length===0,'Resolve and record outstanding disputes before starting another review.');
      requireThat(o.contributions.length&&o.contributions.every(c=>c.verified),'Verify contributions before opening a payout review.');
      const voters=[actor.id,...s.users.filter(u=>u.groupId===o.groupId&&u.role==='member').map(u=>u.id)];
      requireThat(voters.length>=2,'Group approval needs a leader and at least one member.');
      publishPayout(voters); break;
    }
    case 'vote':
    case 'dispute':
    case 'resolveDispute':
    case 'settle': {
      const p=currentPayout(o);
      requireThat(p?.id===a.payoutId&&p.voters.includes(actor.id),'Payout unavailable.',404);
      if(a.action==='settle') {
        leaderOnly(); requireThat(p.state==='approved'&&!activePending(o),'Group approval and reconciliation are required.');
        p.state='paid'; p.settledAt=now(); internal('Simulated payout settled',money(p.total));
        for (const voter of p.voters) tell(s,voter,'Demo payout recorded','/workspace/orders/'+o.id);
        break;
      }
      requireThat(p.state==='review','This proposal is frozen.');
      if(a.action==='vote') {
        requireThat(!(actor.id in p.votes),'You already voted on this version.');
        p.votes[actor.id]=a.approve;
        internal('Vote recorded',p.id);
      } else if(a.action==='dispute') {
        memberOnly(); p.disputes[actor.id]=a.reason; internal('Payout dispute raised',p.id);
      } else {
        leaderOnly(); requireThat(p.disputes[a.memberId],'Dispute not found.');
        const disputes={...p.disputes};
        delete disputes[a.memberId];
        internal('Payout dispute resolution logged',a.note);
        tell(s,a.memberId,'Payout dispute response recorded','/workspace/orders/'+o.id);
        publishPayout(p.voters,disputes);
        break;
      }
      const yes=Object.values(p.votes).filter(Boolean).length;
      if(p.votes[group.leaderId]&&yes>=Math.max(2,Math.floor(p.voters.length/2)+1)&&!Object.keys(p.disputes).length) {
        p.state='approved'; internal('Payout approved by group',String(yes));
      }
      break;
    }
    case 'refundRequest': {
      requireThat((buyer||leader)&&netPaid(o)>0&&!activePending(o)&&!currentPayout(o),'Refund review requires captured funds and no active review or payout.');
      o.refunds.push({id:id(),reason:a.reason,state:'requested'}); record('Refund requested','',buyer?group.leaderId:o.buyerId); break;
    }
    case 'refundApprove': {
      leaderOnly();
      const refund=o.refunds.find(r=>r.id===a.refundId&&(r.state==='requested'||(r.reviewPaymentId&&r.state==='declined')));
      requireThat(refund,'Refund request unavailable.');
      if(refund.reviewPaymentId) {
        requireThat(a.amount===refund.capturedAmount&&a.incurred===0,'Reconciliation requires a full return of the unallocated capture.');
        Object.assign(refund,{amount:a.amount,incurred:a.incurred,resolution:a.notes,state:'requested'});
        record('Refund terms offered','',o.buyerId);
        break;
      }
      requireThat(a.amount+a.incurred<=netPaid(o),'Enter an agreed amount within captured funds.');
      const preproduction=o.tasks.every(t=>t.done===0)&&Object.values(o.materialIssued).every(n=>n===0);
      requireThat(!preproduction||a.amount===netPaid(o),'Prototype orders without production receive a full refund.');
      Object.assign(refund,{amount:a.amount,incurred:a.incurred,resolution:a.notes});
      record('Refund terms offered','',o.buyerId); break;
    }
    case 'refundConsent': {
      buyerOnly();
      const refund=o.refunds.find(r=>r.id===a.refundId&&r.state==='requested');
      requireThat(refund?.amount&&refund.resolution,'No refund terms are available.');
      refund.state=a.approve?'approved':'declined';
      record(a.approve?'Refund terms accepted':'Refund terms rejected','',group.leaderId); break;
    }
  }
  return {ok:true};
}

export function capture(s: State, o: Order, p: Payment, external: string) {
  if (p.paid && p.externalPayment===external) return;
  requireThat(!p.paid && !s.orders.some(x=>x.payments.some(k=>k.externalPayment===external)), 'Captured payment already recorded.');
  const q=quoteOf(o);
  requireThat(q?.id===p.quoteId&&q.state==='accepted'&&!activePending(o),'Capture requires a valid accepted quote.');
  requireThat(p.step==='balance' ? o.status==='ready'&&isReady(o) : o.status==='accepted', 'Payment step is unavailable.');
  requireThat(p.step==='balance'||q.expires>=now(),'Quote expired. Captures require manual reconciliation.');
  requireThat(!o.payments.some(x=>x.step===p.step&&x.paid&&!x.review)&&captured(o)+p.amount<=q.cost.buyerTotal,'Duplicate installment or overpayment.');
  p.paid=now(); p.externalPayment=external;
  if (p.step!=='balance') {
    o.status='production';
    o.tasks=o.invitations.filter(i=>q.invitations.includes(i.id)&&i.state==='accepted').map(i=>({
      id:id(),stage:i.stage,memberId:i.memberId,units:i.units,done:0,version:0,rate:i.rate,start:i.start,end:i.end,blocker:'',
    }));
    for (const t of o.tasks) tell(s,t.memberId,'Your task is ready to start','/workspace/orders/'+o.id);
  }
  event(s,o,'payment-adapter',p.step==='advance'?'Material advance captured':p.step==='balance'?'Balance payment captured':'Full order payment captured','',s.groups.find(g=>g.id===o.groupId)?.leaderId);
}
