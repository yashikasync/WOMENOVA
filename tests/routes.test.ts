import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { randomUUID } from 'node:crypto';
import { buildApp } from '../apps/api/main.ts';
import { createStore } from '../apps/api/store.ts';
import type { Order, Profile } from '../packages/shared/model.ts';
import { mailbox } from './helpers.ts';

process.env.PAYMENT_ADAPTER='mock';
process.env.EMAIL_MODE='console';
delete process.env.GEMINI_API_KEY;
const password=process.env.WOMENOVA_DEMO_PASSWORD=randomUUID();
const store=await createStore({seedDemo:true});
const mail=mailbox();
const server=buildApp(store,{demo:true,sendEmail:mail.send}).listen(0,'127.0.0.1');
let base='';
before(async()=>{if(!server.listening) await once(server,'listening');base='http://127.0.0.1:'+(server.address() as AddressInfo).port+'/api/v1'});
after(async()=>{await new Promise<void>(done=>{server.close(()=>done());server.closeAllConnections()});await store.close()});

type Json=Record<string,any>;
async function signIn(name:string) {
  const r=await fetch(base+'/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({login:name+'@womenova.demo',password})});
  assert.equal(r.status,200);
  return session(r);
}
function session(login:Response) {
  const cookie=login.headers.get('set-cookie')!.split(';')[0];
  return async (path:string,body?:object,status=200):Promise<Json>=>{
    const r=await fetch(base+path,{method:body?'POST':'GET',headers:{Cookie:cookie,...(body?{'Content-Type':'application/json'}:{})},body:body&&JSON.stringify(body)});
    const result=await r.json() as Json;
    assert.equal(r.status,status,path+' '+JSON.stringify(result));
    return result;
  };
}
const order='/orders/demo-jute-500';
// The smallest valid PNG header, padded to a realistic size.
const png=Buffer.concat([Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]),Buffer.alloc(200)]);
async function send(cookieFrom:string,bytes:Buffer,type:string) {
  const login=await fetch(base+'/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({login:cookieFrom+'@womenova.demo',password})});
  const Cookie=login.headers.get('set-cookie')!.split(';')[0];
  return {Cookie,response:await fetch(base+'/catalog/images',{method:'POST',headers:{Cookie,'Content-Type':type},body:new Uint8Array(bytes)})};
}

test('leaders can add product photos, and only real images from leaders are stored',async()=>{
  const {Cookie,response}=await send('leader',png,'image/png');
  assert.equal(response.status,201);
  const {image}=await response.json() as {image:string};
  const shown=await fetch(base.replace('/api/v1','')+image,{headers:{Cookie}});
  assert.equal(shown.headers.get('content-type'),'image/png');
  assert.deepEqual(Buffer.from(await shown.arrayBuffer()),png);
  assert.equal((await fetch(base.replace('/api/v1','')+image)).status,401,'Photos need a signed-in user');
  assert.equal((await send('leader',Buffer.from('<script>alert(1)</script>'.padEnd(200)),'image/png')).response.status,400);
  assert.equal((await send('leader',Buffer.alloc(1100000,1),'image/jpeg')).response.status,413);
  assert.equal((await send('buyer',png,'image/png')).response.status,403);
  assert.equal((await send('leader',png,'image/svg+xml')).response.status,415);
});
test('the page lets the Razorpay bank popup report back, and nothing else may frame it',async()=>{
  const {headers}=await fetch(base+'/health');
  assert.equal(headers.get('cross-origin-opener-policy'),'same-origin-allow-popups');
  assert.match(headers.get('content-security-policy')!,/script-src 'self' https:\/\/checkout\.razorpay\.com;/);
  assert.match(headers.get('content-security-policy')!,/frame-ancestors 'self'/);
});
test('the Gemini status needs a signed-in person and shows only whether it works',async()=>{
  assert.equal((await fetch(base+'/ai/status')).status,401);
  assert.equal((await (await fetch(base+'/health')).json() as Json).gemini,'not_configured');
  const status=await (await signIn('member'))('/ai/status');
  assert.deepEqual(Object.keys(status).sort(),['checkedAt','configured','connected','model','ms','reason']);
  assert.deepEqual([status.configured,status.connected,status.reason],[false,false,'not_configured']);
});
test('buyers keep their own delivery addresses',async()=>{
  const buyer=await signIn('buyer'), leader=await signIn('leader');
  const saved=await buyer('/profile/addresses',{action:'save',label:'Studio',text:'12 Fictional Road, Jaipur'});
  const [address]=saved.addresses;
  assert.equal(address.label,'Studio');
  assert.equal((await buyer('/profile/addresses',{action:'save',id:address.id,label:'Office',text:'14 Fictional Road, Jaipur'})).addresses[0].label,'Office');
  await buyer('/profile/addresses',{action:'save',id:'unknown',label:'x',text:'Somewhere else'},404);
  await leader('/profile/addresses',{action:'save',label:'x',text:'Somewhere else'},403);
  for(let i=0;i<9;i++) await buyer('/profile/addresses',{action:'save',label:'A'+i,text:'Fictional place '+i});
  await buyer('/profile/addresses',{action:'save',label:'Eleven',text:'Fictional place 11'},409);
  assert.equal((await buyer('/profile/addresses',{action:'remove',id:address.id})).addresses.length,9);
});
test('members update their own availability and nobody else can use that route',async()=>{
  const member=await signIn('member'), leader=await signIn('leader');
  const saved=await member('/profile/availability',{hours:3,days:[1,3,3]}) as Profile;
  assert.deepEqual([saved.hours,saved.days],[3,[1,3]]);
  await member('/profile/availability',{hours:15,days:[1]},400);
  await leader('/profile/availability',{hours:3,days:[1]},403);
  assert.equal(await store.read(s=>s.audit.at(-1)!.event),'Availability updated');
  await member('/profile/availability',{hours:6,days:[1,2,3,4,5,6]});
});
test('a group profile is open to buyers and to members who are choosing a group, not to other groups',async()=>{
  for(const name of ['buyer','applicant','leader','member']) assert.equal((await (await signIn(name))('/groups/gulmohar/profile')).group.name,'Gulmohar Collective');
  const profile=await (await signIn('buyer'))('/groups/gulmohar/profile');
  for(const secret of ['joinCode','capital','leaderId','verified','qcDelegates']) assert.ok(!(secret in profile.group),secret+' must stay private');
  await (await signIn('leader'))('/groups/sutra/profile',undefined,404);
  await (await signIn('member'))('/groups/sutra/profile',undefined,404);
  await (await signIn('buyer'))('/groups/unknown/profile',undefined,404);
});
test('estimates and what-if results are for the leader and change nothing',async()=>{
  const leader=await signIn('leader'), before=await store.read(s=>JSON.stringify(s.orders[0]));
  const {cost}=await leader(order+'/estimate',{base:5000000,margin:15});
  assert.deepEqual([cost.buyerTotal,cost.sellerProceeds],[5100000,4850000]);
  const result=await leader(order+'/simulate',{quantity:600,absent:'member',delay:3});
  assert.equal(result.cost.proposed.base,result.cost.current.base/500*600);
  for(const [name,status] of [['buyer',403],['member',403],['leader-sutra',404]] as const) {
    const other=await signIn(name);
    await other(order+'/simulate',{quantity:600},status);
    await other(order+'/estimate',{base:5000000,margin:15},status);
  }
  assert.equal(await store.read(s=>JSON.stringify(s.orders[0])),before);
});
test('briefs use calculated records and say so when Gemini is not configured',async()=>{
  const leader=await signIn('leader');
  const brief=await leader('/brief',{topic:'operations'});
  assert.equal(brief.source,'rules'); assert.equal(brief.reason,'not_configured'); assert.ok(brief.headline);
  assert.match((await leader('/brief',{topic:'operations',language:'hi'})).headline,/[\u0900-\u097F]/);
  await leader('/brief',{topic:'unknown'},400);
  await (await signIn('leader-sutra'))('/brief',{topic:'pricing',orderId:'demo-jute-500'},404);
});
test('a reported payment failure is recorded without changing what is owed or paid',async()=>{
  const attempt=randomUUID();
  await store.write(s=>{s.orders[0].payments.push({id:attempt,quoteId:'quote',step:'advance',amount:1000,adapter:'razorpay_test',externalOrder:'order_test',created:new Date().toISOString()} as Order['payments'][number])});
  const buyer=await signIn('buyer');
  await buyer(order+'/payment-failed',{id:attempt,reason:'Payment was declined by the bank',paymentId:'pay_test1'});
  await buyer(order+'/payment-failed',{id:randomUUID(),reason:'x'},404);
  await (await signIn('leader'))(order+'/payment-failed',{id:attempt,reason:'x'},403);
  const saved=await store.read(s=>structuredClone(s.orders[0].payments[0]));
  assert.equal(saved.paid,undefined); assert.equal(saved.amount,1000);
  assert.equal(await store.read(s=>s.orders[0].status),'requested');
  await store.write(s=>{s.orders[0].payments=[]});
});
test('a leader can remove an idle member but not one with accepted work',async()=>{
  const leader=await signIn('leader');
  await leader(order+'/action',{action:'invite'});
  const invitation=await store.read(s=>structuredClone(s.orders[0].invitations.find(i=>i.memberId==='member')!));
  await (await signIn('member'))(order+'/action',{action:'respond',invitationId:invitation.id,response:'accepted'});
  await leader('/groups/members/member/remove',{reason:'Testing'},409);
  await leader('/groups/members/gul-member-9/remove',{reason:''},400);
  await (await signIn('leader-sutra'))('/groups/members/gul-member-9/remove',{reason:'Not mine'},404);
  await leader('/groups/members/gul-member-9/remove',{reason:'Moved to another city'});
  const after=await store.read(s=>({member:s.users.find(u=>u.id==='gul-member-9')!.groupId,open:s.orders[0].invitations.filter(i=>i.memberId==='gul-member-9'&&i.state==='pending').length,told:s.notifications.some(n=>n.to==='gul-member-9')}));
  assert.deepEqual(after,{member:undefined,open:0,told:true});
});
test('members see group photos and one saved answer per group, even when two requests arrive together',async()=>{
  const post=(path:string,body:object)=>fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const register=(email:string)=>post('/auth/register',{password:'InventedTest!2026',role:'member',name:'Fictional joiner',phone:'',location:'Jaipur',
    skills:['Stitching'],hours:6,days:[1,2],experience:'',language:'en',buyerType:'individual',organization:'',groupName:'',category:'',declaredMembers:1,affiliation:'',description:'',declaration:false,email});
  const {request}=await (await register('joiner@example.test')).json() as Json;
  const made=await post('/auth/register/verify',{request,code:mail.code('joiner@example.test')});assert.equal(made.status,201);
  const cookie=made.headers.get('set-cookie')!.split(';')[0],member=session(made),leader=await signIn('leader');
  const statuses=async()=>Object.fromEntries((await member('/workspace')).member.applications.map((a:Json)=>[a.groupId,a.status]));
  const start=await member('/workspace'),gulmohar=start.groups.find((g:Json)=>g.id==='gulmohar');
  assert.equal(gulmohar.cover,'/images/totes.webp','The cover is the photo of a published product');
  const profile=await member('/groups/gulmohar/profile');
  assert.deepEqual([gulmohar.members,gulmohar.completed],[profile.members,profile.completed]);
  assert.ok(!start.groups.some((g:Json)=>'joinCode' in g||'capital' in g||'leaderId' in g),'Codes and money stay private');
  assert.deepEqual(await statuses(),{});
  const apply=()=>fetch(base+'/groups/apply',{method:'POST',headers:{Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify({groupId:'gulmohar',message:'Hello'})});
  assert.deepEqual((await Promise.all([apply(),apply(),apply()])).map(r=>r.status).sort(),[201,409,409]);
  assert.deepEqual(await statuses(),{gulmohar:'pending'});
  await member('/groups/apply',{code:'gulmohar26',message:''},409);
  await member('/groups/apply',{code:'WRONG',message:''},404);
  await member('/groups/apply',{code:'',message:''},404);
  const [first]=(await member('/workspace')).member.applications;
  await leader('/groups/applications/'+first.id,{decision:'declined',reason:'Try again in January.'});
  assert.deepEqual(await statuses(),{gulmohar:'declined'});
  const second=await member('/groups/apply',{groupId:'gulmohar',message:'Again'},201);
  await member('/groups/apply',{code:'roshni26',message:''},201);
  await leader('/groups/applications/'+second.id,{decision:'approved',reason:''});
  const joined=await member('/workspace');
  assert.equal(joined.group.id,'gulmohar');
  assert.deepEqual(joined.member.applications.map((a:Json)=>[a.groupId,a.status]),[['roshni','closed'],['gulmohar','approved'],['gulmohar','declined']]);
  await member('/groups/apply',{groupId:'sutra',message:''},403);
});
