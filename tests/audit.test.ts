import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createStore } from '../apps/api/store.ts';
import { assistant } from '../apps/api/assistant.ts';
import { seed } from '../apps/api/seed.ts';
import { digest, sign } from '../apps/api/crypto.ts';
import { webhook } from '../apps/api/payments.ts';
import { actualRawCost, catalog, feeOnNetCapture, inventory, netPaid, plan, price, profile, quality, reservedCapital, settlements, weightedUnitCost } from '../apps/api/rules.ts';
import { mutateOrder } from '../apps/api/workflow.ts';
import { findListings, orderView } from '../apps/api/views.ts';
import { indiaDay, inDays } from '../packages/shared/model.ts';
import type { Order, Payment, Quote, State } from '../packages/shared/model.ts';

delete process.env.GEMINI_API_KEY;

function actors(s:State) {
  return Object.fromEntries(s.users.map(u=>[u.id,profile(u)]));
}
function offered(s:State,o:Order):Quote {
  const q={id:'quote-'+o.id,version:1,cost:price(s,o,o.product.price*o.quantity),date:o.date,
    expires:new Date(Date.now()+3600000).toISOString(),state:'offered' as const,terms:'audit only',materialHold:{'mat-gulmohar':o.quantity},invitations:[]};
  o.quotes.push(q);
  return q;
}
test('available working capital and material holds exclude commitments and release on expiry',()=>{
  const s=seed(true),a=s.orders[0],b={...structuredClone(a),id:'second-order'};
  s.orders.push(b);
  const q=offered(s,a);
  assert.equal(q.cost.availableCapital,3000000);
  assert.equal(q.cost.advanceCapital,2000000);
  assert.equal(reservedCapital(s,a.groupId,b.id),2000000);
  assert.equal(inventory(s,a.groupId,b.id)[0].available,700);
  const estimate=price(s,b,5000000);
  assert.equal(estimate.availableCapital,1000000);
  assert.equal(estimate.partial,false);
  assert.equal(estimate.fullFunding,true);
  q.expires=new Date(Date.now()-1).toISOString();
  assert.equal(price(s,b,5000000).partial,true);
  assert.equal(inventory(s,a.groupId,b.id)[0].available,1200);
});
test('a counteroffer does not become a task, replan preserves outstanding invitations',()=>{
  const s=seed(true),o=s.orders[0],a=actors(s);
  mutateOrder(s,a.leader,o.id,{action:'invite'});
  const first=o.invitations[0],second=o.invitations[1];
  mutateOrder(s,a[first.memberId],o.id,{action:'respond',invitationId:first.id,response:'counter',units:25});
  assert.equal(o.tasks.length,0);
  assert.equal(plan(s,o,'confirmed').feasible,false);
  assert.throws(()=>mutateOrder(structuredClone(s),a.leader,o.id,{action:'invite'}),/No additional/);
  assert.equal(o.invitations.find(i=>i.id===second.id)!.state,'pending');
  mutateOrder(s,a.leader,o.id,{action:'inviteOne',memberId:first.memberId,stage:0,units:25,start:first.start,end:first.end});
  assert.equal(o.invitations.find(i=>i.id===first.id)!.state,'withdrawn');
  assert.equal(o.invitations.at(-1)!.units,25);
});
test('recommendations use recent paid opportunity and a what-if never changes live records',()=>{
  const s=seed(true),o=s.orders[0];
  const prior={...structuredClone(o),id:'prior-paid-order',status:'completed' as const};
  prior.payouts.push({id:'prior-payout',version:1,state:'paid',voters:['leader','gul-member-2'],
    votes:{leader:true,'gul-member-2':true},lines:{'gul-member-2':120000},disputes:{},total:120000,surplus:0,settledAt:new Date().toISOString()});
  s.orders.push(prior);
  const before=JSON.stringify(s);
  const result=plan(s,o,'preliminary');
  const members=result.candidates.map(c=>c.memberId);
  assert.ok(members.indexOf('member')>=0&&members.indexOf('member')<members.indexOf('gul-member-2'));
  const alternative=plan(s,o,'preliminary',{quantity:10000,absent:'member',delay:5});
  assert.equal(alternative.feasible,false);
  assert.ok(alternative.shortage.length>0);
  assert.ok(!alternative.candidates.some(c=>c.memberId==='member'));
  assert.equal(JSON.stringify(s),before);
});
test('role projections hide private fields and public catalog publishes only enabled records',()=>{
  const s=seed(true),o=s.orders[0],a=actors(s);
  o.timeline.push({event:'Buyer modified notes',note:'fictional confidential notes',time:new Date().toISOString()});
  mutateOrder(s,a.leader,o.id,{action:'invite'});
  const member=a[o.invitations[0].memberId],view=orderView(s,member,o.id);
  assert.ok(view.member);
  assert.equal(view.timeline.some(x=>x.note!==undefined),false);
  assert.equal('buyer' in view&&!!view.buyer,false);
  assert.throws(()=>orderView(s,a['leader-sutra'],o.id),/not found/);
  s.products[0].published=false;
  const listings=catalog(s);
  assert.ok(!listings.some(p=>p.id===o.productId));
  assert.equal(listings.some(p=>'materials' in p||'joinCode' in p.group),false);
});
test('public Hindi discovery honors the all-in budget and qualifies date estimates',()=>{
  const s=seed(true), date=inDays(indiaDay(),21);
  assert.deepEqual(findListings(s,'जूट बैग',500,'Jaipur',5099999,date),[]);
  const [match]=findListings(s,'जूट बैग',500,'Jaipur',5100000,date,'branded labels');
  assert.equal(match.product.id,'prod-gulmohar');
  assert.equal(match.estimate,5100000);
  assert.match(match.availability,/appears feasible/);
  assert.match(match.reason,/customization appears/);
  assert.equal('materials' in match.product,false);
  assert.deepEqual(findListings(s,'constructor'),[]);
});
test('quality rate and recurring defect data use actual physical inspections',()=>{
  const o=seed(true).orders[0];
  const record={id:'inspection',reviewer:'leader',source:'initial' as const,accepted:3,rework:2,rejected:0,defect:'Loose seam',time:new Date().toISOString(),checks:[]};
  o.batches.push({id:'audit-batch',taskId:'audit-task',stage:0,quantity:5,accepted:3,pending:0,rework:2,rejected:0,collected:0,inspections:[record],time:record.time,note:''});
  assert.deepEqual(quality([o]).defects,[['Loose seam',2]]);
  assert.equal(quality([o]).firstPass,0.6);
  assert.deepEqual(quality([o]).history,[{date:indiaDay(new Date(record.time)),inspected:5,accepted:3,rework:2,rejected:0}]);
});
test('a leader can correct inspection quantities before downstream use, with original results and compensation traceable',()=>{
  const s=seed(true),o=s.orders[0],a=actors(s);
  o.status='production';
  o.tasks.push({id:'qc-task',memberId:'member',stage:0,rate:2600,units:10,done:10,version:0,start:indiaDay(),end:o.date,blocker:''});
  o.batches.push({id:'qc-batch',taskId:'qc-task',stage:0,quantity:10,accepted:0,pending:10,rework:0,rejected:0,collected:0,inspections:[],time:new Date().toISOString(),note:''});
  mutateOrder(s,a.leader,o.id,{action:'inspect',batchId:'qc-batch',source:'initial',accepted:8,rework:2,rejected:0,defect:'Fictional seam',checks:o.product.checklist});
  const inspection=o.batches[0].inspections[0],contribution=o.contributions[0];
  const correction={action:'correctInspection' as const,batchId:'qc-batch',inspectionId:inspection.id,accepted:9,rework:1,rejected:0,defect:'Fictional seam',reason:'Recount on the worktable'};
  assert.throws(()=>mutateOrder(s,a.member,o.id,correction),/Leader access/);
  assert.throws(()=>mutateOrder(s,a.leader,o.id,{...correction,accepted:10}),/sample size/);
  mutateOrder(s,a.leader,o.id,correction);
  assert.equal(o.batches[0].accepted,9);
  assert.equal(contribution.units,9);assert.equal(contribution.rate,2600);
  assert.equal(inspection.corrections?.[0].before.accepted,8);
  assert.equal(inspection.corrections?.[0].after.accepted,9);
  assert.ok(s.audit.some(e=>e.event==='Physical inspection corrected'));
  mutateOrder(s,a.member,o.id,{action:'submitRework',batchId:'qc-batch',units:1,note:'',syncKey:'rework-fixture'});
  assert.throws(()=>mutateOrder(s,a.leader,o.id,correction),/used for rework/);
});
test('completion uses its issued material price even after receiving higher-priced stock',()=>{
  const s=seed(true),o=s.orders[0],a=actors(s), material=s.materials[0];
  o.status='production';
  o.tasks.push({id:'material-task',memberId:'member',stage:0,rate:2600,units:5,done:0,version:0,start:indiaDay(),end:o.date,blocker:''});
  mutateOrder(s,a.leader,o.id,{action:'issue',materialId:material.id,quantity:10,note:'First issued cost'});
  assert.equal(weightedUnitCost(10,4000,10,6000),5000);
  material.price=6000;
  mutateOrder(s,a.member,o.id,{action:'progress',taskId:'material-task',units:5,note:'',blocker:'',version:0,syncKey:'consumption-fixture'});
  assert.equal(actualRawCost(s,o),20000);
  assert.equal(s.movements.find(m=>m.kind==='consume')?.unitCost,4000);
  mutateOrder(s,a.leader,o.id,{action:'returnMaterial',materialId:material.id,quantity:5,note:'Unused'});
  assert.equal(s.movements.find(m=>m.kind==='return')?.unitCost,4000);
  assert.throws(()=>mutateOrder(s,a.leader,o.id,{action:'returnMaterial',materialId:material.id,quantity:1,note:'Already used'}),/unconsumed/);
});
test('the promise engine accounts for the same equipment booked by another order',()=>{
  const s=seed(true),o=s.orders[0],g=s.groups[0];
  o.quantity=50;
  const start=inDays(indiaDay(),1),end=inDays(indiaDay(),6);
  const other={...structuredClone(o),id:'occupied-machine',status:'production' as const};
  other.tasks.push({id:'equipment-task',memberId:'gul-member-2',stage:0,rate:2600,units:50,done:0,version:0,start,end,blocker:''});
  s.orders.push(other);
  g.equipmentCapacity={'Sewing machine':1};
  const constrained=plan(s,o,'preliminary');
  assert.ok(constrained.candidates[0].start>end);
  g.equipmentCapacity={'Sewing machine':2};
  const expanded=plan(s,o,'preliminary');
  assert.ok(expanded.candidates[0].start<=end);
  assert.ok(expanded.date<constrained.date);
});
test('voice proposes explicit member actions and leaves all writes to confirmed API calls',async()=>{
  const s=seed(true),o=s.orders[0],a=actors(s);
  mutateOrder(s,a.leader,o.id,{action:'invite'});
  const i=o.invitations.find(i=>i.memberId==='member')!;
  const get=(q:string)=>assistant(s,a.member,{orderId:o.id,language:'hi',query:q});
  const p=(await get('काम स्वीकार करें')).proposal;
  assert.equal(p?.action,'respond');assert.equal(i.state,'pending');
  assert.equal((await get('How can I accept work?')).proposal,undefined);
  o.status='production';
  o.tasks.push({id:'voice-task',memberId:'member',stage:0,units:10,done:0,rate:2600,version:0,start:indiaDay(),end:o.date,blocker:''});
  const change=(await get('प्रगति ४')).proposal;
  assert.ok(change?.action==='progress'&&change.units===4);
  const blocker=(await get('रुकावट: कपड़ा नहीं मिला')).proposal;
  assert.ok(blocker?.action==='progress'&&blocker.blocker==='कपड़ा नहीं मिला');
  assert.equal(o.tasks[0].done,0);
});
test('persisted requests, sessions and audit rows survive reopening an on-disk database',async()=>{
  await mkdir(resolve('.data'),{recursive:true});
  const path=await mkdtemp(resolve('.data/audit-persistence-'));
  let store=await createStore({path,seedDemo:true});
  const requestId=await store.write(s=>{
    const a=actors(s);
    const o=s.orders[0];
    mutateOrder(s,a.leader,o.id,{action:'invite'});
    s.sessions.push({hash:digest('audit-fixture'),userId:a.leader.id,expires:Date.now()+60000});
    return o.id;
  });
  await store.close();
  store=await createStore({path,seedDemo:false});
  try {
    await store.read(s=>{
      assert.equal(s.orders.find(o=>o.id===requestId)?.invitations.length,10);
      assert.ok(s.audit.some(x=>x.orderId===requestId&&x.event==='Work invitations sent'));
      assert.ok(s.sessions.some(x=>x.hash===digest('audit-fixture')));
    });
  } finally {await store.close()}
});
test('signed Razorpay-shaped fixtures reject mismatches, dedupe delivery and quarantine late exact captures',()=>{
  const prior={...process.env};
  process.env.PAYMENT_ADAPTER='razorpay_test';
  process.env.RAZORPAY_KEY_ID='rzp_test_local_fixture';
  process.env.RAZORPAY_KEY_SECRET='unusable-provider-fixture';
  process.env.RAZORPAY_WEBHOOK_SECRET='unusable-signature-fixture';
  try {
    const s=seed(true),o=s.orders[0],q=offered(s,o);
    o.status='accepted';q.state='accepted';q.method='advance';
    const payment:Payment={id:'payment-audit',quoteId:q.id,step:'advance',amount:q.cost.raw,adapter:'razorpay_test',externalOrder:'order_Audit01'};
    o.payments.push(payment);
    const payload=(amount:number,paymentId:string)=>Buffer.from(JSON.stringify({event:'payment.captured',payload:{
      payment:{entity:{id:paymentId,order_id:payment.externalOrder,amount,currency:'INR',status:'captured'}},
    }}));
    const deliver=(raw:Buffer,event:string)=>webhook(s,raw,sign(process.env.RAZORPAY_WEBHOOK_SECRET!,raw),event);
    const correct=payload(payment.amount,'pay_Audit01');
    assert.throws(()=>webhook(s,correct,'invalid-signature','audit-1'),/Invalid webhook signature/);
    assert.throws(()=>deliver(payload(payment.amount-1,'pay_Audit01'),'audit-1'),/exact installment/);
    assert.equal(o.status,'accepted');
    assert.equal(s.gatewayEvents.length,0);
    deliver(correct,'audit-1');
    deliver(correct,'audit-1');
    deliver(correct,'audit-replay');
    assert.equal(netPaid(o),payment.amount);
    assert.equal(o.status,'production');
    deliver(payload(payment.amount,'pay_Audit02'),'audit-overcapture');
    assert.equal(netPaid(o),payment.amount);
    assert.equal(settlements(o).inReconciliation,payment.amount);
    assert.equal(o.refunds[0].capturedAmount,payment.amount);
    const late:Order={...structuredClone(o),id:'late-order',status:'accepted',payments:[],refunds:[]};
    const lateQuote=late.quotes[0];
    lateQuote.expires=new Date(Date.now()-1000).toISOString();
    const pending={...payment,id:'late-payment',externalPayment:undefined,paid:undefined,externalOrder:'order_LateAudit'};
    late.payments.push(pending);
    s.orders.push(late);
    const raw=Buffer.from(JSON.stringify({event:'payment.captured',payload:{payment:{entity:{id:'pay_LateAudit',order_id:'order_LateAudit',amount:payment.amount,currency:'INR',status:'captured'}}}}));
    deliver(raw,'late-event');
    assert.equal(late.status,'accepted');
    assert.equal(netPaid(late),0);
    assert.equal(settlements(late).inReconciliation,payment.amount);
  } finally {
    for(const key of ['PAYMENT_ADAPTER','RAZORPAY_KEY_ID','RAZORPAY_KEY_SECRET','RAZORPAY_WEBHOOK_SECRET']){
      if(prior[key]===undefined)delete process.env[key];else process.env[key]=prior[key];
    }
  }
});
test('delivery revision requires buyer consent and preserves work dates',()=>{
  const s=seed(true),o=s.orders[0],a=actors(s);
  o.status='production';
  const old=o.date, proposed=inDays(o.date,7);
  mutateOrder(s,a.leader,o.id,{action:'proposeDelivery',date:proposed,reason:'Fictional supply delay'});
  const proposal=o.deliveryProposals![0];
  assert.equal(o.date,old);
  assert.throws(()=>mutateOrder(s,a.leader,o.id,{action:'respondDelivery',proposalId:proposal.id,approve:true}),/Buyer access/);
  mutateOrder(s,a.buyer,o.id,{action:'respondDelivery',proposalId:proposal.id,approve:true});
  assert.equal(o.date,proposed);
  assert.equal(proposal.state,'accepted');
});
test('production handoff needs the original member, replacement consent and leader approval',()=>{
  const s=seed(true),o=s.orders[0],a=actors(s);
  const start=inDays(indiaDay(),1),end=inDays(indiaDay(),5);
  const task={id:'handoff-task',stage:0,memberId:a.member.id,units:50,done:20,version:0,rate:2600,start,end,blocker:''};
  o.status='production';o.tasks.push(task);
  const offer={action:'inviteReplacement' as const,taskId:task.id,memberId:'gul-member-2',units:15,start,end};
  assert.throws(()=>mutateOrder(s,a.leader,o.id,offer),/original handoff/);
  mutateOrder(s,a.member,o.id,{action:'requestHandoff',taskId:task.id,units:15,reason:'Fictional absence'});
  mutateOrder(s,a.leader,o.id,offer);
  const invitation=o.invitations.at(-1)!;
  const approve={action:'approveReplacement' as const,invitationId:invitation.id};
  assert.throws(()=>mutateOrder(s,a.leader,o.id,approve),/consent/);
  mutateOrder(s,a['gul-member-2'],o.id,{action:'respond',invitationId:invitation.id,response:'accepted'});
  assert.equal(o.tasks.length,1);
  mutateOrder(s,a.leader,o.id,approve);
  assert.deepEqual(o.tasks.map(t=>[t.units,t.done,t.rate]),[[35,20,2600],[15,0,2600]]);
  assert.equal(o.tasks[0].version,1);
  assert.throws(()=>mutateOrder(s,a.leader,o.id,approve),/consent/);
});
test('a support correction replaces payout votes while the original proposal remains auditable',()=>{
  const s=seed(true),o=s.orders[0],a=actors(s),q=offered(s,o);
  o.status='completed';
  o.payments.push({id:'support-fixture',quoteId:q.id,adapter:'mock',step:'full',amount:q.cost.buyerTotal,paid:new Date().toISOString()});
  o.contributions.push({id:'support-line',memberId:'member',description:'Packing',units:1,rate:10000,source:'packing-ref',verified:true});
  mutateOrder(s,a.leader,o.id,{action:'payout'});
  const old=o.payouts[0];
  mutateOrder(s,a.leader,o.id,{action:'vote',payoutId:old.id,approve:true});
  mutateOrder(s,a.member,o.id,{action:'dispute',payoutId:old.id,reason:'Fictional wage discrepancy'});
  mutateOrder(s,a.leader,o.id,{action:'correctContribution',contributionId:'support-line',units:2,rate:10000,reason:'Verified group log'});
  const revised=o.payouts.at(-1)!;
  assert.equal(revised.version,2);assert.equal(revised.total,20000);
  assert.deepEqual(revised.votes,{});assert.ok(revised.disputes.member);
  assert.ok(old.votes.leader);assert.equal(old.total,10000);
  mutateOrder(s,a.leader,o.id,{action:'resolveDispute',payoutId:revised.id,memberId:'member',note:'Agreed correction'});
  assert.equal(o.payouts.at(-1)?.version,3);assert.deepEqual(o.payouts.at(-1)?.disputes,{});
  assert.equal(s.audit.filter(entry=>entry.event==='Support contribution corrected').length,1);
});
test('fees stay reserved before fulfillment and are computed on net eligible captures after refunds',()=>{
  const s=seed(true),o=s.orders[0],q=offered(s,o);
  const paid=new Date().toISOString();
  o.payments.push({id:'p',quoteId:q.id,adapter:'mock',step:'full',amount:q.cost.buyerTotal,paid});
  assert.equal(settlements(o).feeReserve,250000);
  assert.equal(settlements(o).recognized,0);
  o.status='completed';
  o.revenue=feeOnNetCapture(o);
  assert.equal(o.revenue,250000);
  o.refunds.push({id:'refund',reason:'audit',state:'processed',amount:2550000});
  assert.equal(feeOnNetCapture(o),125000);
  assert.equal(settlements(o).shgAllocation,2425000);
});
