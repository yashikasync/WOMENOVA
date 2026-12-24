import { canAnswer, dayLabel, indiaDay, inDays, money, singular } from '../../packages/shared/model.ts';
import type { Attention, Group, Kpis, Order, Profile, State, Twin } from '../../packages/shared/model.ts';
import { activePending, attempted, balanceDue, closed, currentPayout, equipmentBookings, finalAccepted, inventory, isReady, openHours, openRecovery, paceOf, payable, plan, quality,
  quoteOf, recentPaid, recoveryNeeded, reservedCapital, settlements, actualRawCost, otherCost, shipped, unitsPerHour } from './rules.ts';

const total = (values: number[]) => values.reduce((a,b)=>a+b,0);
const weekday = (day: string) => new Date(day+'T00:00:00Z').getUTCDay();
const path = (o: Order) => '/workspace/orders/'+o.id;
const order = (o: Order, level: Attention['level'], code: string, en: string, hi: string): Attention =>
  ({id:o.id+':'+code,level,text:{en:singular(en),hi:singular(hi)},link:path(o),orderId:o.id});

/** The operating picture of one group: people, equipment, stock and money, recalculated on every read. */
export function digitalTwin(s: State, group: Group): Twin {
  const today=indiaDay(), members=s.users.filter(u=>u.role==='member'&&u.groupId===group.id);
  const orders=s.orders.filter(o=>o.groupId===group.id&&!closed(o)&&!shipped(o));
  const paid=recentPaid(s,group.id);
  const horizon=Array.from({length:14},(_,i)=>inDays(today,i));
  const booked=new Map(horizon.map(day=>[day,0]));
  for(const o of orders) for(const task of o.tasks.filter(t=>t.done<t.units)) {
    const worker=members.find(m=>m.id===task.memberId);
    if(!worker) continue;
    const hours=(task.units-task.done)/unitsPerHour(group,worker.id,o.product.stages[task.stage]);
    // Late work is expected from today onwards, at the member's own daily hours.
    const from=task.start>today?task.start:today, to=task.end>=from?task.end:inDays(from,13);
    const days:string[]=[];
    for(let day=from;day<=to;day=inDays(day,1)) if(worker.days.includes(weekday(day))) days.push(day);
    for(const day of days) if(booked.has(day)) booked.set(day,booked.get(day)!+Math.min(worker.hours,hours/days.length));
  }
  const status:Order['status'][]=['requested','planning','inviting','quoted','accepted','production','ready','dispatched','delivered'];
  const value=(o:Order)=>quoteOf(o)?.cost.base??o.product.price*o.quantity;
  return {
    days:horizon.map(date=>({date,hours:total(members.filter(m=>m.days.includes(weekday(date))).map(m=>m.hours)),booked:Math.round(booked.get(date)!*10)/10})),
    members:members.map(m=>({id:m.id,name:m.name,hours:m.hours,days:m.days,skills:(group.verified[m.id]??[]).map(skill=>({skill,pace:paceOf(group,m.id,skill)})),
      openHours:openHours(s,group,m.id),weekHours:m.hours*m.days.length,recentPaid:paid.get(m.id)??0,tasks:total(orders.map(o=>o.tasks.filter(t=>t.memberId===m.id&&t.done<t.units).length))})),
    equipment:group.equipment.map(name=>({name,slots:group.equipmentCapacity?.[name]??null,peak:Math.max(0,...horizon.map(day=>equipmentBookings(orders,name,day)))})),
    materials:inventory(s,group.id).map(m=>{
      const incoming=total(s.movements.filter(x=>x.materialId===m.id&&x.kind==='planned'&&(x.expected??'')>=today)
        .map(x=>Math.max(0,x.quantity-total(s.movements.filter(r=>r.procurementId===x.id&&r.kind==='receipt').map(r=>r.quantity)))));
      return {id:m.id,name:m.name,unit:m.unit,stock:m.stock,reserved:m.reserved,available:m.available,incoming,short:m.unallocated+incoming<=0};
    }),
    capital:{total:group.capital,reserved:reservedCapital(s,group.id),free:Math.max(0,group.capital-reservedCapital(s,group.id))},
    pipeline:status.map(st=>{const list=s.orders.filter(o=>o.groupId===group.id&&o.status===st);return {status:st,count:list.length,value:total(list.map(value))}}),
    updated:new Date().toISOString(),
  };
}
export function groupKpis(s: State, group: Group, twin: Twin): Kpis {
  const orders=s.orders.filter(o=>o.groupId===group.id), open=orders.filter(o=>!closed(o)), making=orders.filter(o=>o.status==='production');
  const record=quality(orders), week=twin.days.slice(0,7), hours=total(week.map(d=>d.hours));
  return {openOrders:open.length,openValue:total(open.map(o=>quoteOf(o)?.cost.base??o.product.price*o.quantity)),
    unitsInProduction:total(making.map(o=>o.quantity)),unitsDone:total(making.map(finalAccepted)),
    onTime:record.completedTasks?record.onTimeTasks/record.completedTasks:null,firstPass:record.firstPass,
    awaitingInspection:total(making.flatMap(o=>o.batches.map(b=>b.pending+(b.reworkSubmitted??0)))),
    balancesDue:total(open.filter(o=>o.payments.some(p=>p.paid)).map(balanceDue)),
    earnedSurplus:total(orders.filter(o=>o.status==='completed').map(o=>currentPayout(o)?.surplus??realised(s,o))),
    load:hours?total(week.map(d=>d.booked))/hours:null};
}
/** What the group keeps after actual materials, other costs and verified work. */
export const realised=(s:State,o:Order)=>settlements(o).shgAllocation-actualRawCost(s,o)-otherCost(o).amount-total(o.contributions.filter(c=>c.verified).map(c=>c.units*c.rate));

