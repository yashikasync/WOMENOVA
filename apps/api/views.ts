import type { Cost, Group, GroupListing, Order, Profile, State } from '../../packages/shared/model.ts';
import { canAnswer, indiaDay } from '../../packages/shared/model.ts';
import { attention, buyerTotals, digitalTwin, groupKpis, memberQuality, realised } from './insights.ts';
import { paymentConfig } from './payments.ts';
import { activePending, actualRawCost, balanceDue, canOpen, catalog, closed, currentPayout, finalAccepted, finalCollected, inventory, isReady, leaderOf, netPaid, openRecovery, orderFor, otherCost, payable, plan, planPhase, price, profile, publicGroup, quality, quoteOf, recoveryNeeded, reservedCapital, settlements } from './rules.ts';

export function summary(o:Order) {
  return {id:o.id,product:o.product.name,productId:o.productId,groupId:o.groupId,date:o.date,quantity:o.quantity,status:o.status,
    produced:finalAccepted(o),collected:finalCollected(o),created:o.created, tracking:o.tracking, image:o.product.image};
}
export function earnings(s:State, actor:Profile) {
  return s.orders.flatMap(o=>{
    const contributions=o.contributions.filter(c=>c.memberId===actor.id);
    if(!contributions.length) return [];
    const p=currentPayout(o);
    return [{ orderId:o.id, product:o.product.name, contributions,
      earned:contributions.filter(c=>c.verified).reduce((n,x)=>n+x.units*x.rate,0),
      paid:p?.state==='paid'?(p.lines[actor.id]??0):0, approved:p?.state==='approved'?(p.lines[actor.id]??0):0 }];
  });
}
const groupMembers=(s:State,groupId:string)=>s.users.filter(u=>u.groupId===groupId&&u.role==='member').length;
const groupListing=(s:State,g:Group):GroupListing=>({...publicGroup(g),cover:s.products.find(p=>p.groupId===g.id&&p.published&&p.image)?.image??'',
  members:groupMembers(s,g.id),completed:s.orders.filter(o=>o.groupId===g.id&&o.status==='completed').length});
