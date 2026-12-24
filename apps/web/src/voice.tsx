import { useContext, useEffect, useRef, useState } from 'react';
import { ArrowRight, Mic, MicOff, RefreshCw, Sparkles } from 'lucide-react';
import { Link } from 'react-router';
import { money } from '../../../packages/shared/model.ts';
import type { AiReason, AssistantProposal, Profile, PublicProduct, Role } from '../../../packages/shared/model.ts';
import { api, err } from './api.ts';
import { Area, Badge, Button, ErrorText, Locale, ReadAloud, speak, useFeedback, useL } from './ui.tsx';

type Recognition = { lang: string; start: () => void; stop: () => void; onend: () => void; onerror: (e: { error?: string }) => void; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void };
type Origin = { source: 'gemini' | 'rules'; reason?: AiReason };
type Result = Origin & { answer: string; matches: { product: PublicProduct; reason: string; availability: string; estimate: number }[]; proposal?: AssistantProposal };
const reasons: Record<AiReason, string> = {
  not_configured: 'Gemini is not connected. This was calculated from your records.',
  invalid_key: 'Gemini did not accept its key. This was calculated from your records.',
  rate_limited: 'Gemini is busy right now. This was calculated from your records.',
  timeout: 'Gemini took too long. This was calculated from your records.',
  unavailable: 'Gemini is not available right now. This was calculated from your records.',
  blocked: 'Gemini did not answer this question. This was calculated from your records.',
  invalid_answer: 'Gemini’s answer did not match your records, so it was not used. This was calculated from your records.',
};
/** Always says where an answer came from. */
export function SourceNote({ source, reason }: Origin) {
  const t = useL();
  return <div className="source"><Badge tone={source === 'gemini' ? 'ai' : ''}>{source === 'gemini' ? 'Gemini · checked against your records' : 'Calculated from your records'}</Badge>{source === 'rules' && reason && <small>{t(reasons[reason])}</small>}</div>;
}
export const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const questions: Record<Role, string[]> = {
  buyer: ['Find 500 jute bags under ₹60,000', 'Where is my order?'],
  leader: ['What needs my attention today?', 'Which raw material is low?', 'What are our most common defects?'],
  member: ['When will my pending payment come?', 'What work do I have now?', 'I can work 4 hours Monday to Friday'],
};
export function Assistant({ user, orderId, refresh, setUser }: { user: Profile; orderId?: string; refresh?: () => Promise<void>; setUser?: (p: Profile) => void }) {
  const { lang } = useContext(Locale), t = useL(), { ask: question, toast } = useFeedback();
  const [query, setQuery] = useState(''), [result, setResult] = useState<Result>(), [busy, setBusy] = useState(false), [error, setError] = useState(''), [recording, setRecording] = useState(false);
  const voice = useRef<Recognition | undefined>(undefined), spoken = useRef(false);
  const web = window as Window & { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  const Speech = web.SpeechRecognition ?? web.webkitSpeechRecognition;
  useEffect(() => () => {
    if (!voice.current) return;
    voice.current.onend = () => {}; voice.current.onerror = () => {}; voice.current.onresult = () => {};
    try { voice.current.stop(); } catch {}
  }, []);
  function record() {
    if (recording) { voice.current?.stop(); return; }
    if (!Speech) return;
    const engine = new Speech(); voice.current = engine; engine.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
    engine.onend = () => setRecording(false);
    engine.onerror = e => { setRecording(false); setError(e?.error === 'not-allowed' ? 'Allow the microphone in your browser, or type your question.' : 'The microphone did not hear you. Try again, or type your question.'); };
    engine.onresult = e => { const heard = e.results[0][0].transcript; spoken.current = true; setQuery(heard); };
    try { engine.start(); setRecording(true); setError(''); } catch (e) { setError(err(e)); }
  }
  async function send(text = query) {
    setBusy(true); setError(''); setResult(undefined);
    try {
      const value = await api<Result>('/assistant', { query: text, orderId, language: lang });
      setResult(value);
      if (spoken.current && 'speechSynthesis' in window) speak(value.answer, lang);
    } catch (e) { setError(err(e)); } finally { spoken.current = false; setBusy(false); }
  }
  function summary(p: AssistantProposal) {
    if (p.action === 'respond') return t(p.response === 'accepted' ? 'Accept this work invitation' : 'Decline this work invitation') + ' · ' + p.units + ' ' + t('Units') + ' · ' + money(p.units * p.rate, lang) + ' · ' + p.start + ' – ' + p.end;
    if (p.action === 'availability') return t('Update my availability') + ' · ' + p.hours + ' ' + t('hours a day') + ' · ' + p.days.map(d => t(weekdays[d])).join(', ');
    return p.blocker ? t('Confirm this blocker report') + ' · ' + p.blocker : t('Confirm this progress update') + ' · ' + p.units + ' ' + t('Units');
  }
  async function confirm() {
    const p = result?.proposal;
    if (!p || !await question({ title: 'Is this correct?', body: summary(p), confirm: 'Yes, save it' })) return;
    setBusy(true); setError('');
    try {
      let done = 'Your availability was updated.';
      if (p.action === 'availability') { const next = await api<Profile>('/profile/availability', { hours: p.hours, days: p.days }); setUser?.(next); }
      else {
        await api('/orders/' + p.orderId + '/action', p.action === 'respond' ? { action: 'respond', invitationId: p.invitationId, response: p.response }
          : { action: 'progress', taskId: p.taskId, units: p.units, note: '', blocker: p.blocker, version: p.version, syncKey: crypto.randomUUID() });
        done = p.action === 'respond' ? 'Invitation decision recorded.' : p.blocker ? 'Blocker reported.' : 'Progress recorded.';
      }
      setResult(x => x ? { ...x, proposal: undefined } : x); toast(done);
      await refresh?.();
    } catch (e) { setError(err(e)); } finally { setBusy(false); }
  }
  return <div className="assistant stack">
    <form className="form" onSubmit={e => { e.preventDefault(); void send(); }}><Area label="Ask the assistant" value={query} onChange={e => setQuery(e.target.value)} maxLength={600} required minLength={2} rows={2}/>
      <div className="action-row"><Button disabled={busy}><Sparkles size={17}/>{t(busy ? 'Working…' : 'Submit')}</Button>{Speech ? <Button type="button" variant={recording ? 'recording' : 'secondary'} onClick={record}>{recording ? <MicOff size={18}/> : <Mic size={18}/>} {t(recording ? 'Stop microphone' : 'Start microphone')}</Button> : <span className="muted">{t('This browser can use typed input.')}</span>}</div></form>
    {!result && !busy && <div className="suggestions">{questions[user.role].map(q => <button type="button" key={q} onClick={() => { setQuery(t(q)); void send(t(q)); }}>{t(q)}</button>)}</div>}
    <ErrorText message={error}/>
    {result && <div className="assistant-result stack" aria-live="polite"><SourceNote {...result}/><p>{result.answer}</p>
      {result.matches.map(m => <div className="match" key={m.product.id}>{m.product.image && <img src={m.product.image} alt="" loading="lazy"/>}<div><Link to={'/workspace/marketplace/products/' + m.product.id} className="text-link">{m.product.name}</Link><p className="muted">{m.product.group.name} · {t(m.availability)}</p>
        {!!m.estimate && <p className="muted">{t('Indicative total including buyer fee')} · <strong>{money(m.estimate, lang)}</strong></p>}</div></div>)}
      <div className="action-row">{result.proposal && <Button disabled={busy} onClick={() => void confirm()}>{summary(result.proposal)}</Button>}<ReadAloud text={result.answer} lang={lang}/></div>
    </div>}
  </div>;
}
type BriefData = Origin & { headline: string; points: string[]; actions: string[]; timestamp: string };
/** A short summary for one screen. It is made only when a person asks for it. */
export function Brief({ topic, orderId, title }: { topic: 'operations' | 'order' | 'quality' | 'pricing' | 'day'; orderId?: string; title: string }) {
  const { lang } = useContext(Locale), t = useL(), [data, setData] = useState<BriefData>(), [busy, setBusy] = useState(false), [error, setError] = useState('');
  useEffect(() => { setData(undefined); }, [lang, orderId]);
  async function load() {
    setBusy(true); setError('');
    try { setData(await api<BriefData>('/brief', { topic, orderId, language: lang })); } catch (e) { setError(err(e)); } finally { setBusy(false); }
  }
  return <section className="panel brief" aria-label={t(title)}><div className="brief-head"><span className="brief-icon"><Sparkles size={19}/></span><div><h2>{t(title)}</h2>{!data && <p>{t('Get a short summary with suggested next steps. You decide what to do.')}</p>}</div>
    <Button variant="secondary" type="button" disabled={busy} onClick={() => void load()}>{data ? <RefreshCw size={16}/> : <ArrowRight size={16}/>}{t(busy ? 'Working…' : data ? 'Refresh' : 'Summarise')}</Button></div>
    <ErrorText message={error}/>
    {data && <div className="brief-body" aria-live="polite"><p className="brief-headline">{data.headline}</p>{!!data.points.length && <ul>{data.points.map(p => <li key={p}>{p}</li>)}</ul>}
      {!!data.actions.length && <><h3>{t('Suggested next steps')}</h3><ol>{data.actions.map(p => <li key={p}>{p}</li>)}</ol></>}
      <div className="action-row"><SourceNote {...data}/><ReadAloud lang={lang} text={[data.headline, ...data.points, ...data.actions].join(' ')}/></div></div>}
  </section>;
}

export type Draft = { action: 'progress'; taskId: string; units: number; note: string; blocker: string; version: number; syncKey: string };
export type SupportDraft = { memberId: string; description: string; units: number; rate: number; source: string };
const draftKey = (user: string, id: string) => 'womenova:draft:' + user + ':' + id;
export function getDraft<T extends Draft | SupportDraft = Draft>(user: string, id: string) { try { return JSON.parse(localStorage.getItem(draftKey(user, id)) ?? 'null') as T | null; } catch { return null; } }
export function saveDraft(user: string, id: string, d: Draft | SupportDraft) { localStorage.setItem(draftKey(user, id), JSON.stringify(d)); }
export function deleteDraft(user: string, id: string) { localStorage.removeItem(draftKey(user, id)); }
export function clearDrafts(user: string) {
  for (const k of Object.keys(localStorage)) if (k.startsWith('womenova:draft:' + user + ':')) localStorage.removeItem(k);
}
