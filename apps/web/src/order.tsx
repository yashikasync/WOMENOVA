import { useContext, useEffect, useState } from 'react';
import { ArrowLeft, CreditCard, Sparkles } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { indiaDay, inDays, money } from '../../../packages/shared/model.ts';
import type { Batch, Cost, Feasibility, Order, Profile, Refund, Task } from '../../../packages/shared/model.ts';
import type { orderView } from '../../api/views.ts';
import { api, currency, err, num, string } from './api.ts';
import { Area, Badge, Button, Choice, Empty, ErrorText, Field, Form, Loading, Locale, PageTitle, Panel, ReadAloud, Status, useL, useResource } from './ui.tsx';
import { Assistant, deleteDraft, getDraft, saveDraft } from './voice.tsx';
import type { Draft, SupportDraft } from './voice.tsx';

type View=ReturnType<typeof orderView>;
type Subject={perform:(a:string,data?:object)=>Promise<unknown>;user:Profile;orderId:string;refresh:()=>Promise<void>};
type Buyer=NonNullable<View['buyer']>;
type Leader=NonNullable<View['leader']>;
type Member=NonNullable<View['member']>;
const labelDay=(d:string)=>new Date(d).toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium'});
const planning=(s:Order['status'])=>['requested','planning','inviting','quoted'].includes(s);

