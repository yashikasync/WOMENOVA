import { useContext, useEffect, useState } from 'react';
import { ArrowLeft, Bell, ChartNoAxesCombined, ChevronRight, ClipboardList, Grid2X2, House, Landmark, LogOut, Menu, Package, Settings, ShoppingBag, Sparkles, UserRound, Users, Wallet, Warehouse, X } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Link, NavLink, Route, Routes, useNavigate, useParams } from 'react-router';
import { defaultSkills, money } from '../../../packages/shared/model.ts';
import type { Profile, PublicGroup } from '../../../packages/shared/model.ts';
import type { workspace } from '../../api/views.ts';
import { api, err, num, string } from './api.ts';
import { GroupCard, GroupPage, LanguageToggle, Marketplace, ProductPage } from './public.tsx';
import { Area, Badge, Brand, Button, Choice, Empty, ErrorText, Field, Form, Go, Loading, Locale, PageTitle, Panel, ReadAloud, Status, useL, useResource } from './ui.tsx';
import { Assistant, clearDrafts } from './voice.tsx';
import { Inventory, ManageCatalog, ManageGroup } from './leader.tsx';
import { OrderPage } from './order.tsx';
import { forgetOfflineMember, rememberOfflineMember } from './offline.tsx';

export type Desk=ReturnType<typeof workspace>;
export type WorkProps={data:Desk;user:Profile;reload:()=>Promise<void>;setUser:(p:Profile)=>void};
type Item=[string,string,LucideIcon];
const buyerNav:Item[]=[['Overview','',House],['Marketplace','marketplace',ShoppingBag],['My orders','orders',ClipboardList],['Profile','profile',UserRound]];
const leaderNav:Item[]=[['Overview','',Grid2X2],['Orders','orders',ClipboardList],['Members & group','group',Users],['Catalog','catalog',Package],['Inventory','inventory',Warehouse],['Digital Twin','twin',ChartNoAxesCombined],['Financials','finance',Landmark],['Trust Ledger','ledger',Settings],['Profile','profile',UserRound]];
const memberNav:Item[]=[['Home','',House],['Work','orders',ClipboardList],['Earnings','earnings',Wallet],['Profile','profile',UserRound],['My group','group',Users]];

