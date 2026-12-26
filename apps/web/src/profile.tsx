import { useState } from 'react';
import { Copy, MapPin } from 'lucide-react';
import { defaultSkills } from '../../../packages/shared/model.ts';
import type { Profile } from '../../../packages/shared/model.ts';
import { api, currency, list, num, string } from './api.ts';
import { AvailabilityForm } from './member.tsx';
import { Area, Badge, Button, CheckBox, Choice, Empty, Field, Form, PageTitle, Panel, useFeedback, useL } from './ui.tsx';
import type { WorkProps } from './workspace.tsx';

function Account({ user, setUser, reload }: WorkProps) {
  const t = useL();
  return <Panel title="Account details"><Form submit="Save profile" success="Profile saved." onSubmit={async f => {
    setUser(await api<Profile>('/profile', { ...user, name: string(f, 'name'), phone: string(f, 'phone'), location: string(f, 'location'), skills: user.role === 'member' ? [...f.getAll('skills').map(String), ...list(f, 'moreSkills')] : user.skills,
      experience: user.role === 'member' ? string(f, 'experience') : user.experience, organization: string(f, 'organization'), buyerType: string(f, 'buyerType') || user.buyerType })); await reload();
  }}><div className="form-grid"><Field label="Name" name="name" required defaultValue={user.name} autoComplete="name"/><Field label="Phone" name="phone" type="tel" defaultValue={user.phone} autoComplete="tel" maxLength={32} hint="A 10-digit Indian mobile number that you can also sign in with."/><Field label="Location" name="location" defaultValue={user.location}/>
      {user.role === 'buyer' && <><Choice label="Account type" name="buyerType" defaultValue={user.buyerType}><option value="individual">{t('Individual')}</option><option value="business">{t('Business')}</option></Choice><Field label="Organization" name="organization" defaultValue={user.organization}/></>}</div>
    {user.role === 'member' && <><fieldset><legend>{t('Skills')}</legend><div className="checks">{[...new Set([...defaultSkills, ...user.skills])].map(x => <CheckBox key={x} name="skills" value={x} label={x} defaultChecked={user.skills.includes(x)}/>)}</div></fieldset>
      <Field label="Other skills, separated by commas" name="moreSkills"/><Area label="Experience" name="experience" defaultValue={user.experience}/></>}</Form></Panel>;
}
function Recovery({ user }: { user: Profile }) {
  const t = useL(), { toast } = useFeedback(), [key, setKey] = useState('');
  if (user.email.endsWith('@womenova.demo')) return null;
  return <Panel title="Account recovery" sub="Save this one-time key in a safe place. You can use it to set a new password. A new key replaces the old one."><Form submit="Generate recovery key" success="" variant="secondary" onSubmit={async () => setKey((await api<{ key: string }>('/auth/recovery-key', {})).key)}/>
    {key && <div className="feedback"><code>{key}</code><Button type="button" variant="quiet small" onClick={() => void navigator.clipboard.writeText(key).then(() => toast('Copied.'))}><Copy size={16}/>{t('Copy')}</Button></div>}</Panel>;
}
function Addresses({ user, setUser }: WorkProps) {
  const t = useL();
  return <Panel title="Delivery addresses" sub="Saved addresses can be chosen when you send a bulk request.">{user.addresses?.length ? user.addresses.map(a => <div className="list-row" key={a.id}><div><strong><MapPin size={15}/> {a.label}</strong><small>{a.text}</small></div>
      <Form submit="Remove" variant="quiet" success="Address removed." onSubmit={async () => setUser(await api<Profile>('/profile/addresses', { action: 'remove', id: a.id }))}/></div>) : <Empty>No saved addresses.</Empty>}
    <details><summary>{t('Add an address')}</summary><Form key={user.addresses?.length ?? 0} submit="Save address" success="Address saved." onSubmit={async f => setUser(await api<Profile>('/profile/addresses', { action: 'save', label: string(f, 'label'), text: string(f, 'text') }))}>
      <div className="form-grid"><Field label="Address name" name="label" maxLength={40} placeholder="Office, warehouse…" required/><Field label="Full address" name="text" minLength={5} autoComplete="street-address" required/></div></Form></details></Panel>;
}
export function ProfilePage(props: WorkProps) {
  const { user, setUser, reload } = props;
  return <><PageTitle name="Profile" description={user.email}/><Account {...props}/>
    {user.role === 'member' && <Panel title="My availability"><AvailabilityForm user={user} save={async p => { setUser(p); await reload(); }}/></Panel>}
    {user.role === 'buyer' && <Addresses {...props}/>}<Recovery user={user}/></>;
}
export function SettingsPage(props: WorkProps) {
  const { data, reload, user } = props, t = useL(), { toast } = useFeedback(), g = data.leader!.group;
  return <><PageTitle name="Settings" description={user.email}/>
    <Panel title="Join code" sub="Share this code with women who want to join your group."><div className="join-code"><code>{g.joinCode}</code><Button type="button" variant="secondary" onClick={() => void navigator.clipboard.writeText(g.joinCode).then(() => toast('Copied.'))}><Copy size={16}/>{t('Copy')}</Button>
      <Form submit="Change code" variant="quiet" success="The join code was changed." confirm={{ title: 'Change the join code?', body: 'The old code stops working at once.' }} onSubmit={async () => { await api('/groups/new-code', {}); await reload(); }}/></div></Panel>
    <Panel title="Group details" aside={<Badge>{g.duplicate ? 'Possible duplicate' : 'Self-declared SHG'}</Badge>}><Form submit="Save group" success="Group saved." onSubmit={async f => {
      const equipment = list(f, 'equipment').map(entry => { const [name, slots] = entry.split('=').map(v => v.trim()); if (slots !== undefined && !/^[1-9]\d{0,2}$/.test(slots)) throw new Error('Write equipment as a name and a daily limit, such as Sewing machine=2.'); return { name, slots }; });
      await api('/groups/profile', { name: string(f, 'name'), location: string(f, 'location'), category: string(f, 'category'), description: string(f, 'description'), requiredSkills: list(f, 'requiredSkills'), equipment: equipment.map(e => e.name),
        equipmentCapacity: Object.fromEntries(equipment.filter(e => e.slots).map(e => [e.name, Number(e.slots)])), affiliation: string(f, 'affiliation'), declaredMembers: num(f, 'declaredMembers'), capital: currency(f, 'capital'), open: !!f.get('open'), inviteHours: num(f, 'inviteHours'), quoteHours: num(f, 'quoteHours') });
      await reload();
    }}><div className="form-grid"><Field label="SHG name" name="name" defaultValue={g.name} required/><Field label="Location" name="location" defaultValue={g.location} required/><Field label="Category" name="category" defaultValue={g.category} required/><Field label="Number of members" name="declaredMembers" type="number" defaultValue={g.declaredMembers} min="1" required/><Field label="Affiliation" name="affiliation" defaultValue={g.affiliation}/>
        <Field label="Skills you are looking for" name="requiredSkills" defaultValue={g.requiredSkills.join(', ')} hint="Separate with commas."/></div><Area label="Group description" name="description" defaultValue={g.description} required/>
      <h3>{t('Capacity and money')}</h3><div className="form-grid"><Field label="Working capital (₹)" name="capital" type="number" step=".01" min="0" defaultValue={g.capital / 100} required hint="Money the group can spend before the buyer pays the balance."/>
        <Field label="Equipment and daily limit" name="equipment" defaultValue={g.equipment.map(e => e + (g.equipmentCapacity?.[e] ? '=' + g.equipmentCapacity[e] : '')).join(', ')} placeholder="Sewing machine=2" hint="How many people can use each item in a day."/></div>
      <h3>{t('How long offers stay open')}</h3><div className="form-grid"><Field label="Work invitations (hours)" name="inviteHours" type="number" min="4" max="168" defaultValue={g.inviteHours ?? 48} required/><Field label="Quotes (hours)" name="quoteHours" type="number" min="4" max="168" defaultValue={g.quoteHours ?? 24} required/></div>
      <CheckBox name="open" defaultChecked={g.open} label="Show my group to women looking for one"/></Form></Panel>
    <Account {...props}/><Recovery user={user}/></>;
}
