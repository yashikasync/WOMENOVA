import { useContext, useState } from 'react';
import type { ReactNode } from 'react';
import { ArrowRight, CircleCheck, Clock3, KeyRound, MapPin, Sparkles, UsersRound } from 'lucide-react';
import { Link } from 'react-router';
import type { Application, GroupListing, Profile } from '../../../packages/shared/model.ts';
import { api, ApiError, string } from './api.ts';
import { dayText } from './i18n.ts';
import { Badge, Button, Choice, Empty, Field, Form, Go, Locale, Note, PageTitle, Panel, Status, useL, useSay } from './ui.tsx';
import type { Desk, WorkProps } from './workspace.tsx';

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const unique = (values: string[]) => values.filter((v, i) => v && values.findIndex(x => same(x, v)) === i).sort((a, b) => a.localeCompare(b));

/** Where the signed-in member stands with a group, read from the saved applications. Every member page uses this, so they always agree. */
export function joinState(data: Desk, groupId: string): { state: 'none' | 'pending' | 'declined' | 'joined'; reason?: string } {
  if (data.group?.id === groupId) return { state: 'joined' };
  const latest = data.member?.applications.find(a => a.groupId === groupId);
  return latest?.status === 'pending' ? { state: 'pending' } : latest?.status === 'declined' ? { state: 'declined', reason: latest.reason } : { state: 'none' };
}
/** Groups that take requests, plus any group this member already deals with. */
const visibleGroups = (data: Desk) => data.groups.filter(g => g.open || ['pending', 'joined'].includes(joinState(data, g.id).state));

/** Example photos by kind of work, for groups that have not published a product photo. */
const workPhotos: [RegExp, string][] = [
  [/embroid|chikan|kantha|zari/i, 'embroidery'], [/weav|loom/i, 'weaving'], [/food|spice|pickle|snack|papad|bak(e|ing)/i, 'food'],
  [/potter|clay|terracotta|craft|basket|bamboo|gift/i, 'pottery'], [/home|living|linen/i, 'weaving'], [/textile|stitch|tailor|sew|cloth|garment|fabric|print/i, 'tailoring'],
];
export function GroupPhoto({ group: g }: { group: GroupListing }) {
  const t = useL(), [failed, setFailed] = useState<string[]>([]), work = [g.category, ...g.requiredSkills].join(' ');
  const example = '/images/' + (workPhotos.find(([words]) => words.test(work))?.[1] ?? 'workshop') + '.webp';
  const src = [g.cover, example, '/images/workshop.webp'].find(x => x && !failed.includes(x));
  return src ? <><img src={src} alt="" loading="lazy" decoding="async" onError={() => setFailed(list => [...list, src])}/>{src !== g.cover && <span className="example-photo">{t('Example photo')}</span>}</> : null;
}
/** The one place where a member applies to a group or sees the answer. */
export function JoinAction({ group: g, data, reload, withMessage = false }: { group: Pick<GroupListing, 'id' | 'open'>; data: Desk; reload: WorkProps['reload']; withMessage?: boolean }) {
  const t = useL(), { state, reason } = joinState(data, g.id);
  if (state === 'joined') return <div className="join-state"><Badge tone="success"><CircleCheck size={15}/>{t('Joined')}</Badge></div>;
  if (state === 'pending') return <div className="join-state"><Badge tone="busy"><Clock3 size={15}/>{t('Application pending')}</Badge><small>{t('The leader will answer your request.')}</small></div>;
  if (data.group) return null;
  if (!g.open) return <p className="muted">{t('This group is not taking requests now.')}</p>;
  return <>{state === 'declined' && <div className="join-state"><Badge tone="danger">Not accepted</Badge>{reason && <small>{reason}</small>}</div>}
    <Form submit={state === 'declined' ? 'Apply again' : 'Apply to join'} success="Request sent. The leader will review it." onSubmit={async f => { await api('/groups/apply', { groupId: g.id, message: string(f, 'message') }); await reload(); }}>
      {withMessage && <Field label="Message" name="message" maxLength={1000} placeholder="Tell the leader about your work"/>}</Form></>;
}

