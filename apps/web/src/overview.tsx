import { useContext, useState } from 'react';
import { ChevronRight, ClipboardList, PackageCheck, ShoppingBag } from 'lucide-react';
import { Link } from 'react-router';
import { money } from '../../../packages/shared/model.ts';
import type { Order } from '../../../packages/shared/model.ts';
import { Bars, CapacityChart, Meter, percent } from './charts.tsx';
import { dayText } from './i18n.ts';
import { MemberHome } from './member.tsx';
import { AttentionList, Empty, Go, Kpi, Locale, PageTitle, Panel, Status, statusName, Tabs, useL, useSay, Units } from './ui.tsx';
import { Brief } from './voice.tsx';
import type { Desk, WorkProps } from './workspace.tsx';

const finished = ['completed', 'cancelled', 'declined'];
export function Overview(props: WorkProps) {
  const { data, user } = props, { lang } = useContext(Locale), t = useL(), say = useSay(), first = user.name.split(' ')[0];
  if (user.role === 'member') return <MemberHome {...props}/>;
  const open = data.orders.filter(o => !finished.includes(o.status)), hello = say('Hello, ' + first, 'नमस्ते, ' + first);
  if (data.leader) {
    const k = data.leader.kpis, twin = data.leader.twin, pipeline = twin.pipeline.filter(p => p.count);
    return <><PageTitle name={hello} description={data.group?.name}/>
      <div className="metrics"><Kpi label="Open orders" value={k.openOrders} note={money(k.openValue, lang)} to="/workspace/orders"/>
        <Kpi label="In production" value={k.unitsDone + ' / ' + k.unitsInProduction} note={t('units accepted')} to="/workspace/orders"/>
        <Kpi label="Booked in the next 7 days" value={percent(k.load, lang)} note={t('of available hours')} to="/workspace/twin"/>
        <Kpi label="First-pass quality" value={percent(k.firstPass, lang)} note={k.awaitingInspection ? say(k.awaitingInspection + ' units to inspect', k.awaitingInspection + ' इकाइयाँ जाँचनी हैं') : t('No units waiting')} to="/workspace/quality"/>
        <Kpi label="Balances due" value={money(k.balancesDue, lang)} note={t('from buyers')} to="/workspace/finance"/></div>
      <div className="split"><Panel title="Needs your attention"><AttentionList items={data.attention}/></Panel>
        <Panel title="Team capacity" sub="Next 14 days, from accepted work and member availability."><CapacityChart days={twin.days}/></Panel></div>
      <Brief topic="operations" title="Operations summary"/>
      <div className="split"><Panel title="Order pipeline" sub="Value of open orders at each step.">{pipeline.length ? <Bars head={['Step', 'Value']} rows={pipeline.map(p => ({ id: p.status, label: t(statusName(p.status)), value: p.value, text: money(p.value, lang), note: say(p.count + (p.count === 1 ? ' order' : ' orders'), p.count + ' ऑर्डर') }))}/> : <Empty>No open orders.</Empty>}</Panel>
        <Panel title="Recent orders" aside={<Go to="/workspace/orders" variant="quiet" arrow>{t('View all')}</Go>}><OrderRows orders={data.orders.slice().reverse().slice(0, 5)}/></Panel></div></>;
  }
  const totals = data.buyer!.totals;
  return <><PageTitle name={hello} description="Your bulk requests and deliveries." aside={<Go to="/workspace/marketplace" arrow>{t('Browse marketplace')}</Go>}/>
    <div className="metrics"><Kpi label="Open orders" value={totals.active} to="/workspace/orders"/><Kpi label="In production" value={totals.making} to="/workspace/orders"/>
      <Kpi label="To pay now" value={money(totals.toPay, lang)} to="/workspace/payments"/><Kpi label="Paid so far" value={money(totals.spent, lang)} to="/workspace/payments"/></div>
    <Panel title="Needs your attention"><AttentionList items={data.attention}/></Panel>
    <Panel title="My orders" aside={<Go to="/workspace/orders" variant="quiet" arrow>{t('View all')}</Go>}>{data.orders.length ? <OrderRows orders={(open.length ? open : data.orders).slice().reverse().slice(0, 5)}/>
      : <Empty icon={ShoppingBag} action={<Go to="/workspace/marketplace">{t('Browse marketplace')}</Go>}>Your first bulk request will appear here.</Empty>}</Panel></>;
}
export function OrderRows({ orders }: { orders: Desk['orders'] }) {
  const { lang } = useContext(Locale), t = useL();
  return orders.length ? <div>{orders.map(o => <Link key={o.id} className="list-row order-row" to={'/workspace/orders/' + o.id}>
    <span className="thumb">{o.image ? <img src={o.image} alt="" loading="lazy"/> : <PackageCheck size={20}/>}</span>
    <div><strong>{o.product}</strong><small><Units n={o.quantity}/> · {dayText(o.date, lang)}{o.amount !== undefined && ' · ' + money(o.amount, lang)}</small>{o.status === 'production' && <Meter value={o.produced} max={o.quantity} label={o.produced + ' / ' + o.quantity}/>}</div>
    <Status value={o.status}/><ChevronRight size={18}/></Link>)}</div> : <Empty/>;
}
const filters: [string, string, (s: Order['status']) => boolean][] = [['open', 'Open', s => !finished.includes(s)], ['new', 'Before production', s => ['requested', 'planning', 'inviting', 'quoted', 'accepted'].includes(s)],
  ['making', 'In production', s => ['production', 'ready'].includes(s)], ['sent', 'On the way', s => ['dispatched', 'delivered'].includes(s)], ['past', 'Finished', s => finished.includes(s)]];
export function OrderList({ data, user }: WorkProps) {
  const t = useL(), [filter, setFilter] = useState('open'), [query, setQuery] = useState('');
  const rows = data.orders.filter(o => filters.find(([id]) => id === filter)![2](o.status) && (o.product + ' ' + o.group).toLowerCase().includes(query.toLowerCase())).reverse();
  return <><PageTitle name={user.role === 'buyer' ? 'My orders' : 'Orders'} aside={user.role === 'buyer' ? <Go to="/workspace/marketplace" arrow>{t('Browse marketplace')}</Go> : undefined}/>
    <div className="toolbar"><Tabs label="Filter orders" value={filter} onChange={setFilter} tabs={filters.map(([id, name, match]) => [id, name, data.orders.filter(o => match(o.status)).length])}/>
      <input className="search" type="search" aria-label={t('Search orders')} placeholder={t('Search orders')} value={query} onChange={e => setQuery(e.target.value)}/></div>
    <Panel>{rows.length ? <OrderRows orders={rows}/> : <Empty icon={ClipboardList}>No orders match this view.</Empty>}</Panel></>;
}