export function OrderPage({user,reloadDesk}:{user:Profile;reloadDesk:()=>Promise<void>}){
  const {id:orderId=''}=useParams(), [showAssistant,show]=useState(false),t=useL();
  const {data,error,reload}=useResource(()=>api<View>('/orders/'+orderId),[orderId],12000);
  async function refresh(){await Promise.all([reload(),reloadDesk()])}
  const perform=async(action:string,data:object={})=>{let r;try{r=await api('/orders/'+orderId+'/action',{action,...data})}finally{await refresh()}return r};
  const props={perform,user,orderId,refresh};
  if(!data)return <><Link className="back" to="/workspace/orders"><ArrowLeft size={16}/>{t('Back to orders')}</Link><ErrorText message={error}/>{!error&&<Loading/>}</>;
  return <><Link className="back" to="/workspace/orders"><ArrowLeft size={16}/>{t('Back to orders')}</Link><ErrorText message={error}/>
    <PageTitle name={data.product} description={data.group.name+' · '+data.quantity+' '+t('Units')+' · '+labelDay(data.date)} aside={<Status value={data.status}/>}/>
    <div className="action-row page-actions"><Button variant="secondary" onClick={()=>show(v=>!v)}><Sparkles size={17}/>{t('Assistant')}</Button></div>
    {showAssistant&&<Panel title="Voice and text assistant"><Assistant orderId={orderId} refresh={refresh}/></Panel>}
    {data.buyer&&<BuyerOrder {...props} data={data.buyer} status={data.status} tracking={data.tracking} units={{accepted:data.produced,collected:data.collected,total:data.quantity}}/>}
    {data.leader&&<LeaderOrder {...props} data={data.leader}/>}
    {data.member&&<MemberOrder {...props} data={data.member} status={data.status}/>}
    <Panel title="Order timeline"><div className="timeline">{data.timeline.slice().reverse().map((i,index)=><div key={index}><span className="timeline-dot"/><div><strong>{i.event}</strong>{i.note&&<p>{i.note}</p>}<small>{labelDay(i.time)}</small></div></div>)}</div></Panel>
  </>;
}
function DataPairs({data}:{data:[string,React.ReactNode][]}){const t=useL();return <dl className="details">{data.map(([k,v])=><div key={k}><dt>{t(k)}</dt><dd>{v}</dd></div>)}</dl>}
function BuyerOrder({data,status,tracking,units,...s}:Subject&{data:Buyer;status:Order['status'];tracking?:Order['tracking'];units:{accepted:number;collected:number;total:number}}){
  const t=useL();
  const q=data.quotes.at(-1),c=q?.cost,canPay=!!q&&((status==='accepted'&&q.expires>new Date().toISOString())||(status==='ready'&&q.method==='advance'&&data.paid===c?.advance))&&!data.refundInReview;
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  async function start() {
    setError('');setBusy(true);
    try{
      const payment=await api<{id:string;amount:number;adapter:string;keyId?:string;orderId?:string}>('/orders/'+s.orderId+'/checkout',{});
      if(payment.adapter==='mock'){
        if(confirm('Simulated test checkout for '+money(payment.amount)+'. No funds are moved.')) await api('/orders/'+s.orderId+'/verify',{id:payment.id,demo:true});
        await s.refresh();return;
      }
      await razorpay();
      const Widget=(window as unknown as {Razorpay: new(options:Record<string,unknown>)=>{open:()=>void}}).Razorpay;
      new Widget({key:payment.keyId,amount:payment.amount,currency:'INR',order_id:payment.orderId,name:'Womenova Test Mode',
        handler:async(proof:object)=>{try{await api('/orders/'+s.orderId+'/verify',{...proof,id:payment.id});await s.refresh()}catch(e){setError(err(e))}},
        theme:{color:'#39245c'},modal:{ondismiss:()=>void s.refresh()},
      }).open();
    }catch(e){setError(err(e))}finally{setBusy(false)}
  }
  return <>
    <Panel title="Bulk request"><DataPairs data={[[ 'Delivery address', data.address ],['Customization',data.custom||'Standard listing'],['Budget',data.budget?money(data.budget):'Open'],['Notes',data.note||'—']]}/>
    {planning(status)&&<details><summary>Update request details</summary><Form submit="Send request update" onSubmit={f=>s.perform('amendRequest',{date:string(f,'date'),address:string(f,'address'),custom:string(f,'custom'),note:string(f,'note')})}>
      <div className="form-grid"><Field label="Delivery date" name="date" type="date" min={inDays(indiaDay(),1)} required/><Field label="Delivery address" name="address" defaultValue={data.address} required/></div><Area label="Customization" name="custom" defaultValue={data.custom}/><Area label="Notes" name="note" defaultValue={data.note}/></Form></details>}</Panel>
    {q&&c&&<Panel title={'Quote v'+q.version} sub={'Valid until '+new Date(q.expires).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})} aside={<Status value={q.state}/>}>
      <DataPairs data={[[ 'Base price',money(c.base)],['Buyer service fee (2%)',money(c.buyerFee)],['Total payable',money(c.buyerTotal)],['Delivery commitment',labelDay(q.date)],['Terms',q.terms],['Paid',money(data.paid)],...(c.partial?([['Raw material advance',money(c.advance)],['Balance after QC',money(c.balance)]] as [string,string][]):[])]}/>
      {status==='quoted'&&q.state==='offered'&&<><Form submit="Accept quote" onSubmit={f=>s.perform('accept',{quoteId:q.id,method:string(f,'method')})}><Choice label="Payment option" name="method"><option value="full">Full prepaid · {money(c.buyerTotal)}</option>{c.partial&&<option value="advance">Raw material advance {money(c.advance)} + balance {money(c.balance)}</option>}</Choice></Form>
        <details><summary>Request a revision</summary><Form submit="Send revision request" variant="secondary" onSubmit={f=>s.perform('revise',{message:string(f,'message')})}><Area label="Message" name="message" required/></Form></details></>}
      {canPay&&<div className="action-row"><Button onClick={()=>void start()} disabled={busy}><CreditCard size={18}/> {t(status==='ready'?'Pay balance':'Open test checkout')}</Button></div>}
      {data.gatewayPending&&<Form submit="Reconcile Razorpay test payment" variant="quiet" onSubmit={async()=>{await api('/orders/'+s.orderId+'/reconcile',{});await s.refresh()}}/>}
      <ErrorText message={error}/>
      {data.quotes.length>1&&<details><summary>Quote history</summary>{data.quotes.toReversed().map(v=><div className="list-row" key={v.id}><strong>v{v.version} · {money(v.cost.buyerTotal)}</strong><Status value={v.state}/></div>)}</details>}
    </Panel>}
    {!!data.payments.length&&<Panel title="Payment receipts">{data.payments.map(p=><div className="list-row" key={p.id}><div><strong>{money(p.amount)} · {p.step}</strong><small>{p.id}</small></div><Badge>{p.review?'Razorpay capture under review':p.adapter==='mock'?'Simulated payment':'Razorpay test capture'}</Badge></div>)}</Panel>}
    {['production','ready','dispatched','completed'].includes(status)&&<Panel title="Production and quality"><DataPairs data={[
      [t('Units accepted after inspection'),units.accepted+' / '+units.total],[t('Units ready for dispatch'),units.collected+' / '+units.total],
    ]}/></Panel>}
    {!!data.deliveryProposals.length&&<Panel title="Delivery changes">{data.deliveryProposals.toReversed().map(d=><div className="record" key={d.id}><p><strong>{labelDay(d.date)}</strong> · {d.reason} <Status value={d.state}/></p>
      {d.state==='pending'&&<div className="action-row"><Form submit="Accept new delivery date" onSubmit={()=>s.perform('respondDelivery',{proposalId:d.id,approve:true})}/>
        <Form submit="Decline new delivery date" variant="secondary" onSubmit={()=>s.perform('respondDelivery',{proposalId:d.id,approve:false})}/></div>}</div>)}</Panel>}
    {tracking&&<Panel title="Delivery tracking" sub="External courier · demo record"><DataPairs data={[[ 'Carrier',tracking.carrier],['Tracking reference',tracking.code]]}/>
      {status==='dispatched'&&<Form submit="Confirm delivery" onSubmit={()=>s.perform('delivery')}/>}</Panel>}
    <Refunds {...s} refunds={data.refunds} paid={data.paid} role="buyer" status={status} gatewayPending={data.gatewayPending}/>
  </>;
}
let checkoutScript:Promise<void>|undefined;
function razorpay(){
  if((window as unknown as {Razorpay?:unknown}).Razorpay)return Promise.resolve();
  checkoutScript??=new Promise<void>((resolve,reject)=>{
    const sc=document.createElement('script');sc.src='https://checkout.razorpay.com/v1/checkout.js';sc.async=true;
    sc.onload=()=>resolve();sc.onerror=()=>{checkoutScript=undefined;sc.remove();reject(new Error('Could not load Razorpay Test Mode Checkout.'))};document.head.appendChild(sc);
  });
  return checkoutScript;
}