export function workspace(s:State,actor:Profile) {
  const group=s.groups.find(g=>g.id===actor.groupId);
  const orders=s.orders.filter(o=>canOpen(s,actor,o));
  const base={leader:undefined,member:undefined,buyer:undefined,attention:attention(s,actor),
    orders:orders.map(o=>({...summary(o),group:s.groups.find(g=>g.id===o.groupId)!.name,amount:actor.role==='member'?undefined:actor.role==='buyer'?(quoteOf(o)?payable(o):undefined):quoteOf(o)?.cost.base})),notifications:s.notifications.filter(n=>n.to===actor.id).toReversed().slice(0,80),
    groups:s.groups.map(g=>groupListing(s,g)),group:group?publicGroup(group):null,earnings:actor.role==='buyer'?[]:earnings(s,actor)};
  if(actor.role==='leader'&&group) {
    const twin=digitalTwin(s,group);
    return {...base,leader:{group,twin,kpis:groupKpis(s,group,twin),memberQuality:memberQuality(s,group),members:s.users.filter(u=>u.role==='member'&&u.groupId===group.id).map(profile),
      applications:s.applications.filter(x=>x.groupId===group.id).map(a=>({ ...a, applicant:profile(s.users.find(u=>u.id===a.memberId)!) })),
      products:s.products.filter(p=>p.groupId===group.id), inventory:inventory(s,group.id), quality:quality(orders),
      reservedCapital:reservedCapital(s,group.id),
      finance:orders.map(o=>({id:o.id,...settlements(o),payable:payable(o),due:closed(o)||!o.payments.some(p=>p.paid)?0:balanceDue(o),surplus:o.payments.some(p=>p.paid)&&o.status!=='cancelled'?currentPayout(o)?.surplus??realised(s,o):0,payout:currentPayout(o)?.state})),audit:s.audit.filter(a=>a.groupId===group.id).slice(-150).reverse(),
      movements:s.movements.filter(x=>x.groupId===group.id).toReversed().slice(0,100)}};
  }
  if(actor.role==='member') return {...base, member:{applications:s.applications.filter(a=>a.memberId===actor.id).toReversed(),
    invitations:orders.flatMap(o=>o.invitations.filter(i=>i.memberId===actor.id&&canAnswer(i,o.status)).map(i=>({...i,orderId:o.id,product:o.product.name,stageName:o.product.stages[i.stage].name}))),
    tasks:orders.flatMap(o=>o.tasks.filter(t=>t.memberId===actor.id).map(t=>({...t,orderId:o.id,product:o.product.name,stageName:o.product.stages[t.stage].name}))),
    delegated:!!group?.qcDelegates.includes(actor.id),verified:group?.verified[actor.id]??[]}};
  if(actor.role==='buyer') return {...base,buyer:{totals:buyerTotals(s,actor),
    payments:orders.flatMap(o=>[...o.payments.filter(p=>p.paid).map(p=>({id:p.id,orderId:o.id,product:o.product.name,kind:p.step as string,amount:p.amount,time:p.paid!,adapter:p.adapter,reference:p.externalPayment,review:!!p.review})),
      ...o.refunds.filter(r=>r.state==='processed'&&r.amount).map(r=>({id:r.id,orderId:o.id,product:o.product.name,kind:'refund',amount:-r.amount!,time:r.processedAt??o.created,adapter:o.payments.find(p=>p.paid)?.adapter??'mock' as const,reference:r.externalIds?.join(', '),review:false}))]).sort((a,b)=>b.time.localeCompare(a.time))}};
  return base;
}
const buyerCost=(c:Cost)=>({base:c.base,buyerFee:c.buyerFee,buyerTotal:c.buyerTotal,advance:c.advance,balance:c.balance,partial:c.partial});
const clientQuote=(q:Order['quotes'][number])=>({id:q.id,version:q.version,cost:buyerCost(q.cost),expires:q.expires,terms:q.terms,date:q.date,state:q.state,method:q.method});
export function orderView(s:State,actor:Profile,key:string) {
  const o=orderFor(s,actor,key);
  const g=s.groups.find(g=>g.id===o.groupId)!;
  const common={leader:undefined,buyer:undefined,member:undefined,...summary(o),group:publicGroup(g),timeline:o.timeline.filter(t=>!['Work invitations sent'].includes(t.event)), checkoutReady:isReady(o), delivery:o.delivery, messages:actor.role==='member'?[]:o.messages??[],
    next:attention(s,actor).filter(a=>a.orderId===o.id)};
  if(actor.role==='leader') {
    return {...common,leader:{order:o,feasibility:plan(s,o,planPhase(o)),
      recommendations: ['requested','planning','inviting','quoted'].includes(o.status)?plan(s,o,'preliminary',{remaining:true}).candidates:[],
      recovery:o.product.stages.map((stage,i)=>({stage:i,name:stage.name,needed:Math.max(0,recoveryNeeded(o,i)-openRecovery(o,i))})).filter(r=>o.status==='production'&&r.needed>0),
      payable:payable(o),balanceDue:balanceDue(o),otherCost:otherCost(o),realised:realised(s,o),buyer:(({name,organization,phone,location})=>({name,organization,phone,location}))(s.users.find(u=>u.id===o.buyerId)!),
      price:price(s,o,o.product.price*o.quantity),finance:settlements(o),actualRaw:actualRawCost(s,o),quality:quality([o]),inventory:inventory(s,o.groupId,o.id),
      workers:s.users.filter(u=>u.role==='member'&&u.groupId===g.id).map(u=>({id:u.id,name:u.name,verified:(g.verified[u.id]??[]).filter(x=>u.skills.includes(x))}))}};
  }
  if(actor.role==='buyer') return {...common,buyer:{address:o.address,custom:o.custom,note:o.note,budget:o.budget,quotes:o.quotes.map(clientQuote),
    paid:netPaid(o),payable:payable(o),balanceDue:balanceDue(o),minimum:o.product.minimum,
    attempts:o.payments.filter(p=>!p.paid).flatMap(p=>p.attempts??[]).map(({time,reason})=>({time,reason})).slice(-5),payments:o.payments.filter(p=>p.paid).map(({id,amount,step,paid,adapter,review})=>({id,amount,step,paid,adapter,review:!!review})),
    refunds:o.refunds,refundInReview:activePending(o),paymentAdapter:paymentConfig(),deliveryProposals:o.deliveryProposals??[],
    gatewayPending:o.payments.some(p=>p.adapter==='razorpay_test'&&!p.paid)}};
  const payout=currentPayout(o), tasks=o.tasks.filter(t=>t.memberId===actor.id), ownTaskIds=new Set(tasks.map(t=>t.id));
  const canQC=g.qcDelegates.includes(actor.id);
  return {...common, timeline:common.timeline.map(({event,time})=>({event,time,note:undefined})), member:{
    stages:o.product.stages.map(p=>p.name),invitations:o.invitations.filter(i=>i.memberId===actor.id),tasks,
    batches:o.batches.filter(b=>ownTaskIds.has(b.taskId)||canQC).map(b=>canQC?b:({...b,inspections:b.inspections.map(({reviewer:_,...i})=>i)})),
    contributions:o.contributions.filter(c=>c.memberId===actor.id),
    leaderWork:currentPayout(o)?[]:o.contributions.filter(c=>c.memberId===leaderOf(s,o)&&!c.verified), checklists:canQC?o.product.checklist:undefined,
    quality:quality([o],actor.id),
    payout:payout?.voters.includes(actor.id)?{id:payout.id,version:payout.version,state:payout.state,voters:payout.voters.length,
      approvals:Object.values(payout.votes).filter(Boolean).length,voted:payout.votes[actor.id],own:payout.lines[actor.id]??0,total:payout.total,
      dispute:payout.disputes[actor.id],disputed:Object.keys(payout.disputes).length>0}:undefined,
  }};
}
/** What a signed-in buyer or a member looking for a group may see. */
export function groupProfile(s:State,groupId:string) {
  const group=s.groups.find(g=>g.id===groupId);
  if(!group) return undefined;
  const done=s.orders.filter(o=>o.groupId===groupId&&o.status==='completed');
  return {group:publicGroup(group),members:groupMembers(s,groupId),completed:done.length,
    delivered:done.reduce((n,o)=>n+o.quantity,0),since:s.audit.find(a=>a.groupId===groupId)?.time,products:catalog(s).filter(p=>p.groupId===groupId)};
}
export function findListings(s:State, query:string, quantity=0, location='', budget=0, requiredBy?:string, customization='') {
  const words=query.toLowerCase().split(/[^\p{L}\p{M}]+/u).filter(w=>w.length>2);
  const equivalents=new Map(Object.entries({bag:['tote','jute'],bags:['tote','jute'],gift:['gifts','candle'],cloth:['linen','cotton'],जूट:['jute'],बैग:['tote','jute'],मोमबत्ती:['candle']}));
  const rows=catalog(s).filter(p=>!location||p.group.location.toLowerCase().includes(location.toLowerCase()))
    .map(p=>{
      const searchable=[p.name,p.category,p.group.name,p.group.location,p.description,p.customization,p.specs].join(' ').toLowerCase();
      const terms=words.filter(w=>searchable.includes(w)||(equivalents.get(w)??[]).some(v=>searchable.includes(v)));
      const configurationMatches=!!customization&&[p.customization,p.specs,p.description].join(' ').toLowerCase().includes(customization.toLowerCase());
      const item=s.products.find(x=>x.id===p.id)!;
      const inventoryReady=item.materials.every(m=>(inventory(s,p.groupId).find(x=>x.id===m.materialId)?.available??0)>=quantity*m.quantity);
      const base=quantity*p.price;
      const estimate=base+Math.floor((base*2+50)/100);
      const reason=(terms.length?'Matches '+terms.join(', '):'Published in '+p.category)+
        (customization?(configurationMatches?' · customization appears in the listing':' · confirm customization with the group'):'');
      return { product:p,item,score:terms.length*10+(inventoryReady?2:0)+(configurationMatches?2:0),reason,estimate,
        availability:quantity&&!inventoryReady?'Materials may need replenishment.':'Group must confirm feasibility and final pricing.',terms };
    })
    .filter(p=>(!words.length||p.terms.length>0)&&(!quantity||quantity>=p.product.minimum)&&(!budget||p.estimate<=budget))
    .sort((a,b)=>b.score-a.score).slice(0,12);
  return rows.map(({terms:_,item,...row})=>{
    if(!requiredBy||!quantity)return row;
    if(requiredBy<=indiaDay())return {...row,availability:'Choose a future delivery date for the group to assess.'};
    const forecast=plan(s,{id:'discovery-estimate',groupId:item.groupId,product:item,quantity,date:requiredBy,materialIssued:{},invitations:[],tasks:[],batches:[]},'preliminary');
    return {...row,availability:forecast.feasible?'The requested date appears feasible. Confirm with the group.':'The requested date needs revision or further confirmation.'};
  });
}
