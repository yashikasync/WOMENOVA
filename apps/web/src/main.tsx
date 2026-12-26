import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router';
import '@fontsource-variable/plus-jakarta-sans';
import '@fontsource/noto-sans-devanagari/400.css';
import '@fontsource/noto-sans-devanagari/700.css';
import './styles.css';
import type { Language, Profile } from '../../../packages/shared/model.ts';
import { api } from './api.ts';
import { Home, PublicFooter, PublicHeader } from './public.tsx';
import { SignIn } from './signin.tsx';
import { translate } from './i18n.ts';
import { Button, ErrorText, FeedbackHost, Loading, Locale, Panel } from './ui.tsx';
import { Workspace } from './workspace.tsx';
import { forgetOfflineMember, OfflineDrafts, rememberOfflineMember } from './offline.tsx';

function workspaceAfterSignIn(user:Profile,from:unknown) {
  if(typeof from!=='string'||!/^\/workspace(?:[/?]|$)/.test(from)) return '/workspace';
  if(user.role!=='buyer'&&from.startsWith('/workspace/marketplace')) return '/workspace';
  return from;
}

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
  useEffect(()=>{window.scrollTo(0,0)},[where.pathname]);
  const isPrivate=where.pathname.startsWith('/workspace');
  function setLang(value:Language){
    language(value);
    if(user) {
      setUser({...user,language:value});
      void api('/profile/language',{language:value}).catch(()=>setError('Your language changed in this browser. The account preference could not be saved.'));
    }
  }
  function signedIn(p:Profile){setUser(p);language(p.language);if(p.role==='member'&&p.groupId)rememberOfflineMember(p.id);else forgetOfflineMember()}
  return <Locale.Provider value={{lang,setLang}}><FeedbackHost>
    {!online&&!user?<OfflineDrafts/>:<>
    <a href="#main-content" className="skip">{translate('Skip to content',lang)}</a>
    {!isPrivate&&<PublicHeader user={user}/>}
    <main id="main-content">
      {!isPrivate&&error&&<div className="container"><ErrorText message={error}/></div>}
      <Routes>
        <Route path="/" element={<Home user={user}/>}/>
        <Route path="/marketplace/*" element={<Navigate to={'/workspace'+where.pathname+where.search} replace/>}/>
        <Route path="/products/:id" element={<Navigate to={'/workspace/marketplace'+where.pathname} replace/>}/>
        <Route path="/groups/:id" element={!ready?<Loading/>:<Navigate to={(user?.role==='member'?'/workspace/group/':'/workspace/marketplace/groups/')+where.pathname.split('/').at(-1)} replace/>}/>
        <Route path="/signin" element={!ready?<Loading/>:user?<Navigate to={workspaceAfterSignIn(user,where.state?.from)} replace/>:<SignIn setUser={signedIn}/>}/>
        <Route path="/workspace/*" element={user?<Workspace user={user} setUser={setUser}/>:!ready?<Loading/>:authFailed?
          <div className="container public-page"><Panel title="Connection interrupted"><ErrorText message={error}/><Button onClick={()=>location.reload()}>{translate('Try again',lang)}</Button></Panel></div>:<Navigate to="/signin" state={{from:where.pathname+where.search}} replace/>}/>
        <Route path="*" element={<Navigate to="/" replace/>}/>
      </Routes>
    </main>
    {!isPrivate&&<PublicFooter/>}
    </>}
  </FeedbackHost></Locale.Provider>;
}
createRoot(document.getElementById('root')!).render(<BrowserRouter><App/></BrowserRouter>);
if(import.meta.env.PROD&&'serviceWorker' in navigator){
  const build=new URL(import.meta.url).pathname.split('/').at(-1);
  void navigator.serviceWorker.register('/offline-shell.js?build='+encodeURIComponent(build??'current')).catch(()=>{});
}
