import { useContext, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUpRight, Building2, HandHeart, Layers3, MapPin, PackageCheck, Search, ShieldCheck, Sparkles, Users, ShoppingBag } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router';
import type { Profile, PublicGroup, PublicProduct, Role } from '../../../packages/shared/model.ts';
import { demoPassword, demos, indiaDay, inDays, money } from '../../../packages/shared/model.ts';
import { api, currency, num, string } from './api.ts';
import { Area, Badge, Brand, Button, Choice, Empty, ErrorText, Field, Form, Go, Loading, Locale, PageTitle, Panel, useL, useResource } from './ui.tsx';
import { Assistant } from './voice.tsx';

export type Catalog={groups:PublicGroup[];products:PublicProduct[];categories:string[]};
export function LanguageToggle(){const {lang,setLang}=useContext(Locale);return <Button variant="language" type="button" onClick={()=>setLang(lang==='en'?'hi':'en')} aria-label={lang==='en'?'Switch to Hindi':'Switch to English'}>{lang==='en'?'हिन्दी':'English'}</Button>}
export function PublicHeader({user}:{user:Profile|null}) {
  const t=useL();
  return <header className="public-header"><div className="container public-nav"><Brand/><nav aria-label="Main navigation">
    <Link to="/marketplace">{t('Marketplace')}</Link><Link to="/#how-it-works">{t('How it works')}</Link><Link to="/research">{t('Research')}</Link></nav>
    <div className="public-actions"><LanguageToggle/><Go to={user?'/workspace':'/signin'} variant="small">{t(user?'Open workspace':'Sign in')}</Go></div></div></header>;
}
export function PublicFooter(){const t=useL();return <footer className="public-footer"><div className="container footer-row"><Brand/><p>Fictional hackathon demo · Tech4Bharat</p><Link to="/help">{t('Help & demo access')} <ArrowUpRight size={15}/></Link></div></footer>}
export function ProductCard({product:p}:{product:PublicProduct}) {
  const {lang}=useContext(Locale);
  return <article className="product-card"><Link className="product-media" to={'/products/'+p.id} aria-label={p.name}>{p.image?<img src={p.image} alt={p.name} loading="lazy" decoding="async"/>:<PackageCheck size={42}/>}<span className="product-pill">{p.category}</span></Link>
    <div className="product-body"><div className="product-name"><h3><Link to={'/products/'+p.id}>{p.name}</Link></h3><Link to={'/products/'+p.id} className="product-jump" aria-label={'View '+p.name}><ArrowUpRight size={18}/></Link></div>
      <p>{p.group.name} <span>·</span> {p.group.location.split(',')[0]}</p><div className="product-price"><span>From <strong>{money(p.price,lang)}</strong> / unit</span><span>Min. {p.minimum}</span></div></div></article>;
}
function Products({products}:{products:PublicProduct[]}){return products.length?<div className="products">{products.map(p=><ProductCard key={p.id} product={p}/>)}</div>:<Empty>No published listings match your filters.</Empty>}
export function Home() {
  const {data,error}=useResource(()=>api<Catalog>('/catalog'),[]);
  return <><section className="hero container"><div className="hero-copy"><div className="eyebrow"><span className="eyebrow-dot"/> WOMEN-LED BULK COMMERCE</div>
    <h1>Crafted by women.<br/><em>Made for impact.</em></h1><p>Source thoughtful goods in bulk from women-led self-help groups across India. Get a clear quote, confident delivery dates and transparent order tracking.</p>
    <div className="hero-actions"><Go to="/marketplace">Explore marketplace <ArrowRight size={17}/></Go><a className="button secondary" href="#how-it-works">How it works <ArrowDown size={16}/></a></div>
    <div className="hero-notes"><span><ShieldCheck size={17}/> Quote before payment</span><span><HandHeart size={17}/> Group-approved payouts</span></div></div>
    <figure className="hero-photo"><img src="/images/workshop.webp" alt="Two women sewing jute totes in an artisan workshop"/><figcaption><span className="photo-icon"><Layers3 size={18}/></span><div><strong>Made by collectives</strong><span>Illustrative workshop · Jaipur</span></div></figcaption></figure>
    </section>
    <section className="featured container"><div className="section-title"><div><div className="eyebrow">THE MARKETPLACE</div><h2>Discover bulk-ready goods</h2></div><Go to="/marketplace" variant="quiet" arrow>View all products</Go></div>
      <ErrorText message={error}/>{data?<Products products={data.products.slice(0,3)}/>:error?null:<Loading/>}</section>
    <section className="how-band" id="how-it-works"><div className="container"><div className="section-title"><div className="eyebrow">HOW IT WORKS</div><h2>From first request to final delivery</h2></div><div className="how-grid">
      {[[Search,'Find your group','Explore published products or describe your brief to the discovery assistant.'],[Users,'Confirm a plan','The group checks materials, capacity and member consent before it sends a quote.'],[PackageCheck,'Follow the order','Track payments, production, physical quality checks and delivery in one place.']].map(([Icon,title,copy])=>{const Mark=Icon as typeof Search;return <div key={String(title)}><Mark size={24}/><h3>{String(title)}</h3><p>{String(copy)}</p></div>})}</div></div></section>
    <section className="container callout"><div><h2>Explore all three workspaces</h2><p>Use a fictional buyer, leader or member account to follow the same order.</p></div><Go to="/signin" arrow>Open demo access</Go></section>
  </>;
}