function LeaderOrder({data,...s}:Subject&{data:Leader}){
  const t=useL();
  const o=data.order,phase=o.status,quote=o.quotes.at(-1),isPlanning=planning(phase)||(phase==='accepted'&&!!quote&&quote.expires<=new Date().toISOString()&&!o.payments.some(p=>p.paid));
  const [estimate,setEstimate]=useState<{plan:Feasibility;cost:Cost}>();
  const [scenario,setScenario]=useState<{plan:Feasibility;cost:Cost}>();
  const [tab,setTab]=useState('operations');
  const production=['production','ready','dispatched','completed'].includes(phase);
  return <>
    <div className="tabs" aria-label="Order sections">{[['operations','Operations'],['finance','Finance & payout'],['simulation','What-if simulator']].map(([id,title])=><Button key={id} onClick={()=>setTab(id)} aria-pressed={id===tab} variant={id===tab?'selected':'quiet'}>{t(title)}</Button>)}</div>
    {tab==='operations'&&<>
      <Panel title="Request details"><DataPairs data={[[ 'Buyer delivery address',o.address],['Customization',o.custom||'Standard'],['Budget',o.budget?money(o.budget):'Open'],['Notes',o.note||'—']]}/>
        {isPlanning&&<details><summary>Request specification changes</summary><Form submit="Send change request" variant="secondary" onSubmit={f=>s.perform('changeRequest',{message:string(f,'message')})}><Area label="Message" name="message" required/></Form></details>}</Panel>
      <Panel title={production?'Production Guardian':'Promise Engine'}><FeasibilityCard data={data.feasibility}/></Panel>
      {isPlanning&&<><Panel title="Work allocation" sub="Verify skills, calendar availability and consent before offering the final quote.">
        <Form submit="Send recommended work invitations" onSubmit={()=>s.perform('invite')}/>
        {data.recommendations.length>0&&<details><summary>{t('Review allocation recommendations')}</summary>{data.recommendations.map(c=><div className="list-row" key={c.memberId+'-'+c.stage}><div><strong>{c.name} · {o.product.stages[c.stage].name}</strong><small>{c.units} {t('Units')} · {c.start} – {c.end} · {c.reason}</small></div><Badge>{money(c.rate)} / unit</Badge></div>)}</details>}
        {!!o.invitations.length&&<div className="records">{o.invitations.toReversed().map(i=><div className="list-row" key={i.id}><div><strong>{data.workers.find(w=>w.id===i.memberId)?.name??'Group member'}</strong><small>{o.product.stages[i.stage].name} · {i.units} units · {money(i.rate)} / unit {i.counter?' · Counteroffer '+i.counter:''}</small></div><Status value={i.expires<new Date().toISOString()&&['pending','accepted'].includes(i.state)?'expired':i.state}/></div>)}</div>}
        <details><summary>Send targeted invitation</summary><Form submit="Send invitation" variant="secondary" onSubmit={f=>s.perform('inviteOne',{memberId:string(f,'member'),stage:num(f,'stage'),units:num(f,'units'),start:string(f,'start'),end:string(f,'end')})}>
          <div className="form-grid"><Choice label="Member" name="member">{data.workers.map(w=><option key={w.id} value={w.id}>{w.name} · {w.verified.join(', ')||'Unverified'}</option>)}</Choice><Choice label="Stage" name="stage">{o.product.stages.map((stage,i)=><option key={i} value={i}>{stage.name}</option>)}</Choice>
          <Field label="Units" name="units" type="number" min="1" required/><Field label="From" name="start" type="date" min={indiaDay()} required/><Field label="Through" name="end" type="date" min={indiaDay()} required/></div></Form></details></Panel>
        <Panel title="Costing and quotation"><CostCard value={estimate?.cost??data.price}/>
          <Form submit="Calculate estimate" variant="secondary" onSubmit={async f=>{setEstimate(await api('/orders/'+o.id+'/estimate',{base:currency(f,'price'),margin:num(f,'margin')}))}}>
            <div className="form-grid"><Field label="Proposed base price (₹)" name="price" type="number" min=".01" step=".01" defaultValue={data.price.base/100} required/><Field label="Target margin (%)" name="margin" type="number" min="0" max="90" defaultValue="15"/></div></Form>
          <details><summary>Approve allocation and offer quote</summary><Form submit="Send final quote" onSubmit={f=>s.perform('quote',{base:currency(f,'price'),margin:num(f,'margin'),terms:string(f,'terms')})}>
            <div className="form-grid"><Field label="Final base price (₹)" name="price" type="number" min=".01" step=".01" defaultValue={(estimate?.cost.base??data.price.base)/100} required/><Field label="Target margin (%)" name="margin" min="0" max="90" type="number" defaultValue="15"/></div>
            <Area label="Terms" name="terms" defaultValue="Custom bulk order. Delivery and payment terms follow the accepted quote." required/></Form></details></Panel></>}
      {production&&<>
      {phase==='production'&&<Panel title="Materials issued to production"><Form submit="Record material movement" onSubmit={f=>s.perform(string(f,'type'),{materialId:string(f,'material'),quantity:num(f,'quantity'),note:string(f,'note')})}>
        <div className="form-grid"><Choice label="Material" name="material">{o.product.materials.map(m=><option key={m.materialId} value={m.materialId}>{data.inventory.find(i=>i.id===m.materialId)?.name} · {o.materialIssued[m.materialId]??0} / {m.quantity*o.quantity} issued</option>)}</Choice>
          <Choice label="Movement" name="type"><option value="issue">Issue to production</option><option value="returnMaterial">Return surplus</option></Choice><Field label="Quantity" name="quantity" type="number" min="1" required/><Field label="Notes" name="note"/></div></Form></Panel>}
      <Panel title="Production and physical inspection"><div className="chart">{o.tasks.map(task=><div key={task.id}><div><strong>{data.workers.find(w=>w.id===task.memberId)?.name??'Group member'} · {o.product.stages[task.stage].name}</strong><span>{task.done}/{task.units}</span></div><progress max={Math.max(1,task.units)} value={task.done} aria-label={'Progress for task '+task.id}/>{task.blocker&&<p className="feedback error">{task.blocker}</p>}</div>)}</div>
        {o.batches.length?o.batches.map(b=><BatchReview key={b.id} b={b} s={s} checklist={o.product.checklist} canCollect={phase==='production'&&b.stage===o.product.stages.length-1} canInspect={phase==='production'} canCorrect={phase==='production'&&!o.batches.some(batch=>batch.stage>b.stage)}/>):<Empty>No submitted batches yet.</Empty>}</Panel>
      {phase==='production'&&o.tasks.some(task=>task.handoff)&&<Panel title="Consented work handoffs">
        {o.tasks.filter(task=>task.handoff).map(task=>{
          const invitations=o.invitations.filter(i=>i.fromTaskId===task.id&&!i.activatedTaskId&&i.expires>new Date().toISOString());
          const candidates=data.workers.filter(w=>w.id!==task.memberId&&w.verified.includes(o.product.stages[task.stage].skill));
          const awaiting=invitations.some(i=>['pending','accepted'].includes(i.state));
          return <div className="record stack" key={task.id}><p><strong>{data.workers.find(w=>w.id===task.memberId)?.name}</strong> · {task.handoff!.units} units · {task.handoff!.reason}</p>
            {invitations.map(i=><div className="list-row" key={i.id}><span>{data.workers.find(w=>w.id===i.memberId)?.name} · {i.units} units · {i.counter?'Counteroffer '+i.counter:i.state}</span>
              {i.state==='accepted'&&<Form submit="Approve replacement assignment" onSubmit={()=>s.perform('approveReplacement',{invitationId:i.id})}/>}</div>)}
            {!awaiting&&(candidates.length?<Form submit="Invite replacement" onSubmit={f=>s.perform('inviteReplacement',{taskId:task.id,memberId:string(f,'member'),units:num(f,'units'),start:string(f,'start'),end:string(f,'end')})}>
              <div className="form-grid"><Choice label="Replacement member" name="member">{candidates.map(w=><option key={w.id} value={w.id}>{w.name}</option>)}</Choice>
                <Field label="Units" name="units" type="number" min="1" max={task.handoff!.units} defaultValue={task.handoff!.units} required/>
                <Field label="From" name="start" type="date" min={indiaDay()} required/><Field label="Through" name="end" type="date" min={indiaDay()} required/></div>
            </Form>:<Empty>No other members have the verified stage skill.</Empty>)}
          </div>;
        })}
      </Panel>}
      <Panel title="Quality trends"><p>{data.quality.observations} physical inspections · {data.quality.rework} units marked for rework</p><p>{data.quality.firstPass===null?'First-pass rate unavailable.':Math.round(data.quality.firstPass*100)+'% first-pass acceptance across '+data.quality.firstUnits+' units.'}</p>
        <p>{data.quality.completedTasks}/{data.quality.measuredTasks} tasks completed · {data.quality.onTimeTasks}/{data.quality.completedTasks} completed by the agreed date</p><p>{data.quality.suggestion}</p>
        <QualityHistory rows={data.quality.history}/></Panel>
      {['production','ready'].includes(phase)&&<Panel title="Delivery changes" sub="A buyer decision is required. Existing work commitments keep their agreed dates.">
        {(o.deliveryProposals??[]).toReversed().map(d=><div className="list-row" key={d.id}><span>{labelDay(d.date)} · {d.reason}</span><Status value={d.state}/></div>)}
        <Form submit="Propose later delivery" variant="secondary" onSubmit={f=>s.perform('proposeDelivery',{date:string(f,'date'),reason:string(f,'reason')})}>
          <div className="form-grid"><Field label="New delivery date" name="date" type="date" min={inDays(o.date,1)} required/><Field label="Reason" name="reason" required/></div>
        </Form></Panel>}
      {phase==='ready'&&<Panel title="Dispatch" sub="All accepted units must be consolidated and the full verified payment received."><Form submit="Record dispatch" onSubmit={f=>s.perform('dispatch',{carrier:string(f,'carrier'),code:string(f,'code')})}>
        <div className="form-grid"><Field label="External courier" name="carrier" required/><Field label="Tracking reference" name="code" required/></div></Form></Panel>}
      {o.tracking&&<Panel title="Tracking"><p>{o.tracking.carrier} · {o.tracking.code}</p></Panel>}</>}
    </>}
    {tab==='simulation'&&<Panel title="What-if simulator" sub="Compare capacity and cost using the same deterministic planning inputs."><Form submit="Run read-only simulation" onSubmit={async f=>setScenario(await api('/orders/'+o.id+'/estimate',{
      base:currency(f,'base'),margin:num(f,'margin'),quantity:num(f,'quantity'),delay:num(f,'delay'),absent:string(f,'absent')||undefined}))}>
      <div className="form-grid"><Field label="Quantity" name="quantity" type="number" min="1" defaultValue={o.quantity} required/><Field label="Base price (₹)" name="base" type="number" min="0" step=".01" defaultValue={(quote?.cost.base??data.price.base)/100} required/>
        <Field label="Target margin (%)" name="margin" type="number" min="0" max="90" defaultValue="15"/><Field label="Additional delay (days)" name="delay" type="number" min="0" max="30" defaultValue="0"/>
        <Choice label="Unavailable member" name="absent"><option value="">Keep current availability</option>{data.workers.map(w=><option key={w.id} value={w.id}>{w.name}</option>)}</Choice></div></Form>
      {scenario&&<div className="comparison"><div><h3>Baseline</h3><FeasibilityCard data={data.feasibility}/><CostCard value={data.price}/></div><div><h3>Scenario</h3><FeasibilityCard data={scenario.plan}/><CostCard value={scenario.cost}/></div></div>}</Panel>}
    {tab==='finance'&&<>
      <Panel title="Payment and settlement" sub="Prototype transfer calculations are simulated."><DataPairs data={Object.entries(data.finance).map(([k,v])=>[k.replace(/[A-Z]/g,s=>' '+s.toLowerCase()),money(v)])}/>
      {quote&&<CostCard value={quote.cost}/>}
      {production&&<DataPairs data={[[ 'Recorded material consumption',money(data.actualRaw) ]]}/>}</Panel>
      {production&&<><Panel title="Invisible labour record">
        {o.payouts.length===0&&<SupportForm s={s} people={data.workers}/>}
        {o.contributions.map(c=><div className="record" key={c.id}><div className="list-row"><div><strong>{c.description} · {money(c.units*c.rate)}</strong><small>{data.workers.find(w=>w.id===c.memberId)?.name}</small></div>{c.verified?<Badge>Verified</Badge>:<Form submit="Verify contribution" variant="quiet" onSubmit={()=>s.perform('verifyContribution',{contributionId:c.id})}/>}</div>
          {(!o.payouts.length||o.payouts.at(-1)?.state==='review')&&!o.batches.some(b=>b.inspections.some(i=>i.id===c.source))&&<details><summary>Correct support contribution</summary>
            <Form submit="Record support correction" onSubmit={f=>s.perform('correctContribution',{contributionId:c.id,units:num(f,'units'),rate:currency(f,'rate'),reason:string(f,'reason')})}>
              <div className="form-grid"><Field label="Units" name="units" type="number" min="1" defaultValue={c.units} required/><Field label="Agreed rate (₹ per unit)" name="rate" type="number" min=".01" step=".01" defaultValue={c.rate/100} required/><Field label="Reason" name="reason" required/></div>
            </Form></details>}</div>)}</Panel>
      {phase==='completed'&&<LeaderPayout o={o} s={s} workers={data.workers}/>}</>}
      <Refunds {...s} refunds={o.refunds} paid={data.finance.net} role="leader" status={phase} gatewayPending={o.payments.some(p=>p.adapter==='razorpay_test'&&!p.paid)}/>
    </>}
  </>;
}
function FeasibilityCard({data:f}:{data:Feasibility}){
  return <div className="stack"><div className="action-row"><Badge>{f.phase}</Badge><Badge tone={f.feasible?'success':'danger'}>{f.feasible?'Feasible':'Review required'}</Badge><span>Estimated delivery · <strong>{labelDay(f.date)}</strong></span></div>
    {f.bottlenecks.length>0&&<ul className="risks">{f.bottlenecks.map(r=><li key={r}>{r}</li>)}</ul>}
    {f.stages.map((stage,i)=><div key={i} className="list-row"><div><strong>{stage.name}</strong><small>{stage.capacity} units/day · {stage.consented}/{stage.required} consented · {stage.done} produced</small></div><span>{stage.days} work days</span></div>)}
    {!f.feasible&&f.alternativeQuantity<f.stages[0]?.required&&<p className="muted">Capacity alternative · {f.alternativeQuantity} units</p>}
  </div>;
}
function CostCard({value:c}:{value:Cost}){return <><DataPairs data={[[ 'Raw materials',money(c.raw)],['Direct labour',money(c.direct)],['Support labour',money(c.support)],['Other costs',money(c.other)],['Total cost',money(c.totalCost)],['Break-even',money(c.minimum)],['Recommended base',money(c.recommended)],['Proposed base',money(c.base)],['Buyer fee (2%)',money(c.buyerFee)],['SHG fee (3%)',money(c.sellerFee)],['Buyer total',money(c.buyerTotal)],['SHG proceeds',money(c.sellerProceeds)],['Expected surplus',money(c.surplus)],['New procurement',money(c.procurement)],['Advance funding gap',money(c.cashGap)],['Advance option',c.partial?money(c.advance)+' + '+money(c.balance):'Full prepaid required']]}/>
  {c.base<c.minimum?<p className="feedback error">Below break-even. Revise the base price before sending a quote.</p>:c.base<c.recommended?<p className="feedback">The price covers estimated costs and falls below the target margin.</p>:null}</>}
