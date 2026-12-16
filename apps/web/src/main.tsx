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
import { Button, ErrorText, Loading, Locale, Panel } from './ui.tsx';
import { Workspace } from './workspace.tsx';
import { forgetOfflineMember, OfflineDrafts, rememberOfflineMember } from './offline.tsx';

function App() {
  const [user,setUser]=useState<Profile|null>(null),[ready,setReady]=useState(false),[error,setError]=useState('');
  const [authFailed,setAuthFailed]=useState(false);
  const [online,setOnline]=useState(navigator.onLine);
  const [lang,language]=useState<Language>(()=>localStorage.getItem('womenova:language')==='hi'?'hi':'en');
  const where=useLocation();
  useEffect(()=>{
    function reconnect() {
      setReady(false);
      setOnline(true);
      setAuthFailed(false);
      void api<Profile|null>('/auth/me').then(p=>{
        setUser(p);setError('');
        if(p)language(p.language);
        if(p?.role==='member'&&p.groupId)rememberOfflineMember(p.id);else forgetOfflineMember();
      }).catch(()=>{setAuthFailed(true);setError('The workspace is temporarily unavailable.')}).finally(()=>setReady(true));
    }
    function disconnected(){setOnline(false)}
    if(navigator.onLine)reconnect();else setReady(true);
    window.addEventListener('online',reconnect);
    window.addEventListener('offline',disconnected);
    return ()=>{window.removeEventListener('online',reconnect);window.removeEventListener('offline',disconnected)};
  },[]);
  useEffect(()=>{document.documentElement.lang=lang;localStorage.setItem('womenova:language',lang)},[lang]);
  useEffect(()=>{if(where.hash){requestAnimationFrame(()=>document.querySelector(where.hash==='#how-it-works'?'#how-it-works':'main')?.scrollIntoView());}else window.scrollTo(0,0)},[where.pathname,where.hash]);
  const isPrivate=where.pathname.startsWith('/workspace');
  function setLang(value:Language){
    language(value);
    if(user) {
      setUser({...user,language:value});
      void api('/profile/language',{language:value}).catch(()=>setError('Your language changed in this browser. The account preference could not be saved.'));
    }
  }
  function signedIn(p:Profile){setUser(p);language(p.language);if(p.role==='member'&&p.groupId)rememberOfflineMember(p.id);else forgetOfflineMember()}
  return <Locale.Provider value={{lang,setLang}}>
    {!online&&!user?<OfflineDrafts/>:<>
    <a href="#main-content" className="skip">Skip to content</a>
    {!isPrivate&&<PublicHeader user={user}/>}
    <main id="main-content">
      {!isPrivate&&error&&<div className="container"><ErrorText message={error}/></div>}
      <Routes>
        <Route path="/" element={<Home/>}/><Route path="/marketplace" element={<Marketplace/>}/>
        <Route path="/products/:id" element={<ProductPage user={user}/>}/><Route path="/groups/:id" element={<GroupPage/>}/>
        <Route path="/signin" element={user?<Navigate to="/workspace" replace/>:<SignIn setUser={signedIn}/>}/>
        <Route path="/research" element={<Information/>}/><Route path="/help" element={<Information help/>}/>
        <Route path="/workspace/*" element={user?<Workspace user={user} setUser={setUser}/>:!ready?<Loading/>:authFailed?
          <div className="container public-page"><Panel title="Connection interrupted"><ErrorText message={error}/><Button onClick={()=>location.reload()}>Try again</Button></Panel></div>:<Navigate to="/signin" replace/>}/>
        <Route path="*" element={<Navigate to="/" replace/>}/>
      </Routes>
    </main>
    {!isPrivate&&<PublicFooter/>}
    </>}
  </Locale.Provider>;
}
createRoot(document.getElementById('root')!).render(<BrowserRouter><App/></BrowserRouter>);
if(import.meta.env.PROD&&'serviceWorker' in navigator){
  const build=new URL(import.meta.url).pathname.split('/').at(-1);
  void navigator.serviceWorker.register('/offline-shell.js?build='+encodeURIComponent(build??'current')).catch(()=>{});
}
