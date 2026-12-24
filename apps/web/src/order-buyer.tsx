import { useContext, useState } from 'react';
import { CreditCard, PackageCheck, RefreshCw } from 'lucide-react';
import { indiaDay, inDays, money } from '../../../packages/shared/model.ts';
import type { Installment, Order } from '../../../packages/shared/model.ts';
import { api, currency, err, num, string } from './api.ts';
import { paymentLabel, paymentSteps, ReceiptSheet } from './buyer.tsx';
import type { Receipt } from './buyer.tsx';
import { Meter } from './charts.tsx';
import { dayText, timeText } from './i18n.ts';
import { isMade, isPlanning, RefundPanel } from './order-parts.tsx';
import type { Subject, View, Buyer } from './order-parts.tsx';
import { Area, Badge, Button, ErrorText, Field, Form, Locale, Note, Pairs, Panel, Status, useFeedback, useL, useSay } from './ui.tsx';

type Checkout = { id: string; amount: number; step: Installment; adapter: 'mock' | 'razorpay_test'; keyId?: string; orderId?: string };
type RazorpayWidget = { open: () => void; on: (event: 'payment.failed', handler: (e: { error?: { description?: string; metadata?: { payment_id?: string } } }) => void) => void };
let checkoutScript: Promise<void> | undefined;
function loadRazorpay() {
  if ('Razorpay' in window) return Promise.resolve();
  checkoutScript ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js'; script.async = true; script.onload = () => resolve();
    script.onerror = () => { checkoutScript = undefined; script.remove(); reject(new Error('Razorpay could not be loaded. Check your connection and try again.')); };
    document.head.appendChild(script);
  });
  return checkoutScript;
}
function PayCard({ s, data, status }: { s: Subject; data: Buyer; status: Order['status'] }) {
  const { lang } = useContext(Locale), t = useL(), { toast } = useFeedback(), [busy, setBusy] = useState(false), [error, setError] = useState(''), [mock, setMock] = useState<Checkout>();
  const q = data.quotes.at(-1)!, balance = status === 'ready', amount = balance ? data.balanceDue : q.method === 'full' ? q.cost.buyerTotal : q.cost.advance, last = data.attempts.at(-1);
  const guard = async (work: () => Promise<void>) => { setBusy(true); setError(''); try { await work(); } catch (e) { setError(err(e)); } finally { setBusy(false); } };
  const start = () => guard(async () => {
    const payment = await api<Checkout>('/orders/' + s.orderId + '/checkout', {});
    if (payment.adapter === 'mock') { setMock(payment); return; }
    await loadRazorpay();
    const Widget = (window as unknown as { Razorpay: new (options: Record<string, unknown>) => RazorpayWidget }).Razorpay;
    const widget = new Widget({ key: payment.keyId, amount: payment.amount, currency: 'INR', order_id: payment.orderId, name: 'Womenova', description: t(paymentSteps[payment.step]), theme: { color: '#39245c' },
      handler: (proof: object) => void guard(async () => {
        try { await api('/orders/' + s.orderId + '/verify', { ...proof, id: payment.id }); toast('Payment verified.'); } finally { await s.refresh(); }
      }), modal: { ondismiss: () => void s.refresh() } });
    widget.on('payment.failed', e => void api('/orders/' + s.orderId + '/payment-failed', { id: payment.id, reason: e.error?.description || 'Payment failed', paymentId: e.error?.metadata?.payment_id }).catch(() => {}));
    widget.open();
  });
  const answer = (fail: boolean) => guard(async () => {
    try { await api('/orders/' + s.orderId + '/verify', { id: mock!.id, demo: true, fail }); toast(fail ? 'The simulated payment was declined. You can try again.' : 'Simulated payment recorded.', fail); } finally { setMock(undefined); await s.refresh(); }
  });
  return <Panel title={balance ? 'Pay the balance' : 'Pay to start production'} sub={balance ? 'All units passed the quality check. The group sends them after this payment.' : 'The group starts work after your payment is verified.'} className="highlight">
    {last && <Note tone="warning">{t('The last payment attempt did not go through.')} {t(last.reason)} · {timeText(last.time, lang)}</Note>}
    <div className="pay-row"><strong className="amount">{money(amount, lang)}</strong><Badge>{data.paymentAdapter === 'mock' ? 'Simulated payment' : 'Razorpay Test Mode'}</Badge><Button onClick={() => void start()} disabled={busy}><CreditCard size={18}/>{t(busy ? 'Working…' : last ? 'Try again' : 'Pay now')}</Button>
      {data.gatewayPending && <Button variant="secondary" disabled={busy} onClick={() => void guard(async () => { const r = await api<{ captured?: number }>('/orders/' + s.orderId + '/reconcile', {}); await s.refresh(); toast(r.captured ? 'Payment verified.' : 'Razorpay has not recorded a payment yet.'); })}><RefreshCw size={16}/>{t('Check payment status')}</Button>}</div>
    {!balance && <p className="muted">{t('Pay before')} {timeText(q.expires, lang)}</p>}<ErrorText message={error}/>
    {mock && <dialog className="dialog" ref={d => { if (d && !d.open) d.showModal(); }} onClose={() => { if (!busy) setMock(undefined); }} aria-label={t('Simulated payment')}><Badge>Simulated payment</Badge><h2>{money(mock.amount, lang)}</h2><p>{t('This is a test. No money moves and no card is needed.')}</p>
      <div className="action-row"><Button type="button" disabled={busy} onClick={() => void answer(false)} autoFocus>{t('Pay (simulated)')}</Button><Button type="button" variant="secondary" disabled={busy} onClick={() => void answer(true)}>{t('Test a declined payment')}</Button><Button type="button" variant="quiet" onClick={() => setMock(undefined)}>{t('Close')}</Button></div></dialog>}</Panel>;
}
function QuoteCard({ s, data, status }: { s: Subject; data: Buyer; status: Order['status'] }) {
  const { lang } = useContext(Locale), t = useL(), say = useSay(), q = data.quotes.at(-1)!, c = q.cost, expired = q.expires < new Date().toISOString(), open = status === 'quoted' && q.state === 'offered' && !expired, cash = (v: number) => money(v, lang);
  return <Panel title="Quote" sub={say('Version ' + q.version, 'संस्करण ' + q.version)} aside={<Status value={expired && ['offered', 'accepted'].includes(q.state) && !data.payments.length ? 'expired' : q.state}/>} className={open ? 'highlight' : ''}>
    <div className="quote-lines"><div><span>{t('Price for all units')}</span><strong>{cash(c.base)}</strong></div><div><span>{t('Service fee (2%)')}</span><strong>{cash(c.buyerFee)}</strong></div><div className="total"><span>{t('Total to pay')}</span><strong>{cash(c.buyerTotal)}</strong></div></div>
    <Pairs data={[['Delivery by', dayText(q.date, lang)], ['Terms', t(q.terms)], ...(open ? [['Valid until', timeText(q.expires, lang)] as [string, string]] : [])]}/>
    {open && <><Form submit="Accept quote" success="Quote accepted. You can pay now." onSubmit={f => s.perform('accept', { quoteId: q.id, method: string(f, 'method') })}><fieldset className="options"><legend>{t('How do you want to pay?')}</legend>
        <label><input type="radio" name="method" value="full" defaultChecked/><span><strong>{t('Pay in full now')}</strong><small>{cash(c.buyerTotal)}</small></span></label>
        {c.partial && <label><input type="radio" name="method" value="advance"/><span><strong>{t('Pay for raw material first')}</strong><small>{say(cash(c.advance) + ' now, ' + cash(c.balance) + ' after the quality check', cash(c.advance) + ' अभी, ' + cash(c.balance) + ' गुणवत्ता जाँच के बाद')}</small></span></label>}</fieldset></Form>
      <details><summary>{t('Ask for a change')}</summary><Form submit="Send change request" variant="secondary" success="Change request sent." onSubmit={f => s.perform('revise', { message: string(f, 'message') })}><Area label="What should change?" name="message" required/></Form></details></>}
    {data.quotes.length > 1 && <details><summary>{t('Earlier quotes')}</summary>{data.quotes.slice(0, -1).toReversed().map(v => <div className="list-row" key={v.id}><strong>{say('Version ' + v.version, 'संस्करण ' + v.version)} · {cash(v.cost.buyerTotal)}</strong><Status value={v.state}/></div>)}</details>}</Panel>;
}
export function BuyerOrder({ s, view, data }: { s: Subject; view: View; data: Buyer }) {
  const { lang } = useContext(Locale), t = useL(), say = useSay(), status = view.status, q = data.quotes.at(-1), [receipt, setReceipt] = useState<Receipt>();
  const canPay = !!q && !data.refundInReview && (status === 'accepted' && q.expires > new Date().toISOString() || status === 'ready' && data.balanceDue > 0), pendingDate = data.deliveryProposals.find(d => d.state === 'pending');
  return <>
    {pendingDate && <Panel title="New delivery date proposed" className="highlight"><p><strong>{dayText(pendingDate.date, lang)}</strong> · {pendingDate.reason}</p><div className="action-row top"><Form submit="Accept new date" success="New date accepted." onSubmit={() => s.perform('respondDelivery', { proposalId: pendingDate.id, approve: true })}/>
      <Form submit="Keep the current date" variant="secondary" success="Your answer was sent." onSubmit={() => s.perform('respondDelivery', { proposalId: pendingDate.id, approve: false })}/></div></Panel>}
    {canPay && <PayCard s={s} data={data} status={status}/>}
    {['dispatched', 'delivered'].includes(status) && <Panel title={status === 'delivered' ? 'Did your order arrive?' : 'On the way'} className="highlight" sub={status === 'delivered' ? 'The group recorded a delivery. Please check the goods and confirm.' : undefined}>
      <Pairs data={[['Courier', view.tracking?.carrier], ['Tracking number', view.tracking?.code], ...(view.delivery ? [['Delivery note', view.delivery.note], ['Please confirm by', timeText(view.delivery.confirmBy, lang)]] as [string, string][] : [])]}/>
      <div className="top"><Form submit="Confirm delivery" success="Delivery confirmed. Thank you." confirm={{ title: 'Did all units arrive?', body: 'Confirming completes the order. If something is wrong, send a message or request a refund first.' }} onSubmit={() => s.perform('delivery')}/></div></Panel>}
    {isMade(status) && <Panel title="Production progress"><div className="progress-pair"><div><div className="stage-line"><span>{t('Passed quality check')}</span><strong>{view.produced} / {view.quantity}</strong></div><Meter value={view.produced} max={view.quantity} label={say(view.produced + ' of ' + view.quantity + ' passed', view.quantity + ' में से ' + view.produced + ' सही')}/></div>
      <div><div className="stage-line"><span>{t('Packed for dispatch')}</span><strong>{view.collected} / {view.quantity}</strong></div><Meter value={view.collected} max={view.quantity} label={say(view.collected + ' of ' + view.quantity + ' packed', view.quantity + ' में से ' + view.collected + ' पैक')}/></div></div></Panel>}
    {q ? <QuoteCard s={s} data={data} status={status}/> : !['cancelled', 'declined'].includes(status) && <Panel title="Quote"><p className="with-icon"><PackageCheck size={20}/>{t('The group is checking materials, people and dates. You will get a quote here, and you pay nothing before you accept it.')}</p></Panel>}
    {!!data.payments.length && <Panel title="Payments and receipts">{data.payments.map(p => <div className="list-row" key={p.id}><div><strong>{t(paymentSteps[p.step])}</strong><small>{timeText(p.paid!, lang)}</small></div><div className="row-end"><strong>{money(p.amount, lang)}</strong><Badge>{paymentLabel(p)}</Badge>
      <Button variant="quiet small" onClick={() => setReceipt({ id: p.id, orderId: s.orderId, product: view.product, kind: p.step, amount: p.amount, time: p.paid!, adapter: p.adapter, reference: undefined, review: p.review })}>{t('Receipt')}</Button></div></div>)}{data.balanceDue > 0 && !['cancelled', 'declined'].includes(status) && <div className="list-row"><span>{t('Balance before dispatch')}</span><strong>{money(data.balanceDue, lang)}</strong></div>}</Panel>}
    {receipt && <ReceiptSheet receipt={receipt} name={s.user.organization || s.user.name} close={() => setReceipt(undefined)}/>}
    <Panel title="Your request"><Pairs data={[['Quantity', view.quantity], ['Delivery address', data.address], ['Customization', data.custom || t('Standard')], ['Budget', data.budget ? money(data.budget, lang) : t('Open')], ['Notes', data.note || '—']]}/>
      {isPlanning(status) && <details><summary>{t('Change the request')}</summary><Form submit="Save changes" success="Changes sent to the group." confirm={{ title: 'Change this request?', body: 'The current quote and work invitations are cancelled. The group plans the order again.' }} onSubmit={f => s.perform('amendRequest', { quantity: num(f, 'quantity'), budget: currency(f, 'budget'), date: string(f, 'date'), address: string(f, 'address'), custom: string(f, 'custom'), note: string(f, 'note') })}>
        <div className="form-grid"><Field label="Quantity" name="quantity" type="number" min={data.minimum} max={10000} defaultValue={view.quantity} required/><Field label="Delivery date" name="date" type="date" min={inDays(indiaDay(), 1)} defaultValue={view.date} required/><Field label="Budget (₹)" name="budget" type="number" min="0" step=".01" defaultValue={data.budget / 100}/><Field label="Delivery address" name="address" defaultValue={data.address} required/></div><Area label="Customization" name="custom" defaultValue={data.custom}/><Area label="Notes" name="note" defaultValue={data.note}/></Form></details>}</Panel>
    {data.deliveryProposals.some(d => d.state !== 'pending') && <Panel title="Earlier delivery changes">{data.deliveryProposals.filter(d => d.state !== 'pending').map(d => <div className="list-row" key={d.id}><span>{dayText(d.date, lang)} · {d.reason}</span><Status value={d.state}/></div>)}</Panel>}
    <RefundPanel s={s} refunds={data.refunds} paid={data.paid} status={status} gatewayPending={data.gatewayPending}/></>;
}
