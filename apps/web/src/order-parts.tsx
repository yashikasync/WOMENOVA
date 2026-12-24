import { useContext, useState } from 'react';
import { CircleCheck, TriangleAlert } from 'lucide-react';
import { money } from '../../../packages/shared/model.ts';
import type { Batch, Cost, Feasibility, Message, Order, Profile, Refund } from '../../../packages/shared/model.ts';
import type { orderView } from '../../api/views.ts';
import { api, currency, num, string } from './api.ts';
import { Bars, Meter } from './charts.tsx';
import { dayText, timeText } from './i18n.ts';
import { Area, Badge, Button, CheckBox, Choice, Empty, Field, Form, Kpi, Locale, Note, Pairs, Panel, Status, useL, useSay, Units } from './ui.tsx';
import { deleteDraft, getDraft, saveDraft } from './voice.tsx';
import type { SupportDraft } from './voice.tsx';

export type View = ReturnType<typeof orderView>;
export type Buyer = NonNullable<View['buyer']>;
export type Leader = NonNullable<View['leader']>;
export type Member = NonNullable<View['member']>;
export type Subject = { perform: (action: string, data?: object) => Promise<unknown>; user: Profile; orderId: string; refresh: () => Promise<void> };
export const isPlanning = (status: Order['status']) => ['requested', 'planning', 'inviting', 'quoted'].includes(status);
export const isMade = (status: Order['status']) => ['production', 'ready', 'dispatched', 'delivered', 'completed'].includes(status);
const phases = { preliminary: 'First estimate', confirmed: 'Based on accepted work', rolling: 'Live forecast' };

export function FeasibilityCard({ data: f, due, title }: { data: Feasibility; due: string; title?: string }) {
  const { lang } = useContext(Locale), t = useL(), say = useSay(), late = f.date > due, unknown = f.unscheduled > 0;
  return <div className="stack feasibility">{title && <h3>{t(title)}</h3>}
    <div className={'verdict ' + (f.feasible ? 'good' : 'bad')}>{f.feasible ? <CircleCheck size={22}/> : <TriangleAlert size={22}/>}<div><strong>{t(f.feasible ? 'The date can be met' : unknown ? 'Some work has no one to do it' : late ? 'The date is at risk' : 'This plan needs your attention')}</strong>
      <small>{unknown ? say(f.unscheduled + ' units are not planned yet', f.unscheduled + ' इकाइयों की योजना बाकी है') : say('Ready around ' + dayText(f.date), 'लगभग ' + dayText(f.date, 'hi') + ' तक तैयार')} · {t('Due')} {dayText(due, lang)}</small></div><Badge>{phases[f.phase]}</Badge></div>
    {!!f.bottlenecks.length && <ul className="risks">{f.bottlenecks.map(r => <li key={r}>{t(r)}</li>)}</ul>}
    <div className="stage-list">{f.stages.map((s, i) => <div key={i}><div className="stage-line"><strong>{t(s.name)}</strong><span>{f.phase === 'rolling' ? s.done + ' / ' : f.phase === 'confirmed' ? s.consented + ' / ' : ''}<Units n={s.required}/></span></div>
      {f.phase !== 'preliminary' && <Meter value={f.phase === 'rolling' ? s.done : s.consented} max={s.required} label={t(s.name) + ': ' + (f.phase === 'rolling' ? s.done : s.consented) + ' / ' + s.required}/>}
      <small>{say(s.capacity + ' units a day possible · ' + s.days + (s.days === 1 ? ' day' : ' days'), 'रोज़ ' + s.capacity + ' इकाइयाँ संभव · ' + s.days + ' दिन')}</small></div>)}</div>
    {!f.feasible && f.alternativeQuantity > 0 && f.alternativeQuantity < (f.stages[0]?.required ?? 0) && <Note>{say('About ' + f.alternativeQuantity + ' units can be ready by the requested date.', 'माँगी गई तारीख तक लगभग ' + f.alternativeQuantity + ' इकाइयाँ तैयार हो सकती हैं।')}</Note>}
  </div>;
}
export function CostCard({ value: c }: { value: Cost }) {
  const { lang } = useContext(Locale), t = useL(), cash = (v: number) => money(v, lang);
  return <div className="stack"><div className="metrics small"><Kpi label="Price before fees" value={cash(c.base)}/><Kpi label="Buyer pays" value={cash(c.buyerTotal)} note={t('with 2% fee')}/><Kpi label="Group receives" value={cash(c.sellerProceeds)} note={t('after 3% fee')}/><Kpi label="Expected surplus" value={cash(c.surplus)}/></div>
    {c.base < c.minimum ? <Note tone="warning">{t('This price does not cover the costs. Raise it before sending a quote.')}</Note> : c.base < c.recommended && <Note>{t('This price covers the costs but gives less than your target margin.')}</Note>}
    <Bars head={['Cost', 'Amount']} rows={([['raw', 'Raw material', c.raw], ['direct', 'Production work', c.direct], ['support', 'Support work', c.support], ['other', 'Other costs', c.other]] as const).map(([id, label, value]) => ({ id, label: t(label), value, text: cash(value) }))}/>
    <details><summary>{t('Full calculation')}</summary><Pairs data={[['Total cost', cash(c.totalCost)], ['Lowest price that covers costs', cash(c.minimum)], ['Recommended price', cash(c.recommended)], ['Buyer fee (2%)', cash(c.buyerFee)], ['SHG fee (3%)', cash(c.sellerFee)], ['Material still to buy', cash(c.procurement)],
      ['Raw material advance', c.partial ? cash(c.advance) : t('Not possible')], ['Balance before dispatch', c.partial ? cash(c.balance) : '—'], ['Shortfall if paid by advance', cash(c.cashGap)]]}/></details></div>;
}

