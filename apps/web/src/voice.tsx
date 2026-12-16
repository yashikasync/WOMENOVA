import { useContext, useRef, useState } from 'react';
import { Mic, MicOff, Sparkles } from 'lucide-react';
import { api, err } from './api.ts';
import { Area, Badge, Button, ErrorText, Locale, ReadAloud, useL } from './ui.tsx';
import type { PublicProduct } from '../../../packages/shared/model.ts';
import { Link } from 'react-router';

type Recognition = {lang:string;start:()=>void;stop:()=>void;onend:()=>void;onerror:()=>void;onresult:(e:{results:ArrayLike<ArrayLike<{transcript:string}>>})=>void};
type Result={source:string;answer:string;matches:{product:PublicProduct;reason:string;availability:string}[];proposal?:{orderId:string;taskId:string;units:number;version:number};evidence:string[]};
export function Assistant({orderId,refresh}:{orderId?:string;refresh?:()=>Promise<void>}) {
  const {lang}=useContext(Locale), t=useL();
  const [query,setQuery]=useState(''),[result,setResult]=useState<Result>(),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState(''),[recording,setRecording]=useState(false);
  const voice=useRef<Recognition|undefined>(undefined);
  const web=window as Window & {SpeechRecognition?:new()=>Recognition;webkitSpeechRecognition?:new()=>Recognition};
  const Speech=web.SpeechRecognition??web.webkitSpeechRecognition;
  function record() {
    if(recording){voice.current?.stop();return}
    if(!Speech)return;
    const engine=new Speech(); voice.current=engine;engine.lang=lang==='hi'?'hi-IN':'en-IN';
    engine.onend=()=>setRecording(false);engine.onerror=()=>{setRecording(false);setError(lang==='hi'?'माइक उपलब्ध नहीं है। लिखकर पूछें।':'Microphone unavailable. Type your request instead.')};
    engine.onresult=e=>{setQuery(e.results[0][0].transcript)};
    try{engine.start();setRecording(true);setError('')}catch(e){setError(err(e))}
  }
  async function ask() {
    setBusy(true);setError('');setMessage('');setResult(undefined);
    try {setResult(await api<Result>('/assistant',{query,orderId,language:lang}))}catch(e){setError(err(e))}finally{setBusy(false)}
  }
  async function confirm() {
    const p=result?.proposal;
    if(!p||!window.confirm(t('Confirm this progress update')+' · '+p.units+' '+t('Units')))return;
    setBusy(true);setError('');
    try{
      await api('/orders/'+p.orderId+'/action',{action:'progress',taskId:p.taskId,units:p.units,note:'',blocker:'',version:p.version,syncKey:crypto.randomUUID()});
      setResult(x=>x?{...x,proposal:undefined}:x);setMessage(lang==='hi'?'प्रगति दर्ज हुई।':'Progress recorded.');await refresh?.();
    }catch(e){setError(err(e))}finally{setBusy(false)}
  }
  return <div className="stack">
    <form className="form" onSubmit={e=>{e.preventDefault();void ask()}}><Area label="Ask the assistant" value={query} onChange={e=>setQuery(e.target.value)} maxLength={600} required minLength={2}/>
    <div className="action-row"><Button disabled={busy}><Sparkles size={17}/>{t('Submit')}</Button>{Speech?<Button type="button" variant="secondary" onClick={record}>{recording?<MicOff size={18}/>:<Mic size={18}/>} {t(recording?'Stop microphone':'Start microphone')}</Button>:<span className="muted">{t('This browser can use typed input.')}</span>}</div></form>
    <ErrorText message={error}/>{message&&<p role="status">{message}</p>}
    {result&&<div className="assistant-result stack"><Badge>{result.source==='gemini'?'Gemini · grounded tools':'Gemini unavailable · rules-based analysis'}</Badge><p>{result.answer}</p>
      {result.matches.map(m=><div key={m.product.id}><Link to={'/products/'+m.product.id} className="text-link">{m.product.name}</Link><p className="muted">{m.reason} · {m.availability}</p></div>)}
      <div className="action-row"><ReadAloud text={result.answer} lang={lang}/>{result.proposal&&<Button disabled={busy} onClick={()=>void confirm()}>{t('Confirm this progress update')} · {result.proposal.units} {t('Units')}</Button>}</div>
    </div>}
  </div>;
}

export type Draft={action:'progress';taskId:string;units:number;note:string;blocker:string;version:number;syncKey:string};
export type SupportDraft={memberId:string;description:string;units:number;rate:number;source:string};
const draftKey=(user:string,id:string)=>'womenova:draft:'+user+':'+id;
export function getDraft<T extends Draft|SupportDraft=Draft>(user:string,id:string){try{return JSON.parse(localStorage.getItem(draftKey(user,id))??'null') as T|null}catch{return null}}
export function saveDraft(user:string,id:string,d:Draft|SupportDraft){localStorage.setItem(draftKey(user,id),JSON.stringify(d))}
export function deleteDraft(user:string,id:string){localStorage.removeItem(draftKey(user,id))}
export function clearDrafts(user:string){
  for(const k of Object.keys(localStorage)) if(k.startsWith('womenova:draft:'+user+':'))localStorage.removeItem(k);
}