const units=(n:number,kind='')=>n+' '+kind+(n===1?'unit':'units');
function leaderAttention(s: State, group: Group): Attention[] {
  const list:Attention[]=[], today=indiaDay(), soon=new Date(Date.now()+12*3600000).toISOString(), current=new Date().toISOString();
  const name=(id:string)=>s.users.find(u=>u.id===id)?.name??'Member';
  const waiting=s.applications.filter(a=>a.groupId===group.id&&a.status==='pending').length;
  if(waiting) list.push({id:'applications',level:'action',text:{en:waiting+(waiting===1?' person has':' people have')+' asked to join your group.',hi:waiting+' लोगों ने समूह में शामिल होने का अनुरोध किया है।'},link:'/workspace/members'});
  for(const o of s.orders.filter(o=>o.groupId===group.id&&(!closed(o)||o.status==='completed'))) {
    const what=o.product.name, q=quoteOf(o), add=(level:Attention['level'],code:string,en:string,hi:string)=>list.push(order(o,level,code,what+': '+en,what+': '+hi));
    if(o.refunds.some(r=>r.state==='requested'&&!r.resolution)) add('urgent','refund','a refund request needs your answer.','रिफ़ंड अनुरोध पर आपका जवाब चाहिए।');
    if(o.refunds.some(r=>r.state==='approved')) add('urgent','refund-pay','an agreed refund is waiting to be processed.','सहमत रिफ़ंड भेजना बाकी है।');
    if(o.refunds.some(r=>r.reviewPaymentId&&r.state!=='processed')) add('urgent','review','a payment needs reconciliation.','एक भुगतान का मिलान बाकी है।');
    if(o.status==='requested') add('action','new','new request for '+o.quantity+' units, due '+dayLabel(o.date)+'.',o.quantity+' इकाइयों का नया अनुरोध, तारीख '+dayLabel(o.date,'hi')+'।');
    if(o.status==='planning') add('action','plan','review the changes and plan the work again.','बदलाव देखें और काम की योजना फिर बनाएं।');
    if(o.status==='inviting') {
      const counters=o.invitations.filter(i=>i.state==='counter'&&i.expires>current).length, pending=o.invitations.filter(i=>i.state==='pending'&&i.expires>current).length;
      if(counters) add('action','counter',counters+(counters===1?' member offered to do fewer units.':' members offered to do fewer units.'),counters+' सदस्य के नए प्रस्ताव पर जवाब दें।');
      else if(!pending) {
        const ready=plan(s,o,'confirmed').feasible;
        if(ready) add('action','quote','members have agreed. You can send the quote.','सदस्यों ने सहमति दी है। अब कोटेशन भेजें।');
        else add('action','consent','more member consent is needed before a quote.','कोटेशन से पहले और सदस्यों की सहमति चाहिए।');
      } else add('info','waiting','waiting for '+pending+(pending===1?' member to reply.':' members to reply.'),pending+' सदस्यों के जवाब बाकी हैं।');
    }
    if(o.status==='quoted'&&q&&q.expires>current&&q.expires<soon) add('action','expiry','the quote expires soon and the buyer has not answered.','कोटेशन जल्द समाप्त होगा और खरीदार ने जवाब नहीं दिया है।');
    if(['quoted','accepted'].includes(o.status)&&q&&q.expires<=current&&!o.payments.some(p=>p.paid)) add('action','expired','the quote has expired. Plan the work again.','कोटेशन समाप्त हो गया है। काम की योजना फिर बनाएं।');
    if(o.status==='production') {
      for(const t of o.tasks.filter(t=>t.blocker&&t.done<t.units)) add('urgent','blocked-'+t.id,name(t.memberId)+' reported a problem: '+t.blocker,name(t.memberId)+' ने समस्या बताई: '+t.blocker);
      const late=o.tasks.filter(t=>t.done<t.units&&t.end<today);
      if(late.length) add('urgent','late',late.length+(late.length===1?' task is':' tasks are')+' past the end date.',late.length+' कामों की अंतिम तारीख निकल चुकी है।');
      o.product.stages.forEach((stage,i)=>{
        const need=recoveryNeeded(o,i)-openRecovery(o,i);
        if(need>0) add('urgent','recovery-'+i,stage.name+' needs '+units(need,'replacement ')+' after rejections.',stage.name+' में अस्वीकृति के बाद '+need+' इकाइयाँ फिर बनानी हैं।');
      });
      if(o.invitations.some(i=>(i.fromTaskId||i.recovery)&&i.state==='accepted'&&!i.activatedTaskId&&i.expires>current)) add('action','activate','a member accepted replacement work. Approve it to start.','सदस्य ने बदले का काम स्वीकार किया है। शुरू करने के लिए मंज़ूरी दें।');
      if(o.tasks.some(t=>t.handoff)) add('action','handoff','a member asked to hand over part of their work.','एक सदस्य ने काम का हिस्सा सौंपने को कहा है।');
      const inspect=total(o.batches.map(b=>b.pending+(b.reworkSubmitted??0)));
      if(inspect) add('action','inspect',units(inspect)+(inspect===1?' is':' are')+' waiting for a quality check.',inspect+' इकाइयों की गुणवत्ता जाँच बाकी है।');
      if(o.product.materials.some(b=>(o.materialIssued[b.materialId]??0)<=b.quantity*attempted(o,0))&&o.tasks.some(t=>t.stage===0&&t.done<t.units)) add('action','issue','issue raw material so work can continue.','काम जारी रखने के लिए कच्चा माल दें।');
      const collect=total(o.batches.filter(b=>b.stage===o.product.stages.length-1).map(b=>b.accepted-b.collected));
      if(collect) add('info','collect',units(collect,'accepted ')+(collect===1?' is':' are')+' ready to collect.',collect+' स्वीकृत इकाइयाँ इकट्ठा करने के लिए तैयार हैं।');
      const forecast=plan(s,o,'rolling');
      if(forecast.unscheduled>0) add('urgent','uncovered',units(forecast.unscheduled)+' cannot be made under the agreed work plan.',forecast.unscheduled+' इकाइयाँ तय योजना में नहीं आ रहीं।');
      else if(forecast.date>o.date) add('urgent','risk','likely to be ready on '+dayLabel(forecast.date)+', after the promised '+dayLabel(o.date)+'.','वादा '+dayLabel(o.date,'hi')+' का है, पर काम '+dayLabel(forecast.date,'hi')+' तक पूरा होने का अनुमान है।');
    }
    if(o.status==='ready'&&!activePending(o)) {
      if(balanceDue(o)>0) add('info','balance','waiting for the buyer to pay '+money(balanceDue(o))+' before dispatch.','डिस्पैच से पहले खरीदार से '+money(balanceDue(o),'hi')+' मिलना बाकी है।');
      else if(isReady(o)) add('action','dispatch','fully paid and checked. Send it to the courier.','पूरा भुगतान और जाँच हो चुकी है। अब डिस्पैच करें।');
    }
    if(o.status==='dispatched') add('info','deliver','record the delivery when the courier confirms it.','कूरियर से पुष्टि होने पर डिलीवरी दर्ज करें।');
    if(o.status==='delivered'&&o.delivery&&o.delivery.confirmBy<=current) add('action','close','the buyer’s confirmation time is over. You can close the order.','खरीदार की पुष्टि का समय पूरा हो गया। आप ऑर्डर बंद कर सकती हैं।');
    const unverified=o.contributions.filter(c=>!c.verified&&c.memberId!==group.leaderId).length;
    if(unverified) add('action','verify',unverified+(unverified===1?' support work entry needs':' support work entries need')+' checking.',unverified+' सहायता कार्य प्रविष्टियाँ जाँचनी हैं।');
    if(o.status==='completed'&&!activePending(o)) {
      const p=currentPayout(o);
      if(!p&&o.contributions.length) add('action','payout','open the payout for group review.','समूह की समीक्षा के लिए भुगतान प्रस्ताव खोलें।');
      if(p?.state==='review'&&Object.keys(p.disputes).length) add('urgent','dispute','a member disputed the payout.','एक सदस्य ने भुगतान पर आपत्ति की है।');
      else if(p?.state==='review'&&!(group.leaderId in p.votes)) add('action','vote','your vote on the payout is needed.','भुगतान पर आपका मत चाहिए।');
      if(p?.state==='approved') add('action','settle','the group approved the payout. Record it as paid.','समूह ने भुगतान मंज़ूर किया है। इसे दर्ज करें।');
    }
  }
  return list;
}
function buyerAttention(s: State, actor: Profile): Attention[] {
  const list:Attention[]=[], current=new Date().toISOString();
  for(const o of s.orders.filter(o=>o.buyerId===actor.id&&!closed(o))) {
    const what=o.product.name, q=quoteOf(o), add=(level:Attention['level'],code:string,en:string,hi:string)=>list.push(order(o,level,code,what+': '+en,what+': '+hi));
    if(o.refunds.some(r=>r.state==='requested'&&r.resolution)) add('action','refund','answer the refund offer.','रिफ़ंड प्रस्ताव पर जवाब दें।');
    if(o.deliveryProposals?.some(d=>d.state==='pending')) add('action','date','the group proposed a new delivery date.','समूह ने नई डिलीवरी तारीख का प्रस्ताव दिया है।');
    if(o.status==='quoted'&&q?.state==='offered'&&q.expires>current) add('action','quote','a quote of '+money(q.cost.buyerTotal)+' is waiting for your answer.',money(q.cost.buyerTotal,'hi')+' का कोटेशन आपके जवाब की प्रतीक्षा में है।');
    if(o.status==='accepted'&&q&&q.expires>current) add('action','pay','pay '+money(q.method==='full'?q.cost.buyerTotal:q.cost.advance)+' to start production.','काम शुरू करने के लिए '+money(q.method==='full'?q.cost.buyerTotal:q.cost.advance,'hi')+' का भुगतान करें।');
    if(o.status==='ready'&&balanceDue(o)>0&&!activePending(o)) add('action','balance','goods passed the quality check. Pay the balance of '+money(balanceDue(o))+' for dispatch.','सामान जाँच में सही पाया गया। डिस्पैच के लिए बाकी '+money(balanceDue(o),'hi')+' दें।');
    if(o.status==='delivered') add('action','confirm','the group says this was delivered. Please confirm.','समूह के अनुसार डिलीवरी हो चुकी है। कृपया पुष्टि करें।');
  }
  return list;
}
function memberAttention(s: State, actor: Profile): Attention[] {
  const list:Attention[]=[], current=new Date().toISOString(), today=indiaDay(), group=s.groups.find(g=>g.id===actor.groupId);
  if(!group) return list;
  for(const o of s.orders.filter(o=>o.groupId===group.id&&(!closed(o)||o.status==='completed'))) {
    const what=o.product.name, add=(level:Attention['level'],code:string,en:string,hi:string)=>list.push(order(o,level,code,what+': '+en,what+': '+hi));
    const invite=o.invitations.find(i=>i.memberId===actor.id&&canAnswer(i,o.status));
    if(invite) add('action','invite','you are invited to make '+units(invite.units)+'.','आपको '+invite.units+' इकाइयाँ बनाने का निमंत्रण मिला है।');
    if(o.status==='production') {
      for(const t of o.tasks.filter(t=>t.memberId===actor.id&&t.done<t.units&&t.end<=today)) add('urgent','due-'+t.id,units(t.units-t.done)+(t.units-t.done===1?' is':' are')+' due now.',(t.units-t.done)+' इकाइयाँ अभी पूरी करनी हैं।');
      const rework=total(o.batches.filter(b=>o.tasks.some(t=>t.id===b.taskId&&t.memberId===actor.id)).map(b=>b.rework-(b.reworkSubmitted??0)));
      if(rework) add('action','rework',units(rework)+(rework===1?' needs':' need')+' rework.',rework+' इकाइयों में सुधार करना है।');
      const inspect=group.qcDelegates.includes(actor.id)?total(o.batches.filter(b=>o.tasks.find(t=>t.id===b.taskId)?.memberId!==actor.id).map(b=>b.pending+(b.reworkSubmitted??0))):0;
      if(inspect) add('action','inspect',units(inspect)+(inspect===1?' is':' are')+' waiting for your quality check.',inspect+' इकाइयों की जाँच आपको करनी है।');
    }
    if(!currentPayout(o)&&o.contributions.some(c=>!c.verified&&c.memberId===group.leaderId)) add('action','verify','check the work recorded by your leader.','लीडर द्वारा दर्ज काम की जाँच करें।');
    const p=currentPayout(o);
    if(p?.state==='review'&&p.voters.includes(actor.id)&&!(actor.id in p.votes)) add('action','vote','review the payout and vote.','भुगतान प्रस्ताव देखें और मत दें।');
  }
  return list;
}
const rank={urgent:0,action:1,info:2};
export function attention(s: State, actor: Profile): Attention[] {
  const group=s.groups.find(g=>g.id===actor.groupId);
  const list=actor.role==='buyer'?buyerAttention(s,actor):actor.role==='leader'&&group?leaderAttention(s,group):memberAttention(s,actor);
  return list.sort((a,b)=>rank[a.level]-rank[b.level]);
}
/** Per-member quality for the leader. Shows facts and training needs, never a ranking. */
export function memberQuality(s: State, group: Group) {
  const orders=s.orders.filter(o=>o.groupId===group.id);
  return s.users.filter(u=>u.role==='member'&&u.groupId===group.id).map(u=>{
    const q=quality(orders,u.id);
    return {id:u.id,name:u.name,units:q.firstUnits,firstPass:q.firstPass,rework:q.rework,onTime:q.onTimeTasks,completed:q.completedTasks,topDefect:q.defects[0]?.[0]??null};
  }).filter(x=>x.units>0||x.completed>0);
}
export const buyerTotals=(s:State,actor:Profile)=>{
  const own=s.orders.filter(o=>o.buyerId===actor.id), open=own.filter(o=>!closed(o));
  return {active:open.length,making:open.filter(o=>o.status==='production').length,
    toPay:total(open.filter(o=>['accepted','ready'].includes(o.status)&&!activePending(o)).map(o=>o.status==='ready'?balanceDue(o):quoteOf(o)?.method==='full'?quoteOf(o)!.cost.buyerTotal:quoteOf(o)?.cost.advance??0)),
    spent:total(own.map(o=>o.payments.some(p=>p.paid)?payable(o)-balanceDue(o):0))};
};
