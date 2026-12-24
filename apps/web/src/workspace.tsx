import { useContext, useEffect, useState } from 'react';
import { Bell, BookCheck, ChartNoAxesCombined, ClipboardList, Grid2X2, House, Landmark, LogOut, Menu, Package, ReceiptText, Settings, ShieldCheck, ShoppingBag, Sparkles, UserRound, Users, Wallet, Warehouse, X } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Link, NavLink, Route, Routes, useNavigate } from 'react-router';
import type { Profile } from '../../../packages/shared/model.ts';
import type { workspace } from '../../api/views.ts';
import { api, err } from './api.ts';
import { BuyerPayments } from './buyer.tsx';
import { timeText } from './i18n.ts';
import { DigitalTwin, Finance, Ledger, Quality } from './insight.tsx';
import { Inventory, ManageCatalog, Members } from './leader.tsx';
import { Earnings, MemberGroup, MemberGroupDetail, Work } from './member.tsx';
import { forgetOfflineMember, rememberOfflineMember } from './offline.tsx';
import { OrderPage } from './order.tsx';
import { OrderList, Overview } from './overview.tsx';
import { ProfilePage, SettingsPage } from './profile.tsx';
import { GroupPage, LanguageToggle, Marketplace, ProductPage } from './public.tsx';
import { Badge, Brand, Button, Empty, ErrorText, Form, Go, Loading, Locale, PageTitle, Panel, useFeedback, useL, useResource } from './ui.tsx';
import { Assistant, clearDrafts } from './voice.tsx';

export type Desk = ReturnType<typeof workspace>;
export type WorkProps = { data: Desk; user: Profile; reload: () => Promise<void>; setUser: (p: Profile) => void };
type Item = [string, string, LucideIcon];
const buyerNav: Item[] = [['Overview', '', House], ['Marketplace', 'marketplace', ShoppingBag], ['My orders', 'orders', ClipboardList], ['Payments', 'payments', ReceiptText], ['Profile', 'profile', UserRound]];
const leaderNav: Item[] = [['Overview', '', Grid2X2], ['Orders', 'orders', ClipboardList], ['Members', 'members', Users], ['Products', 'products', Package], ['Inventory', 'inventory', Warehouse], ['Digital Twin', 'twin', ChartNoAxesCombined], ['Quality', 'quality', ShieldCheck], ['Finance', 'finance', Landmark], ['Trust Ledger', 'ledger', BookCheck], ['Settings', 'settings', Settings]];
const memberNav: Item[] = [['Home', '', House], ['Work', 'orders', ClipboardList], ['Earnings', 'earnings', Wallet], ['Profile', 'profile', UserRound], ['My group', 'group', Users]];