type AnyBatch = Omit<Batch, 'inspections'> & { inspections: (Omit<Batch['inspections'][number], 'reviewer'> & { reviewer?: string })[] };
export function BatchReview({ b, s, title, checklist = [], canCollect = false, canInspect = false, canRework = false, canCorrect = false, open = false }: { b: AnyBatch; s: Subject; title: string; checklist?: string[]; canCollect?: boolean; canInspect?: boolean; canRework?: boolean; canCorrect?: boolean; open?: boolean }) {
  const { lang } = useContext(Locale), t = useL(), say = useSay(), last = b.inspections.at(-1), reworkDue = b.rework - (b.reworkSubmitted ?? 0), toCheck = b.pending + (b.reworkSubmitted ?? 0), toCollect = b.accepted - b.collected;
  const counts = (i: { accepted: number; rework: number; rejected: number }) => say(i.accepted + ' accepted · ' + i.rework + ' rework · ' + i.rejected + ' rejected', i.accepted + ' स्वीकृत · ' + i.rework + ' सुधार · ' + i.rejected + ' अस्वीकृत');
  return <details className="record batch" open={open || undefined}><summary><span><strong>{title} · <Units n={b.quantity}/></strong><small>{t('Batch')} {b.id.slice(0, 6).toUpperCase()} · {dayText(b.time, lang)}</small></span>
      <span className="row-end">{toCheck > 0 && <Badge tone="busy">{say(toCheck + ' to check', toCheck + ' जाँचनी हैं')}</Badge>}{reworkDue > 0 && <Badge tone="danger">{say(reworkDue + ' in rework', reworkDue + ' सुधार में')}</Badge>}{b.accepted > 0 && <Badge tone="success">{say(b.accepted + ' accepted', b.accepted + ' स्वीकृत')}</Badge>}{b.rejected > 0 && <Badge tone="danger">{say(b.rejected + ' rejected', b.rejected + ' अस्वीकृत')}</Badge>}</span></summary>
    {b.note && <p>{b.note}</p>}
    {(!!b.inspections.length || !!b.reworkLog?.length) && <ol className="trace" aria-label={t('Batch history')}>{b.inspections.map(i => <li key={i.id}><small>{timeText(i.time, lang)}</small><span>{t(i.source === 'initial' ? 'Quality check' : 'Check after rework')} · {counts(i)}{i.defect && ' · ' + t(i.defect)}</span>{i.corrections?.map(c => <em key={c.id}>{t('Corrected')} · {c.reason}</em>)}</li>)}
      {b.reworkLog?.map(r => <li key={r.id}><small>{timeText(r.time, lang)}</small><span>{say(r.units + ' units sent back after rework', 'सुधार के बाद ' + r.units + ' इकाइयाँ वापस भेजी गईं')}{r.note && ' · ' + r.note}</span></li>)}{b.collected > 0 && <li><span>{say(b.collected + ' units collected for dispatch', 'डिस्पैच के लिए ' + b.collected + ' इकाइयाँ इकट्ठा हुईं')}</span></li>}</ol>}
    {canRework && reworkDue > 0 && <Form key={'r' + reworkDue} submit="Send reworked units" success="Rework sent for checking." onSubmit={f => s.perform('submitRework', { batchId: b.id, units: num(f, 'units'), note: string(f, 'note'), syncKey: crypto.randomUUID() })}><div className="form-grid"><Field label="Reworked units" name="units" type="number" min="1" max={reworkDue} defaultValue={reworkDue} required/><Field label="Notes" name="note"/></div></Form>}
    {canInspect && toCheck > 0 && <Form key={'i' + b.inspections.length + '-' + toCheck} submit="Save quality check" success="Quality check saved." onSubmit={f => s.perform('inspect', { batchId: b.id, source: string(f, 'source'), accepted: num(f, 'accepted'), rework: num(f, 'rework'), rejected: num(f, 'rejected'), defect: string(f, 'defect'), checks: f.getAll('check').map(String) })}>
      <h3>{t('Check these units by hand')}</h3><Choice label="Units to check" name="source">{b.pending > 0 && <option value="initial">{t('New units')} ({b.pending})</option>}{!!b.reworkSubmitted && <option value="rework">{t('Reworked units')} ({b.reworkSubmitted})</option>}</Choice>
      <fieldset><legend>{t('Checklist')}</legend><div className="checks">{checklist.map(c => <CheckBox key={c} name="check" value={c} label={c} required/>)}</div></fieldset>
      <div className="form-grid three"><Field label="Accepted units" name="accepted" min="0" type="number" defaultValue="0" required/><Field label="Rework units" name="rework" min="0" type="number" defaultValue="0" required/><Field label="Rejected units" name="rejected" min="0" type="number" defaultValue="0" required/></div><Field label="What was wrong" name="defect" hint="Needed when any unit is sent for rework or rejected."/></Form>}
    {canCollect && toCollect > 0 && <Form key={'c' + toCollect} submit="Collect for dispatch" variant="secondary" success="Units collected." onSubmit={f => s.perform('collect', { batchId: b.id, units: num(f, 'units') })}><Field label="Units to collect" name="units" type="number" min="1" max={toCollect} defaultValue={toCollect} required/></Form>}
    {canCorrect && last && b.collected === 0 && !(b.reworkLog ?? []).some(r => r.time >= (last.corrections?.at(-1)?.time ?? last.time)) && <details><summary>{t('Correct the last check')}</summary>
      <Form key={last.corrections?.length ?? 0} submit="Save correction" variant="secondary" success="Correction saved." onSubmit={f => s.perform('correctInspection', { batchId: b.id, inspectionId: last.id, accepted: num(f, 'accepted'), rework: num(f, 'rework'), rejected: num(f, 'rejected'), defect: string(f, 'defect'), reason: string(f, 'reason') })}>
        <div className="form-grid three"><Field label="Correct accepted units" name="accepted" type="number" min="0" defaultValue={last.accepted} required/><Field label="Correct rework units" name="rework" type="number" min="0" defaultValue={last.rework} required/><Field label="Correct rejected units" name="rejected" type="number" min="0" defaultValue={last.rejected} required/></div>
        <Field label="Correct defect" name="defect" defaultValue={last.defect}/><Field label="Reason for the correction" name="reason" required/></Form></details>}
  </details>;
}

