import { z } from 'zod';
import type { Installment, Order, Payment, PaymentAttempt, Profile, Refund, State } from '../../packages/shared/model.ts';
import { safeEquals, sign } from './crypto.ts';
import { paymentShape, razorpay, refundShape } from './razorpay.ts';
import type { GatewayPayment, GatewayRefund } from './razorpay.ts';
import { activePending, balanceDue, closed, event, feeOnNetCapture, id, isReady, leaderOf, log, netPaid, now, Problem, quoteOf, requireThat, tell } from './rules.ts';
import type { Store } from './store.ts';
import { capture } from './workflow.ts';

/** Finds the order again inside each transaction and repeats the role check. */
export type Access = (state: State) => { actor?: Profile; order: Order };

export function paymentConfig() {
  const adapter = process.env.PAYMENT_ADAPTER || 'mock';
  requireThat(adapter==='mock'||adapter==='razorpay_test','Unsupported payment adapter.',500);
  if(adapter==='razorpay_test') requireThat(process.env.RAZORPAY_KEY_ID?.startsWith('rzp_test_')&&process.env.RAZORPAY_KEY_SECRET,'Configure a Razorpay Test Mode key ID (rzp_test_…) and secret.',500);
  return adapter;
}

function recordAttempt(p:Payment, source:PaymentAttempt['source'], reason:string, externalPayment?:string) {
  if(p.paid||(externalPayment&&p.attempts?.some(a=>a.externalPayment===externalPayment))) return false;
  (p.attempts??=[]).push({time:now(),source,reason:reason.slice(0,200),externalPayment});
  if(p.attempts.length>20) p.attempts.shift();
  return true;
}
function applyGateway(s:State,o:Order,p:Payment,data:GatewayPayment) {
  requireThat(data.status==='captured'&&data.currency==='INR'&&data.order_id===p.externalOrder&&data.amount===p.amount,'Expected a captured INR payment for the exact installment.');
  if(s.orders.some(x=>x.payments.some(k=>k.externalPayment===data.id))) return;
  try {
    capture(s,o,p,data.id);
  } catch(error) {
    if(!(error instanceof Problem)||error.status!==409) throw error;
    // The capture is real, but it cannot activate a stale or duplicate commitment.
    const late = p.paid ? {...p,id:id()} : p;
    if(late!==p)o.payments.push(late);
    Object.assign(late,{paid:now(),externalPayment:data.id,review:error.message});
    o.refunds.push({id:id(),reason:'Captured payment needs reconciliation. '+error.message,state:'requested',reviewPaymentId:late.id,capturedAmount:late.amount});
    event(s,o,'payment-adapter','Gateway capture held for reconciliation','',o.buyerId);
    tell(s,leaderOf(s,o),'Gateway capture held for reconciliation','/workspace/orders/'+o.id);
  }
}

/** The installment that is due now, calculated only from stored records. */
export function installment(o:Order):{step:Installment;amount:number;quoteId:string} {
  requireThat(!closed(o),'This order is closed.');
  requireThat(!activePending(o),'Resolve the refund review before checkout.');
  const q=quoteOf(o);
  requireThat(q?.state==='accepted'&&q.method,'Accept a quote before paying.');
  if(o.status==='accepted') {
    requireThat(q.expires>=now(),'This quote has expired.');
    return {step:q.method,amount:q.method==='full'?q.cost.buyerTotal:q.cost.advance,quoteId:q.id};
  }
  requireThat(o.status==='ready'&&isReady(o)&&q.method==='advance'&&balanceDue(o)>0,'No installment is due.');
  return {step:'balance',amount:balanceDue(o),quoteId:q.id};
}
const checkoutView=(p:Payment)=>({id:p.id,amount:p.amount,step:p.step,adapter:p.adapter,orderId:p.externalOrder,keyId:p.adapter==='razorpay_test'?process.env.RAZORPAY_KEY_ID:undefined});

