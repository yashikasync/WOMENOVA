import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from 'react';
import type { FormEvent, InputHTMLAttributes, ReactNode } from 'react';
import { ArrowUpRight, Check, ChevronRight, CircleAlert, CircleCheck, Eye, EyeOff, Info, LoaderCircle, TriangleAlert, Volume2, X } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Link } from 'react-router';
import { ApiError, err } from './api.ts';
import { Locale, statusName, unitsText, useL } from './i18n.ts';
import type { Attention, Language, Order } from '../../../packages/shared/model.ts';

export { Locale, statusName, useL, useSay } from './i18n.ts';

export function Brand({ to = '/' }: { to?: string }) {
  return <Link className="brand" to={to} aria-label={to === '/' ? 'Womenova home' : 'Womenova workspace'}><img className="brand-icon" src="/womenova-mark.svg" width={40} height={40} alt=""/><span className="brand-name">Womenova</span></Link>;
}
export function Button({ children, variant = '', ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: string }) {
  return <button {...props} className={('button ' + variant + ' ' + (props.className ?? '')).trim()}>{children}</button>;
}
export function Go({ to, children, variant = '', arrow = false }: { to: string; children: ReactNode; variant?: string; arrow?: boolean }) {
  return <Link className={'button ' + variant} to={to}>{children}{arrow && <ArrowUpRight size={17}/>}</Link>;
}
export function Badge({ children, tone = '' }: { children: ReactNode; tone?: string }) {
  const t = useL();
  return <span className={'badge ' + tone}>{typeof children === 'string' ? t(children) : children}</span>;
}
const good = ['ready', 'paid', 'completed', 'approved', 'accepted', 'delivered', 'processed'], bad = ['declined', 'cancelled', 'expired', 'rejected'], busy = ['production', 'dispatched', 'submitted'];
export function Status({ value }: { value: string }) {
  return <Badge tone={good.includes(value) ? 'success' : bad.includes(value) ? 'danger' : busy.includes(value) ? 'busy' : ''}>{statusName(value)}</Badge>;
}
function Label({ label, required }: { label: string; required?: boolean }) {
  const t = useL();
  return <>{t(label)}{required && <i aria-hidden="true" className="required">*</i>}</>;
}
export function Field({ label, hint, ...attrs }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  const t = useL(), labelId = useId(), hintId = useId();
  return <label className="field"><span id={labelId}><Label label={label}/></span><input {...attrs} placeholder={attrs.placeholder && t(attrs.placeholder)} aria-labelledby={labelId} aria-describedby={hint ? hintId : undefined}/>{hint && <small id={hintId}>{t(hint)}</small>}</label>;
}
/** A password with a button that shows or hides it. The button sits outside the label, so its name does not become part of the label. */
export function PasswordField({ label, hint, ...attrs }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  const t = useL(), id = useId(), hintId = useId(), [shown, show] = useState(false);
  return <div className="field"><label htmlFor={id}><span><Label label={label}/></span></label><div className="password-input"><input {...attrs} id={id} type={shown ? 'text' : 'password'} autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-describedby={hint ? hintId : undefined}/>
    <button type="button" aria-label={t(shown ? 'Hide password' : 'Show password')} aria-controls={id} onClick={() => show(!shown)}>{shown ? <EyeOff size={20}/> : <Eye size={20}/>}</button></div>{hint && <small id={hintId}>{t(hint)}</small>}</div>;
}
export function Area({ label, ...attrs }: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string }) {
  const t = useL(), labelId = useId();
  return <label className="field"><span id={labelId}><Label label={label}/></span><textarea rows={3} {...attrs} placeholder={attrs.placeholder && t(attrs.placeholder)} aria-labelledby={labelId}/></label>;
}
export function Choice({ label, children, ...attrs }: React.SelectHTMLAttributes<HTMLSelectElement> & { label: string; children: ReactNode }) {
  const labelId = useId();
  return <label className="field"><span id={labelId}><Label label={label}/></span><select {...attrs} aria-labelledby={labelId}>{children}</select></label>;
}
export function CheckBox({ label, ...attrs }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  const t = useL();
  return <label className="check"><input type="checkbox" {...attrs}/><span>{t(label)}</span></label>;
}
export function Panel({ title, children, sub, aside, className = '' }: { title?: string; sub?: string; aside?: ReactNode; children?: ReactNode; className?: string }) {
  const t = useL(), headingId = useId();
  return <section className={'panel ' + className} aria-labelledby={title ? headingId : undefined}>{title && <div className="panel-head"><div><h2 id={headingId}>{t(title)}</h2>{sub && <p>{t(sub)}</p>}</div>{aside}</div>}{children}</section>;
}
export function ErrorText({ message }: { message: string }) {
  const t = useL();
  return message ? <p role="alert" className="feedback error"><CircleAlert size={17}/><span>{t(message)}</span></p> : null;
}
export function Note({ children, tone = '' }: { children: ReactNode; tone?: '' | 'warning' }) {
  return <p className={'feedback ' + tone}>{tone ? <TriangleAlert size={17}/> : <Info size={17}/>}<span>{children}</span></p>;
}
export function Empty({ children = 'No records yet.', icon: Icon, action }: { children?: string; icon?: LucideIcon; action?: ReactNode }) {
  const t = useL();
  return <div className={'empty ' + (Icon ? 'large' : '')}>{Icon && <span className="empty-icon"><Icon size={24}/></span>}<p>{t(children)}</p>{action}</div>;
}
export function Loading({ label = 'Loading…' }: { label?: string }) {
  const t = useL();
  return <div className="skeleton" role="status"><span className="visually-hidden">{t(label)}</span><i/><i/><i/></div>;
}
export function PageTitle({ name, description, aside, kicker }: { name: string; description?: string; aside?: ReactNode; kicker?: string }) {
  const t = useL();
  return <div className="page-title"><div>{kicker && <div className="eyebrow">{t(kicker)}</div>}<h1>{t(name)}</h1>{description && <p>{t(description)}</p>}</div>{aside}</div>;
}
export function Kpi({ label, value, note, to }: { label: string; value: ReactNode; note?: ReactNode; to?: string }) {
  const t = useL(), body = <><span>{t(label)}</span><strong>{value}</strong>{note && <small>{note}</small>}</>;
  return to ? <Link className="metric" to={to}>{body}</Link> : <div className="metric">{body}</div>;
}
export function Units({ n }: { n: number }) {
  return unitsText(n, useContext(Locale).lang);
}
export function Pairs({ data }: { data: [string, ReactNode][] }) {
  const t = useL();
  return <dl className="details">{data.map(([k, v]) => <div key={k}><dt>{t(k)}</dt><dd>{v}</dd></div>)}</dl>;
}
export function Tabs({ tabs, value, onChange, label }: { tabs: [string, string, number?][]; value: string; onChange: (id: string) => void; label: string }) {
  const t = useL();
  return <div className="tabs" role="group" aria-label={t(label)}>{tabs.map(([id, title, count]) => <button type="button" key={id} aria-pressed={id === value} onClick={() => onChange(id)}>{t(title)}{!!count && <i>{count}</i>}</button>)}</div>;
}
/** A list of things to act on. Urgent items carry an icon and a word, not only a colour. */
export function AttentionList({ items, limit = 6, links = true }: { items: Attention[]; limit?: number; links?: boolean }) {
  const { lang } = useContext(Locale), t = useL(), [all, showAll] = useState(false);
  if (!items.length) return <div className="all-clear"><CircleCheck size={20}/><p>{t('You are up to date. Nothing needs your attention.')}</p></div>;
  return <><ul className="attention">{items.slice(0, all ? undefined : limit).map(a => {
    const body = <><span className="attention-icon">{a.level === 'urgent' ? <TriangleAlert size={17}/> : a.level === 'action' ? <ChevronRight size={17}/> : <Info size={17}/>}</span><span>{a.level === 'urgent' && <b>{t('Urgent')} · </b>}{a.text[lang]}</span></>;
    return <li key={a.id} className={a.level}>{links ? <Link to={a.link}>{body}</Link> : <div>{body}</div>}</li>;
  })}</ul>{items.length > limit && !all && <Button variant="quiet" type="button" onClick={() => showAll(true)}>{t('Show all')} ({items.length})</Button>}</>;
}
const steps: [string, Order['status'][]][] = [['Request', ['requested']], ['Plan', ['planning', 'inviting']], ['Quote', ['quoted']], ['Payment', ['accepted']], ['Production', ['production']], ['Ready', ['ready']], ['Dispatched', ['dispatched']], ['Delivered', ['delivered', 'completed']]];
export function Progress({ status }: { status: Order['status'] }) {
  const t = useL(), at = steps.findIndex(([, list]) => list.includes(status));
  if (at < 0) return null;
  return <ol className="stepper" aria-label={t('Order progress')}>{steps.map(([name], i) => {
    const done = i < at || status === 'completed', now = i === at && !done;
    return <li key={name} className={done ? 'done' : now ? 'now' : ''} aria-current={now ? 'step' : undefined}><i>{done ? <Check size={13}/> : i + 1}</i><span>{t(name)}</span></li>;
  })}</ol>;
}

