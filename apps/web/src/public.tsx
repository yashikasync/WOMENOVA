import { useContext, useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight, Building2, HandHeart, MapPin, PackageCheck, Sparkles, Users, ShoppingBag } from 'lucide-react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import type { groupProfile } from '../../api/views.ts';
import { Days, GroupFacts } from './member.tsx';
import type { Profile, PublicGroup, PublicProduct, Role } from '../../../packages/shared/model.ts';
import { indiaDay, inDays, money } from '../../../packages/shared/model.ts';
import { api, currency, num, string } from './api.ts';
import { Area, Badge, Brand, Button, CheckBox, Choice, Empty, ErrorText, Field, Form, Go, Loading, Locale, PageTitle, Panel, useL, useResource } from './ui.tsx';
import { Assistant } from './voice.tsx';

export type Catalog={groups:PublicGroup[];products:PublicProduct[];categories:string[]};
const market='/workspace/marketplace';
const roleCards=[
  ['buyer','Buyer',ShoppingBag,'Source goods in bulk and track your orders.'],
  ['leader','SHG Leader',Building2,'Manage your group, orders and production.'],
  ['member','SHG Member',HandHeart,'Find a group, manage work and view earnings.'],
] as const;
export function LanguageToggle(){const {lang,setLang}=useContext(Locale);return <Button variant="language" type="button" onClick={()=>setLang(lang==='en'?'hi':'en')} aria-label={lang==='en'?'Switch to Hindi':'Switch to English'}>{lang==='en'?'हिन्दी':'English'}</Button>}
export function PublicHeader({user}:{user:Profile|null}) {
  const t=useL(),where=useLocation();
  return <header className="public-header"><div className="container public-nav">
    <Brand/><div className="public-actions"><LanguageToggle/>{where.pathname!=='/signin'&&<Go to={user?'/workspace':'/signin'} variant="small">{t(user?'Open workspace':'Sign in')}</Go>}</div>
  </div></header>;
}
export function PublicFooter(){const t=useL();return <footer className="public-footer"><div className="container footer-row"><Brand/><p>{t('Bulk goods from women-led self-help groups in India.')}</p></div></footer>}
export function ProductCard({product:p}:{product:PublicProduct}) {
  const {lang}=useContext(Locale),t=useL();
  const to=market+'/products/'+p.id;
  return <article className="product-card"><Link className="product-media" to={to} aria-label={p.name}>{p.image?<img src={p.image} alt="" loading="lazy" decoding="async"/>:<PackageCheck size={42}/>}<span className="product-pill">{t(p.category)}</span></Link>
    <div className="product-body"><div className="product-name"><h3><Link to={to}>{p.name}</Link></h3><Link to={to} className="product-jump" aria-label={t('View')+' '+p.name}><ArrowUpRight size={18}/></Link></div>
      <p>{p.group.name} <span>·</span> {p.group.location.split(',')[0]}</p><div className="product-price"><span><strong>{money(p.price,lang)}</strong> / {t('unit')}</span><span>{t('Minimum')} {p.minimum}</span></div></div></article>;
}
function Products({products}:{products:PublicProduct[]}){return products.length?<div className="products">{products.map(p=><ProductCard key={p.id} product={p}/>)}</div>:<Empty>No published listings match your filters.</Empty>}
export function Home({user}:{user:Profile|null}) {
  const t=useL();
  return <section className="hero container">
    <div className="hero-copy">
      <h1>{t('Bulk orders,')} <em>{t('made together')}</em></h1>
      <p>{t('Womenova connects buyers with women-led self-help groups across India and gives each group a place to organize production and track earnings.')}</p>
      {user?<Go to="/workspace">{t('Open workspace')} <ArrowRight size={18}/></Go>:<nav className="role-entry" aria-label={t('Choose your role')}>
        {roleCards.map(([role,label,Icon,description])=><Link className="role-entry-link" key={role} to={'/signin?role='+role}>
          <Icon aria-hidden="true" size={22}/><span><strong>{t(label)}</strong><small>{t(description)}</small></span><ArrowRight aria-hidden="true" size={18}/>
        </Link>)}
      </nav>}
    </div>
    <figure className="hero-photo"><img src="/images/workshop.webp" alt={t('Two women sewing jute totes in a workshop')} fetchPriority="high"/></figure>
  </section>;
}