/** Prepare in the database, create the gateway order without holding a lock, then save its ID. */
export async function checkout(store:Store, access:Access) {
  const prepared=await store.write(s=>{
    const {order:o}=access(s), due=installment(o), adapter=paymentConfig();
    const open=o.payments.find(p=>!p.paid&&!p.review&&p.adapter===adapter&&p.quoteId===due.quoteId&&p.step===due.step&&p.amount===due.amount);
    if(open&&(adapter==='mock'||open.externalOrder)) return {view:checkoutView(open),create:false};
    if(open) {
      requireThat(Date.now()-Date.parse(open.created??'1970-01-01')>20000,'Checkout is being prepared. Try again in a moment.');
      o.payments=o.payments.filter(p=>p!==open);
    }
    const p:Payment={id:id(),...due,adapter,created:now()};
    o.payments.push(p);
    return {view:checkoutView(p),create:adapter==='razorpay_test'};
  });
  if(!prepared.create) return prepared.view;
  const {id:paymentId,amount}=prepared.view;
  let external:string;
  try {
    const result=await razorpay.createOrder(amount,paymentId);
    requireThat(result.amount===amount,'Razorpay order amount was unexpected.',502);
    external=result.id;
  } catch(error) {
    await store.write(s=>{const {order:o}=access(s);o.payments=o.payments.filter(p=>p.id!==paymentId||p.externalOrder)});
    throw error;
  }
  return store.write(s=>{
    const p=access(s).order.payments.find(p=>p.id===paymentId);
    requireThat(p,'Checkout expired. Start the payment again.');
    p.externalOrder=external;
    return checkoutView(p);
  });
}

export const proofBody=z.object({id:z.uuid(),razorpay_order_id:z.string().max(80).optional(),razorpay_payment_id:z.string().regex(/^pay_[a-zA-Z0-9]+$/).optional(),razorpay_signature:z.string().max(80).optional(),
  demo:z.boolean().optional(),fail:z.boolean().optional()});
export async function verify(store:Store, access:Access, proof:z.infer<typeof proofBody>) {
  const find=(s:State)=>{
    const {order}=access(s), p=order.payments.find(p=>p.id===proof.id);
    requireThat(p,'Unknown installment.',404);
    return {order,p};
  };
  const saved=await store.read(s=>{const {p}=find(s);return {adapter:p.adapter,externalOrder:p.externalOrder,amount:p.amount}});
  if(saved.adapter==='mock') {
    requireThat(proof.demo===true&&paymentConfig()==='mock','Use the labeled demo checkout.');
    return store.write(s=>{
      const {order,p}=find(s);
      if(!proof.fail){capture(s,order,p,'mock-'+p.id);return {status:'captured' as const}}
      requireThat(!p.paid,'This installment is already paid.');
      recordAttempt(p,'checkout','Simulated decline');
      log(s,'payment-adapter','Payment attempt failed','Simulated decline',order.groupId,order.id);
      return {status:'failed' as const};
    });
  }
  requireThat(paymentConfig()==='razorpay_test'&&saved.externalOrder&&proof.razorpay_order_id===saved.externalOrder&&proof.razorpay_payment_id&&proof.razorpay_signature,'Incomplete gateway verification.',400);
  requireThat(safeEquals(sign(process.env.RAZORPAY_KEY_SECRET!,saved.externalOrder+'|'+proof.razorpay_payment_id),proof.razorpay_signature),'Invalid Razorpay signature.',400);
  let result=await razorpay.payment(proof.razorpay_payment_id);
  if(result.status==='authorized') result=await razorpay.capture(result.id,saved.amount);
  await store.write(s=>{const {order,p}=find(s);applyGateway(s,order,p,result)});
  return {status:'captured' as const};
}

export const failureBody=z.object({id:z.uuid(),reason:z.string().trim().min(1).max(200),paymentId:z.string().regex(/^pay_[a-zA-Z0-9]+$/).optional()});
/** The browser reports a failed attempt for the record. It never changes what is owed or paid. */
export const reportFailure=(store:Store, access:Access, body:z.infer<typeof failureBody>)=>store.write(s=>{
  const {order}=access(s), p=order.payments.find(p=>p.id===body.id);
  requireThat(p,'Unknown installment.',404);
  if(recordAttempt(p,'checkout',body.reason,body.paymentId)) log(s,'payment-adapter','Payment attempt failed',body.reason,order.groupId,order.id);
  return {ok:true};
});

