import { useCallback, useEffect, useId, useRef, useState, createContext, useContext } from 'react';
import type { FormEvent, ReactNode, InputHTMLAttributes } from 'react';
import { ArrowUpRight, CircleAlert, LoaderCircle } from 'lucide-react';
import { Link } from 'react-router';
import { err } from './api.ts';
import type { Language } from '../../../packages/shared/model.ts';
import { hindiWorkspace } from './hindi.ts';

const translations:Record<string,string>={
  ...hindiWorkspace,
  'Overview':'अवलोकन','Marketplace':'बाज़ार','Sign in':'साइन इन','Sign out':'साइन आउट',
  'My orders':'मेरे ऑर्डर','Orders':'ऑर्डर','Home':'होम','Work':'काम','Earnings':'कमाई','Profile':'प्रोफ़ाइल',
  'My group':'मेरा समूह','Discover groups':'समूह खोजें','Notifications':'सूचनाएँ','Assistant':'सहायक',
  'Email':'ईमेल','Password':'पासवर्ड','Name':'नाम','Phone':'फ़ोन','Location':'स्थान','Save profile':'प्रोफ़ाइल सहेजें',
  'Available hours per day':'प्रतिदिन उपलब्ध घंटे','Working days':'काम के दिन','Skills':'कौशल','Experience':'अनुभव',
  'Work invitations':'काम के निमंत्रण','Accepted tasks':'स्वीकृत काम','Accept work':'काम स्वीकार करें',
  'Decline':'अस्वीकार करें','Counteroffer':'वैकल्पिक प्रस्ताव','Expiry':'समाप्ति','Units':'इकाइयाँ',
  'Update progress':'प्रगति दर्ज करें','Additional units':'नई तैयार इकाइयाँ','Notes':'टिप्पणी','Blocker':'रुकावट',
  'Save draft':'मसौदा सहेजें','Send progress':'प्रगति भेजें','Send saved draft':'सहेजा मसौदा भेजें','Discard draft':'मसौदा हटाएँ',
  'Read aloud':'सुनें','Pending':'लंबित','Verified earnings':'सत्यापित कमाई','Paid (demo)':'भुगतान (डेमो)',
  'Approved, awaiting payout':'स्वीकृत, भुगतान बाकी','Contribution records':'योगदान का विवरण','Payout review':'भुगतान की समीक्षा',
  'Your proposed amount':'आपकी प्रस्तावित राशि','Approve payout':'भुगतान स्वीकृत करें','Vote against':'असहमति दर्ज करें',
  'Raise a dispute':'आपत्ति दर्ज करें','Reason':'कारण','Submit':'भेजें','My applications':'मेरे आवेदन',
  'Join with code':'कोड से जुड़ें','Join code':'जुड़ने का कोड','Request to join':'जुड़ने का अनुरोध',
  'Withdraw':'वापस लें','Apply to join':'जुड़ने के लिए आवेदन करें','Filter by location':'स्थान से छाँटें',
  'Filter by category':'श्रेणी से छाँटें','Filter by skill':'कौशल से छाँटें','Message':'संदेश','All categories':'सभी श्रेणियाँ',
  'Search':'खोजें','Search products':'उत्पाद खोजें','Quantity':'मात्रा','Delivery date':'डिलीवरी की तारीख',
  'Delivery address':'डिलीवरी का पता','Customization':'अनुकूलन','Budget (₹)':'बजट (₹)','Send request':'अनुरोध भेजें',
  'Bulk request':'थोक अनुरोध','Open workspace':'कार्यस्थल खोलें','Buyer':'खरीदार','SHG Leader':'समूह प्रमुख','SHG Member':'समूह सदस्य',
  'Create account':'खाता बनाएँ','Voice and text assistant':'आवाज़ और लेखन सहायक','Ask the assistant':'सहायक से पूछें',
  'Start microphone':'माइक शुरू करें','Stop microphone':'माइक रोकें','Confirm this progress update':'इस प्रगति की पुष्टि करें',
  'Accept this work invitation':'इस काम का निमंत्रण स्वीकार करें','Decline this work invitation':'इस काम का निमंत्रण अस्वीकार करें',
  'Confirm this blocker report':'इस रुकावट की पुष्टि करें','Invitation decision recorded.':'निमंत्रण का निर्णय दर्ज हुआ।','Blocker reported.':'रुकावट दर्ज हुई।','Progress recorded.':'प्रगति दर्ज हुई।',
  'This browser can use typed input.':'इस ब्राउज़र में आप लिखकर पूछ सकते हैं।',
  'No records yet.':'अभी कोई रिकॉर्ड नहीं है।','No pending invitations.':'कोई निमंत्रण लंबित नहीं है।','No active tasks.':'अभी कोई सक्रिय काम नहीं है।',
  'No earnings recorded yet.':'अभी कमाई दर्ज नहीं हुई है।','Back to orders':'ऑर्डर पर वापस जाएँ','Details':'विवरण',
  'Offline':'ऑफ़लाइन','Offline drafts':'ऑफ़लाइन मसौदे','Saved on this device':'इस डिवाइस पर सहेजे गए','Progress draft':'प्रगति का मसौदा',
  'Support contribution draft':'सहायक काम का मसौदा','Clear drafts on this device':'इस डिवाइस से मसौदे हटाएँ',
  'No offline drafts available.':'कोई ऑफ़लाइन मसौदा उपलब्ध नहीं है।','Reconnect to sign in and send your saved changes.':'साइन इन करने और सहेजे गए बदलाव भेजने के लिए इंटरनेट से जुड़ें।',
  'Open test checkout':'परीक्षण भुगतान खोलें','Pay balance':'बाकी राशि चुकाएँ','Payment receipts':'भुगतान रसीदें',
  'Accept quote':'मूल्य प्रस्ताव स्वीकार करें','Payment option':'भुगतान विकल्प','Buyer service fee (2%)':'खरीदार सेवा शुल्क (2%)',
  'Base price':'मूल कीमत','Total payable':'कुल देय','Delivery commitment':'तय डिलीवरी की तारीख','Terms':'शर्तें','Paid':'भुगतान हुआ',
  'Raw material advance':'कच्चे माल का अग्रिम','Balance after QC':'गुणवत्ता जाँच के बाद बाकी राशि','Send revision request':'संशोधन अनुरोध भेजें',
  'Confirm delivery':'डिलीवरी की पुष्टि करें','Delivery tracking':'डिलीवरी की स्थिति','Carrier':'कूरियर कंपनी','Tracking reference':'ट्रैकिंग नंबर',
  'Production and quality':'उत्पादन और गुणवत्ता','Units accepted after inspection':'जाँच में स्वीकृत इकाइयाँ','Units ready for dispatch':'भेजने के लिए तैयार इकाइयाँ',
  'Delivery changes':'डिलीवरी में बदलाव','Accept new delivery date':'नई डिलीवरी तारीख स्वीकार करें','Decline new delivery date':'नई डिलीवरी तारीख अस्वीकार करें',
  'Order support':'ऑर्डर सहायता','Cancel request':'अनुरोध रद्द करें','Open refund review':'धनवापसी की समीक्षा शुरू करें',
  'Batches and quality checks':'बैच और गुणवत्ता जाँच','Submit completed rework':'सुधारा हुआ काम जमा करें','Reworked units':'सुधारी गई इकाइयाँ',
  'Log support contribution':'सहायक काम दर्ज करें','Agreed task':'तय किया गया काम','Contribution reference':'योगदान का संदर्भ',
  'Agreed rate (₹ per unit)':'तय दर (₹ प्रति इकाई)','Group total':'समूह की कुल राशि','Approvals':'स्वीकृतियाँ','Version':'संस्करण','Calendar':'काम की तारीखें',
  'Basic details':'मूल जानकारी','Account details':'खाते की जानकारी','Generate recovery key':'खाता वापसी की कुंजी बनाएँ',
  'Leave group':'समूह छोड़ें','Mark all read':'सभी को पढ़ा हुआ चिह्नित करें','Order timeline':'ऑर्डर की समयरेखा',
  'Request a work handoff':'काम किसी और सदस्य को देने का अनुरोध','Send handoff request':'काम सौंपने का अनुरोध भेजें',
  'Your quality records':'आपकी गुणवत्ता जाँच','Physical inspections':'भौतिक जाँच','First-pass acceptance':'पहली जाँच में स्वीकृति','Tasks completed on time':'समय पर पूरे हुए काम',
  'requested':'अनुरोध मिला','planning':'योजना बन रही है','inviting':'निमंत्रण भेजे गए','quoted':'मूल्य प्रस्ताव मिला','accepted':'स्वीकृत',
  'production':'उत्पादन','ready':'तैयार','dispatched':'भेजा गया','completed':'पूरा','declined':'अस्वीकृत','cancelled':'रद्द',
  'pending':'लंबित','approved':'स्वीकृत','withdrawn':'वापस लिया','closed':'बंद','review':'समीक्षा','paid':'भुगतान हुआ',
};
export const Locale=createContext<{lang:Language; setLang:(value:Language)=>void}>({lang:'en',setLang:()=>{}});
export const useL=()=>{const {lang}=useContext(Locale);return (label:string)=>lang==='hi'?(translations[label]??label):label};
export function Brand({to='/'}:{to?:string}){return <Link className="brand" to={to} aria-label={to==='/'?'Womenova home':'Womenova workspace'}><img className="brand-icon" src="/womenova-mark.svg" width={40} height={40} alt=""/><span className="brand-name">Womenova</span></Link>}
export function Button({children,variant='',...props}:React.ButtonHTMLAttributes<HTMLButtonElement>&{variant?:string}) {
  return <button {...props} className={('button '+variant+' '+(props.className??'')).trim()}>{children}</button>;
}
export function Go({to,children,variant='',arrow=false}:{to:string;children:ReactNode;variant?:string;arrow?:boolean}) {return <Link className={'button '+variant} to={to}>{children}{arrow&&<ArrowUpRight size={17}/>}</Link>}
export function Badge({children,tone=''}:{children:ReactNode;tone?:string}){return <span className={'badge '+tone}>{children}</span>}
export function Status({value}:{value:string}){const t=useL();return <Badge tone={['ready','paid','completed','approved','accepted'].includes(value)?'success':['declined','cancelled'].includes(value)?'danger':''}>{t(value.replaceAll('_',' '))}</Badge>}
export function Field({label,...attrs}:InputHTMLAttributes<HTMLInputElement>&{label:string}){const t=useL();return <label className="field"><span>{t(label)}</span><input {...attrs}/></label>}
export function Area({label,...attrs}:React.TextareaHTMLAttributes<HTMLTextAreaElement>&{label:string}){
  const t=useL(),labelId=useId();
  return <label className="field"><span id={labelId}>{t(label)}</span><textarea rows={3} {...attrs} aria-labelledby={labelId}/></label>;
}
export function Choice({label,children,...attrs}:React.SelectHTMLAttributes<HTMLSelectElement>&{label:string;children:ReactNode}){
  const t=useL(),labelId=useId();
  return <label className="field"><span id={labelId}>{t(label)}</span><select {...attrs} aria-labelledby={labelId}>{children}</select></label>;
}
export function Panel({title,children,sub,aside}:{title?:string;sub?:string;aside?:ReactNode;children:ReactNode}){
  const t=useL();return <section className="panel">{title&&<div className="panel-head"><div><h2>{t(title)}</h2>{sub&&<p>{t(sub)}</p>}</div>{aside}</div>}{children}</section>;
}
export function ErrorText({message}:{message:string}){return message?<p role="alert" className="feedback error"><CircleAlert size={17}/>{message}</p>:null}
export function Empty({children='No records yet.'}:{children?:string}){const t=useL();return <p className="empty">{t(children)}</p>}
export function Loading(){return <div className="loading" role="status"><LoaderCircle size={20}/> Loading…</div>}
export function PageTitle({name,description,aside,kicker}:{name:string;description?:string;aside?:ReactNode;kicker?:string}) {
  const t=useL();return <div className="page-title"><div>{kicker&&<div className="eyebrow">{kicker}</div>}<h1>{t(name)}</h1>{description&&<p>{t(description)}</p>}</div>{aside}</div>;
}
export function Form({children,submit,onSubmit,success='Saved.',className='',variant=''}:{children?:ReactNode;submit:string;onSubmit:(d:FormData)=>Promise<unknown>;success?:string;className?:string;variant?:string}){
  const t=useL(), [busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
  async function handle(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();setBusy(true);setError('');setMessage('');
    try {await onSubmit(new FormData(e.currentTarget));setMessage(success)} catch(e){setError(err(e))} finally {setBusy(false)}
  }
  return <form className={'form '+className} onSubmit={handle}>{children}<div className="action-row"><Button variant={variant} disabled={busy}>{busy?'Working…':t(submit)}</Button>{message&&<span role="status" className="success-text">{message}</span>}</div><ErrorText message={error}/></form>;
}
export function useResource<T>(load:()=>Promise<T>,dependencies:unknown[],interval=0) {
  const [data,setData]=useState<T>(), [error,setError]=useState('');
  const sequence=useRef(0);
  const reload=useCallback(async()=>{
    const request=++sequence.current;
    try { const value=await load(); if(request===sequence.current){setData(value);setError('')} }
    catch(e){ if(request===sequence.current)setError(err(e)) }
  },dependencies);
  useEffect(()=>{setData(undefined);setError('');void reload();if(interval){const timer=setInterval(()=>{if(document.visibilityState==='visible'&&navigator.onLine)void reload()},interval);return()=>clearInterval(timer)}},[reload,interval]);
  return {data,error,reload};
}
export function ReadAloud({text,lang}:{text:string;lang:Language}){
  const t=useL();
  if(!('speechSynthesis' in window)) return null;
  return <Button variant="quiet" type="button" onClick={()=>{speechSynthesis.cancel();const msg=new SpeechSynthesisUtterance(text);msg.lang=lang==='hi'?'hi-IN':'en-IN';speechSynthesis.speak(msg)}}>{t('Read aloud')}</Button>;
}