/** Why a group suits this member. Only facts from the two records count: a shared skill, or the same place. */
function match(user: Profile, g: GroupListing) {
  const places = (text: string) => text.split(',').map(x => x.trim()).filter(Boolean);
  const skills = g.requiredSkills.filter(s => user.skills.some(x => same(x, s))), place = places(g.location).find(p => places(user.location).some(x => same(x, p)));
  return { skills, place, score: skills.length * 2 + (place ? 1 : 0) };
}
function GroupTile({ group: g, data, user, reload }: { group: GroupListing } & Pick<WorkProps, 'data' | 'user' | 'reload'>) {
  const t = useL(), say = useSay(), { state } = joinState(data, g.id), suits = match(user, g);
  // A member of one group cannot open another group's page.
  const to = state === 'joined' ? '/workspace/group' : data.group ? undefined : '/workspace/group/' + g.id;
  const why = data.group ? [] : [suits.skills.length ? say('Needs your skill: ' + suits.skills.join(', '), 'आपका कौशल चाहिए: ' + suits.skills.map(t).join(', ')) : '', suits.place ? say('Near you in ' + suits.place, 'आपके पास: ' + suits.place) : ''].filter(Boolean);
  const photo = <><GroupPhoto group={g}/><span className="product-pill">{t(g.category)}</span></>;
  return <article className="group-tile" aria-label={g.name}>{to ? <Link className="tile-photo" to={to} tabIndex={-1} aria-hidden="true">{photo}</Link> : <div className="tile-photo">{photo}</div>}
    <div className="tile-body"><h3>{to ? <Link to={to}>{g.name}</Link> : g.name}</h3><p className="place"><MapPin size={15}/>{g.location}</p>
      {!!why.length && <p className="tile-why"><Sparkles size={15}/>{why.join(' · ')}</p>}<p className="tile-text">{g.description}</p>
      {!!g.requiredSkills.length && <div className="chips">{g.requiredSkills.map(s => <Badge key={s}>{s}</Badge>)}</div>}
      <div className="tile-action"><JoinAction group={g} data={data} reload={reload}/></div></div></article>;
}
function TileSection({ title, sub, groups, ...rest }: { title: string; sub?: string; groups: GroupListing[] } & Pick<WorkProps, 'data' | 'user' | 'reload'>) {
  const t = useL();
  return groups.length ? <section className="tile-section" aria-label={t(title)}><div className="section-title"><div><h2>{t(title)}</h2>{sub && <p className="muted">{t(sub)}</p>}</div></div>
    <div className="tile-grid">{groups.map(g => <GroupTile key={g.id} group={g} {...rest}/>)}</div></section> : null;
}
/** Photo cards on Home: the member's own group or the best matches first, then the other groups. */
export function GroupGallery({ data, user, reload }: Pick<WorkProps, 'data' | 'user' | 'reload'>) {
  const t = useL(), rest = { data, user, reload }, all = visibleGroups(data), own = all.filter(g => g.id === data.group?.id);
  const suggested = data.group ? [] : all.map(g => ({ g, score: match(user, g).score })).filter(x => x.score > 0).sort((a, b) => b.score - a.score).slice(0, 3).map(x => x.g);
  const others = all.filter(g => !own.includes(g) && !suggested.includes(g));
  if (!all.length) return <Panel title="Women-led groups"><Empty icon={UsersRound}>No group is taking requests now. Check again soon.</Empty></Panel>;
  return <><TileSection title="Your group" groups={own} {...rest}/><TileSection title="Recommended for you" sub="Chosen from the skills and location in your profile." groups={suggested} {...rest}/>
    {!data.group && !suggested.length && <Note><Link className="inline-link" to="/workspace/profile">{t('Add your skills and location to your profile to see groups that suit you.')}</Link></Note>}
    <TileSection title={own.length ? 'Other women-led groups' : suggested.length ? 'More women-led groups' : 'Women-led groups'} sub={own.length ? 'You can belong to one group at a time.' : undefined} groups={others} {...rest}/></>;
}
export function HomeWelcome({ data, user }: Pick<WorkProps, 'data' | 'user'>) {
  const t = useL(), say = useSay(), first = user.name.split(' ')[0], waiting = data.member?.applications.filter(a => a.status === 'pending').length ?? 0;
  return <section className="welcome"><div className="welcome-copy"><h1>{say('Hello, ' + first, 'नमस्ते, ' + first)}</h1>
    {data.group ? <><p>{t('Your work, your earnings and your group in one place.')}</p><div className="welcome-group"><strong>{data.group.name}</strong><Badge tone="success"><CircleCheck size={15}/>{t('Joined')}</Badge></div></>
      : <><p>{t('Find a women-led group that needs your skills, then share the work and the earnings.')}</p>
        {waiting > 0 && <Link className="welcome-status" to="/workspace/group"><Clock3 size={17}/>{say(waiting === 1 ? 'Your application is with the group leader.' : 'Your ' + waiting + ' applications are with the group leaders.', waiting === 1 ? 'आपका आवेदन समूह की लीडर के पास है।' : 'आपके ' + waiting + ' आवेदन समूहों की लीडर के पास हैं।')}<ArrowRight size={16}/></Link>}</>}
    <div className="action-row">{data.group ? <Go to="/workspace/orders">{t('See my work')}</Go> : <Go to="/workspace/group">{t('Find a group')}</Go>}</div></div>
    <div className="welcome-photos"><img src="/images/workshop.webp" alt={t('Two women sewing jute totes in a workshop')} fetchPriority="high"/><img src="/images/pottery.webp" alt=""/><img src="/images/weaving.webp" alt=""/></div></section>;
}