/** Asks Razorpay what happened to unfinished checkouts and submitted refunds. */
export async function reconcile(store:Store, access:Access) {
  requireThat(paymentConfig()==='razorpay_test','Reconciliation is available with the Test Mode gateway.');
  const open=await store.read(s=>{
    const {order:o}=access(s);
    return {payments:o.payments.filter(p=>p.externalOrder&&!p.paid).map(p=>({id:p.id,externalOrder:p.externalOrder!,amount:p.amount,payableNow:payableNow(o,p)})),
      refunds:o.refunds.filter(r=>r.state==='submitted').map(r=>({id:r.id,payments:o.payments.filter(p=>p.externalPayment&&p.adapter==='razorpay_test').map(p=>p.externalPayment!)}))};
  });
  let captured=0;
  for(const p of open.payments) {
    const results=await razorpay.payments(p.externalOrder);
    for(const [index,item] of results.entries()) {
      // Capture an authorised payment only while the order can still use it. Otherwise Razorpay releases it.
      if(item.status==='authorized'&&p.payableNow&&item.amount===p.amount&&!results.some(x=>x.status==='captured')) results[index]=await razorpay.capture(item.id,p.amount);
    }
    await store.write(s=>{
      const {order:o}=access(s), current=o.payments.find(x=>x.id===p.id);
      if(!current) return;
      current.checkedAt=now();
      for(const item of results.filter(x=>x.status==='failed')) recordAttempt(current,'reconcile',item.error_description??'Payment failed',item.id);
      for(const item of results.filter(x=>x.status==='captured')){applyGateway(s,o,current,item);captured++}
    });
  }
  for(const r of open.refunds) {
    const found=(await Promise.all(r.payments.map(razorpay.refunds))).flat();
    await store.write(s=>{const {order}=access(s);for(const item of found) applyRefund(s,order,item)});
  }
  return {checked:open.payments.length+open.refunds.length,captured};
}
function payableNow(o:Order,p:Payment) {
  try {const due=installment(o);return due.quoteId===p.quoteId&&due.step===p.step&&due.amount===p.amount} catch {return false}
}

export function webhook(s:State,raw:Buffer,signature:string,eventId:string) {
  const secret=process.env.RAZORPAY_WEBHOOK_SECRET;
  requireThat(paymentConfig()==='razorpay_test'&&secret&&safeEquals(sign(secret,raw),signature),'Invalid webhook signature.',400);
  requireThat(eventId.length>0&&eventId.length<160,'Webhook event ID required.',400);
  if(s.gatewayEvents.includes(eventId)) return;
  const entity=z.object({entity:z.unknown()}).optional();
  const data=z.object({event:z.string(),payload:z.object({payment:entity,refund:entity})}).parse(JSON.parse(raw.toString()));
  if(['payment.captured','order.paid','payment.failed'].includes(data.event)) {
    const item=paymentShape.parse(data.payload.payment?.entity);
    const o=item.order_id?s.orders.find(o=>o.payments.some(p=>p.externalOrder===item.order_id)):undefined;
    const p=o?.payments.find(p=>p.externalOrder===item.order_id);
    if(o&&p&&data.event==='payment.failed') {
      if(recordAttempt(p,'webhook',item.error_description??'Payment failed',item.id)) log(s,'payment-adapter','Payment attempt failed',item.error_description??'',o.groupId,o.id);
    } else if(o&&p) applyGateway(s,o,p,item);
  }
  if(['refund.processed','refund.failed'].includes(data.event)) {
    const item=refundShape.parse(data.payload.refund?.entity);
    const o=s.orders.find(o=>o.payments.some(p=>p.externalPayment&&p.externalPayment===item.payment_id));
    if(o) applyRefund(s,o,item);
  }
  s.gatewayEvents.push(eventId);
}

