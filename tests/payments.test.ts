import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { sign } from '../apps/api/crypto.ts';
import { checkout, processRefund, reconcile, reportFailure, verify, webhook } from '../apps/api/payments.ts';
import { netPaid, price } from '../apps/api/rules.ts';
import { seed } from '../apps/api/seed.ts';
import { mutateOrder } from '../apps/api/workflow.ts';
import { actors, memoryStore } from './helpers.ts';

// A stand-in for Razorpay's documented responses. The real gateway is checked separately with Test Mode keys.
type Json=Record<string,any>;
const realFetch=globalThis.fetch;
let gateway:{orders:Json[];payments:Json[];refunds:Json[];calls:{path:string;method:string;body?:Json;key?:string}[];down:boolean};
beforeEach(()=>{
  Object.assign(process.env,{PAYMENT_ADAPTER:'razorpay_test',RAZORPAY_KEY_ID:'rzp_test_unit',RAZORPAY_KEY_SECRET:'unit-secret',RAZORPAY_WEBHOOK_SECRET:'unit-webhook'});
  gateway={orders:[],payments:[],refunds:[],calls:[],down:false};
  globalThis.fetch=(async(url:string,init:RequestInit)=>{
    if(gateway.down) throw new TypeError('network');
    const path=String(url).replace('https://api.razorpay.com/v1/',''), body=init.body?JSON.parse(String(init.body)):undefined, key=(init.headers as Json)['X-Refund-Idempotency'];
    gateway.calls.push({path,method:init.method!,body,key});
    const send=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status});
    const [kind,ref,rest]=path.split('?')[0].split('/');
    if(kind==='orders'&&init.method==='POST'){const o={id:'order_'+(gateway.orders.length+1),...body};gateway.orders.push(o);return send(o)}
    if(kind==='orders') return send({items:gateway.payments.filter(p=>p.order_id===ref)});
    const p=gateway.payments.find(p=>p.id===ref)!;
    if(rest==='capture'){p.status='captured';return send(p)}
    if(rest==='refund'){
      const old=gateway.refunds.find(r=>r.key===key); if(old) return send(old);
      const r={id:'rfnd_'+(gateway.refunds.length+1),payment_id:ref,status:'pending',key,...body};gateway.refunds.push(r);return send(r);
    }
    if(rest==='refunds') return send({items:gateway.refunds.filter(r=>r.payment_id===ref)});
    return p?send(p):send({error:{}},400);
  }) as typeof fetch;
});
afterEach(()=>{globalThis.fetch=realFetch;process.env.PAYMENT_ADAPTER='mock'});

function accepted(method:'full'|'advance'='advance') {
  const s=seed(true),o=s.orders[0],a=actors(s);
  o.quotes.push({id:'quote-1',version:1,cost:price(s,o,5000000),terms:'Test',date:o.date,expires:new Date(Date.now()+3600000).toISOString(),state:'accepted',method,materialHold:{},invitations:[]});
  o.status='accepted';
  return {s,o,a,store:memoryStore(s),buyer:()=>({actor:a.buyer,order:o}),leader:()=>({actor:a.leader,order:o})};
}
const pay=(order:string,amount:number,status='captured',id='pay_'+(gateway.payments.length+1))=>{const p={id,order_id:order,amount,currency:'INR',status};gateway.payments.push(p);return p};
const proof=(id:string,order:string,payment:string)=>({id,razorpay_order_id:order,razorpay_payment_id:payment,razorpay_signature:sign('unit-secret',order+'|'+payment)});
const deliver=(s:ReturnType<typeof seed>,event:string,payload:Json,eventId:string)=>{const raw=Buffer.from(JSON.stringify({event,payload}));webhook(s,raw,sign('unit-webhook',raw),eventId)};