type Toast = { id: number; text: string; error?: boolean };
type Question = { title: string; body?: string; confirm: string; danger?: boolean };
const Feedback = createContext<{ toast: (text: string, error?: boolean) => void; ask: (question: Question) => Promise<boolean> }>({ toast: () => {}, ask: async () => false });
export const useFeedback = () => useContext(Feedback);
/** Short messages and confirmation dialogs for the whole site. */
export function FeedbackHost({ children }: { children: ReactNode }) {
  const t = useL(), [toasts, setToasts] = useState<Toast[]>([]), [question, setQuestion] = useState<Question>();
  const answer = useRef<(value: boolean) => void>(undefined), dialog = useRef<HTMLDialogElement>(null), next = useRef(0), titleId = useId();
  const toast = useCallback((text: string, error = false) => {
    const id = ++next.current;
    setToasts(list => [...list.slice(-2), { id, text, error }]);
    setTimeout(() => setToasts(list => list.filter(x => x.id !== id)), error ? 8000 : 4500);
  }, []);
  const ask = useCallback((q: Question) => new Promise<boolean>(resolve => { answer.current?.(false); answer.current = resolve; setQuestion(q); }), []);
  useEffect(() => { if (question) dialog.current?.showModal(); }, [question]);
  function finish(value: boolean) { answer.current?.(value); answer.current = undefined; dialog.current?.close(); setQuestion(undefined); }
  return <Feedback.Provider value={{ toast, ask }}>{children}
    <div className="toasts" aria-live="polite">{toasts.map(x => <div className={'toast ' + (x.error ? 'error' : '')} key={x.id} role={x.error ? 'alert' : 'status'}>{x.error ? <CircleAlert size={18}/> : <CircleCheck size={18}/>}<span>{t(x.text)}</span>
      <button type="button" aria-label={t('Dismiss')} onClick={() => setToasts(list => list.filter(y => y.id !== x.id))}><X size={16}/></button></div>)}</div>
    {question && <dialog ref={dialog} className="dialog" aria-labelledby={titleId} onCancel={e => { e.preventDefault(); finish(false); }}>
      <h2 id={titleId}>{t(question.title)}</h2>{question.body && <p>{t(question.body)}</p>}
      <div className="action-row"><Button type="button" variant="secondary" onClick={() => finish(false)}>{t('Go back')}</Button><Button type="button" variant={question.danger ? 'danger' : ''} onClick={() => finish(true)} autoFocus>{t(question.confirm)}</Button></div>
    </dialog>}
  </Feedback.Provider>;
}
export function Form({ children, submit, onSubmit, success = 'Saved.', className = '', variant = '', confirm, disabled }: { children?: ReactNode; submit: string; onSubmit: (d: FormData) => Promise<unknown>; success?: string; className?: string; variant?: string; confirm?: Omit<Question, 'confirm'>; disabled?: boolean }) {
  const t = useL(), { toast, ask } = useFeedback(), [busy, setBusy] = useState(false), [error, setError] = useState('');
  async function handle(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget, data = new FormData(form);
    if (confirm && !await ask({ confirm: submit, ...confirm })) return;
    setBusy(true); setError('');
    try { await onSubmit(data); if (success) toast(success); }
    catch (e) {
      setError(err(e));
      const marked = (e instanceof ApiError ? e.fields : []).map(name => form.elements.namedItem(name)).filter(x => x instanceof HTMLElement);
      marked.forEach(x => x.setAttribute('aria-invalid', 'true')); marked[0]?.focus();
    } finally { setBusy(false); }
  }
  return <form className={'form ' + className} onSubmit={handle} onInput={e => (e.target as HTMLElement).removeAttribute('aria-invalid')} aria-busy={busy}>{children}
    <div className="action-row"><Button variant={variant} disabled={busy || disabled}>{busy && <LoaderCircle className="spin" size={17}/>}{t(busy ? 'Working…' : submit)}</Button></div><ErrorText message={error}/></form>;
}
export function useResource<T>(load: () => Promise<T>, dependencies: unknown[], interval = 0) {
  const [data, setData] = useState<T>(), [error, setError] = useState('');
  const sequence = useRef(0);
  const reload = useCallback(async () => {
    const request = ++sequence.current;
    try { const value = await load(); if (request === sequence.current) { setData(value); setError(''); } }
    catch (e) { if (request === sequence.current) setError(err(e)); }
  }, dependencies);
  useEffect(() => {
    setData(undefined); setError(''); void reload();
    if (!interval) return;
    const timer = setInterval(() => { if (document.visibilityState === 'visible' && navigator.onLine) void reload(); }, interval);
    return () => clearInterval(timer);
  }, [reload, interval]);
  return { data, error, reload };
}
export function speak(text: string, lang: Language) {
  speechSynthesis.cancel();
  const message = new SpeechSynthesisUtterance(text), code = lang === 'hi' ? 'hi-IN' : 'en-IN';
  message.lang = code; message.rate = 0.95;
  const voice = speechSynthesis.getVoices().find(v => v.lang === code) ?? speechSynthesis.getVoices().find(v => v.lang.startsWith(lang));
  if (voice) message.voice = voice;
  speechSynthesis.speak(message);
}
export function ReadAloud({ text, lang }: { text: string; lang: Language }) {
  const t = useL();
  if (!('speechSynthesis' in window)) return null;
  return <Button variant="quiet" type="button" onClick={() => speak(text, lang)}><Volume2 size={18}/>{t('Read aloud')}</Button>;
}