export function Marketplace() {
  const t=useL();
  const [filters,setFilters]=useState(''),[assist,setAssist]=useState(false);
  const {data,error}=useResource(()=>api<Catalog>('/catalog'+filters),[filters]);
  return <div className="container public-page"><PageTitle name="Marketplace" description="Explore published bulk-ready goods from self-help groups." aside={<Button variant="secondary" onClick={()=>setAssist(v=>!v)}><Sparkles size={17}/> {t('AI discovery')}</Button>}/>
    {assist&&<Panel title="Describe what you need"><Assistant/></Panel>}
    <Form submit="Search" success="" className="filter-form" onSubmit={async f=>{setFilters('?'+new URLSearchParams({q:string(f,'q'),category:string(f,'category'),location:string(f,'location'),max:String(num(f,'max'))}))}}>
      <Field label="Search products" name="q" placeholder="Jute bags, candles, linen…"/><Choice label="All categories" name="category"><option value="">{t('Any category')}</option>{data?.categories.map(c=><option key={c}>{c}</option>)}</Choice>
      <Field label="Filter by location" name="location" placeholder="City or state"/><Field label="Max. unit price (₹)" name="max" min={0} type="number"/></Form>
    <ErrorText message={error}/>{data?<Products products={data.products}/>:error?null:<Loading/>}
    {data&&<section className="featured"><div className="section-title"><h2>Meet the collectives</h2></div><div className="card-grid">{data.groups.map(g=><GroupCard key={g.id} group={g}/>)}</div></section>}
  </div>;
}
export function GroupCard({group:g,children}:{group:PublicGroup;children?:React.ReactNode}) {
  return <Panel><div className="stack"><span className="card-icon"><Users size={20}/></span><div><h3><Link to={'/groups/'+g.id}>{g.name} <ArrowUpRight size={15}/></Link></h3><p className="muted"><MapPin size={15}/> {g.location}</p></div><p>{g.description}</p><div className="action-row"><Badge>{g.category}</Badge>{g.fictional&&<Badge>Fictional group</Badge>}</div>{children}</div></Panel>;
}
export function GroupPage(){const {id}=useParams();const {data,error}=useResource(()=>api<Catalog>('/catalog'),[]);const g=data?.groups.find(g=>g.id===id);
  return <div className="container public-page"><Link className="back" to="/marketplace"><ArrowLeft size={16}/> Marketplace</Link><ErrorText message={error}/>
    {g?<><PageTitle name={g.name} description={g.location} aside={<Badge>Self-declared demo group</Badge>}/><Panel><p>{g.description}</p><p>Skills sought · {g.requiredSkills.join(', ')||'Contact the group'}</p></Panel><section className="featured"><h2>Published products</h2><Products products={data!.products.filter(p=>p.groupId===id)}/></section></>:data?<Empty>Group not found.</Empty>:error?null:<Loading/>}</div>;
}
export function ProductPage({user}:{user:Profile|null}){const {id}=useParams(),go=useNavigate();const {data,error}=useResource(()=>api<Catalog>('/catalog'),[]);
  const p=data?.products.find(p=>p.id===id);
  return <div className="container public-page"><Link className="back" to="/marketplace"><ArrowLeft size={16}/> Marketplace</Link><ErrorText message={error}/>
    {p?<><div className="product-detail"><div className="detail-image">{p.image?<img src={p.image} alt={p.name}/>:<PackageCheck size={48}/>}</div><div>
      <PageTitle name={p.name} kicker={p.category.toUpperCase()}/><Link className="text-link" to={'/groups/'+p.group.id}>{p.group.name} <ArrowUpRight size={16}/></Link><p>{p.description}</p>
      <p><strong>{money(p.price)}</strong> indicative price · Minimum {p.minimum} units</p><p>{p.specs}</p><p>{p.customization}</p></div></div>
      <Panel title="Bulk request" sub="The group reviews your specifications and sends a quote before payment.">
        {user?.role==='buyer'?<Form submit="Send request" onSubmit={async f=>{const r=await api<{id:string}>('/orders',{productId:p.id,quantity:num(f,'quantity'),date:string(f,'date'),address:string(f,'address'),custom:string(f,'custom'),budget:currency(f,'budget'),note:string(f,'note')});go('/workspace/orders/'+r.id)}}>
          <div className="form-grid"><Field label="Quantity" name="quantity" type="number" min={p.minimum} max={10000} defaultValue={p.minimum} required/><Field label="Delivery date" name="date" type="date" min={inDays(indiaDay(),1)} required/><Field label="Budget (₹)" name="budget" type="number" min="0" step=".01"/><Field label="Delivery address" name="address" required/></div><Area label="Customization" name="custom"/><Area label="Notes" name="note"/>
        </Form>:user?<Empty>A buyer account is required to request a quote.</Empty>:<Go to={'/signin?return='+encodeURIComponent('/products/'+p.id)}>Sign in to request a quote</Go>}
      </Panel></>:data?<Empty>Product not found.</Empty>:error?null:<Loading/>}</div>;
}
const roleCards=[['buyer','Buyer',ShoppingBag,'Source and track bulk goods'],['leader','SHG Leader',Building2,'Plan orders and coordinate your group'],['member','SHG Member',HandHeart,'Manage work and see your earnings']] as const;
export function SignIn({setUser}:{setUser:(p:Profile)=>void}) {
  const [role,setRole]=useState<Role>('buyer'),[mode,setMode]=useState('login'),[email,setEmail]=useState(''),[password,setPassword]=useState('');
  const navigate=useNavigate(),t=useL();
  function finish(p:Profile){setUser(p);const target=new URLSearchParams(location.search).get('return');
    navigate(target?.startsWith('/products/')&&p.role==='buyer'?target:'/workspace',{replace:true})}
  return <div className="container auth-page"><PageTitle name={mode==='register'?'Create account':mode==='recover'?'Recover account':'Sign in'} description="Access your Womenova workspace."/>
    <div className="auth-grid"><Panel><div className="role-picker" aria-label="Account role">{roleCards.map(([value,label,Mark])=><Button key={value} variant={role===value?'selected':'secondary'} type="button" aria-pressed={role===value} onClick={()=>setRole(value)}><Mark size={19}/>{t(label)}</Button>)}</div>
    {mode==='recover'?<Form submit="Reset password" onSubmit={async f=>{await api('/auth/recover',{key:string(f,'key'),password:string(f,'password')});setMode('login')}}><Field label="Recovery key" name="key" required/><Field label="New password" type="password" name="password" minLength={10} required/></Form>:
    <Form key={mode} submit={mode==='register'?'Create account':'Sign in'} onSubmit={async f=>{const credentials={email,password};
      if(mode==='login') finish(await api<Profile>('/auth/login',credentials));
      else finish(await api<Profile>('/auth/register',{...credentials,role,name:string(f,'name'),phone:string(f,'phone'),location:string(f,'location'),skills:string(f,'skills').split(',').map(x=>x.trim()).filter(Boolean),hours:6,
        days:[1,2,3,4,5,6],experience:string(f,'experience'),language:f.get('language')==='hi'?'hi':'en',buyerType:string(f,'buyerType')||'individual',organization:string(f,'organization'),groupName:string(f,'groupName'),
        category:string(f,'category'),declaredMembers:num(f,'declaredMembers')||1,affiliation:string(f,'affiliation'),description:string(f,'description'),declaration:!!f.get('declaration')}));
    }}>
      {mode==='register'&&<Field label="Name" name="name" required autoComplete="name"/>}
      <Field label="Email" type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} required/>
      <Field label="Password" type="password" value={password} onChange={e=>setPassword(e.target.value)} autoComplete={mode==='login'?'current-password':'new-password'} minLength={mode==='login'?8:10} required/>
      {mode==='register'&&<><div className="form-grid"><Field label="Phone" type="tel" name="phone"/><Field label="Location" name="location" required={role==='leader'}/><Choice label="Language" name="language"><option value="en">English</option><option value="hi">हिन्दी</option></Choice></div>
      {role==='leader'&&<><Field label="SHG name" name="groupName" required/><Field label="Category" name="category" required/><Field label="Declared members" name="declaredMembers" min="1" type="number" required/>
        <Field label="Affiliation or existing group ID" name="affiliation"/><Area label="Group description" name="description" required/><label className="check"><input type="checkbox" name="declaration" required/>I am authorized to set up this fictional group.</label></>}
      {role==='buyer'&&<><Choice label="Account type" name="buyerType"><option value="individual">Individual</option><option value="business">Business</option></Choice><Field label="Organization" name="organization"/></>}
      {role==='member'&&<><Field label="Skills" name="skills" placeholder="Stitching, Packing"/><Area label="Experience" name="experience"/></>}</>}
    </Form>}
    <div className="auth-links"><Button variant="quiet" type="button" onClick={()=>setMode(mode==='login'?'register':'login')}>{t(mode==='login'?'Create account':'Sign in')}</Button>{mode==='login'&&<Button variant="quiet" onClick={()=>setMode('recover')}>{t('Use recovery key')}</Button>}</div>
    </Panel><Panel title="Try the demo" sub="Choose an account to fill the sign-in form. All records and transactions are fictional.">
      <div className="demo-list">{demos.map(x=><Button variant="secondary" key={x.email} onClick={()=>{setMode('login');setRole(x.role);setEmail(x.email);setPassword(demoPassword)}}>{t(x.label)} <ArrowUpRight size={16}/></Button>)}</div></Panel></div>
  </div>;
}
export function Information({help=false}:{help?:boolean}){return <div className="container public-page narrow"><PageTitle name={help?'Help and demo access':'Research & innovation'} description={help?'Explore the browser demo using fictional accounts.':'A proposed pilot for women-led group commerce and production.'}/>{help?
  <><Panel title="Demo accounts"><p>Each account uses password <strong>{demoPassword}</strong>.</p><dl className="details">{demos.map(d=><div key={d.email}><dt>{d.label}</dt><dd>{d.email}</dd></div>)}</dl><Go to="/signin">Sign in</Go></Panel><Panel title="Browser support"><p>Use the same website on phone, tablet or computer. If speech recognition is unavailable or microphone access is denied, type the instruction instead. Progress drafts stay in this browser until you send them.</p></Panel></>:
  <><Panel title="The problem"><p>Bulk orders can outgrow notebook coordination. Teams need to estimate costs and capacity, agree who will do the work, and show each member how her contribution was paid.</p></Panel><Panel title="Proposed pilot"><p>Start with three to five groups in one category and compare on-time fulfillment, rework, forecast error, documented costs and take-home earnings. Collect consent before recording observations and anonymize reporting.</p><p>Review eSARAS, GeM SARAS and ONDC during discovery to understand how groups currently reach buyers. No field interviews or comparative claims have been validated for this demo.</p></Panel></>}</div>}
