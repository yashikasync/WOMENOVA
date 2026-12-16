import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router';
import '@fontsource-variable/plus-jakarta-sans';
import '@fontsource/noto-sans-devanagari/400.css';
import '@fontsource/noto-sans-devanagari/700.css';
import './styles.css';
import type { Language, Profile } from '../../../packages/shared/model.ts';
import { api } from './api.ts';
import { GroupPage, Home, Information, Marketplace, ProductPage, PublicFooter, PublicHeader, SignIn } from './public.tsx';
import { ErrorText, Loading, Locale } from './ui.tsx';
import { Workspace } from './workspace.tsx';

function App() {
  const [user,setUser]=useState<Profile|null>(null),[ready,setReady]=useState(false),[error,setError]=useState('');
  const [lang,language]=useState<Language>(()=>localStorage.getItem('womenova:language')==='hi'?'hi':'en');
  const where=useLocation();
  useEffect(()=>{void api<Profile|null>('/auth/me').then(p=>{setUser(p);if(p)language(p.language)}).catch(()=>setError('The workspace is temporarily unavailable.')).finally(()=>setReady(true))},[]);
  useEffect(()=>{document.documentElement.lang=lang;localStorage.setItem('womenova:language',lang)},[lang]);
  useEffect(()=>{if(where.hash){requestAnimationFrame(()=>document.querySelector(where.hash==='#how-it-works'?'#how-it-works':'main')?.scrollIntoView());}else window.scrollTo(0,0)},[where.pathname,where.hash]);
  const isPrivate=where.pathname.startsWith('/workspace');
  function setLang(value:Language){language(value);if(user) {const next={...user,language:value};setUser(next);void api('/profile',next).catch(()=>{})}}
  function signedIn(p:Profile){setUser(p);language(p.language)}
  return <Locale.Provider value={{lang,setLang}}>
    <a href="#main-content" className="skip">Skip to content</a>
    {!isPrivate&&<PublicHeader user={user}/>}
    <main id="main-content">
      {!isPrivate&&error&&<div className="container"><ErrorText message={error}/></div>}
      <Routes>
        <Route path="/" element={<Home/>}/><Route path="/marketplace" element={<Marketplace/>}/>
        <Route path="/products/:id" element={<ProductPage user={user}/>}/><Route path="/groups/:id" element={<GroupPage/>}/>
        <Route path="/signin" element={user?<Navigate to="/workspace" replace/>:<SignIn setUser={signedIn}/>}/>
        <Route path="/research" element={<Information/>}/><Route path="/help" element={<Information help/>}/>
        <Route path="/workspace/*" element={ready?(user?<Workspace user={user} setUser={setUser}/>:<Navigate to="/signin" replace/>):<Loading/>}/>
        <Route path="*" element={<Navigate to="/" replace/>}/>
      </Routes>
    </main>
    {!isPrivate&&<PublicFooter/>}
  </Locale.Provider>;
}
createRoot(document.getElementById('root')!).render(<BrowserRouter><App/></BrowserRouter>);