export function Workspace({ user, setUser }: { user: Profile; setUser: (p: Profile | null) => void }) {
  const t = useL(), go = useNavigate(), { toast } = useFeedback(), { lang } = useContext(Locale);
  const { data, error, reload } = useResource(() => api<Desk>('/workspace'), [user.id, user.groupId], 12000);
  const [menu, setMenu] = useState(false);
  useEffect(() => { if (user.role === 'member' && data && data.group?.id !== user.groupId) setUser({ ...user, groupId: data.group?.id }); }, [data?.group?.id, user.id, user.groupId]);
  useEffect(() => {
    if (user.role !== 'member') return;
    if (user.groupId) rememberOfflineMember(user.id); else forgetOfflineMember();
  }, [user.id, user.groupId, user.role]);
  const nav = user.role === 'buyer' ? buyerNav : user.role === 'leader' ? leaderNav : memberNav;
  const waiting = user.role === 'member' && !user.groupId;
  const visible = waiting ? [memberNav[0], memberNav[4], memberNav[3]] : nav;
  const route = (path: string) => '/workspace' + (path ? '/' + path : '');
  const name = (label: string, path: string) => t(waiting && path === 'group' ? 'Find a group' : label);
  const unread = data?.notifications.filter(n => !n.read).length ?? 0;
  async function logout() {
    try { await api('/auth/logout', {}); clearDrafts(user.id); forgetOfflineMember(); setUser(null); go('/signin'); } catch (e) { toast(err(e), true); }
  }
  const props = data ? { data, user, reload, setUser } : undefined;
  const only = (role: Profile['role'], page: React.ReactNode) => user.role === role ? page : <Denied/>;
  const member = (page: React.ReactNode) => user.role !== 'member' ? <Denied/> : waiting ? <MembershipRequired/> : page;
  return <div className={'workspace ' + user.role}><header className="desk-header"><div className="desk-brand"><Brand to="/workspace"/></div>
    <div className="desk-top-actions"><LanguageToggle/><NavLink className="icon-button" to="/workspace/assistant" aria-label={t('Assistant')}><Sparkles size={20}/></NavLink>
      <NavLink className="icon-button notification-icon" to="/workspace/notifications" aria-label={t('Notifications') + (unread ? ' ' + unread : '')}><Bell size={20}/>{unread > 0 && <i>{unread > 99 ? '99+' : unread}</i>}</NavLink>
      <Button variant="icon-button mobile-menu" onClick={() => setMenu(v => !v)} aria-expanded={menu} aria-controls="workspace-menu" aria-label={t('Toggle navigation')}>{menu ? <X size={22}/> : <Menu size={22}/>}</Button></div></header>
    <aside className={'desk-sidebar ' + (menu ? 'open' : '')}><div className="desk-identity"><span>{user.name.slice(0, 1).toUpperCase()}</span><div><strong>{user.name}</strong><small>{t(user.role === 'leader' ? 'SHG Leader' : user.role === 'member' ? 'SHG Member' : 'Buyer')}</small></div></div>
      <nav id="workspace-menu" aria-label={t('Workspace navigation')}>{visible.map(([label, path, Icon]) => <NavLink key={path} to={route(path)} end={!path} onClick={() => setMenu(false)}><Icon size={19}/> {name(label, path)}</NavLink>)}</nav>
      <Button variant="desk-logout" onClick={() => void logout()}><LogOut size={18}/> {t('Sign out')}</Button></aside>
    <div className="desk-content"><ErrorText message={error}/>{props ? <Routes>
      <Route index element={<Overview {...props}/>}/>
      <Route path="orders" element={waiting ? <MembershipRequired/> : user.role === 'member' ? <Work {...props}/> : <OrderList {...props}/>}/>
      <Route path="orders/:id" element={waiting ? <MembershipRequired/> : <OrderPage user={user} reloadDesk={reload}/>}/>
      <Route path="profile" element={<ProfilePage {...props}/>}/>
      <Route path="marketplace" element={only('buyer', <Marketplace user={user}/>)}/>
      <Route path="marketplace/products/:id" element={only('buyer', <ProductPage user={user}/>)}/>
      <Route path="marketplace/groups/:id" element={only('buyer', <GroupPage/>)}/>
      <Route path="payments" element={only('buyer', <BuyerPayments {...props}/>)}/>
      <Route path="group" element={only('member', <MemberGroup {...props}/>)}/>
      <Route path="group/:id" element={only('member', <MemberGroupDetail {...props}/>)}/>
      <Route path="earnings" element={member(<Earnings {...props}/>)}/>
      <Route path="members" element={only('leader', <Members {...props}/>)}/>
      <Route path="products" element={only('leader', <ManageCatalog {...props}/>)}/>
      <Route path="inventory" element={only('leader', <Inventory {...props}/>)}/>
      <Route path="twin" element={only('leader', <DigitalTwin {...props}/>)}/>
      <Route path="quality" element={only('leader', <Quality {...props}/>)}/>
      <Route path="finance" element={only('leader', <Finance {...props}/>)}/>
      <Route path="ledger" element={only('leader', <Ledger {...props}/>)}/>
      <Route path="settings" element={only('leader', <SettingsPage {...props}/>)}/>
      <Route path="assistant" element={<><PageTitle name="Voice and text assistant" description="Ask in English or Hindi. The assistant reads your records and never changes them without your confirmation."/><Panel><Assistant user={user} setUser={setUser} refresh={reload}/></Panel></>}/>
      <Route path="notifications" element={<><PageTitle name="Notifications" aside={unread > 0 && <Form submit="Mark all read" variant="secondary" success="" onSubmit={async () => { await api('/notifications/read', {}); await reload(); }}/>}/><Panel>{props.data.notifications.length ?
        props.data.notifications.map(n => <Link className={'list-row notification ' + (n.read ? '' : 'unread')} key={n.id} to={n.link.replace('/workspace/group', user.role === 'leader' ? '/workspace/members' : '/workspace/group')}><div><strong>{t(n.label)}</strong><small>{timeText(n.time, lang)}</small></div>{!n.read && <Badge>New</Badge>}</Link>)
        : <Empty icon={Bell}>No notifications yet.</Empty>}</Panel></>}/>
      <Route path="*" element={<Empty action={<Go to="/workspace">{t('Open workspace')}</Go>}>This page was not found.</Empty>}/>
    </Routes> : error ? <Button onClick={() => void reload()}>{t('Try again')}</Button> : <Loading/>}</div>
    {user.role === 'member' && <nav className="bottom-nav" aria-label={t('Member quick navigation')}>{visible.slice(0, 4).map(([label, path, Icon]) => <NavLink key={path} to={route(path)} end={!path}><Icon size={20}/>{name(label, path)}</NavLink>)}</nav>}
  </div>;
}
function Denied() { const t = useL(); return <><PageTitle name="Access restricted" description="This page belongs to a different role."/><Go to="/workspace">{t('Open workspace')}</Go></>; }
function MembershipRequired() { const t = useL(); return <><PageTitle name="Join a group to continue" description="Your SHG leader must approve your membership before work and earnings are available."/><Go to="/workspace/group">{t('Find a group')}</Go></>; }