export function SupportForm({ s, people }: { s: Subject; people: { id: string; name: string }[] }) {
  const t = useL(), key = 'support-' + s.orderId, member = s.user.role === 'member';
  const [draft, setDraft] = useState(() => member ? getDraft<SupportDraft>(s.user.id, key) : null), [notice, setNotice] = useState(''), [version, setVersion] = useState(0);
  const fields = (f: FormData): SupportDraft => ({ memberId: string(f, 'member') || s.user.id, description: string(f, 'description'), units: num(f, 'units'), rate: currency(f, 'rate'), source: string(f, 'source') });
  function keep(value: SupportDraft) { saveDraft(s.user.id, key, value); setDraft(value); setNotice('Contribution draft saved on this device.'); }
  function discard() { deleteDraft(s.user.id, key); setDraft(null); setNotice(''); }
  async function submit(f: FormData) {
    const value = fields(f);
    if (member) keep(value);
    if (member && !navigator.onLine) return;
    await s.perform('support', value);
    if (member) { discard(); setNotice('Contribution sent for verification.'); }
    setVersion(v => v + 1);
  }
  return <Form key={(draft ? 'draft-' + draft.source : 'new') + version} submit="Add support work" success={member ? '' : 'Support work added.'} onSubmit={submit}>
    <div className="form-grid">{people.length > 0 && <Choice label="Who did the work" name="member">{people.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</Choice>}
      <Field label="Work done" name="description" defaultValue={draft?.description} placeholder="Sorting, packing or coordination" required/><Field label="Units or hours" name="units" type="number" min="1" defaultValue={draft?.units} required/>
      <Field label="Agreed rate (₹ each)" name="rate" type="number" min=".01" step=".01" defaultValue={draft ? draft.rate / 100 : undefined} required/><Field label="Reference" name="source" defaultValue={draft?.source ?? s.user.name.split(' ')[0].toLowerCase() + '-' + crypto.randomUUID().slice(0, 6)} maxLength={100} required hint="Stops the same work from being counted twice."/></div>
    {member && <div className="action-row"><Button type="button" variant="secondary" onClick={e => { const f = e.currentTarget.form; if (f?.reportValidity()) keep(fields(new FormData(f))); }}>{t('Save draft')}</Button>{draft && <Button type="button" variant="quiet" onClick={discard}>{t('Discard draft')}</Button>}</div>}
    {notice && <p role="status" className="feedback">{t(notice)}</p>}</Form>;
}

export function Messages({ s, messages, other }: { s: Subject; messages: Message[]; other: string }) {
  const { lang } = useContext(Locale), t = useL(), own = s.user.role;
  return <Panel title="Messages" sub="Shared between the buyer and the group leader.">{messages.length ? <ol className="messages" aria-label={t('Messages')}>{messages.map(m => <li key={m.id} className={m.from === own ? 'own' : ''}><p>{m.text}</p><small>{m.from === own ? t('You') : other} · {timeText(m.time, lang)}</small></li>)}</ol> : <Empty>No messages yet. Ask about samples, colours or delivery here.</Empty>}
    <Form key={messages.length} className="message-form" submit="Send message" variant="secondary" success="" onSubmit={f => s.perform('message', { text: string(f, 'text') })}><Area label="Message" name="text" rows={2} maxLength={1000} required/></Form></Panel>;
}

export function RefundPanel({ s, refunds, paid, status, gatewayPending }: { s: Subject; refunds: Refund[]; paid: number; status: Order['status']; gatewayPending: boolean }) {
  const { lang } = useContext(Locale), t = useL(), buyer = s.user.role === 'buyer', open = refunds.some(r => ['requested', 'approved', 'submitted'].includes(r.state)), over = ['cancelled', 'completed', 'declined'].includes(status);
  const canClose = paid === 0 && !over && !open, canAsk = paid > 0 && !open && status !== 'completed' || paid > 0 && !open && status === 'completed' && buyer;
  if (!refunds.length && !canClose && !canAsk) return null;
  return <Panel title={buyer ? 'Cancellation and refunds' : 'Refunds and closing'}>
    {refunds.map(r => <div key={r.id} className="record stack"><div className="list-row"><strong>{r.amount ? money(r.amount, lang) : t('Refund request')}</strong><Status value={r.state}/></div><p>{t(r.reason)}</p>
      {!!r.incurred && <p className="muted">{t('Agreed cost already spent')} · {money(r.incurred, lang)}</p>}{r.resolution && <blockquote>{r.resolution}</blockquote>}{r.failure && <Note tone="warning">{t('The refund did not go through.')} {t(r.failure)}</Note>}
      {!buyer && (r.state === 'requested' || !!r.reviewPaymentId && r.state === 'declined') && <Form submit="Offer refund" success="Refund offer sent to the buyer." onSubmit={f => s.perform('refundApprove', { refundId: r.id, amount: currency(f, 'amount'), incurred: currency(f, 'incurred'), notes: string(f, 'notes') })}>
        <div className="form-grid"><Field label="Refund amount (₹)" name="amount" min=".01" step=".01" type="number" defaultValue={(r.capturedAmount ?? r.amount ?? paid) / 100} readOnly={!!r.reviewPaymentId} required/><Field label="Cost already spent (₹)" name="incurred" min="0" step=".01" type="number" defaultValue={(r.incurred ?? 0) / 100} readOnly={!!r.reviewPaymentId} required hint="Material used and work done before the refund."/></div><Area label="Explain the amount" name="notes" defaultValue={r.resolution} required/></Form>}
      {buyer && r.state === 'requested' && (r.amount && r.resolution ? <div className="action-row"><Form submit="Accept this refund" success="Refund accepted." onSubmit={() => s.perform('refundConsent', { refundId: r.id, approve: true })}/><Form submit="Decline this refund" variant="secondary" success="Refund declined." onSubmit={() => s.perform('refundConsent', { refundId: r.id, approve: false })}/></div> : <p className="muted">{t('The group is reviewing your request.')}</p>)}
      {!buyer && ['approved', 'submitted'].includes(r.state) && <Form submit={r.state === 'approved' ? 'Send the refund' : 'Check refund status'} success="Refund status updated." confirm={r.state === 'approved' ? { title: 'Send this refund?', body: 'The agreed amount is returned to the buyer in test mode. This cannot be undone.' } : undefined} onSubmit={async () => { await api('/orders/' + s.orderId + '/refunds/process', { refundId: r.id }); await s.refresh(); }}/>}</div>)}
    {canAsk && <details><summary>{t('Request a refund')}</summary><Form submit="Send refund request" variant="secondary" success="Refund request sent." confirm={{ title: 'Request a refund?', body: 'Work and dispatch pause until the refund is agreed or declined.' }} onSubmit={f => s.perform('refundRequest', { reason: string(f, 'reason') })}><Area label="Reason" name="reason" required/></Form></details>}
    {canClose && (gatewayPending ? <p className="muted">{t('The payment status is checked with Razorpay before this order can be closed.')}</p> : null)}
    {canClose && <details><summary>{t(buyer ? 'Cancel this request' : 'Decline this request')}</summary><Form submit={buyer ? 'Cancel request' : 'Decline request'} variant="danger" success={buyer ? 'Request cancelled.' : 'Request declined.'} confirm={{ title: buyer ? 'Cancel this request?' : 'Decline this request?', body: 'This cannot be undone. No payment has been made.', danger: true }} onSubmit={f => s.perform('close', { reason: string(f, 'reason') })}><Field label="Reason" name="reason" required/></Form></details>}
  </Panel>;
}
