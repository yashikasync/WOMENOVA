import assert from 'node:assert/strict';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { enterCode, issueCode } from '../apps/api/accounts.ts';
import { verifiesPassword } from '../apps/api/crypto.ts';
import { codeEmail, emailMode, sendCode } from '../apps/api/email.ts';
import { buildApp } from '../apps/api/main.ts';
import { seed } from '../apps/api/seed.ts';
import { createStore } from '../apps/api/store.ts';
import { indianMobile } from '../packages/shared/model.ts';
import { mailbox } from './helpers.ts';

process.env.PAYMENT_ADAPTER='mock';
process.env.EMAIL_MODE='console';
process.env.WOMENOVA_DEMO_PASSWORD='fictional-demo-password';
const store=await createStore({seedDemo:true}), mail=mailbox();
let emailWorks=true;
const server=buildApp(store,{demo:true,sendEmail:async m=>{if(!emailWorks) throw new Error('down');await mail.send(m)}}).listen(0,'127.0.0.1');
let base='';
before(async()=>{if(!server.listening) await once(server,'listening');base='http://127.0.0.1:'+(server.address() as AddressInfo).port+'/api/v1'});
after(async()=>{await new Promise<void>(done=>{server.close(()=>done());server.closeAllConnections()});await store.close()});

type Json=Record<string,any>;
async function post(path:string,body:object,cookie='') {
  const r=await fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json',Cookie:cookie},body:JSON.stringify(body)});
  return {status:r.status,body:await r.json() as Json,cookie:r.headers.get('set-cookie')?.split(';')[0]??''};
}
const me=async(cookie:string)=>(await fetch(base+'/auth/me',{headers:{Cookie:cookie}})).json() as Promise<Json|null>;
const later=(ms:number)=>store.write(s=>{for(const c of s.codes){c.sent-=ms;c.expires-=ms}});
const password='InventedTest!2026';
const details={password,role:'buyer',name:'Fictional person',phone:'',location:'Jaipur',skills:[],hours:6,days:[1],experience:'',language:'en',buyerType:'individual',organization:'',
  groupName:'',category:'',declaredMembers:1,affiliation:'',description:'',declaration:false};
async function account(email:string,phone='') {
  const {body}=await post('/auth/register',{...details,email,phone});
  return post('/auth/register/verify',{request:body.request,code:mail.code(email)});
}

