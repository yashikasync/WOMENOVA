import { useContext, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { Link } from 'react-router';
import { money } from '../../../packages/shared/model.ts';
import { Bars, CapacityChart, Meter, percent, QualityChart } from './charts.tsx';
import { timeText } from './i18n.ts';
import { Badge, Empty, Kpi, Locale, Note, PageTitle, Panel, statusName, useL, useSay, Units } from './ui.tsx';
import { Brief, weekdays } from './voice.tsx';
import type { WorkProps } from './workspace.tsx';

const paceNames: Record<number, string> = { 70: 'Learning', 100: 'Skilled', 120: 'Fast' };
export function DigitalTwin({ data }: WorkProps) {
  const { lang } = useContext(Locale), t = useL(), say = useSay(), l = data.leader!, w = l.twin;
  const busiest = Math.max(1, ...w.members.map(m => Math.max(m.weekHours, m.openHours)));
  return <><PageTitle name="Digital Twin" description="A live model of your group, recalculated from members, orders, stock and money every time you open it."/>
    <div className="metrics"><Kpi label="Members ready to work" value={w.members.filter(m => m.skills.length && m.hours > 0).length + ' / ' + w.members.length}/><Kpi label="Booked in the next 7 days" value={percent(l.kpis.load, lang)} note={t('of available hours')}/>
      <Kpi label="Free working capital" value={money(w.capital.free, lang)} note={say(money(w.capital.reserved) + ' reserved', money(w.capital.reserved, 'hi') + ' आरक्षित')}/><Kpi label="Materials to reorder" value={w.materials.filter(m => m.short).length}/></div>
    <Panel title="Team capacity" sub="Next 14 days, from accepted work and member availability."><CapacityChart days={w.days}/></Panel>
    <Panel title="Members and workload" sub="Open hours come from accepted work that is not finished.">{w.members.length ? w.members.map(m => <div className="twin-row" key={m.id}><div><strong>{m.name}</strong><small>{m.hours} {t('hours a day')} · {m.days.map(d => t(weekdays[d])).join(', ')}</small></div>
      <div className="chips">{m.skills.length ? m.skills.map(s => <Badge key={s.skill} tone={s.pace > 100 ? 'success' : ''}>{t(s.skill) + (s.pace === 100 ? '' : ' · ' + t(paceNames[s.pace]))}</Badge>) : <Badge tone="danger">Skills not confirmed</Badge>}</div>
      <div><Meter value={m.openHours} max={busiest} label={m.openHours + ' h'} danger={m.openHours > m.weekHours}/><small>{say(m.openHours + ' open hours · ' + money(m.recentPaid) + ' paid in 90 days', m.openHours + ' घंटे का काम बाकी · 90 दिनों में ' + money(m.recentPaid, 'hi') + ' मिले')}</small></div></div>) : <Empty>Approve members to build your team model.</Empty>}</Panel>
    <div className="split"><Panel title="Equipment">{w.equipment.length ? w.equipment.map(e => <div className="list-row" key={e.name}><div><strong>{t(e.name)}</strong><small>{e.slots === null ? t('Daily limit not recorded') : say('Busiest day uses ' + e.peak + ' of ' + e.slots, 'सबसे व्यस्त दिन ' + e.slots + ' में से ' + e.peak + ' उपयोग में')}</small></div>{e.slots !== null && <Meter value={e.peak} max={e.slots} label={e.peak + ' / ' + e.slots} danger={e.peak >= e.slots}/>}</div>) : <Empty>No equipment recorded.</Empty>}</Panel>
      <Panel title="Raw material">{w.materials.length ? w.materials.map(m => <div className="list-row" key={m.id}><div><strong>{m.name}</strong><small>{say(m.available + ' ' + m.unit + ' free · ' + m.reserved + ' reserved · ' + m.incoming + ' expected', m.available + ' ' + t(m.unit) + ' उपलब्ध · ' + m.reserved + ' आरक्षित · ' + m.incoming + ' आने वाला')}</small></div>{m.short ? <Badge tone="danger">Reorder</Badge> : <Badge tone="success">Enough</Badge>}</div>) : <Empty/>}</Panel></div>
    <p className="muted">{t('Updated')} {timeText(w.updated, lang)}</p></>;
}
export function Quality({ data }: WorkProps) {
  const { lang } = useContext(Locale), t = useL(), say = useSay(), l = data.leader!, q = l.quality;
  return <><PageTitle name="Quality" description="Results come only from checks done by people."/>
    <div className="metrics"><Kpi label="First-pass quality" value={percent(q.firstPass, lang)} note={say(q.firstUnits + ' units checked', q.firstUnits + ' इकाइयाँ जाँची गईं')}/><Kpi label="Sent for rework" value={q.rework} note={t('units')}/><Kpi label="Tasks finished on time" value={q.onTimeTasks + ' / ' + q.completedTasks}/><Kpi label="Waiting for a check" value={l.kpis.awaitingInspection} note={t('units')}/></div>
    <Brief topic="quality" title="Quality insight"/>
    {q.observations ? <><div className="split"><Panel title="Results by day" sub="Share of units accepted at each check."><QualityChart rows={q.history}/></Panel>
      <Panel title="Recurring defects">{q.defects.length ? <Bars head={['Defect', 'Units']} rows={q.defects.slice(0, 6).map(([name, units]) => ({ id: name, label: t(name), value: units, text: String(units) }))}/> : <Empty>No defects recorded.</Empty>}</Panel></div>
      <Panel title="Member quality and training" sub="Use this to offer practice and support. It does not change anyone’s pay.">{l.memberQuality.map(m => <div className="list-row" key={m.id}><div><strong>{m.name}</strong><small>{say(m.units + ' units checked · ' + m.onTime + ' of ' + m.completed + ' tasks on time', m.units + ' इकाइयाँ जाँची गईं · ' + m.completed + ' में से ' + m.onTime + ' काम समय पर')}{m.topDefect && ' · ' + t('Practise') + ': ' + m.topDefect}</small></div><strong>{percent(m.firstPass, lang)}</strong></div>)}</Panel></>
      : <Panel><Empty icon={ShieldCheck}>Quality results appear after the first check in an order.</Empty></Panel>}</>;
}
export function Finance({ data }: WorkProps) {
  const { lang } = useContext(Locale), t = useL(), l = data.leader!, rows = l.finance.map(f => ({ ...f, order: data.orders.find(o => o.id === f.id)! })).filter(f => f.collected || f.payable).reverse();
  const sum = (pick: (f: typeof rows[number]) => number) => rows.reduce((n, f) => n + pick(f), 0), cash = (v: number) => money(v, lang);
  return <><PageTitle name="Finance" description="Calculated from verified test payments, recorded costs and checked work."/>
    <div className="metrics"><Kpi label="Received from buyers" value={cash(sum(f => f.net))} note={sum(f => f.refunded) ? t('after refunds') : undefined}/><Kpi label="Balances due" value={cash(sum(f => f.due))}/><Kpi label="Platform fees" value={cash(sum(f => f.feeReserve + f.recognized))} note={t('2% buyer fee and 3% SHG fee')}/><Kpi label="Group surplus" value={cash(l.kpis.earnedSurplus)} note={t('completed orders')}/><Kpi label="Free working capital" value={cash(l.twin.capital.free)}/></div>
    <Note>{t('Payments are simulated or in Razorpay Test Mode. Payouts to members are recorded, not transferred.')}</Note>
    <Panel title="Order accounts">{rows.length ? <div className="table-scroll"><table className="data-table"><thead><tr>{['Order', 'Price to pay', 'Received', 'Due', 'Fees', 'Surplus', 'Payout'].map(h => <th scope="col" key={h}>{t(h)}</th>)}</tr></thead><tbody>{rows.map(f => <tr key={f.id}><th scope="row"><Link className="inline-link" to={'/workspace/orders/' + f.id}>{f.order.product}</Link><small><Units n={f.order.quantity}/> · {t(statusName(f.order.status))}</small></th>
      <td>{cash(f.payable)}</td><td>{cash(f.net)}</td><td>{cash(f.due)}</td><td>{cash(f.feeReserve + f.recognized)}</td><td>{f.order.status === 'completed' ? cash(f.surplus) : '—'}</td><td>{f.payout ? t(statusName(f.payout)) : '—'}</td></tr>)}</tbody></table></div> : <Empty>Accounts appear after a buyer accepts a quote.</Empty>}</Panel></>;
}
/** Record ids become the short codes shown on batches. */
const readable = (detail: string) => detail.replace(/\b([0-9a-f]{6})[0-9a-f]{2}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\b/g, (_id, short: string) => '#' + short.toUpperCase()).split(' · ');
export function Ledger({ data }: WorkProps) {
  const { lang } = useContext(Locale), t = useL(), [query, setQuery] = useState(''), l = data.leader!;
  const names = new Map([[l.group.leaderId, t('Leader')], ['payment-adapter', t('Payment system')], ...l.members.map(m => [m.id, m.name] as [string, string])]);
  const rows = l.audit.filter(a => [a.event, t(a.event), a.detail, names.get(a.actor) ?? ''].join(' ').toLowerCase().includes(query.toLowerCase()));
  return <><PageTitle name="Trust Ledger" description="A permanent record of what happened and who did it. Corrections are added as new entries."/>
    <div className="toolbar"><input className="search" type="search" aria-label={t('Search the ledger')} placeholder={t('Search the ledger')} value={query} onChange={e => setQuery(e.target.value)}/></div>
    <Panel>{rows.length ? rows.map(a => <div className="list-row" key={a.id}><div><strong>{t(a.event)}</strong><small>{names.get(a.actor) ?? t('Buyer')}{a.detail && ' · ' + readable(a.detail).map(t).join(' · ')}</small></div><span className="row-end">{a.orderId && <Link className="inline-link" to={'/workspace/orders/' + a.orderId}>{t('Order')}</Link>}<time dateTime={a.time}>{timeText(a.time, lang)}</time></span></div>) : <Empty>No matching entries.</Empty>}</Panel></>;
}
