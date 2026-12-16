import { z } from 'zod';
import type { Installment, Order, Payment, State } from '../../packages/shared/model.ts';
import { safeEquals, sign } from './crypto.ts';
import { activePending, event, feeOnNetCapture, id, isReady, netPaid, now, Problem, quoteOf, requireThat, tell } from './rules.ts';
import { capture } from './workflow.ts';

export function paymentConfig() {
  const adapter = process.env.PAYMENT_ADAPTER ?? 'mock';
  requireThat(adapter==='mock'||adapter==='razorpay_test','Unsupported payment adapter.',500);
  if(adapter==='razorpay_test') requireThat(process.env.RAZORPAY_KEY_ID?.startsWith('rzp_test_')&&process.env.RAZORPAY_KEY_SECRET&&process.env.RAZORPAY_WEBHOOK_SECRET,'Configure Razorpay Test Mode keys and a distinct webhook secret.',500);
  return adapter;
}
const credential = () => Buffer.from(process.env.RAZORPAY_KEY_ID+':'+process.env.RAZORPAY_KEY_SECRET).toString('base64');
async function gateway(path:string, body?:object) {
  const response=await fetch('https://api.razorpay.com/v1/'+path,{method:body?'POST':'GET',headers:{Authorization:'Basic '+credential(),'Content-Type':'application/json'},
    body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(9000)});
  requireThat(response.ok,'Razorpay Test Mode did not confirm the request.',502);
  return response.json();
}
const gatewayOrder=z.object({id:z.string().regex(/^order_[a-zA-Z0-9]+$/),amount:z.number().int(),currency:z.literal('INR')});
const gatewayPayment=z.object({id:z.string().regex(/^pay_[a-zA-Z0-9]+$/),order_id:z.string(),amount:z.number().int(),currency:z.literal('INR'),status:z.literal('captured')});
function applyGateway(s:State,o:Order,p:Payment,data:unknown) {
  const parsed=gatewayPayment.safeParse(data);
  requireThat(parsed.success&&parsed.data.order_id===p.externalOrder&&parsed.data.amount===p.amount,'Expected a captured INR payment for the exact installment.');
  if(s.orders.some(x=>x.payments.some(k=>k.externalPayment===parsed.data.id))) return;
  try {
    capture(s,o,p,parsed.data.id);
  } catch(error) {
    if(!(error instanceof Problem)||error.status!==409) throw error;
    // The signed capture is real, but it cannot activate a stale or duplicate commitment.
    const late = p.paid ? {...p,id:id()} : p;
    if(late!==p)o.payments.push(late);
    Object.assign(late,{paid:now(),externalPayment:parsed.data.id,review:error.message});
    o.refunds.push({id:id(),reason:'Captured payment needs reconciliation. '+error.message,state:'requested',reviewPaymentId:late.id,capturedAmount:late.amount});
    event(s,o,'payment-adapter','Gateway capture held for reconciliation','',o.buyerId);
    const leader=s.groups.find(g=>g.id===o.groupId)?.leaderId;
    if(leader) tell(s,leader,'Gateway capture held for reconciliation','/workspace/orders/'+o.id);
  }
}