export function Workspace({user,setUser}:{user:Profile;setUser:(p:Profile|null)=>void}) {
  const t=useL(),go=useNavigate();
  const {data,error,reload}=useResource(()=>api<Desk>('/workspace'),[user.id,user.groupId],12000);
  const [menu,setMenu]=useState(false),[exitError,setExitError]=useState('');
  useEffect(()=>{
    if(user.role==='member'&&data&&data.group?.id!==user.groupId) setUser({...user,groupId:data.group?.id});
  },[data?.group?.id,user.id,user.groupId]);
  useEffect(()=>{
    if(user.role!=='member')return;
    if(user.groupId)rememberOfflineMember(user.id);else forgetOfflineMember();
  },[user.id,user.groupId,user.role]);
  const nav=user.role==='buyer'?buyerNav:user.role==='leader'?leaderNav:memberNav;
  const memberAwaitingApproval=user.role==='member'&&!user.groupId;
  const visibleNav=nav.filter(([_,path])=>user.role!=='member'||user.groupId||!['orders','earnings'].includes(path));
  const route=(path:string)=>'/workspace'+(path?'/'+path:'');
  const navLabel=(label:string,path:string)=>t(memberAwaitingApproval&&path==='group'?'Find a group':label);
  const unread=data?.notifications.filter(n=>!n.read).length??0;
  async function logout(){try{await api('/auth/logout',{});clearDrafts(user.id);forgetOfflineMember();setUser(null);go('/signin')}catch(e){setExitError(err(e))}}
  const children=data?{data,user,reload,setUser}:undefined;
  return <div className={'workspace '+user.role}><header className="desk-header"><div className="desk-brand"><Brand to="/workspace"/></div>
    <div className="desk-top-actions"><LanguageToggle/><NavLink className="icon-button" to="/workspace/assistant" aria-label={t('Assistant')}><Sparkles size={20}/></NavLink>
      <NavLink className="icon-button notification-icon" to="/workspace/notifications" aria-label={t('Notifications')+(unread?' '+unread:'')}><Bell size={20}/>{unread>0&&<i>{unread}</i>}</NavLink>
      <Button variant="icon-button mobile-menu" onClick={()=>setMenu(v=>!v)} aria-expanded={menu} aria-controls="workspace-menu" aria-label={t('Toggle navigation')}>{menu?<X size={22}/>:<Menu size={22}/>}</Button></div></header>
    <aside className={'desk-sidebar '+(menu?'open':'')}><div className="desk-identity"><span>{user.name.slice(0,1).toUpperCase()}</span><div><strong>{user.name}</strong><small>{t(user.role==='leader'?'SHG Leader':user.role==='member'?'SHG Member':'Buyer')}</small></div></div>
      <nav id="workspace-menu" aria-label="Workspace navigation">{visibleNav.map(([label,path,Icon])=><NavLink key={path} to={route(path)} end={!path} onClick={()=>setMenu(false)}><Icon size={19}/> {navLabel(label,path)}</NavLink>)}</nav>
      <Button variant="desk-logout" onClick={()=>void logout()}><LogOut size={18}/> {t('Sign out')}</Button><ErrorText message={exitError}/></aside>
    <div className="desk-content"><ErrorText message={error}/>{children?<Routes>
      <Route index element={<Overview {...children}/>}/><Route path="orders" element={memberAwaitingApproval?<MembershipRequired/>:<OrderList {...children}/>}/>
      <Route path="orders/:id" element={memberAwaitingApproval?<MembershipRequired/>:<OrderPage user={user} reloadDesk={reload}/>}/>
      <Route path="profile" element={<ProfilePage {...children}/>}/>
      <Route path="marketplace" element={user.role==='buyer'?<Marketplace/>:<WorkspaceDenied/>}/>
      <Route path="marketplace/products/:id" element={user.role==='buyer'?<ProductPage/>:<WorkspaceDenied/>}/>
      <Route path="marketplace/groups/:id" element={user.role==='buyer'?<GroupPage/>:<WorkspaceDenied/>}/>
      <Route path="group" element={user.role==='leader'?<ManageGroup {...children}/>:user.role==='member'?<MemberGroup {...children}/>:<WorkspaceDenied/>}/>
      <Route path="group/:id" element={user.role==='member'?<MemberGroupDetail {...children}/>:<WorkspaceDenied/>}/>
      <Route path="catalog" element={user.role==='leader'?<ManageCatalog {...children}/>:<WorkspaceDenied/>}/>
      <Route path="inventory" element={user.role==='leader'?<Inventory {...children}/>:<WorkspaceDenied/>}/>
      <Route path="twin" element={user.role==='leader'?<Twin {...children}/>:<WorkspaceDenied/>}/>
      <Route path="finance" element={user.role==='leader'?<Financials {...children}/>:<WorkspaceDenied/>}/>
      <Route path="ledger" element={user.role==='leader'?<Ledger {...children}/>:<WorkspaceDenied/>}/>
      <Route path="earnings" element={user.role!=='member'?<WorkspaceDenied/>:memberAwaitingApproval?<MembershipRequired/>:<Earnings {...children}/>}/>
      <Route path="assistant" element={<><PageTitle name="Voice and text assistant"/><Panel><Assistant refresh={reload}/></Panel></>}/>
      <Route path="notifications" element={<><PageTitle name="Notifications"/><Panel>{children.data.notifications.length?<div className="stack">
        <Form submit="Mark all read" variant="secondary" onSubmit={async()=>{await api('/notifications/read',{});await reload()}}/>
        {children.data.notifications.map(n=><Link className="list-row" key={n.id} to={n.link}><div><strong>{n.label}</strong><small>{new Date(n.time).toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata'})}</small></div>{!n.read&&<Badge>New</Badge>}</Link>)}</div>:<Empty/>}</Panel></>}/>
      <Route path="*" element={<Empty>Workspace page not found.</Empty>}/>
    </Routes>:error?null:<Loading/>}</div>
    {user.role==='member'&&<nav className="bottom-nav" aria-label="Member quick navigation">{(user.groupId?memberNav.slice(0,4):[memberNav[0],memberNav[4],memberNav[3]]).map(([label,path,Icon])=><NavLink key={path} to={route(path)} end={!path}><Icon size={20}/>{navLabel(label,path)}</NavLink>)}</nav>}
  </div>;
}

function WorkspaceDenied(){const t=useL();return <><PageTitle name="Access restricted" description="This page belongs to a different role."/><Go to="/workspace">{t('Open workspace')}</Go></>}
function MembershipRequired(){const t=useL();return <><PageTitle name="Join a group to continue" description="Your SHG leader must approve your membership before work and earnings are available."/><Go to="/workspace/group">{t('Find a group')}</Go></>}

function Overview(props:WorkProps) {
  const {data,user}=props,t=useL();
  const open=data.orders.filter(o=>!['completed','cancelled','declined'].includes(o.status));
  if(user.role==='member') {
    const member=data.member;
    return <><PageTitle name={user.groupId?'Home':'Discover groups'} description={user.groupId?data.group?.name:'Apply to a group near you or use a code from your SHG leader.'}/>
      {user.groupId?<><div className="metrics"><Metric name="Work invitations" value={member?.invitations.length??0}/><Metric name="Accepted tasks" value={member?.tasks.filter(x=>x.done<x.units).length??0}/><Metric name="Verified earnings" value={money(data.earnings.reduce((n,e)=>n+e.earned,0))}/></div>
      <Panel title="Work invitations" aside={<Go variant="quiet" to="/workspace/orders">{t('Work')}</Go>}>{member?.invitations.length?member.invitations.map(i=><Link key={i.id} to={'/workspace/orders/'+i.orderId} className="list-row"><div><strong>{i.product}</strong><small>{i.units} {t('Units')} · {money(i.rate)} / unit</small></div><ChevronRight size={19}/></Link>):<Empty>No pending invitations.</Empty>}</Panel><Panel title="Accepted tasks">{member?.tasks.length?member.tasks.map(i=><Link key={i.id} className="list-row" to={'/workspace/orders/'+i.orderId}><div><strong>{i.stageName}</strong><small>{i.done}/{i.units} · {i.end}</small></div><ChevronRight size={19}/></Link>):<Empty>No active tasks.</Empty>}</Panel></>:<MemberGroup {...props} nested/>}</>;
  }
  return <><PageTitle name={'Hello, '+user.name.split(' ')[0]} description={data.group?.name??'Your bulk requests and deliveries.'}
    aside={user.role==='buyer'?<Go to="/workspace/marketplace" arrow>{t('Marketplace')}</Go>:<Badge>{t('Self-declared SHG')}</Badge>}/>
    <div className="metrics"><Metric name="Open orders" value={open.length}/><Metric name={user.role==='leader'?'Active members':'Delivered orders'} value={data.leader?.members.length??data.orders.filter(o=>o.status==='completed').length}/><Metric name={user.role==='leader'?'Collected units':'Ready to ship'} value={user.role==='leader'?data.orders.reduce((n,o)=>n+o.collected,0):data.orders.filter(o=>o.status==='ready').length}/></div>
    {user.role==='leader'&&data.leader&&<Panel title="Production overview"><ProductionChart orders={open}/></Panel>}
    <Panel title={user.role==='leader'?'Orders':'My orders'} aside={<Go to="/workspace/orders" variant="quiet" arrow>View all</Go>}><OrderRows orders={data.orders.slice().reverse().slice(0,5)}/></Panel>
  </>;
}
function Metric({name,value}:{name:string;value:string|number}){const t=useL();return <div className="metric"><span>{t(name)}</span><strong>{value}</strong></div>}
function OrderRows({orders}:{orders:Desk['orders']}){return orders.length?<div>{orders.map(o=><Link key={o.id} className="list-row order-row" to={'/workspace/orders/'+o.id}><div><strong>{o.product}</strong><small>{o.quantity} units · {o.date}</small></div><Status value={o.status}/><ChevronRight size={18}/></Link>)}</div>:<Empty/>}
function OrderList({data,user}:WorkProps){const t=useL();return <><PageTitle name={user.role==='buyer'?'My orders':user.role==='leader'?'Orders':'Work'} aside={user.role==='buyer'?<Go to="/workspace/marketplace" arrow>{t('Explore products')}</Go>:undefined}/>
  <Panel title={user.role==='member'?'Work invitations':'All orders'}><OrderRows orders={data.orders.slice().reverse()}/></Panel></>}

function ProfilePage({user,setUser,reload}:WorkProps) {
  const [recovery,setRecovery]=useState(''),t=useL();
  return <><PageTitle name="Profile" description={user.email}/><Panel title="Account details">
    <Form submit="Save profile" onSubmit={async f=>{
      const data={...user,name:string(f,'name'),phone:string(f,'phone'),location:string(f,'location'),
        skills:user.role==='member'?f.getAll('skills').map(String):user.skills,hours:user.role==='member'?num(f,'hours'):user.hours,
        days:user.role==='member'?f.getAll('days').map(Number):user.days,experience:string(f,'experience'),organization:string(f,'organization'),buyerType:string(f,'buyerType')||user.buyerType};
      setUser(await api<Profile>('/profile',data));await reload();
    }}>
      <div className="form-grid"><Field label="Name" name="name" required defaultValue={user.name}/><Field label="Phone" name="phone" type="tel" defaultValue={user.phone}/><Field label="Location" name="location" defaultValue={user.location}/>
      {user.role==='member'&&<Field label="Available hours per day" name="hours" type="number" min="0" max="12" defaultValue={user.hours}/>}</div>
      {user.role==='member'&&<><fieldset><legend>{t('Skills')}</legend><div className="checks">{[...new Set([...defaultSkills,...user.skills])].map(x=><label className="check" key={x}><input type="checkbox" name="skills" value={x} defaultChecked={user.skills.includes(x)}/>{x}</label>)}</div></fieldset><fieldset><legend>{t('Working days')}</legend><div className="checks">{['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map((x,i)=><label className="check" key={x}><input type="checkbox" name="days" value={i} defaultChecked={user.days.includes(i)}/>{x}</label>)}</div></fieldset><Area label="Experience" name="experience" defaultValue={user.experience}/></>}
      {user.role==='buyer'&&<div className="form-grid"><Choice label="Account type" name="buyerType" defaultValue={user.buyerType}><option value="individual">Individual</option><option value="business">Business</option></Choice><Field label="Organization" name="organization" defaultValue={user.organization}/></div>}
    </Form></Panel>
    {!user.email.endsWith('@womenova.demo')&&<Panel title="Account recovery" sub="Save the one-time key in a secure place. Generating a new key invalidates the previous one.">
      <Form submit="Generate recovery key" onSubmit={async()=>setRecovery((await api<{key:string}>('/auth/recovery-key',{})).key)}/>{recovery&&<p className="feedback"><code>{recovery}</code></p>}</Panel>}</>;
}
function MemberGroup({data,user,reload,setUser,nested=false}:WorkProps&{nested?:boolean}){
  const [location,setLocation]=useState(''),[category,setCategory]=useState(''),[skill,setSkill]=useState('');
  const t=useL();
  const results=data.groups.filter(g=>g.open&&g.location.toLowerCase().includes(location.toLowerCase())&&(!category||g.category===category)&&(!skill||g.requiredSkills.some(s=>s.toLowerCase().includes(skill.toLowerCase()))));
  return <>{!nested&&<PageTitle name={user.groupId?'My group':'Discover groups'}/>}
    {user.groupId&&data.group?<Panel title={data.group.name} sub={data.group.location}><p>{data.group.description}</p><Form submit="Leave group" variant="secondary" onSubmit={async()=>{if(!confirm('End your active group membership?'))return;await api('/groups/leave',{});setUser({...user,groupId:undefined});await reload()}}/></Panel>:<>
    <Panel title="Join with code"><Form submit="Request to join" onSubmit={async f=>{await api('/groups/apply',{code:string(f,'code'),message:string(f,'message')});await reload()}}>
      <div className="form-grid"><Field label="Join code" name="code" required/><Field label="Message" name="message"/></div></Form></Panel>
    <Panel title="Discover groups"><div className="form-grid"><Field label="Filter by location" value={location} onChange={e=>setLocation(e.target.value)}/><Choice label="Filter by category" value={category} onChange={e=>setCategory(e.target.value)}><option value="">{t('Any category')}</option>{[...new Set(data.groups.filter(g=>g.open).map(g=>g.category))].map(c=><option key={c}>{c}</option>)}</Choice>
      <Field label="Filter by skill" value={skill} onChange={e=>setSkill(e.target.value)}/></div></Panel>
    <div className="card-grid">{results.map(g=><GroupCard key={g.id} group={g} to={'/workspace/group/'+g.id}><MembershipApplication group={g} data={data} reload={reload}/></GroupCard>)}</div>{!results.length&&<Empty>No open groups match your filters.</Empty>}</>}
    <Panel title="My applications">{data.member?.applications.length?data.member.applications.map(a=><div className="list-row" key={a.id}><div><strong>{data.groups.find(g=>g.id===a.groupId)?.name}</strong><small>{a.reason||a.message}</small></div><Status value={a.status}/>
      {a.status==='pending'&&<Form submit="Withdraw" variant="quiet" onSubmit={async()=>{await api('/groups/applications/'+a.id,{decision:'withdrawn',reason:''});await reload()}}/>}</div>):<Empty/>}</Panel></>;
}
function MembershipApplication({group,data,reload}:{group:PublicGroup;data:Desk;reload:WorkProps['reload']}) {
  const t=useL();
  if(data.member?.applications.some(a=>a.groupId===group.id&&a.status==='pending')) return <Badge>{t('Application pending')}</Badge>;
  return <Form submit="Apply to join" variant="secondary" onSubmit={async f=>{
    await api('/groups/apply',{groupId:group.id,message:string(f,'message')});
    await reload();
  }}><Field label="Message" name="message"/></Form>;
}
function MemberGroupDetail({data,user,reload}:WorkProps) {
  const {id}=useParams(),t=useL();
  const group=data.groups.find(g=>g.id===id&&(g.open||g.id===user.groupId));
  return <><Link className="back" to="/workspace/group"><ArrowLeft size={16}/> {t(user.groupId?'My group':'Find a group')}</Link>
    {group?<><PageTitle name={group.name} description={group.location} aside={<Badge>{group.category}</Badge>}/>
      <Panel><p>{group.description}</p><p>{t('Skills sought')} · {group.requiredSkills.join(', ')||t('Contact the group')}</p></Panel>
      {!user.groupId&&<Panel title="Membership"><MembershipApplication group={group} data={data} reload={reload}/></Panel>}
    </>:<Empty>Group not found.</Empty>}</>;
}
function Earnings({data,user}:WorkProps){
  const {lang}=useContext(Locale),t=useL(),total=data.earnings.reduce((n,e)=>n+e.earned,0),paid=data.earnings.reduce((n,e)=>n+e.paid,0),approved=data.earnings.reduce((n,e)=>n+e.approved,0);
  if(user.role!=='member'||!user.groupId)return <Empty>Approved membership is required for group earnings.</Empty>;
  const read=lang==='hi'?'सत्यापित कमाई '+money(total,lang)+'। भुगतान '+money(paid,lang)+'। बाकी '+money(total-paid,lang)+'.':'Verified earnings '+money(total)+'. Paid '+money(paid)+'. Pending '+money(total-paid)+'.';
  return <><PageTitle name="Earnings" aside={<ReadAloud text={read} lang={lang}/>}/><div className="metrics"><Metric name="Verified earnings" value={money(total,lang)}/><Metric name="Paid (demo)" value={money(paid,lang)}/><Metric name="Pending" value={money(total-paid,lang)}/></div>
    <Panel title="Contribution records"><p>{t('Approved, awaiting payout')} · {money(approved,lang)}</p>{data.earnings.length?data.earnings.map(e=><div className="record stack" key={e.orderId}><Link className="text-link" to={'/workspace/orders/'+e.orderId}>{e.product}</Link>
      {e.contributions.map(c=><div className="list-row" key={c.id}><span>{c.description}</span><span>{c.units} × {money(c.rate,lang)} = <strong>{money(c.units*c.rate,lang)}</strong> <Badge>{c.verified?'Verified':t('Pending')}</Badge></span></div>)}</div>):<Empty>No earnings recorded yet.</Empty>}</Panel></>;
}
function ProductionChart({orders}:{orders:Desk['orders']}){return orders.length?<div className="chart">{orders.slice(0,8).map(o=><div key={o.id}><div><Link to={'/workspace/orders/'+o.id}>{o.product}</Link><span>{o.produced} / {o.quantity} accepted</span></div><progress value={o.produced} max={o.quantity} aria-label={'Accepted units for '+o.product}/></div>)}</div>:<Empty>No open production orders.</Empty>}
function Twin({data}:WorkProps){const l=data.leader;if(!l)return <Empty/>;return <><PageTitle name="Digital Twin" description="Operational model derived from current group records."/>
  <div className="metrics"><Metric name="Working capital" value={money(l.group.capital)}/><Metric name="Capital committed" value={money(l.reservedCapital)}/><Metric name="Verified workers" value={Object.values(l.group.verified).filter(x=>x.length).length}/></div>
  <Panel title="Capacity and resources"><div className="list-row"><strong>Equipment</strong><span>{l.group.equipment.map(name=>name+(l.group.equipmentCapacity?.[name]?' ('+l.group.equipmentCapacity[name]+' per day)':' (capacity unrecorded)')).join(', ')||'Missing equipment records'}</span></div>{l.members.map(m=><div className="list-row" key={m.id}><strong>{m.name}</strong><span>{m.hours} hours/day · {(l.group.verified[m.id]??[]).join(', ')||'Verification pending'}</span></div>)}</Panel>
  <Panel title="Materials available">{l.inventory.map(m=><div className="list-row" key={m.id}><strong>{m.name}</strong><span>{m.available} {m.unit} · {m.reserved} reserved</span></div>)}
    {l.movements.filter(m=>m.kind==='planned'&&m.expected).map(m=><div className="list-row" key={m.id}><strong>{l.inventory.find(i=>i.id===m.materialId)?.name} · Procurement</strong><span>{m.quantity} expected on {m.expected}</span></div>)}</Panel>
  <Panel title="Production Guardian"><ProductionChart orders={data.orders}/></Panel><Panel title="Physical QC insights"><p>{l.quality.observations} inspections · {l.quality.firstUnits} first-pass units</p><p>{l.quality.firstPass===null?'First-pass rate unavailable.':Math.round(l.quality.firstPass*100)+'% accepted on first pass'}</p><p>{l.quality.suggestion}</p></Panel></>}
function Financials({data}:WorkProps){const l=data.leader;if(!l)return <Empty/>;return <><PageTitle name="Financials" description="Test collections and simulated SHG allocation."/><Panel title="Order reconciliation">
  {l.finance.map(f=><div key={f.id} className="record"><Link className="text-link" to={'/workspace/orders/'+f.id}>{data.orders.find(o=>o.id===f.id)?.product}</Link><dl className="details">{Object.entries(f).filter(([name])=>name!=='id').map(([name,value])=><div key={name}><dt>{name.replace(/[A-Z]/g,s=>' '+s.toLowerCase())}</dt><dd>{money(Number(value))}</dd></div>)}</dl></div>)}</Panel></>}
function Ledger({data}:WorkProps){const l=data.leader;if(!l)return <Empty/>;return <><PageTitle name="Trust Ledger" description="Append-only operational audit for your group."/><Panel>{l.audit.length?l.audit.map(a=><div className="list-row" key={a.id}><div><strong>{a.event}</strong><small>{a.detail||a.actor}</small></div><time>{new Date(a.time).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'})}</time></div>):<Empty/>}</Panel></>}