const refundTag=(item:GatewayRefund)=>item.notes&&!Array.isArray(item.notes)?item.notes.womenova_refund:undefined;
function finishRefund(s:State,o:Order,r:Refund,actor:string) {
  r.state='processed'; r.processedAt=now(); delete r.failure;
  if(!r.reviewPaymentId&&o.status==='completed') o.revenue=feeOnNetCapture(o);
  if(!r.reviewPaymentId&&netPaid(o)===0&&o.status!=='completed') o.status='cancelled';
  event(s,o,actor,'Refund processed','',o.buyerId);
}
/** Razorpay settles refunds later, in any order, and may repeat an update. */
function applyRefund(s:State,o:Order,item:GatewayRefund) {
  const r=o.refunds.find(r=>['approved','submitted'].includes(r.state)&&(r.externalIds?.includes(item.id)||refundTag(item)===r.id));
  if(!r) return;
  if(item.status==='failed') {
    if(r.failedIds?.includes(item.id)) return;
    (r.failedIds??=[]).push(item.id);
    r.externalIds=r.externalIds?.filter(x=>x!==item.id);
    r.state='approved'; r.failure='Razorpay could not complete this refund. Try it again.';
    event(s,o,'payment-adapter','Refund failed at the gateway','',leaderOf(s,o));
    return;
  }
  if(item.status!=='processed'||r.settledIds?.includes(item.id)) return;
  (r.settledIds??=[]).push(item.id);
  if(r.state==='submitted'&&r.externalIds?.every(x=>r.settledIds!.includes(x))) finishRefund(s,o,r,'payment-adapter');
}
export async function processRefund(store:Store, access:Access, refundId:string) {
  const find=(s:State)=>{
    const {actor,order:o}=access(s), r=o.refunds.find(x=>x.id===refundId);
    if(r?.state==='processed') return {actor,o,r,done:true};
    requireThat(r?.amount&&['approved','submitted'].includes(r.state)&&r.amount<=(r.reviewPaymentId?r.capturedAmount??0:netPaid(o)),'Refund requires buyer agreement and sufficient captured funds.');
    return {actor,o,r,done:false};
  };
  const work=await store.read(s=>{
    const {o,r,done}=find(s);
    const sources=o.payments.filter(p=>p.paid&&(r.reviewPaymentId?p.id===r.reviewPaymentId:!p.review)).toReversed();
    return {done,amount:r.amount!,failures:r.failedIds?.length??0,gateway:sources.some(p=>p.adapter==='razorpay_test'),sources:sources.map(p=>({external:p.externalPayment,amount:p.amount}))};
  });
  if(work.done) return {status:'processed' as const};
  const results:GatewayRefund[]=[];
  if(work.gateway) {
    requireThat(paymentConfig()==='razorpay_test','Turn on Razorpay Test Mode to refund this payment.');
    let remaining=work.amount;
    for(const source of work.sources) {
      if(remaining===0) break;
      requireThat(source.external,'Gateway payment reference is missing.');
      const existing=(await razorpay.refunds(source.external)).filter(x=>x.status!=='failed');
      const prior=existing.find(x=>refundTag(x)===refundId);
      const amount=prior?.amount??Math.min(source.amount-existing.reduce((n,x)=>n+x.amount,0),remaining);
      if(amount<=0) continue;
      // The same key and amount return the same refund, so a repeated click or a lost answer cannot pay twice.
      results.push(prior??await razorpay.refund(source.external,amount,refundId,(refundId+'-'+source.external+'-'+work.failures).slice(-80)));
      remaining-=amount;
    }
    requireThat(remaining===0,'Provider refund allocations require reconciliation.');
  }
  return store.write(s=>{
    const {actor,o,r,done}=find(s);
    if(done) return {status:'processed' as const};
    if(!work.gateway){finishRefund(s,o,r,actor?.id??'payment-adapter');return {status:'processed' as const}}
    r.externalIds=results.map(x=>x.id); r.state='submitted'; delete r.failure;
    r.settledIds=[...new Set([...(r.settledIds??[]),...results.filter(x=>x.status==='processed').map(x=>x.id)])];
    if(r.externalIds.every(x=>r.settledIds!.includes(x))) finishRefund(s,o,r,actor?.id??'payment-adapter');
    return {status:r.state as 'processed'|'submitted'};
  });
}

/** Webhooks cannot reach a local computer, so the server also checks unfinished gateway work itself. */
export async function sweep(store:Store) {
  if(paymentConfig()!=='razorpay_test') return;
  const since=new Date(Date.now()-86400000).toISOString();
  const waiting=await store.read(s=>s.orders.filter(o=>o.refunds.some(r=>r.state==='submitted')||
    o.payments.some(p=>p.externalOrder&&!p.paid&&(p.created??'')>since)).slice(0,10).map(o=>o.id));
  for(const orderId of waiting) {
    try {await reconcile(store,s=>({order:s.orders.find(o=>o.id===orderId)!}))}
    catch(error) {console.error('Payment check failed',error instanceof Problem?error.message:'Unknown')}
  }
}