function JoinWithCode({ data, reload }: Pick<WorkProps, 'data' | 'reload'>) {
  const say = useSay(), [sent, setSent] = useState<Application>(), name = data.groups.find(g => g.id === sent?.groupId)?.name;
  async function send(f: FormData) {
    const code = string(f, 'code').trim();
    if (!code) throw new ApiError('Enter the join code from your SHG leader.', 0, ['code']);
    try { setSent(await api<Application>('/groups/apply', { code, message: string(f, 'message') })); }
    catch (e) { throw e instanceof ApiError && e.status === 404 ? new ApiError('No group has this code. Check it with your SHG leader.', 404, ['code']) : e; }
    await reload();
  }
  return <Panel title="Join with code" sub="Ask your SHG leader for the group code." className="join-panel" aside={<span className="card-icon"><KeyRound size={19}/></span>}>
    <Form key={sent?.id} className="join-form" submit="Request to join" success="Request sent. Your leader will review it." onSubmit={send}>
      <Field label="Join code" name="code" maxLength={30} autoComplete="off" autoCapitalize="characters" spellCheck={false} aria-required="true"/><Field label="Message" name="message" maxLength={1000} placeholder="Tell the leader about your work"/></Form>
    {sent && name && joinState(data, sent.groupId).state === 'pending' && <Note>{say('Your request to join ' + name + ' is waiting for the leader.', name + ' से जुड़ने का आपका अनुरोध लीडर के पास है।')}</Note>}</Panel>;
}
function GroupCard({ group: g, children }: { group: GroupListing; children: ReactNode }) {
  const t = useL();
  return <Panel className="find-card"><div className="find-head"><span className="find-thumb"><GroupPhoto group={g}/></span><div><h3><Link to={'/workspace/group/' + g.id}>{g.name}</Link></h3><p className="place"><MapPin size={15}/>{g.location}</p></div></div>
    <p>{g.description}</p><Badge>{g.category}</Badge>
    <dl className="find-facts"><div><dt>{t('Skills sought')}</dt><dd>{g.requiredSkills.length ? g.requiredSkills.map(t).join(', ') : t('Contact the group')}</dd></div><div><dt>{t('Members')}</dt><dd>{g.members}</dd></div><div><dt>{t('Completed orders')}</dt><dd>{g.completed}</dd></div></dl>
    <div className="tile-action">{children}</div></Panel>;
}
/** The search and application page for a member without a group. */
export function FindGroup({ data, reload }: WorkProps) {
  const t = useL(), say = useSay(), [location, setLocation] = useState(''), [category, setCategory] = useState(''), [skill, setSkill] = useState('');
  const all = visibleGroups(data), place = location.trim().toLowerCase();
  const results = all.filter(g => g.location.toLowerCase().includes(place) && (!category || same(g.category, category)) && (!skill || g.requiredSkills.some(s => same(s, skill))));
  const clear = () => { setLocation(''); setCategory(''); setSkill(''); };
  return <><PageTitle name="Find a group" description="Use a code from your leader, or search for a group and ask to join."/>
    <JoinWithCode data={data} reload={reload}/>
    <Panel title="Find a group near you"><div className="form-grid three"><Field label="Filter by location" value={location} onChange={e => setLocation(e.target.value)} placeholder="City or state"/>
      <Choice label="Filter by category" value={category} onChange={e => setCategory(e.target.value)}><option value="">{t('Any category')}</option>{unique(all.map(g => g.category)).map(c => <option key={c} value={c}>{t(c)}</option>)}</Choice>
      <Choice label="Filter by skill" value={skill} onChange={e => setSkill(e.target.value)}><option value="">{t('Any skill')}</option>{unique(all.flatMap(g => g.requiredSkills)).map(s => <option key={s} value={s}>{t(s)}</option>)}</Choice></div>
      <div className="find-count"><p role="status">{say(results.length + (results.length === 1 ? ' group found' : ' groups found'), results.length + (results.length === 1 ? ' समूह मिला' : ' समूह मिले'))}</p>{(place || category || skill) && <Button type="button" variant="quiet" onClick={clear}>{t('Clear filters')}</Button>}</div></Panel>
    {results.length ? <div className="card-grid">{results.map(g => <GroupCard key={g.id} group={g}><JoinAction group={g} data={data} reload={reload} withMessage/></GroupCard>)}</div> : <Empty icon={UsersRound}>No open groups match your filters.</Empty>}
    <MyApplications data={data} reload={reload}/></>;
}
export function MyApplications({ data, reload }: Pick<WorkProps, 'data' | 'reload'>) {
  const { lang } = useContext(Locale), t = useL(), list = data.member?.applications ?? [];
  if (data.group && !list.length) return null;
  return <Panel title="My applications" className="my-applications">{list.length ? list.map(a => { const g = data.groups.find(x => x.id === a.groupId); return <div className="list-row" key={a.id}><div className="with-icon">{g && <span className="thumb"><GroupPhoto group={g}/></span>}<div><strong>{g?.name}</strong><small>{[t('Sent') + ' ' + dayText(a.created, lang), t(a.reason || a.message)].filter(Boolean).join(' · ')}</small></div></div>
    <span className="row-end"><Status value={a.status}/>{a.status === 'pending' && <Form submit="Withdraw" variant="quiet" success="Application withdrawn." onSubmit={async () => { await api('/groups/applications/' + a.id, { decision: 'withdrawn', reason: '' }); await reload(); }}/>}</span></div>; }) : <Empty>You have not applied to any group yet.</Empty>}</Panel>;
}
