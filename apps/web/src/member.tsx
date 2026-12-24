import { useContext } from 'react';
import { ArrowLeft, ClipboardList, MapPin, Wallet } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { indiaDay, money } from '../../../packages/shared/model.ts';
import type { Profile } from '../../../packages/shared/model.ts';
import type { groupProfile } from '../../api/views.ts';
import { api } from './api.ts';
import { Bars, Meter } from './charts.tsx';
import { dayText } from './i18n.ts';
import { FindGroup, GroupGallery, GroupPhoto, HomeWelcome, JoinAction, MyApplications } from './groups.tsx';
import { AttentionList, Badge, Empty, ErrorText, Field, Form, Kpi, Loading, Locale, PageTitle, Panel, ReadAloud, Status, useL, useResource, useSay, Units } from './ui.tsx';
import { Brief, weekdays } from './voice.tsx';
import type { Desk, WorkProps } from './workspace.tsx';

/** One Home for every member. The work panels appear once a leader has approved the membership. */
export function MemberHome({ data, user, reload, setUser }: WorkProps) {
  const { lang } = useContext(Locale), m = data.member!, tasks = m.tasks.filter(x => x.done < x.units);
  const earned = data.earnings.reduce((n, e) => n + e.earned, 0), paid = data.earnings.reduce((n, e) => n + e.paid, 0);
  return <><HomeWelcome data={data} user={user}/>
    {data.group && <><div className="metrics"><Kpi label="Work invitations" value={m.invitations.length} to="/workspace/orders"/><Kpi label="Open tasks" value={tasks.length} to="/workspace/orders"/><Kpi label="Verified earnings" value={money(earned, lang)} to="/workspace/earnings"/><Kpi label="Not paid yet" value={money(earned - paid, lang)} to="/workspace/earnings"/></div>
    <Panel title="For you today"><AttentionList items={data.attention}/></Panel>
    {!!tasks.length && <Panel title="My tasks"><TaskRows tasks={tasks}/></Panel>}
    <Brief topic="day" title="My day in short"/>
    <Panel title="My availability" sub="Your leader sees this before offering work. Accepted work does not change."><AvailabilityForm user={user} save={async p => { setUser(p); await reload(); }}/></Panel></>}
    <GroupGallery data={data} user={user} reload={reload}/></>;
}
export function AvailabilityForm({ user, save }: { user: Profile; save: (p: Profile) => Promise<void> }) {

  return <Form key={user.hours + user.days.join()} submit="Save availability" variant="secondary" success="Your availability was updated." onSubmit={async f => save(await api<Profile>('/profile/availability', { hours: Number(f.get('hours')), days: f.getAll('days').map(Number) }))}>
    <Field label="Available hours per day" name="hours" type="number" min="0" max="12" defaultValue={user.hours} required/><Days selected={user.days}/></Form>;
}
export function Days({ selected }: { selected: number[] }) {
  const t = useL();
  return <fieldset className="days-field"><legend>{t('Working days')}</legend>{weekdays.map((name, i) => <label key={name}><input type="checkbox" name="days" value={i} defaultChecked={selected.includes(i)}/><span>{t(name)}</span></label>)}</fieldset>;
}
function TaskRows({ tasks }: { tasks: NonNullable<Desk['member']>['tasks'] }) {
  const { lang } = useContext(Locale), t = useL(), today = indiaDay();
  return <div>{tasks.map(x => <Link key={x.id} className="list-row task-row" to={'/workspace/orders/' + x.orderId}><div><strong>{t(x.stageName)} · {x.product}</strong><small>{t('Due')} {dayText(x.end, lang)} · {money(x.rate, lang)} / {t('unit')}</small><Meter value={x.done} max={x.units} label={x.done + ' / ' + x.units}/></div>
    <span className="row-end">{x.done < x.units && x.end < today && <Badge tone="danger">Late</Badge>}<strong>{x.done}/{x.units}</strong></span></Link>)}</div>;
}
export function Work({ data }: WorkProps) {
  const { lang } = useContext(Locale), t = useL(), m = data.member!, open = m.tasks.filter(x => x.done < x.units), done = m.tasks.filter(x => x.done >= x.units);
  const listed = new Set([...m.invitations, ...m.tasks].map(x => x.orderId)), other = data.orders.filter(o => !listed.has(o.id)).reverse();
  return <><PageTitle name="Work" description="You choose which work to accept. Nothing is assigned without your agreement."/>
    <Panel title="Work invitations">{m.invitations.length ? m.invitations.map(i => <Link key={i.id} to={'/workspace/orders/' + i.orderId} className="list-row"><div><strong>{t(i.stageName)} · {i.product}</strong><small><Units n={i.units}/> · {dayText(i.start, lang)} – {dayText(i.end, lang)}</small></div><span className="row-end"><strong>{money(i.units * i.rate, lang)}</strong><Badge tone="busy">Reply needed</Badge></span></Link>) : <Empty>No pending invitations.</Empty>}</Panel>
    <Panel title="Accepted tasks">{open.length ? <TaskRows tasks={open}/> : <Empty icon={ClipboardList}>No active tasks.</Empty>}</Panel>
    {!!done.length && <Panel title="Finished tasks"><TaskRows tasks={done}/></Panel>}
    {!!other.length && <Panel title="Other group orders" sub="Orders where you check quality, verify work or vote on a payout.">{other.map(o => <Link key={o.id} to={'/workspace/orders/' + o.id} className="list-row"><div><strong>{o.product}</strong><small><Units n={o.quantity}/> · {dayText(o.date, lang)}</small></div><Status value={o.status}/></Link>)}</Panel>}</>;
}
export function Earnings({ data }: WorkProps) {
  const { lang } = useContext(Locale), t = useL(), say = useSay(), rows = data.earnings;
  const sum = (pick: (e: typeof rows[number]) => number) => rows.reduce((n, e) => n + pick(e), 0), total = sum(e => e.earned), paid = sum(e => e.paid), approved = sum(e => e.approved);
  const read = say('Verified earnings ' + money(total) + '. Paid ' + money(paid) + '. Not paid yet ' + money(total - paid) + '.', 'सत्यापित कमाई ' + money(total, 'hi') + '। भुगतान ' + money(paid, 'hi') + '। बाकी ' + money(total - paid, 'hi') + '।');
  return <><PageTitle name="Earnings" description="Pay is counted only for work that a person has checked." aside={<ReadAloud text={read} lang={lang}/>}/>
    <div className="metrics"><Kpi label="Verified earnings" value={money(total, lang)}/><Kpi label="Paid (demo)" value={money(paid, lang)}/><Kpi label="Not paid yet" value={money(total - paid, lang)} note={approved ? t('Approved by the group') + ' ' + money(approved, lang) : undefined}/></div>
    {rows.length > 1 && <Panel title="Earnings by order"><Bars head={['Order', 'Verified earnings']} rows={rows.map(e => ({ id: e.orderId, label: e.product, value: e.earned, text: money(e.earned, lang), note: t('Paid (demo)') + ' ' + money(e.paid, lang) }))}/></Panel>}
    <Panel title="How it was calculated">{rows.length ? rows.map(e => <div className="record" key={e.orderId}><div className="list-row"><Link className="text-link" to={'/workspace/orders/' + e.orderId}>{e.product}</Link><Badge tone={e.paid ? 'success' : ''}>{e.paid ? 'Paid (demo)' : e.approved ? 'Approved, awaiting payout' : 'In progress'}</Badge></div>
      {e.contributions.map(c => <div className="list-row" key={c.id}><span>{t(c.description)}</span><span className="row-end">{c.units} × {money(c.rate, lang)} = <strong>{money(c.units * c.rate, lang)}</strong><Badge tone={c.verified ? 'success' : ''}>{c.verified ? 'Verified' : 'Pending'}</Badge></span></div>)}</div>) : <Empty icon={Wallet}>No earnings recorded yet.</Empty>}</Panel></>;
}
export function MemberGroup(props: WorkProps) {
  const { data, user, reload, setUser } = props, t = useL(), own = data.groups.find(g => g.id === data.group?.id);
  if (!own) return <FindGroup {...props}/>;
  return <><PageTitle name="My group"/>
    <Panel className="own-group"><div className="group-head"><div className="group-banner"><GroupPhoto group={own}/><span className="product-pill">{t(own.category)}</span></div><div><div className="panel-head"><div><h2>{own.name}</h2><p className="place"><MapPin size={15}/>{own.location}</p></div><div className="row-end">{data.member?.delegated && <Badge tone="busy">Quality reviewer</Badge>}<JoinAction group={own} data={data} reload={reload}/></div></div><p>{own.description}</p>
      <div className="chips"><strong>{t('Skills confirmed by your leader')}</strong>{data.member?.verified.length ? data.member.verified.map(s => <Badge key={s} tone="success">{s}</Badge>) : <span className="muted">{t('None yet. Ask your leader to confirm your skills.')}</span>}</div>
      <Form submit="Leave group" variant="secondary" success="You left the group." confirm={{ title: 'Leave this group?', body: 'You can leave only when your accepted work and payout reviews are finished. Your past earnings stay on record.', danger: true }} onSubmit={async () => { await api('/groups/leave', {}); setUser({ ...user, groupId: undefined }); await reload(); }}/></div></div></Panel>
    <MyApplications data={data} reload={reload}/></>;
}
export type GroupInfo = NonNullable<ReturnType<typeof groupProfile>>;
export function GroupFacts({ info }: { info: GroupInfo }) {
  const t = useL(), g = info.group;
  return <><Panel><p className="lead">{g.description}</p><div className="chips"><strong>{t('Skills sought')}</strong>{g.requiredSkills.length ? g.requiredSkills.map(s => <Badge key={s}>{s}</Badge>) : <span className="muted">{t('Contact the group')}</span>}</div></Panel>
    <div className="metrics"><Kpi label="Members" value={info.members}/><Kpi label="Completed orders" value={info.completed}/><Kpi label="Units delivered" value={info.delivered}/><Kpi label="Published products" value={info.products.length}/></div></>;
}
export function MemberGroupDetail({ data, user, reload }: WorkProps) {
  const { id } = useParams(), t = useL(), { data: info, error } = useResource(() => api<GroupInfo>('/groups/' + id + '/profile'), [id]), listed = data.groups.find(g => g.id === id);
  return <><Link className="back" to="/workspace/group"><ArrowLeft size={16}/> {t(user.groupId ? 'My group' : 'Find a group')}</Link><ErrorText message={error}/>
    {info ? <><div className="group-head">{listed && <div className="group-banner"><GroupPhoto group={listed}/></div>}<PageTitle name={info.group.name} description={info.group.location} aside={<Badge>{info.group.category}</Badge>}/></div><GroupFacts info={info}/>
      <Panel title="Membership" sub="The leader reviews every request."><JoinAction group={info.group} data={data} reload={reload} withMessage/></Panel></> : !error && <Loading/>}</>;
}
