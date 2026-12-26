import { useContext, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import type { Profile, Role } from '../../../packages/shared/model.ts';
import { api, list, num, string } from './api.ts';
import { Days } from './member.tsx';
import { roleCards } from './public.tsx';
import { Area, Button, CheckBox, Choice, Field, Form, Locale, PageTitle, Panel, PasswordField, useL, useSay } from './ui.tsx';

/** A code that was asked for. It is kept for this browser tab, because phones often reload the page while the person reads the email. */
type Waiting = { kind: 'signup'|'reset'; request: string; to: string; sent: number; ticket?: string };
const storageKey = 'womenova:code';
function stored(): Waiting | undefined {
  try { return JSON.parse(sessionStorage.getItem(storageKey) ?? 'null') ?? undefined; } catch { return undefined; }
}
type SetUser = { setUser: (p: Profile) => void };

export function SignIn({ setUser }: SetUser) {
  const [query] = useSearchParams(), where = useLocation(), go = useNavigate(), t = useL();
  const [waiting, setWaiting] = useState(stored), [login, setLogin] = useState('');
  const asked = query.get('view') ?? '', view = asked !== 'code' ? asked : !waiting ? '' : waiting.ticket ? 'password' : 'code';
  useEffect(() => { window.scrollTo(0, 0); }, [view]);
  const address = (to: string) => {
    const next = new URLSearchParams(query);
    if (to) next.set('view', to); else next.delete('view');
    return ('/signin?' + next).replace(/\?$/, '');
  };
  // The page a person came from travels along, so signing in still leads back to it.
  const link = (to: string, label: string) => <Link className="inline-link" to={address(to)} state={where.state}>{t(label)}</Link>;
  function wait(value?: Waiting) {
    setWaiting(value);
    if (value) sessionStorage.setItem(storageKey, JSON.stringify(value)); else sessionStorage.removeItem(storageKey);
  }
  function codeSent(value: Waiting) { wait(value); go(address('code'), { state: where.state }); }
  function done(user: Profile) { wait(); setUser(user); }
  const titles: Record<string, string> = { register: 'Create account', code: 'Enter your code', password: 'Choose a new password', forgot: 'Forgot password?', recover: 'Recover account' };
  return <div className="container auth-page"><div className="auth-grid"><figure className="auth-photo"><img src="/images/workshop.webp" alt="" fetchPriority="high"/></figure>
    <Panel><PageTitle name={titles[view] ?? 'Sign in'}/>
      {/* The form stays in the page while the code is entered, so going back to correct the email keeps every answer. */}
      {(view === 'register' || view === 'code' && waiting?.kind === 'signup') && <div hidden={view !== 'register'}><Register email={login.includes('@') ? login : ''} codeSent={codeSent}/>
        <p className="auth-links"><span>{t('Already have an account?')} {link('', 'Sign in')}</span></p></div>}
      {view === 'code' && waiting && <><CodeStep waiting={waiting} wait={wait} done={done}/>
        <p className="auth-links">{waiting.kind === 'signup' ? link('register', 'Change my details') : link('forgot', 'Use a different email or phone number')}{link('', 'Back to sign in')}</p></>}
      {view === 'password' && waiting && <><Form submit="Save new password" success="Password changed. Other devices were signed out, and an old recovery key no longer works." onSubmit={async f => done(await api<Profile>('/auth/reset', { ticket: waiting.ticket, password: string(f, 'password') }))}>
          <PasswordField label="New password" name="password" autoComplete="new-password" minLength={10} hint="At least 10 characters." autoFocus required/></Form>
        <p className="auth-links">{link('forgot', 'Ask for a new code')}{link('', 'Back to sign in')}</p></>}
      {view === 'forgot' && <><p className="muted">{t('We will email a 6-digit code to the address saved for your account.')}</p>
        <Form submit="Send code" success="" onSubmit={async () => codeSent({ kind: 'reset', to: login, sent: Date.now(), ...await api<{ request: string }>('/auth/forgot', { login }) })}>
          <LoginField value={login} onChange={setLogin}/></Form>
        <p className="auth-links">{link('recover', 'Use a recovery key instead')}{link('', 'Back to sign in')}</p></>}
      {view === 'recover' && <><Form submit="Reset password" success="Password changed. Sign in with the new password." onSubmit={async f => { await api('/auth/recover', { key: string(f, 'key'), password: string(f, 'password') }); go(address(''), { state: where.state }); }}>
          <Field label="Recovery key" name="key" autoComplete="off" required/><PasswordField label="New password" name="password" autoComplete="new-password" minLength={10} hint="At least 10 characters." required/></Form>
        <p className="auth-links">{link('forgot', 'Get a code by email instead')}{link('', 'Back to sign in')}</p></>}
      {!(view in titles) && <><Form submit="Sign in" success="" onSubmit={async f => setUser(await api<Profile>('/auth/login', { login, password: string(f, 'password') }))}>
          <LoginField value={login} onChange={setLogin}/><PasswordField label="Password" name="password" autoComplete="current-password" maxLength={128} required/></Form>
        <p className="auth-links">{link('forgot', 'Forgot password?')}<span>{t('New to Womenova?')} {link('register', 'Create an account')}</span></p></>}
    </Panel></div>
  </div>;
}
function LoginField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return <Field label="Email or phone number" name="login" autoComplete="username" inputMode="email" autoCapitalize="none" spellCheck={false} maxLength={180} value={value} onChange={e => onChange(e.target.value)} required/>;
}
function CodeStep({ waiting, wait, done }: { waiting: Waiting; wait: (value: Waiting) => void; done: (user: Profile) => void }) {
  const say = useSay(), signup = waiting.kind === 'signup', [now, setNow] = useState(Date.now);
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer); }, []);
  const left = Math.min(59, Math.ceil((waiting.sent + 60000 - now) / 1000)), clock = '0:' + String(left).padStart(2, '0');
  return <><p className="muted">{signup
      ? say('We sent a 6-digit code to ' + waiting.to + '. Your account is ready once you enter it. The code works for 10 minutes.', 'हमने ' + waiting.to + ' पर 6 अंकों का कोड भेजा है। कोड लिखते ही आपका खाता तैयार हो जाएगा। कोड 10 मिनट तक काम करता है।')
      : say('If an account uses ' + waiting.to + ', we sent a 6-digit code to its email address. The code works for 10 minutes.', 'अगर ' + waiting.to + ' से कोई खाता जुड़ा है, तो हमने उसके ईमेल पर 6 अंकों का कोड भेजा है। कोड 10 मिनट तक काम करता है।')}</p>
    <Form key={waiting.request} submit="Confirm code" success="" onSubmit={async f => {
      const answer = { request: waiting.request, code: string(f, 'code') };
      if (signup) done(await api<Profile>('/auth/register/verify', answer));
      else wait({ ...waiting, ...await api<{ ticket: string }>('/auth/forgot/verify', answer) });
    }}><Field label="Code from the email" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="\d{3}\s?\d{3}" maxLength={7} hint="6 digits. If you cannot find the email, look in the spam folder." autoFocus required/></Form>
    <Form className="resend" submit="Send a new code" variant="secondary" disabled={left > 0} success={signup ? 'A new code is on its way. Older codes stop working here.' : 'If the account exists, a new code is on its way. Older codes stop working here.'} onSubmit={async () =>
      wait({ ...waiting, sent: Date.now(), ...await (signup ? api<{ request: string }>('/auth/register/resend', { request: waiting.request }) : api<{ request: string }>('/auth/forgot', { login: waiting.to })) })}/>
    {left > 0 && <p className="muted">{say('You can ask for a new code in ' + clock + '.', 'आप ' + clock + ' में नया कोड माँग सकते हैं।')}</p>}</>;
}
function Register({ email, codeSent }: { email: string; codeSent: (value: Waiting) => void }) {
  const [query] = useSearchParams(), { lang } = useContext(Locale), t = useL();
  const [role, setRole] = useState<Role>(() => roleCards.find(([value]) => value === query.get('role'))?.[0] ?? 'buyer');
  return <><div className="role-picker" role="group" aria-label={t('Account role')}>{roleCards.map(([value, label]) => <Button key={value} variant={role === value ? 'selected' : 'secondary'} type="button" aria-pressed={role === value} onClick={() => setRole(value)}>{t(label)}</Button>)}</div>
    <Form submit="Create account" success="" onSubmit={async f => {
      const to = string(f, 'email').trim();
      codeSent({ kind: 'signup', to, sent: Date.now(), ...await api<{ request: string }>('/auth/register', { email: to, password: string(f, 'password'), role, name: string(f, 'name'), phone: string(f, 'phone'), location: string(f, 'location'), skills: list(f, 'skills'),
        hours: role === 'member' ? num(f, 'hours') : 6, days: role === 'member' ? f.getAll('days').map(Number) : [1,2,3,4,5,6], experience: string(f, 'experience'), language: f.get('language') === 'hi' ? 'hi' : 'en', buyerType: string(f, 'buyerType') || 'individual', organization: string(f, 'organization'), groupName: string(f, 'groupName'),
        category: string(f, 'category'), declaredMembers: num(f, 'declaredMembers') || 1, affiliation: string(f, 'affiliation'), description: string(f, 'description'), declaration: !!f.get('declaration') }) });
    }}>
      <Field label="Name" name="name" required autoComplete="name"/>
      <Field label="Email" name="email" type="email" autoComplete="email" maxLength={180} defaultValue={email} hint="We will send a 6-digit code to this address." required/>
      <PasswordField label="Password" name="password" autoComplete="new-password" minLength={10} maxLength={128} hint="At least 10 characters." required/>
      <div className="form-grid"><Field label="Phone" type="tel" name="phone" autoComplete="tel" maxLength={32} hint="Optional. A 10-digit Indian mobile number that you can also sign in with."/><Field label="Location" name="location" required={role === 'leader'}/><Choice label="Language" name="language" defaultValue={lang}><option value="en">English</option><option value="hi">हिन्दी</option></Choice></div>
      {role === 'leader' && <><Field label="SHG name" name="groupName" required/><Field label="Category" name="category" required/><Field label="Declared members" name="declaredMembers" min="1" type="number" required/>
        <Field label="Affiliation or existing group ID" name="affiliation"/><Area label="Group description" name="description" required/><CheckBox name="declaration" required label="I am authorized to represent this group."/></>}
      {role === 'buyer' && <><Choice label="Account type" name="buyerType"><option value="individual">{t('Individual')}</option><option value="business">{t('Business')}</option></Choice><Field label="Organization" name="organization"/></>}
      {role === 'member' && <><p className="muted">{t('You can create an account before joining an SHG.')}</p><Field label="Skills" name="skills" placeholder="Stitching, Packing"/><Area label="Experience" name="experience"/>
        <Field label="Available hours per day" name="hours" type="number" min={0} max={12} defaultValue={6} required/>
        <Days selected={[1,2,3,4,5,6]}/></>}
    </Form></>;
}