export async function checkout(o:Order) {
  requireThat(!activePending(o),'Resolve the refund review before checkout.');
  const q=quoteOf(o);
  requireThat(q?.state==='accepted'&&q.method,'Accept a quote before paying.');
  let step:Installment;
  if(o.status==='accepted') {
    requireThat(q.expires>=now(),'This quote has expired.');
    step=q.method;
  } else {
    requireThat(o.status==='ready'&&isReady(o)&&q.method==='advance'&&netPaid(o)===q.cost.advance,'No installment is due.');
    step='balance';
  }
  const amount = step==='full'?q.cost.buyerTotal:step==='advance'?q.cost.advance:q.cost.balance;
  requireThat(amount>0&&!o.payments.some(p=>p.quoteId===q.id&&p.step===step&&p.paid&&!p.review),'Installment already captured.');
  let p=o.payments.find(x=>x.quoteId===q.id&&x.step===step&&!x.review);
  if(!p) {
    const adapter=paymentConfig();
    p={id:id(),quoteId:q.id,step,amount,adapter};
    if(adapter==='razorpay_test') {
      const result=gatewayOrder.safeParse(await gateway('orders',{amount,currency:'INR',receipt:p.id}));
      requireThat(result.success&&result.data.amount===amount,'Razorpay order amount was unexpected.',502);
      p.externalOrder=result.data.id;
    }
    o.payments.push(p);
  }
  return {id:p.id,amount:p.amount,step:p.step,adapter:p.adapter,orderId:p.externalOrder,keyId:p.adapter==='razorpay_test'?process.env.RAZORPAY_KEY_ID:undefined};
}
export const proofBody=z.object({id:z.uuid(),razorpay_order_id:z.string().max(80).optional(),razorpay_payment_id:z.string().regex(/^pay_[a-zA-Z0-9]+$/).optional(),razorpay_signature:z.string().max(80).optional(),demo:z.boolean().optional()});
export async function verify(s:State,o:Order,proof:z.infer<typeof proofBody>) {
  const p=o.payments.find(p=>p.id===proof.id);
  requireThat(p,'Unknown installment.',404);
  if(p.adapter==='mock') {
    requireThat(proof.demo===true&&paymentConfig()==='mock','Use the labeled demo checkout.');
    capture(s,o,p,'mock-'+p.id);
    return;
  }
  requireThat(paymentConfig()==='razorpay_test'&&p.externalOrder&&proof.razorpay_order_id===p.externalOrder&&proof.razorpay_payment_id&&proof.razorpay_signature,'Incomplete gateway verification.',400);
  const signed=sign(process.env.RAZORPAY_KEY_SECRET!,p.externalOrder+'|'+proof.razorpay_payment_id);
  requireThat(safeEquals(signed,proof.razorpay_signature),'Invalid Razorpay signature.',400);
  applyGateway(s,o,p,await gateway('payments/'+proof.razorpay_payment_id));
}
export async function reconcile(s:State,o:Order) {
  requireThat(paymentConfig()==='razorpay_test','Reconciliation is available with the Test Mode gateway.');
  for(const p of o.payments.filter(p=>p.externalOrder&&!p.paid)) {
    const list=z.object({items:z.array(z.unknown())}).parse(await gateway('orders/'+p.externalOrder+'/payments'));
    for(const item of list.items.filter(p=>gatewayPayment.safeParse(p).success)) applyGateway(s,o,p,item);
  }
}
export function webhook(s:State,raw:Buffer,signature:string,eventId:string) {
  requireThat(paymentConfig()==='razorpay_test'&&safeEquals(sign(process.env.RAZORPAY_WEBHOOK_SECRET!,raw),signature),'Invalid webhook signature.',400);
  requireThat(eventId.length>0&&eventId.length<160,'Webhook event ID required.',400);
  if(s.gatewayEvents.includes(eventId)) return;
  const data=z.object({event:z.string(),payload:z.object({payment:z.object({entity:z.unknown()}).optional()})}).parse(JSON.parse(raw.toString()));
  if(data.event==='payment.captured') {
    const item=gatewayPayment.parse(data.payload.payment?.entity);
    const o=s.orders.find(o=>o.payments.some(p=>p.externalOrder===item.order_id));
    const payment=o?.payments.find(p=>p.externalOrder===item.order_id);
    if(o&&payment) applyGateway(s,o,payment,item);
  }
  s.gatewayEvents.push(eventId);
}
export async function processRefund(s:State,o:Order,refundId:string,actor:string) {
  const r=o.refunds.find(x=>x.id===refundId&&['approved','submitted'].includes(x.state));
  requireThat(r?.amount&&r.amount<=(r.reviewPaymentId?r.capturedAmount??0:netPaid(o)),'Refund requires buyer agreement and sufficient captured funds.');
  const refundable=o.payments.filter(p=>p.paid&&(r.reviewPaymentId?p.id===r.reviewPaymentId:!p.review));
  if(refundable.some(p=>p.adapter==='razorpay_test')) {
    const schema=z.object({id:z.string(),status:z.string(),amount:z.number(),notes:z.union([z.record(z.string(),z.unknown()),z.array(z.unknown())]).optional()});
    let remaining=r.amount;
    const out:{id:string;status:string;amount:number}[]=[];
    for(const p of refundable.toReversed()) {
      if(remaining===0) break;
      requireThat(p.externalPayment,'Gateway payment reference is missing.');
      const plain='payments/'+p.externalPayment+'/refund';
      const list=z.object({items:z.array(schema)}).parse(await gateway('payments/'+p.externalPayment+'/refunds?count=100'));
      const prior=list.items.find(x=>!Array.isArray(x.notes)&&x.notes?.womenova_refund===r.id&&x.status!=='failed');
      const available=p.amount-list.items.filter(x=>x.status!=='failed').reduce((n,x)=>n+x.amount,0);
      const amount=prior?.amount??Math.min(available,remaining);
      if(amount<=0) continue;
      out.push(prior??schema.parse(await gateway(plain,{amount,notes:{womenova_refund:r.id}})));
      remaining-=amount;
    }
    requireThat(remaining===0,'Provider refund allocations require reconciliation.');
    r.externalIds=out.map(x=>x.id);
    if(out.some(x=>x.status!=='processed')) { r.state='submitted'; return; }
  }
  r.state='processed';
  if(!r.reviewPaymentId&&o.status==='completed') o.revenue=feeOnNetCapture(o);
  if(!r.reviewPaymentId&&netPaid(o)===0&&o.status!=='completed') o.status='cancelled';
  event(s,o,actor,'Refund processed','',o.buyerId);
}
