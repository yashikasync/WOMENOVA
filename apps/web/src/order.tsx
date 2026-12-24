import { useContext, useState } from 'react';
import { ArrowLeft, Sparkles } from 'lucide-react';
import { Link, useParams } from 'react-router';
import type { Profile } from '../../../packages/shared/model.ts';
import { api } from './api.ts';
import { dayText, timeText, unitsText } from './i18n.ts';
import { BuyerOrder } from './order-buyer.tsx';
import { LeaderOrder } from './order-leader.tsx';
import { MemberOrder } from './order-member.tsx';
import { Messages } from './order-parts.tsx';
import type { Subject, View } from './order-parts.tsx';
import { AttentionList, Button, ErrorText, Loading, Locale, PageTitle, Panel, Progress, Status, useL, useResource } from './ui.tsx';
import { Assistant } from './voice.tsx';

/** One page for every role. The server decides what each role receives. */
export function OrderPage({ user, reloadDesk }: { user: Profile; reloadDesk: () => Promise<void> }) {
  const { id: orderId = '' } = useParams(), [assist, setAssist] = useState(false), { lang } = useContext(Locale), t = useL();
  const { data, error, reload } = useResource(() => api<View>('/orders/' + orderId), [orderId], 12000);
  const refresh = async () => { await Promise.all([reload(), reloadDesk()]); };
  const s: Subject = { user, orderId, refresh, perform: async (action, body = {}) => { try { return await api('/orders/' + orderId + '/action', { action, ...body }); } finally { await refresh(); } } };
  /** The page already names the product, so the steps do not repeat it. */
  const own = (text: string) => { const rest = text.startsWith(data!.product + ': ') ? text.slice(data!.product.length + 2) : text; return rest[0].toUpperCase() + rest.slice(1); };
  const back = <Link className="back" to="/workspace/orders"><ArrowLeft size={16}/>{t(user.role === 'member' ? 'Back to work' : 'Back to orders')}</Link>;
  if (!data) return <>{back}<ErrorText message={error}/>{!error && <Loading/>}</>;
  return <>{back}<ErrorText message={error}/>
    <PageTitle name={data.product} description={[data.group.name, unitsText(data.quantity, lang), t('Due') + ' ' + dayText(data.date, lang)].join(' · ')} aside={<div className="action-row"><Status value={data.status}/><Button variant="secondary" aria-expanded={assist} onClick={() => setAssist(v => !v)}><Sparkles size={17}/>{t('Ask the assistant')}</Button></div>}/>
    <Progress status={data.status}/>{assist && <Panel title="Voice and text assistant"><Assistant user={user} orderId={orderId} refresh={refresh}/></Panel>}
    {!!data.next.length && <Panel title="Next steps"><AttentionList items={data.next.map(a => ({ ...a, text: { en: own(a.text.en), hi: own(a.text.hi) } }))} links={false}/></Panel>}
    {data.buyer && <BuyerOrder s={s} view={data} data={data.buyer}/>}{data.leader && <LeaderOrder s={s} view={data} data={data.leader}/>}{data.member && <MemberOrder s={s} data={data.member} status={data.status}/>}
    {user.role !== 'member' && <Messages s={s} messages={data.messages} other={user.role === 'buyer' ? data.group.name : data.leader!.buyer.organization || data.leader!.buyer.name}/>}
    <Panel title="Order history"><ol className="timeline">{data.timeline.toReversed().map((i, index) => <li key={index}><strong>{t(i.event)}</strong>{i.note && <p>{t(i.note)}</p>}<small>{timeText(i.time, lang)}</small></li>)}</ol></Panel></>;
}