test('checkout creates one gateway order for the exact advance and reuses it on retry',async()=>{
  const {o,store,buyer}=accepted();
  const first=await checkout(store,buyer), again=await checkout(store,buyer);
  assert.equal(first.amount,2000000); assert.equal(first.orderId,'order_1'); assert.deepEqual(again,first);
  assert.equal(gateway.orders.length,1); assert.equal(gateway.orders[0].receipt,first.id);
  assert.equal(o.status,'accepted','Opening checkout pays nothing');
});
test('a gateway outage leaves no half-made checkout and the buyer can retry',async()=>{
  const {o,store,buyer}=accepted();
  gateway.down=true;
  await assert.rejects(checkout(store,buyer),/could not be reached/);
  assert.equal(o.payments.length,0);
  gateway.down=false;
  assert.equal((await checkout(store,buyer)).orderId,'order_1');
});
test('payment counts only with a valid signature and a matching captured payment',async()=>{
  const {o,store,buyer}=accepted(), c=await checkout(store,buyer), p=pay('order_1',c.amount,'authorized');
  await assert.rejects(verify(store,buyer,{...proof(c.id,'order_1',p.id),razorpay_signature:'0'.repeat(64)}),/Invalid Razorpay signature/);
  await assert.rejects(verify(store,buyer,{id:c.id,demo:true}),/Incomplete gateway verification/);
  const wrong=pay('order_1',100);
  await assert.rejects(verify(store,buyer,proof(c.id,'order_1',wrong.id)),/exact installment/);
  assert.equal(netPaid(o),0);
  await verify(store,buyer,proof(c.id,'order_1',p.id));
  assert.ok(gateway.calls.some(x=>x.path==='payments/pay_1/capture'&&x.body?.amount===c.amount),'Authorised payments are captured');
  await verify(store,buyer,proof(c.id,'order_1',p.id));
  assert.equal(netPaid(o),c.amount); assert.equal(o.status,'production');
});
test('failed attempts are recorded once and never block a later success',async()=>{
  const {s,o,store,buyer}=accepted(), c=await checkout(store,buyer);
  await reportFailure(store,buyer,{id:c.id,reason:'Card declined',paymentId:'pay_1'});
  deliver(s,'payment.failed',{payment:{entity:{...pay('order_1',c.amount,'failed'),error_description:'Card declined'}}},'evt-1');
  assert.equal(o.payments[0].attempts?.length,1); assert.equal(netPaid(o),0);
  deliver(s,'order.paid',{payment:{entity:pay('order_1',c.amount)},order:{entity:{}}},'evt-2');
  deliver(s,'order.paid',{payment:{entity:gateway.payments[1]},order:{entity:{}}},'evt-2');
  deliver(s,'payment.captured',{payment:{entity:gateway.payments[1]}},'evt-3');
  assert.equal(netPaid(o),c.amount); assert.equal(o.payments.length,1);
});
test('an abandoned checkout is reconciled before closing, and money that arrives later goes to review',async()=>{
  const {s,o,a,store,buyer}=accepted();
  const c=await checkout(store,buyer);
  assert.throws(()=>mutateOrder(s,a.buyer,o.id,{action:'close',reason:'Changed plans'}),/Check the Razorpay payment status/);
  await reconcile(store,buyer);
  mutateOrder(s,a.buyer,o.id,{action:'close',reason:'Changed plans'});
  assert.equal(o.status,'cancelled');
  deliver(s,'payment.captured',{payment:{entity:pay('order_1',c.amount)}},'evt-late');
  assert.equal(o.status,'cancelled'); assert.equal(netPaid(o),0);
  assert.equal(o.refunds[0].capturedAmount,c.amount); assert.ok(o.refunds[0].reviewPaymentId);
});
test('reconciliation finds a payment whose browser confirmation was lost',async()=>{
  const {o,store,buyer}=accepted('full'), c=await checkout(store,buyer);
  pay('order_1',c.amount,'failed'); pay('order_1',c.amount,'authorized');
  assert.equal((await reconcile(store,buyer)).captured,1);
  assert.equal(netPaid(o),5100000); assert.equal(o.status,'production');
});
test('a refund uses one idempotent request, waits for the gateway and survives a failure',async()=>{
  const {s,o,a,store,buyer,leader}=accepted('full'), c=await checkout(store,buyer);
  await verify(store,buyer,proof(c.id,'order_1',pay('order_1',c.amount).id));
  mutateOrder(s,a.buyer,o.id,{action:'refundRequest',reason:'Event cancelled'});
  mutateOrder(s,a.leader,o.id,{action:'refundApprove',refundId:o.refunds[0].id,amount:c.amount,incurred:0,notes:'Full refund'});
  mutateOrder(s,a.buyer,o.id,{action:'refundConsent',refundId:o.refunds[0].id,approve:true});
  const r=o.refunds[0];
  assert.equal((await processRefund(store,leader,r.id)).status,'submitted');
  await processRefund(store,leader,r.id);
  assert.equal(gateway.refunds.length,1); assert.match(gateway.calls.find(x=>x.key)!.key!,/^[A-Za-z0-9_-]{10,}$/);
  assert.equal(netPaid(o),c.amount,'Submitted is not refunded');
  gateway.refunds[0].status='failed';
  deliver(s,'refund.failed',{refund:{entity:gateway.refunds[0]}},'evt-f');
  assert.equal(r.state,'approved'); assert.match(r.failure!,/Try it again/);
  await processRefund(store,leader,r.id);
  assert.equal(gateway.refunds.length,2,'A new attempt uses a new key');
  gateway.refunds[1].status='processed';
  deliver(s,'refund.processed',{refund:{entity:gateway.refunds[1]}},'evt-p');
  assert.equal(r.state,'processed'); assert.equal(netPaid(o),0); assert.equal(o.status,'cancelled');
});
test('a simulated payment can fail and be retried, and is always labelled as simulated',async()=>{
  process.env.PAYMENT_ADAPTER='mock';
  const {o,store,buyer}=accepted(), c=await checkout(store,buyer);
  assert.equal(c.adapter,'mock'); assert.equal(c.orderId,undefined);
  assert.equal((await verify(store,buyer,{id:c.id,demo:true,fail:true})).status,'failed');
  assert.equal(o.status,'accepted'); assert.equal(o.payments[0].attempts?.[0].reason,'Simulated decline');
  assert.equal((await verify(store,buyer,{id:c.id,demo:true})).status,'captured');
  assert.equal(o.payments[0].adapter,'mock'); assert.equal(gateway.calls.length,0);
});