test('Indian mobile numbers are accepted in their usual forms and stored in one form',()=>{
  for(const typed of ['9876543210','+919876543210','+91 98765 43210','98765-43210','91 9876543210',' 98765 – 43210 ']) assert.equal(indianMobile(typed),'+919876543210',typed);
  assert.equal(indianMobile('9198765432'),'+919198765432','A number may itself start with 91');
  for(const typed of ['','1234567890','987654321','98765432100','+1 9876543210','phone','+91+919876543210']) assert.equal(indianMobile(typed),undefined,typed);
});
test('a leader’s account and group exist only after the emailed code, which works once',async()=>{
  const leader={...details,role:'leader',email:'Code-Leader@example.test',phone:'98765 43210',groupName:'Code Collective',category:'Textiles',description:'Fictional',declaration:true};
  const asked=await post('/auth/register',leader), email='code-leader@example.test';
  assert.equal(asked.status,202);assert.equal(asked.cookie,'');assert.deepEqual(Object.keys(asked.body),['request'],'The code is never sent to the browser');
  const saved=()=>store.read(s=>[s.users.some(u=>u.email===email),s.groups.some(g=>g.name==='Code Collective')]);
  assert.deepEqual(await saved(),[false,false]);
  assert.equal((await post('/auth/login',{login:email,password})).status,401);
  const {request}=asked.body, code=mail.code(email), wrong=code==='000000'?'000001':'000000';
  assert.match(code,/^\d{6}$/);
  const row=await store.read(s=>structuredClone(s.codes.at(-1)!));
  assert.ok(!JSON.stringify(row).includes(code)&&!JSON.stringify(row).includes(password)&&verifiesPassword(code,row.hash),'Only hashes are stored');
  assert.match((await post('/auth/register/verify',{request,code:wrong})).body.error,/not right/);
  assert.equal(await store.read(s=>s.codes.at(-1)!.attempts),1,'A wrong try is counted');
  const made=await post('/auth/register/verify',{request,code});
  assert.equal(made.status,201);assert.equal(made.body.phone,'+919876543210');
  assert.ok(!('password' in made.body)&&!('emailVerified' in made.body));
  assert.deepEqual(await saved(),[true,true]);
  assert.equal((await me(made.cookie))!.groupId,await store.read(s=>s.groups.find(g=>g.name==='Code Collective')!.id));
  assert.match((await post('/auth/register/verify',{request,code})).body.error,/expired/);
  for(const login of [email,'CODE-LEADER@example.test','9876543210','+91 98765-43210']) assert.equal((await post('/auth/login',{login,password})).status,200,login);
  const errors=await Promise.all([[email,'wrong password'],['9876543210','short'],['nobody@example.test',password],['9123456789',password],['not an id',password]].map(async([login,password])=>{const r=await post('/auth/login',{login,password});return [r.status,r.body.error]}));
  assert.deepEqual(new Set(errors.map(e=>JSON.stringify(e))).size,1,'Every failed sign-in looks the same');
  assert.equal((await post('/auth/register',{...leader,phone:''})).status,409);
  assert.match((await post('/auth/register',{...details,email:'other@example.test',phone:'+919876543210'})).body.error,/already used/);
  assert.equal((await post('/auth/register',{...details,email:'other@example.test',phone:'12345'})).status,400);
});
test('a new code can be requested after 60 seconds, and a failed email does not block the next try',async()=>{
  const email='resend@example.test', body={...details,email};
  emailWorks=false;
  assert.equal((await post('/auth/register',body)).status,500);
  emailWorks=true;
  const first=await post('/auth/register',body);
  assert.equal(first.status,202,'The failed email did not start the 60 seconds');
  assert.equal((await post('/auth/register/resend',{request:first.body.request})).status,429);
  await later(61000);
  const second=await post('/auth/register/resend',{request:first.body.request});
  assert.equal(second.status,202);
  assert.equal((await post('/auth/register/verify',{request:second.body.request,code:mail.code(email)})).status,201);
  assert.equal((await post('/auth/register/verify',{request:first.body.request,code:mail.sent.at(-2)!.code})).status,400,'The first code ends with the sign-up');
});
test('codes stop after 10 minutes, after 5 wrong tries, and at 5 an hour',()=>{
  const s=seed(true), ask=(email:string)=>issueCode(s,{purpose:'signup',asked:email,email}), back=(ms:number)=>{for(const c of s.codes){c.sent-=ms;c.expires-=ms}};
  const one=ask('a@example.test'), bad=one.code==='111111'?'222222':'111111';
  assert.deepEqual([1,2,3,4,5].map(()=>enterCode(s,'signup',one.request,bad)),['wrong','wrong','wrong','wrong','expired']);
  assert.equal(enterCode(s,'signup',one.request,one.code!),'expired','The right code is refused after 5 wrong tries');
  back(61000);
  const two=ask('a@example.test');
  assert.equal(enterCode(s,'reset',two.request,two.code!),'expired','A code works only for its own purpose');
  assert.equal(enterCode(s,'signup',ask('b@example.test').request,two.code!)==='wrong',true,'A code works only in the browser that asked');
  back(600001);
  assert.equal(enterCode(s,'signup',two.request,two.code!),'expired');
  for(let i=0;i<3;i++) {ask('a@example.test');back(61000)}
  assert.throws(()=>ask('a@example.test'),/5 codes an hour/);
  back(3600000);
  assert.ok(ask('a@example.test').code);
  assert.equal(s.codes.length,1,'Old codes are removed');
});
test('forgot password answers the same for every account, and a reset signs out other sessions',async()=>{
  const email='forgetful@example.test', first=await account(email,'9000000001'), other=await post('/auth/login',{login:email,password});
  const key=(await post('/auth/recovery-key',{},first.cookie)).body.key as string;
  await later(61000);
  const before=mail.sent.length;
  const answers=[];
  for(const login of ['90000 00001','unknown@example.test','9000000009','buyer@womenova.demo']) answers.push(await post('/auth/forgot',{login}));
  for(const a of answers) {assert.equal(a.status,202);assert.deepEqual(Object.keys(a.body),['request']);assert.equal(a.body.request.length,43)}
  assert.deepEqual(mail.sent.slice(before).map(m=>[m.to,m.purpose]),[[email,'reset']],'Only the real account gets an email, at its own address');
  for(const login of ['9000000001','unknown@example.test']) assert.equal((await post('/auth/forgot',{login})).status,429,'Waiting applies to unknown accounts too');
  assert.equal((await post('/auth/forgot',{login:email})).status,202,'Asking by email right after asking by phone gives nothing away');
  assert.equal(mail.sent.length,before+1);
  assert.equal((await post('/auth/forgot',{login:'hello'})).status,400);
  const code=mail.code(email), [mine,unknown]=answers.map(a=>a.body.request as string);
  assert.equal((await post('/auth/forgot/verify',{request:unknown,code})).status,400);
  assert.equal((await post('/auth/reset',{ticket:mine,password:'AnotherInvented!2026'})).status,400,'The code step cannot be skipped');
  const {ticket}=(await post('/auth/forgot/verify',{request:mine,code})).body;
  assert.equal((await post('/auth/reset',{ticket,password:'short'})).status,400);
  const reset=await post('/auth/reset',{ticket,password:'AnotherInvented!2026'});
  assert.equal(reset.status,200);assert.equal((await me(reset.cookie))!.email,email);
  assert.deepEqual([await me(first.cookie),await me(other.cookie)],[null,null]);
  assert.equal((await post('/auth/reset',{ticket,password:'ThirdInvented!2026'})).status,400);
  assert.equal((await post('/auth/recover',{key,password:'ThirdInvented!2026'})).status,400);
  assert.equal((await post('/auth/login',{login:email,password})).status,401);
  assert.equal((await post('/auth/login',{login:'9000000001',password:'AnotherInvented!2026'})).status,200);
});
test('an unconfirmed account cannot sign in until a password code proves the email',async()=>{
  const email='unconfirmed@example.test';
  await account(email);await later(61000);
  await store.write(s=>{s.users.find(u=>u.email===email)!.emailVerified=false});
  assert.equal((await post('/auth/login',{login:email,password:'wrong password'})).status,401);
  assert.equal((await post('/auth/login',{login:email,password})).status,403);
  const {request}=(await post('/auth/forgot',{login:email})).body, {ticket}=(await post('/auth/forgot/verify',{request,code:mail.code(email)})).body;
  assert.equal((await post('/auth/reset',{ticket,password})).status,200);
  assert.equal((await post('/auth/login',{login:email,password})).status,200);
});
test('a phone number in the profile is checked, stored in one form and unique',async()=>{
  const {cookie,body}=await account('profile-phone@example.test'), save=(phone:string)=>post('/profile',{...body,phone},cookie);
  assert.equal((await save('90000 00002')).body.phone,'+919000000002');
  assert.equal((await save('+919000000001')).status,409);
  assert.equal((await save('landline')).status,400);
  await store.write(s=>{s.users.find(u=>u.id===body.id)!.phone='office extension 12'});
  assert.equal((await save('office extension 12')).status,200,'An older entry does not block other changes');
  assert.equal((await save('')).body.phone,'');
});
test('demo accounts are created as verified',()=>assert.ok(seed('full').users.every(u=>u.emailVerified)));
test('codes are printed only on a local address, never on a deployed site',async()=>{
  const saved={...process.env}, lines:string[]=[], write=console.log;
  try {
    for(const [settings,mode] of [[{},'console'],[{APP_ORIGIN:'http://localhost:5174'},'console'],[{RENDER:'true'},'off'],[{APP_ORIGIN:'https://womenova.example'},'off'],[{RENDER_EXTERNAL_URL:'https://womenova.example'},'off'],[{NODE_ENV:'production'},'off']] as const) {
      for(const name of ['APP_ORIGIN','RENDER','RENDER_EXTERNAL_URL','NODE_ENV','BREVO_API_KEY','BREVO_SENDER_EMAIL']) delete process.env[name];
      Object.assign(process.env,settings);
      assert.equal(emailMode(),mode,JSON.stringify(settings));
      console.log=(line:string)=>{lines.push(line)};
      const sent=sendCode({to:'a@example.test',code:'123456',purpose:'signup',language:'en'});
      if(mode==='console') await sent; else await assert.rejects(sent,/could not be sent/);
      console.log=write;
    }
    assert.equal(lines.length,2);assert.match(lines[0],/123456/);
  } finally {console.log=write;for(const name of Object.keys(process.env)) if(!(name in saved)) delete process.env[name];Object.assign(process.env,saved)}
});
test('Brevo gets one HTTPS request, and its refusals are logged without the address or the key',async()=>{
  const saved={...process.env}, real=globalThis.fetch, write=console.error, calls:{url:string;init:RequestInit}[]=[], lines:string[]=[];
  let answer=new Response('{"messageId":"1"}',{status:201});
  try {
    delete process.env.EMAIL_MODE;Object.assign(process.env,{BREVO_API_KEY:'unit-key',BREVO_SENDER_EMAIL:'sender@example.test'});
    globalThis.fetch=(async(url:string,init:RequestInit)=>{calls.push({url,init});return answer}) as typeof fetch;
    console.error=(line:string)=>{lines.push(line)};
    const message={to:'person@example.test',code:'012345',purpose:'reset',language:'hi'} as const;
    await sendCode(message);
    assert.equal(calls[0].url,'https://api.brevo.com/v3/smtp/email');
    assert.equal((calls[0].init.headers as Json)['api-key'],'unit-key');
    assert.deepEqual(JSON.parse(String(calls[0].init.body)),{sender:{name:'Womenova',email:'sender@example.test'},to:[{email:'person@example.test'}],...codeEmail(message)});
    answer=new Response('{"code":"unauthorized","message":"Unknown IP for person@example.test"}',{status:401});
    await assert.rejects(sendCode(message),/could not be sent/);
    assert.deepEqual(lines,['Brevo refused an email: 401 unauthorized Unknown IP for [address]']);
  } finally {globalThis.fetch=real;console.error=write;delete process.env.BREVO_API_KEY;delete process.env.BREVO_SENDER_EMAIL;Object.assign(process.env,saved)}
  for(const purpose of ['signup','reset'] as const) for(const language of ['en','hi'] as const) {
    const {subject,textContent}=codeEmail({code:'012345',purpose,language});
    assert.ok(textContent.includes('012345')&&/10/.test(textContent));
    assert.equal(/[\u0900-\u097F]/.test(subject+textContent),language==='hi');
  }
});
