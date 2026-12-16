import { useState } from 'react';
import { Badge, Brand, Button, Empty, PageTitle, Panel, useL } from './ui.tsx';
import { clearDrafts, deleteDraft, getDraft } from './voice.tsx';
import type { Draft, SupportDraft } from './voice.tsx';

const accountKey='womenova:offline-account';
const maxAge=24*3600000;
export function rememberOfflineMember(memberId:string) {
  try { localStorage.setItem(accountKey,JSON.stringify({id:memberId,until:Date.now()+maxAge})); } catch {}
}
export function forgetOfflineMember() {
  try{localStorage.removeItem(accountKey)}catch{}
}
function offlineMember() {
  try{
    const value=JSON.parse(localStorage.getItem(accountKey)??'null') as {id:string;until:number}|null;
    if(value&&value.until>Date.now())return value.id;
  }catch{}
}
function readDrafts(id:string|undefined) {
  if(!id)return [];
  const prefix='womenova:draft:'+id+':';
  try {
    return Object.keys(localStorage).filter(k=>k.startsWith(prefix)).map(k=>k.slice(prefix.length))
      .flatMap(key=>{const value=getDraft<Draft|SupportDraft>(id,key);return value?[{key,value}]:[]});
  }catch{return []}
}
export function OfflineDrafts() {
  const t=useL(),[id,setId]=useState(offlineMember),[rows,setRows]=useState(()=>readDrafts(id));
  return <div className="container public-page narrow"><Brand/><PageTitle name="Offline drafts" description="Reconnect to sign in and send your saved changes." aside={<Badge>{t('Offline')}</Badge>}/>
    <Panel title="Saved on this device">
      {rows.length?rows.map(({key,value})=><div className="list-row" key={key}>
        <div><strong>{t('taskId' in value?'Progress draft':'Support contribution draft')} · {value.units} {t('Units')}</strong>
          <small>{'taskId' in value?value.note||value.blocker:value.description}</small></div>
        <Button onClick={()=>{if(id)deleteDraft(id,key);setRows(readDrafts(id))}} variant="secondary">{t('Discard draft')}</Button>
      </div>):<Empty>No offline drafts available.</Empty>}
      {id&&<div className="action-row"><Button variant="quiet" onClick={()=>{clearDrafts(id);forgetOfflineMember();setId(undefined);setRows([])}}>{t('Clear drafts on this device')}</Button></div>}
    </Panel>
  </div>;
}