export function Marketplace({user}:{user:Profile}) {
  const t=useL();
  const [filters,setFilters]=useState(''),[assist,setAssist]=useState(false);
  const {data,error}=useResource(()=>api<Catalog>('/catalog'+filters),[filters]);
  return <div className="marketplace-page"><PageTitle name="Marketplace" description="Shop bulk goods from women-led self-help groups." aside={<Button variant="secondary" aria-expanded={assist} onClick={()=>setAssist(v=>!v)}><Sparkles size={17}/> {t('AI discovery')}</Button>}/>
    {assist&&<Panel title="Describe what you need" sub="Write the product, quantity, budget and date in your own words."><Assistant user={user}/></Panel>}
    <Form submit="Search" success="" className="filter-form" onSubmit={async f=>{setFilters('?'+new URLSearchParams({q:string(f,'q'),category:string(f,'category'),location:string(f,'location'),max:String(num(f,'max'))}))}}>
      <Field label="Search products" name="q" type="search" placeholder="Jute bags, candles, linen…"/><Choice label="Category" name="category"><option value="">{t('Any category')}</option>{data?.categories.map(c=><option key={c} value={c}>{t(c)}</option>)}</Choice>
      <Field label="Filter by location" name="location" placeholder="City or state"/><Field label="Max. unit price (₹)" name="max" min={0} type="number"/></Form>
    <ErrorText message={error}/>{data?<Products products={data.products}/>:error?null:<Loading/>}
    {data&&<section className="featured"><div className="section-title"><h2>{t('Meet the collectives')}</h2></div><div className="card-grid">{data.groups.map(g=><GroupCard key={g.id} group={g} to={market+'/groups/'+g.id}/>)}</div></section>}
  </div>;
}
export function GroupCard({group:g,to,children}:{group:PublicGroup;to:string;children?:React.ReactNode}) {
  return <Panel className="group-card"><div className="stack"><span className="card-icon"><Users size={20}/></span><div><h3><Link to={to}>{g.name} <ArrowUpRight size={15}/></Link></h3><p className="muted"><MapPin size={15}/> {g.location}</p></div><p>{g.description}</p><Badge>{g.category}</Badge>{children}</div></Panel>;
}
export function GroupPage(){const {id}=useParams();const {data,error}=useResource(()=>api<NonNullable<ReturnType<typeof groupProfile>>>('/groups/'+id+'/profile'),[id]);const g=data?.group,t=useL();
  return <div><Link className="back" to={market}><ArrowLeft size={16}/> {t('Marketplace')}</Link><ErrorText message={error}/>
    {g?<><PageTitle name={g.name} description={g.location} aside={<Badge>{t('Self-declared SHG')}</Badge>}/><GroupFacts info={data}/><section className="featured"><h2>{t('Published products')}</h2><Products products={data.products}/></section></>:error?null:<Loading/>}</div>;
}
export function ProductPage({user}:{user:Profile}){const {id}=useParams(),go=useNavigate(),t=useL(),{lang}=useContext(Locale);const {data,error}=useResource(()=>api<Catalog>('/catalog'),[]);
  const p=data?.products.find(p=>p.id===id);
  return <div><Link className="back" to={market}><ArrowLeft size={16}/> {t('Marketplace')}</Link><ErrorText message={error}/>
    {p?<><div className="product-detail"><div className="detail-image">{p.image?<img src={p.image} alt={p.name}/>:<PackageCheck size={48}/>}</div><div>
      <PageTitle name={p.name} kicker={p.category}/><Link className="text-link" to={market+'/groups/'+p.group.id}>{p.group.name} <ArrowUpRight size={16}/></Link><p>{p.description}</p>
      <p className="price-line"><strong>{money(p.price,lang)}</strong> / {t('unit')} <small>{t('Indicative price')} · {t('Minimum')} {p.minimum}</small></p><ul className="facts">{p.specs&&<li>{p.specs}</li>}{p.customization&&<li>{p.customization}</li>}<li>{t('Pay nothing until you accept a quote.')}</li></ul></div></div>
      <Panel title="Bulk request" sub="The group reviews your specifications and sends a quote before payment.">
        <Form submit="Send request" onSubmit={async f=>{const r=await api<{id:string}>('/orders',{productId:p.id,quantity:num(f,'quantity'),date:string(f,'date'),address:string(f,'address'),custom:string(f,'custom'),budget:currency(f,'budget'),note:string(f,'note')});go('/workspace/orders/'+r.id)}}>
          <div className="form-grid"><Field label="Quantity" name="quantity" type="number" min={p.minimum} max={10000} defaultValue={p.minimum} required/><Field label="Delivery date" name="date" type="date" min={inDays(indiaDay(),1)} required/><Field label="Budget (₹)" name="budget" type="number" min="0" step=".01"/><Field label="Delivery address" name="address" defaultValue={user.addresses?.[0]?.text} list="saved-addresses" autoComplete="off" required/></div><datalist id="saved-addresses">{user.addresses?.map(a=><option key={a.id} value={a.text}>{a.label}</option>)}</datalist><Area label="Customization" name="custom"/><Area label="Notes" name="note"/>
        </Form>
      </Panel></>:data?<Empty>Product not found.</Empty>:error?null:<Loading/>}</div>;
}
export function SignIn({setUser}:{setUser:(p:Profile)=>void}) {
  const [query]=useSearchParams(),{lang}=useContext(Locale);
  const [role,setRole]=useState<Role>(()=>roleCards.find(([value])=>value===query.get('role'))?.[0]??'buyer');
  const [mode,setMode]=useState('login'),[email,setEmail]=useState('');
  const t=useL();
  return <div className="container auth-page"><div className="auth-grid"><figure className="auth-photo"><img src="/images/workshop.webp" alt="" fetchPriority="high"/></figure>
    <Panel><PageTitle name={mode==='register'?'Create account':mode==='recover'?'Recover account':'Sign in'}/>
    {mode==='register'&&<div className="role-picker" role="group" aria-label={t('Account role')}>{roleCards.map(([value,label])=><Button key={value} variant={role===value?'selected':'secondary'} type="button" aria-pressed={role===value} onClick={()=>setRole(value)}>{t(label)}</Button>)}</div>}
    {mode==='recover'?<Form submit="Reset password" onSubmit={async f=>{await api('/auth/recover',{key:string(f,'key'),password:string(f,'password')});setMode('login')}} success="Password changed. Sign in with the new password."><Field label="Recovery key" name="key" required/><Field label="New password" type="password" name="password" minLength={10} required/></Form>:
    <Form key={mode} submit={mode==='register'?'Create account':'Sign in'} success="" onSubmit={async f=>{const credentials={email,password:string(f,'password')};
      if(mode==='login') setUser(await api<Profile>('/auth/login',credentials));
      else setUser(await api<Profile>('/auth/register',{...credentials,role,name:string(f,'name'),phone:string(f,'phone'),location:string(f,'location'),skills:string(f,'skills').split(',').map(x=>x.trim()).filter(Boolean),
        hours:role==='member'?num(f,'hours'):6,days:role==='member'?f.getAll('days').map(Number):[1,2,3,4,5,6],experience:string(f,'experience'),language:f.get('language')==='hi'?'hi':'en',buyerType:string(f,'buyerType')||'individual',organization:string(f,'organization'),groupName:string(f,'groupName'),
        category:string(f,'category'),declaredMembers:num(f,'declaredMembers')||1,affiliation:string(f,'affiliation'),description:string(f,'description'),declaration:!!f.get('declaration')}));
    }}>
      {mode==='register'&&<Field label="Name" name="name" required autoComplete="name"/>}
      <Field label="Email" name="email" type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} required/>
      <Field label="Password" name="password" type="password" autoComplete={mode==='login'?'current-password':'new-password'} minLength={mode==='login'?8:10} maxLength={128} required/>
      {mode==='register'&&<><div className="form-grid"><Field label="Phone" type="tel" name="phone"/><Field label="Location" name="location" required={role==='leader'}/><Choice label="Language" name="language" defaultValue={lang}><option value="en">English</option><option value="hi">हिन्दी</option></Choice></div>
      {role==='leader'&&<><Field label="SHG name" name="groupName" required/><Field label="Category" name="category" required/><Field label="Declared members" name="declaredMembers" min="1" type="number" required/>
        <Field label="Affiliation or existing group ID" name="affiliation"/><Area label="Group description" name="description" required/><CheckBox name="declaration" required label="I am authorized to represent this group."/></>}
      {role==='buyer'&&<><Choice label="Account type" name="buyerType"><option value="individual">{t('Individual')}</option><option value="business">{t('Business')}</option></Choice><Field label="Organization" name="organization"/></>}
      {role==='member'&&<><p className="muted">{t('You can create an account before joining an SHG.')}</p><Field label="Skills" name="skills" placeholder={t('Stitching, Packing')}/><Area label="Experience" name="experience"/>
        <Field label="Available hours per day" name="hours" type="number" min={0} max={12} defaultValue={6} required/>
        <Days selected={[1,2,3,4,5,6]}/></>}</>}
    </Form>}
    <div className="auth-links"><Button variant="quiet" type="button" onClick={()=>setMode(mode==='login'?'register':'login')}>{t(mode==='login'?'Create account':'Sign in')}</Button>{mode==='login'&&<Button variant="quiet" onClick={()=>setMode('recover')}>{t('Use recovery key')}</Button>}</div>
    </Panel></div>
  </div>;
}