function BatchReview({b,s,checklist,canCollect,canInspect,canRework=false,canCorrect=false}:{b:Omit<Batch,'inspections'> & {inspections:Omit<Batch['inspections'][number],'reviewer'>[]};s:Subject;checklist:string[];canCollect:boolean;canInspect:boolean;canRework?:boolean;canCorrect?:boolean}){
  const t=useL();
  const reworkDue=b.rework-(b.reworkSubmitted??0);
  const last=b.inspections.at(-1);
  return <details className="record"><summary>Batch {b.id.slice(0,8)} · {b.quantity} units <Badge>{b.accepted} accepted</Badge></summary>
    <p>{b.pending} pending · {b.rework} rework · {b.rejected} rejected · {b.collected} collected</p>{b.note&&<p>{b.note}</p>}
    {b.inspections.map(i=><p className="muted" key={i.id}>{labelDay(i.time)} · {i.source} · {i.accepted} accepted · {i.rework} rework · {i.rejected} rejected {i.defect?'· '+i.defect:''}</p>)}
    {b.inspections.flatMap(i=>i.corrections??[]).map(change=><p className="muted" key={change.id}>{labelDay(change.time)} · Inspection corrected · {change.reason}</p>)}
    {b.reworkLog?.map(r=><p className="muted" key={r.id}>{labelDay(r.time)} · {r.units} resubmitted · {r.note}</p>)}
    {reworkDue>0&&<p className="feedback">{reworkDue} units await member rework.</p>}
    {canRework&&reworkDue>0&&<Form submit="Submit completed rework" onSubmit={f=>s.perform('submitRework',{batchId:b.id,units:num(f,'units'),note:string(f,'note'),syncKey:crypto.randomUUID()})}><Field label="Reworked units" name="units" type="number" min="1" max={reworkDue} required/><Field label="Notes" name="note"/></Form>}
    {canInspect&&b.pending+(b.reworkSubmitted??0)>0&&<Form submit="Record physical inspection" onSubmit={f=>s.perform('inspect',{batchId:b.id,source:string(f,'source'),accepted:num(f,'accepted'),rework:num(f,'rework'),rejected:num(f,'rejected'),defect:string(f,'defect'),checks:f.getAll('check').map(String)})}>
      <div className="form-grid"><Choice label="Inspect" name="source">{b.pending>0&&<option value="initial">Initial batch ({b.pending})</option>}{!!b.reworkSubmitted&&<option value="rework">Reworked units ({b.reworkSubmitted})</option>}</Choice>
      <Field label="Accepted units" name="accepted" min="0" type="number" defaultValue="0" required/><Field label="Rework units" name="rework" min="0" type="number" defaultValue="0" required/><Field label="Rejected units" name="rejected" min="0" type="number" defaultValue="0" required/><Field label="Defect reason" name="defect"/></div>
      <div className="checks">{checklist.map(c=><label key={c} className="check"><input name="check" type="checkbox" value={c} required/>{c}</label>)}</div></Form>}
    {canCollect&&b.accepted>b.collected&&<Form key={b.accepted-b.collected} submit="Consolidate accepted units" variant="secondary" onSubmit={f=>s.perform('collect',{batchId:b.id,units:num(f,'units')})}><Field label="Units" name="units" type="number" min="1" max={b.accepted-b.collected} defaultValue={b.accepted-b.collected} required/></Form>}
    {canCorrect&&last&&b.collected===0&&!(b.reworkLog??[]).some(r=>r.time>=(last.corrections?.at(-1)?.time??last.time))&&<details>
      <summary>{t('Correct latest inspection')}</summary>
      <Form key={last.corrections?.length??0} submit="Save inspection correction" variant="secondary" onSubmit={f=>s.perform('correctInspection',{
        batchId:b.id,inspectionId:last.id,accepted:num(f,'correctAccepted'),rework:num(f,'correctRework'),rejected:num(f,'correctRejected'),
        defect:string(f,'correctDefect'),reason:string(f,'reason'),
      })}>
        <div className="form-grid"><Field label="Corrected accepted units" name="correctAccepted" type="number" min="0" defaultValue={last.accepted} required/>
          <Field label="Corrected rework units" name="correctRework" type="number" min="0" defaultValue={last.rework} required/>
          <Field label="Corrected rejected units" name="correctRejected" type="number" min="0" defaultValue={last.rejected} required/>
          <Field label="Corrected defect description" name="correctDefect" defaultValue={last.defect}/></div>
        <Area label="Reason" name="reason" required/>
      </Form>
    </details>}
  </details>;
}
function SupportForm({s,people}:{s:Subject;people:{id:string;name:string}[]}){
  const key='support-'+s.orderId;
  const [draft,setDraft]=useState(()=>s.user.role==='member'?getDraft<SupportDraft>(s.user.id,key):null);
  const [notice,showNotice]=useState('');
  const fields=(f:FormData):SupportDraft=>({memberId:string(f,'member')||s.user.id,description:string(f,'description'),units:num(f,'units'),rate:currency(f,'rate'),source:string(f,'source')});
  function keep(value:SupportDraft){saveDraft(s.user.id,key,value);setDraft(value);showNotice('Contribution draft saved on this device.')}
  function discard(){deleteDraft(s.user.id,key);setDraft(null);showNotice('')}
  async function submit(f:FormData) {
    const value=fields(f);
    if(s.user.role==='member'&&!navigator.onLine){keep(value);return}
    if(s.user.role==='member')keep(value);
    await s.perform('support',value);
    if(s.user.role==='member'){discard();showNotice('Contribution sent for verification.')}
  }
  return <Form key={draft ? "support-"+draft.source : "support-empty"} submit="Log support contribution" success={s.user.role==='member'?'':'Saved.'} onSubmit={submit}>
    <div className="form-grid">{people.length>0&&<Choice label="Member" name="member">{people.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</Choice>}
    <Field label="Agreed task" name="description" defaultValue={draft?.description} placeholder="Sorting, packing or coordination" required/><Field label="Contribution reference" name="source" defaultValue={draft?.source} maxLength={100} required/><Field label="Units" name="units" type="number" min="1" defaultValue={draft?.units} required/>
    <Field label="Agreed rate (₹ per unit)" name="rate" type="number" min=".01" step=".01" defaultValue={draft?draft.rate/100:undefined} required/></div>
    {s.user.role==='member'&&<div className="action-row"><Button type="button" variant="secondary" onClick={e=>{const f=e.currentTarget.form;if(f?.reportValidity())keep(fields(new FormData(f)))}}>Save draft</Button>
      {draft&&<Button type="button" variant="quiet" onClick={discard}>Discard draft</Button>}</div>}
    {notice&&<p role="status" className="feedback">{notice}</p>}
  </Form>;
}
function LeaderPayout({o,s,workers}:{o:Order;s:Subject;workers:Leader['workers']}){
  const p=o.payouts.at(-1);
  return <Panel title="Payout review" sub="Prototype rule: strict majority, including the leader and at least one member.">
    {(!p||p.state==='review')&&<Form submit={p?'Publish revised proposal':'Open group payout review'} onSubmit={()=>s.perform('payout')}/>}
    {p&&<><div className="action-row"><Badge>Version {p.version}</Badge><Status value={p.state}/><span>{Object.values(p.votes).filter(Boolean).length}/{p.voters.length} approvals</span></div>
    <DataPairs data={[[ 'Total contribution payout',money(p.total)],['Group surplus',money(p.surplus)]]}/>
    {Object.entries(p.lines).map(([person,amount])=><div className="list-row" key={person}><strong>{workers.find(w=>w.id===person)?.name}</strong><span>{money(amount)}</span></div>)}
    {p.state==='review'&&!(s.user.id in p.votes)&&<Form submit="Record leader approval" onSubmit={()=>s.perform('vote',{payoutId:p.id,approve:true})}/>}
    {Object.entries(p.disputes).map(([person,reason])=><div className="record" key={person}><p>{workers.find(w=>w.id===person)?.name} · {reason}</p><Form submit="Record dispute resolution" onSubmit={f=>s.perform('resolveDispute',{payoutId:p.id,memberId:person,note:string(f,'note')})}><Area label="Resolution and evidence" name="note" required/></Form></div>)}
    {p.state==='approved'&&<Form submit="Settle simulated payout" onSubmit={()=>s.perform('settle',{payoutId:p.id})}/>}</>}
  </Panel>;
}
function Refunds({refunds,paid,status,role,gatewayPending,...s}:Subject&{refunds:Refund[];paid:number;status:Order['status'];role:'leader'|'buyer';gatewayPending:boolean}){
  return <Panel title="Order support">
    {paid===0&&!['cancelled','completed','declined'].includes(status)&&(gatewayPending?<p className="feedback">A Razorpay checkout is open. Reconcile it before cancelling.</p>:<details><summary>{role==='buyer'?'Cancel request':'Decline request'}</summary><Form submit={role==='buyer'?'Cancel request':'Decline request'} variant="secondary" onSubmit={f=>s.perform('close',{reason:string(f,'reason')})}><Field label="Reason" name="reason" required/></Form></details>)}
    {paid>0&&!refunds.some(r=>['requested','approved','submitted'].includes(r.state))&&<details><summary>Request refund review</summary><Form submit="Open refund review" onSubmit={f=>s.perform('refundRequest',{reason:string(f,'reason')})}><Area label="Reason" name="reason" required/></Form></details>}
    {refunds.map(r=><div key={r.id} className="record stack"><div className="action-row"><Status value={r.state}/><span>{r.amount?money(r.amount):''}</span></div><p>{r.reason}</p>{r.resolution&&<p>{r.resolution}</p>}
      {role==='leader'&&(r.state==='requested'||(r.reviewPaymentId&&r.state==='declined'))&&<Form submit="Offer refund terms" onSubmit={f=>s.perform('refundApprove',{refundId:r.id,amount:currency(f,'amount'),incurred:currency(f,'incurred'),notes:string(f,'notes')})}>
        <div className="form-grid"><Field label="Refund amount (₹)" name="amount" min=".01" step=".01" type="number" defaultValue={(r.capturedAmount??paid)/100} readOnly={!!r.reviewPaymentId} required/><Field label="Agreed incurred cost (₹)" name="incurred" min="0" step=".01" type="number" defaultValue="0" readOnly={!!r.reviewPaymentId} required/></div><Area label="Resolution and terms" name="notes" required/></Form>}
      {role==='buyer'&&r.state==='requested'&&!!r.amount&&<Form submit="Submit refund decision" onSubmit={f=>s.perform('refundConsent',{refundId:r.id,approve:string(f,'decision')==='yes'})}><Choice label="Decision" name="decision"><option value="yes">Accept terms</option><option value="no">Decline terms</option></Choice></Form>}
      {role==='leader'&&['approved','submitted'].includes(r.state)&&<Form submit="Process or reconcile test refund" onSubmit={async()=>{await api('/orders/'+s.orderId+'/refunds/process',{refundId:r.id});await s.refresh()}}/>}
    </div>)}
  </Panel>;
}
function MemberOrder({data,status,...s}:Subject&{data:Member;status:Order['status']}){
  const t=useL(),{lang}=useContext(Locale),p=data.payout;
  return <><Panel title="Work invitations">{data.invitations.length?data.invitations.map(i=><div key={i.id} className="record stack"><div className="action-row"><strong>{data.stages[i.stage]}</strong><Status value={i.state}/></div>
    <DataPairs data={[[t('Units'),i.units],[t('Earnings'),money(i.units*i.rate,lang)],[t('Expiry'),labelDay(i.expires)],['Calendar',labelDay(i.start)+' – '+labelDay(i.end)]]}/>
    <ReadAloud text={t('Work invitations')+'. '+i.units+' '+t('Units')+'. '+t('Earnings')+' '+money(i.units*i.rate,lang)} lang={lang}/>
    {i.state==='pending'&&i.expires>new Date().toISOString()&&(i.fromTaskId?status==='production':status==='inviting')&&<div className="stack"><div className="action-row"><Form submit="Accept work" onSubmit={()=>s.perform('respond',{invitationId:i.id,response:'accepted'})}/><Form submit="Decline" variant="secondary" onSubmit={()=>s.perform('respond',{invitationId:i.id,response:'declined'})}/></div>
      {i.units>1&&<Form submit="Counteroffer" variant="secondary" onSubmit={f=>s.perform('respond',{invitationId:i.id,response:'counter',units:num(f,'units')})}><Field label="Units" name="units" min="1" max={i.units-1} type="number" required/></Form>}</div>}</div>):<Empty>No pending invitations.</Empty>}</Panel>
    <Panel title="Accepted tasks">{data.tasks.length?data.tasks.map(task=><ProgressEditor key={task.id} task={task} s={s} title={data.stages[task.stage]} active={status==='production'}/>):<Empty>No active tasks.</Empty>}</Panel>
    {!!data.batches.length&&<Panel title="Batches and quality checks">{data.batches.map(b=><BatchReview key={b.id} b={b} s={s} checklist={data.checklists??[]} canCollect={false} canInspect={!!data.checklists&&status==='production'&&!data.tasks.some(t=>t.id===b.taskId)} canRework={status==='production'&&data.tasks.some(t=>t.id===b.taskId)}/>)}</Panel>}
    {!!data.quality.observations&&<Panel title="Your quality records"><DataPairs data={[
      ['Physical inspections',data.quality.observations],['First-pass acceptance',data.quality.firstPass===null?'—':Math.round(data.quality.firstPass*100)+'% ('+data.quality.firstUnits+')'],
      ['Tasks completed on time',data.quality.onTimeTasks+' / '+data.quality.completedTasks],
    ]}/><QualityHistory rows={data.quality.history}/></Panel>}
    {status==='production'&&<Panel title="Contribution records"><SupportForm s={s} people={[]}/></Panel>}
    {p&&<Panel title="Payout review" aside={<Status value={p.state}/>}><DataPairs data={[[t('Your proposed amount'),money(p.own,lang)],['Group total',money(p.total,lang)],['Approvals',p.approvals+' / '+p.voters],['Version',p.version]]}/>
      <ReadAloud lang={lang} text={t('Payout review')+'. '+t('Your proposed amount')+' '+money(p.own,lang)+'. '+t(p.state)}/>
      {p.state==='review'&&<>{p.voted===undefined?<div className="action-row"><Form submit="Approve payout" onSubmit={()=>s.perform('vote',{payoutId:p.id,approve:true})}/><Form submit="Vote against" variant="secondary" onSubmit={()=>s.perform('vote',{payoutId:p.id,approve:false})}/></div>:<p>{p.voted?'Approval recorded.':'Opposition recorded.'}</p>}
        <details><summary>{t('Raise a dispute')}</summary><Form submit="Submit" onSubmit={f=>s.perform('dispute',{payoutId:p.id,reason:string(f,'reason')})}><Area label="Reason" name="reason" defaultValue={p.dispute} required/></Form></details></>}</Panel>}
  </>;
}
function QualityHistory({rows}:{rows:Member['quality']['history']}){
  const t=useL(),{lang}=useContext(Locale);
  const dateFormat=new Intl.DateTimeFormat(lang==='hi'?'hi-IN':'en-IN',{dateStyle:'medium',timeZone:'Asia/Kolkata'});
  return rows.length?<details><summary>{t('Quality history')}</summary>{rows.map(row=><div className="list-row" key={row.date}>
    <strong>{dateFormat.format(new Date(row.date))}</strong>
    <span>{t('Accepted units')} {row.accepted} · {t('Rework units')} {row.rework} · {t('Rejected units')} {row.rejected}</span>
  </div>)}</details>:null;
}
function ProgressEditor({task,s,title,active}:{task:Task;s:Subject;title:string;active:boolean}){
  const language=useContext(Locale).lang,t=useL();
  const [draft,setDraft]=useState<Draft|null>(()=>getDraft(s.user.id,task.id)),[message,setMessage]=useState(''),[online,setOnline]=useState(navigator.onLine);
  useEffect(()=>{const check=()=>setOnline(navigator.onLine);window.addEventListener('online',check);window.addEventListener('offline',check);return()=>{window.removeEventListener('online',check);window.removeEventListener('offline',check)}},[]);
  function body(f:FormData):Draft{return {action:'progress',taskId:task.id,units:num(f,'units'),note:string(f,'note'),blocker:string(f,'blocker'),version:task.version,syncKey:crypto.randomUUID()}}
  function preserve(value:Draft){saveDraft(s.user.id,task.id,value);setDraft(value);setMessage('Draft saved on this device.')}
  async function flush(value:Draft){await s.perform('progress',value);deleteDraft(s.user.id,task.id);setDraft(null);setMessage('Progress synchronized.')}
  return <details className="record"><summary>{title} · {task.done}/{task.units}</summary><p>{task.end} · {money(task.rate,language)} / {t('Units')}</p>
    <ReadAloud lang={language} text={title+'. '+task.done+' / '+task.units+' '+t('Units')+'. '+t('Earnings')+' '+money(task.done*task.rate,language)}/>
    {task.blocker&&<p className="feedback">{task.blocker}</p>}
    {active&&<Form key={draft?.syncKey??'empty'} submit="Send progress" success="" onSubmit={async f=>{const value=body(f);preserve(value);if(navigator.onLine)await flush(value)}}>
      <div className="form-grid"><Field label="Additional units" name="units" type="number" min="0" max={task.units-task.done} defaultValue={draft?.units??0} required/><Field label="Notes" name="note" defaultValue={draft?.note}/><Field label="Blocker" name="blocker" defaultValue={draft?.blocker}/></div>
      <Button type="button" variant="secondary" onClick={e=>{const form=e.currentTarget.form;if(form?.reportValidity())preserve(body(new FormData(form)))}}>{t('Save draft')}</Button>
    </Form>}
    {!!draft&&<div className="stack">{draft.version!==task.version&&<p className="feedback">Server progress changed. Review the quantity and resubmit it against the current task.</p>}
      <div className="action-row">{active&&online&&draft.version===task.version&&<Form submit="Send saved draft" variant="secondary" onSubmit={()=>flush(draft)}/>}<Button variant="quiet" onClick={()=>{deleteDraft(s.user.id,task.id);setDraft(null);setMessage('Draft discarded.')}}>{t('Discard draft')}</Button></div></div>}
    {!online&&<p className="feedback">Offline · changes stay in this browser until you send them.</p>}{message&&<p role="status">{message}</p>}
    {active&&task.done<task.units&&<details><summary>{t('Request a work handoff')}</summary>
      {task.handoff&&<p>{task.handoff.units} {t('Units')} · {task.handoff.reason}</p>}
      <Form submit="Send handoff request" variant="secondary" onSubmit={f=>s.perform('requestHandoff',{taskId:task.id,units:num(f,'units'),reason:string(f,'reason')})}>
        <Field label="Units" name="units" type="number" min="1" max={task.units-task.done} required/><Field label="Reason" name="reason" required/>
      </Form></details>}
  </details>;
}
