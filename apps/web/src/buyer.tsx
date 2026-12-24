import { useContext, useState } from 'react';
import { Printer, ReceiptText } from 'lucide-react';
import { Link } from 'react-router';
import { money } from '../../../packages/shared/model.ts';
import { timeText } from './i18n.ts';
import { Badge, Brand, Button, Empty, Kpi, Locale, PageTitle, Pairs, Panel, useL } from './ui.tsx';
import type { Desk, WorkProps } from './workspace.tsx';

export type Receipt = NonNullable<Desk['buyer']>['payments'][number];
export const paymentSteps: Record<string, string> = { full: 'Full payment', advance: 'Raw material advance', balance: 'Balance after quality check', refund: 'Refund' };
/** Simulated and Test Mode money is never shown as a real payment. */
export const paymentLabel = (p: { adapter: string; review: boolean }) => p.review ? 'Payment under review' : p.adapter === 'mock' ? 'Simulated payment' : 'Razorpay Test Mode';
export function BuyerPayments({ data, user }: WorkProps) {
  const { lang } = useContext(Locale), t = useL(), [open, setOpen] = useState<Receipt>(), b = data.buyer!;
  return <><PageTitle name="Payments" description="Receipts and refunds for all your orders."/>
    <div className="metrics"><Kpi label="To pay now" value={money(b.totals.toPay, lang)}/><Kpi label="Paid so far" value={money(b.totals.spent, lang)}/><Kpi label="Receipts" value={b.payments.filter(p => p.amount > 0).length}/></div>
    {data.attention.filter(a => /:(pay|balance)$/.test(a.id)).map(a => <Link className="feedback notice-link" key={a.id} to={a.link}>{a.text[lang]}</Link>)}
    <Panel title="Payment history">{b.payments.length ? b.payments.map(p => <div className="list-row" key={p.id}><div><strong>{t(paymentSteps[p.kind] ?? p.kind)}</strong><small><Link className="inline-link" to={'/workspace/orders/' + p.orderId}>{p.product}</Link> · {timeText(p.time, lang)}</small></div>
      <div className="row-end"><strong className={p.amount < 0 ? 'refund' : ''}>{money(p.amount, lang)}</strong><Badge>{paymentLabel(p)}</Badge><Button variant="quiet small" type="button" onClick={() => setOpen(p)}><ReceiptText size={16}/>{t('Receipt')}</Button></div></div>) : <Empty icon={ReceiptText}>Payments appear here after you pay for an order.</Empty>}</Panel>
    {open && <ReceiptSheet receipt={open} name={user.organization || user.name} close={() => setOpen(undefined)}/>}</>;
}
export function ReceiptSheet({ receipt: p, name, close }: { receipt: Receipt; name: string; close: () => void }) {
  const { lang } = useContext(Locale), t = useL();
  return <dialog className="dialog receipt" ref={d => { if (d && !d.open) d.showModal(); }} onClose={close} aria-label={t('Receipt')}><div className="receipt-head"><Brand/><Badge>{paymentLabel(p)}</Badge></div>
    <h2>{t(p.amount < 0 ? 'Refund receipt' : 'Payment receipt')}</h2><p className="receipt-amount">{money(Math.abs(p.amount), lang)}</p>
    <Pairs data={[['Paid for', p.product], ['Payment', t(paymentSteps[p.kind] ?? p.kind)], ['Buyer', name], ['Date', timeText(p.time, lang)], ['Order', p.orderId], ['Reference', p.reference ?? p.id]]}/>
    <p className="muted">{t('This is a test record. No real money was moved, and it is not a tax invoice.')}</p>
    <div className="action-row no-print"><Button variant="secondary" type="button" onClick={close} autoFocus>{t('Close')}</Button><Button type="button" onClick={() => print()}><Printer size={17}/>{t('Print')}</Button></div></dialog>;
}
