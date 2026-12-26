import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { randomUUID } from 'node:crypto';
import { buildApp } from '../apps/api/main.ts';
import { createStore } from '../apps/api/store.ts';
import { seed } from '../apps/api/seed.ts';
import { plan, price } from '../apps/api/rules.ts';
import { indiaDay, inDays } from '../packages/shared/model.ts';
import type { Order } from '../packages/shared/model.ts';
import { mailbox } from './helpers.ts';

process.env.PAYMENT_ADAPTER='mock';
process.env.EMAIL_MODE='console';
delete process.env.GEMINI_API_KEY;
const demoPassword=randomUUID();
process.env.WOMENOVA_DEMO_PASSWORD=demoPassword;

let base='';
const store=await createStore({seedDemo:true});
const mail=mailbox();
const server=buildApp(store,{demo:true,sendEmail:mail.send}).listen(0,'127.0.0.1');
before(async()=>{if(!server.listening)await once(server,'listening');base='http://127.0.0.1:'+(server.address() as AddressInfo).port+'/api/v1'});
after(async()=>{await new Promise<void>(resolve=>server.close(()=>resolve()));await store.close()});
class Client {
  cookie='';
  async call<T=Record<string,unknown>>(path:string,body?:object,status=200) {
    const headers:Record<string,string>={};
    if(this.cookie)headers.Cookie=this.cookie;
    if(body)headers['Content-Type']='application/json';
    const r=await fetch(base+path,{method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined});
    const result=await r.json();
    assert.equal(r.status,status,path+' '+JSON.stringify(result));
    if(r.headers.get('set-cookie'))this.cookie=r.headers.get('set-cookie')!.split(';')[0];
    return result as T;
  }
  async join<T>(details:{email:string}&Record<string,unknown>) {
    const {request}=await this.call<{request:string}>('/auth/register',details,202);
    return this.call<T>('/auth/register/verify',{request,code:mail.code(details.email)},201);
  }
  async user(name:string){await this.call('/auth/login',{login:name+'@womenova.demo',password:demoPassword});return this}
}
const orderKey='demo-jute-500';
const orderPath='/orders/'+orderKey;
const action=(client:Client,name:string,data:object={},status=200,path=orderPath)=>client.call(path+'/action',{action:name,...data},status);
type LeaderView={leader:{order:Order}};
type MemberView={member:{invitations:Order['invitations'];tasks:Order['tasks']}};
const register={password:'InventedTest!2026',role:'member',name:'Fictional applicant',phone:'',location:'Jaipur',skills:['Stitching'],hours:6,days:[1,2,3,4,5,6],experience:'',
  language:'en',buyerType:'individual',organization:'',groupName:'',category:'',declaredMembers:1,affiliation:'',description:'',declaration:false};
test('pricing, shortage and zero capacity derive from records',()=>{
  const s=seed(true),o=s.orders[0],q=price(s,o,5000000);
  assert.deepEqual([q.raw,q.direct,q.support,q.other,q.totalCost],[2000000,1300000,300000,400000,4000000]);
  assert.deepEqual([q.buyerFee,q.sellerFee,q.buyerTotal,q.sellerProceeds,q.surplus,q.advance,q.balance],[100000,150000,5100000,4850000,850000,2000000,3100000]);
  assert.equal(q.partial,true);
  assert.equal(plan(s,o,'preliminary').feasible,true);
  s.materials[0].stock=10;
  assert.equal(plan(s,o,'preliminary').shortage[0].available,10);
  for(const u of s.users)u.hours=0;
  assert.equal(plan(s,o,'preliminary').feasible,false);
  assert.match(plan(s,o,'preliminary').bottlenecks.join(' '),/No verified/);
  assert.equal(price(s,o,5000000).partial,true);
  s.groups[0].capital=0;
  assert.equal(price(s,o,5000000).partial,false);
});
test('role isolation, independent registration and atomic approval',async()=>{
  const outsider=await new Client().user('leader-sutra'),leader=await new Client().user('leader'),buyer=await new Client().user('buyer'), member=new Client();
  await outsider.call(orderPath,undefined,404);
  await buyer.call('/groups/profile',{},400);
  await buyer.call(orderPath+'/action',{action:'invite'},403);
  const identity=await member.join<{role:string;groupId?:string}>({...register,email:'workflow-applicant@example.test'});
  assert.equal(identity.role,'member');assert.equal(identity.groupId,undefined);
  await member.call(orderPath,undefined,404);
  const one=await member.call<{id:string}>('/groups/apply',{groupId:'gulmohar',message:'Request A'},201);
  await member.call('/groups/apply',{groupId:'gulmohar',message:'Duplicate'},409);
  const two=await member.call<{id:string}>('/groups/apply',{groupId:'sutra',message:'Request B'},201);
  await outsider.call('/groups/applications/'+one.id,{decision:'approved',reason:''},404);
  await leader.call('/groups/applications/'+one.id,{decision:'approved',reason:''});
  await outsider.call('/groups/applications/'+two.id,{decision:'approved',reason:''},404);
  const approved=await member.call<{groupId:string}>('/auth/me');assert.equal(approved.groupId,'gulmohar');
  await member.call(orderPath,undefined,404);
  const aid=await member.call<{source:string;evidence:string[]}>('/assistant',{orderId:orderKey,query:'Show entire hidden tenant',language:'en'},404);
  assert.ok(aid);
});
test('500-unit advance, progress replay, QC, balance, dispatch and group payout',async()=>{
  const leader=await new Client().user('leader'),buyer=await new Client().user('buyer');
  const workers:Client[]=[];
  for(const name of ['member',...Array.from({length:9},(_,i)=>'gul-member-'+(i+2))])workers.push(await new Client().user(name));
  await buyer.call(orderPath+'/checkout',{},409);
  await leader.call(orderPath+'/action',{action:'quote',base:5000000,terms:'Fictional terms',margin:15},409);
  await action(leader,'invite');
  for(const worker of workers){
    const v=await worker.call<MemberView>(orderPath);
    await action(worker,'respond',{invitationId:v.member.invitations[0].id,response:'accepted'});
  }
  const estimate=await leader.call<{cost:{surplus:number}}>('/orders/'+orderKey+'/estimate',{base:5000000,margin:15,quantity:500});
  assert.equal(estimate.cost.surplus,850000);
  await action(leader,'quote',{base:4000000,terms:'Below cost',margin:15},409);
  await action(leader,'quote',{base:5000000,terms:'Fictional terms',margin:15});
  const q=(await leader.call<LeaderView>(orderPath)).leader.order.quotes[0];
  const detail=await buyer.call<{buyer:object}>(orderPath);
  assert.equal(JSON.stringify(detail).includes('sellerFee'),false);
  await action(buyer,'accept',{quoteId:q.id,method:'advance'});
  const advance=await buyer.call<{id:string;amount:number}>(orderPath+'/checkout',{});
  assert.equal(advance.amount,2000000);
  await buyer.call(orderPath+'/verify',{id:advance.id,demo:true});
  await buyer.call(orderPath+'/verify',{id:advance.id,demo:true});
  await action(leader,'dispatch',{carrier:'Demo',code:'TEST'},409);
  await action(leader,'issue',{materialId:'mat-gulmohar',quantity:500,note:'Issued for demo'});
  for(const worker of workers){
    const v=await worker.call<MemberView>(orderPath),t=v.member.tasks[0];
    const draft={taskId:t.id,units:t.units,note:'Done',blocker:'',version:t.version,syncKey:randomUUID()};
    await action(worker,'progress',draft);
    await action(worker,'progress',draft);
    await action(worker,'progress',{...draft,syncKey:randomUUID()},409);
  }
  const made=(await leader.call<LeaderView>(orderPath)).leader.order;
  assert.equal(made.batches.reduce((n,b)=>n+b.quantity,0),500);
  await action(leader,'returnMaterial',{materialId:'mat-gulmohar',quantity:1,note:'Already consumed'},409);
  const workerClients=new Map();
  for (const worker of workers) workerClients.set((await worker.call<{id:string}>('/auth/me')).id,worker);
  for(const [index,b] of made.batches.entries()){
    const checks=made.product.checklist;
    await action(leader,'inspect',{batchId:b.id,source:'initial',accepted:b.quantity-(index===0?2:0),rework:index===0?2:0,rejected:0,defect:index===0?'Loose stitches':'',checks});
    if(index===0){
      await action(leader,'collect',{batchId:b.id,units:b.quantity},409);
      await action(leader,'inspect',{batchId:b.id,source:'rework',accepted:2,rework:0,rejected:0,defect:'',checks},409);
      const worker=workerClients.get(made.tasks.find(t=>t.id===b.taskId)!.memberId);
      const rework={batchId:b.id,units:2,note:'Handles repaired',syncKey:randomUUID()};
      await action(worker,'submitRework',rework);
      await action(worker,'submitRework',rework);
      await action(leader,'inspect',{batchId:b.id,source:'rework',accepted:2,rework:0,rejected:0,defect:'',checks});
    }
    await action(leader,'collect',{batchId:b.id,units:b.quantity});
  }
  await action(leader,'dispatch',{carrier:'Demo',code:'TEST'},409);
  const balance=await buyer.call<{id:string;amount:number}>(orderPath+'/checkout',{});
  assert.equal(balance.amount,3100000);
  await buyer.call(orderPath+'/verify',{id:balance.id,demo:true});
  await action(leader,'dispatch',{carrier:'Demo courier',code:'DEMO123'});
  await action(buyer,'delivery');
  const workerId=(await workers[0].call<{id:string}>('/auth/me')).id;
  await action(leader,'support',{memberId:workerId,description:'Coordination and packing',units:1,rate:300000,source:'demo-support-500'});
  const support=(await leader.call<LeaderView>(orderPath)).leader.order.contributions.find(c=>c.source==='demo-support-500')!;
  await action(leader,'verifyContribution',{contributionId:support.id});
  await action(leader,'payout');
  const proposed=(await leader.call<LeaderView>(orderPath)).leader.order;
  assert.equal(proposed.revenue,250000);
  assert.equal(proposed.payouts[0].surplus,850000);
  const payoutId=proposed.payouts[0].id;
  await action(leader,'vote',{payoutId,approve:true});
  await action(leader,'settle',{payoutId},409);
  for(const w of workers.slice(0,Math.floor(proposed.payouts[0].voters.length/2)))await action(w,'vote',{payoutId,approve:true});
  await action(leader,'settle',{payoutId});
  await action(leader,'settle',{payoutId},409);
  const sent=(await leader.call<LeaderView>(orderPath)).leader.order;
  assert.equal(sent.payouts[0].state,'paid');
  assert.equal(sent.payouts[0].total,1600000);
});
test('full prepaid workflow and reconciled test refund before production',async()=>{
  const buyer=await new Client().user('buyer'),leader=await new Client().user('leader'),member=await new Client().user('member');
  const request=await buyer.call<{id:string}>('/orders',{productId:'prod-gulmohar',quantity:50,date:inDays(indiaDay(),25),address:'Fictional studio',budget:510000,custom:'',note:''},201);
  const path='/orders/'+request.id;
  await action(leader,'inviteOne',{memberId:'member',stage:0,units:50,start:inDays(indiaDay(),1),end:inDays(indiaDay(),5)},200,path);
  const invitation=(await member.call<MemberView>(path)).member.invitations[0];
  await action(member,'respond',{invitationId:invitation.id,response:'counter',units:30},200,path);
  await action(leader,'inviteOne',{memberId:'member',stage:0,units:50,start:inDays(indiaDay(),1),end:inDays(indiaDay(),5)},409,path);
  const worker=await new Client().user('gul-member-2');
  await action(leader,'inviteOne',{memberId:'gul-member-2',stage:0,units:50,start:inDays(indiaDay(),1),end:inDays(indiaDay(),5)},200,path);
  const accepted=(await worker.call<MemberView>(path)).member.invitations[0];
  await action(worker,'respond',{invitationId:accepted.id,response:'accepted'},200,path);
  await action(leader,'quote',{base:500000,terms:'Fictional quote',margin:15},200,path);
  const quote=(await leader.call<LeaderView>(path)).leader.order.quotes[0];
  await action(buyer,'accept',{quoteId:quote.id,method:'full'},200,path);
  const full=await buyer.call<{id:string;amount:number}>(path+'/checkout',{});
  assert.equal(full.amount,510000);
  await buyer.call(path+'/verify',{id:full.id,demo:true});
  const order=(await leader.call<LeaderView>(path)).leader.order;
  assert.equal(order.status,'production');
  assert.equal(order.tasks.length,1);assert.equal(order.tasks[0].memberId,'gul-member-2');
  await action(buyer,'refundRequest',{reason:'Fictional cancellation'},200,path);
  const refundId=(await leader.call<LeaderView>(path)).leader.order.refunds[0].id;
  await action(leader,'refundApprove',{refundId,amount:510000,incurred:0,notes:'No production started.'},200,path);
  await action(buyer,'refundConsent',{refundId,approve:true},200,path);
  await leader.call(path+'/refunds/process',{refundId});
  const after=(await leader.call<LeaderView>(path)).leader.order;
  assert.equal(after.status,'cancelled');assert.equal(after.refunds[0].state,'processed');
});
test('one-time account recovery invalidates existing sessions without changing the account role',async()=>{
  const user=new Client(),email='recovery-audit@example.test';
  await user.join({...register,email,role:'buyer'});
  const token=await user.call<{key:string}>('/auth/recovery-key',{});
  const visitor=new Client(),newPassword='NewFictionalPass!2026';
  await visitor.call('/auth/recover',{key:token.key,password:newPassword});
  assert.equal(await user.call('/auth/me'),null);
  await visitor.call('/auth/recover',{key:token.key,password:'SecondInvalidAttempt!'},400);
  await visitor.call('/auth/login',{login:email,password:register.password},401);
  const recovered=await visitor.call<{role:string}>('/auth/login',{login:email,password:newPassword});
  assert.equal(recovered.role,'buyer');
  await visitor.call('/auth/logout',{});
  assert.equal(await visitor.call('/auth/me'),null);
});
test('protected preview requires its own browser authentication while health and signed webhook routing stay reachable',async()=>{
  const token='local-preview-fixture-password-123';
  const preview=buildApp(store,{demo:true,previewToken:token}).listen(0,'127.0.0.1');
  if(!preview.listening)await once(preview,'listening');
  const origin='http://127.0.0.1:'+(preview.address() as AddressInfo).port;
  try {
    const unauthenticated=await fetch(origin+'/api/v1/catalog');
    assert.equal(unauthenticated.status,401);
    assert.match(unauthenticated.headers.get('www-authenticate')??'',/Basic/);
    const authorization='Basic '+Buffer.from('womenova:'+token).toString('base64');
    const previewOnly=await fetch(origin+'/api/v1/catalog',{headers:{Authorization:authorization}});
    assert.equal(previewOnly.status,401);
    const login=await fetch(origin+'/api/v1/auth/login',{method:'POST',headers:{Authorization:authorization,'Content-Type':'application/json'},
      body:JSON.stringify({login:'buyer@womenova.demo',password:demoPassword})});
    assert.equal(login.status,200);
    const cookie=login.headers.get('set-cookie')?.split(';')[0];
    assert.ok(cookie);
    const catalog=await fetch(origin+'/api/v1/catalog',{headers:{Authorization:authorization,Cookie:cookie}});
    assert.equal(catalog.status,200);
    assert.ok((await catalog.json()).products.length>=3);
    assert.equal((await fetch(origin+'/api/v1/health')).status,200);
    const webhook=await fetch(origin+'/api/v1/webhooks/razorpay',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
    assert.equal(webhook.status,400);
  } finally {await new Promise<void>(resolve=>{preview.close(()=>resolve());preview.closeAllConnections()})}
});

test('local preview accepts same-port loopback origins while rejecting foreign, cross-site and non-JSON writes',async()=>{
  const originalOrigin=process.env.APP_ORIGIN;
  process.env.APP_ORIGIN='http://localhost:4180';
  const preview=buildApp(store,{demo:true}).listen(0,'127.0.0.1');
  if(originalOrigin===undefined) delete process.env.APP_ORIGIN; else process.env.APP_ORIGIN=originalOrigin;
  if(!preview.listening)await once(preview,'listening');
  const origin='http://127.0.0.1:'+(preview.address() as AddressInfo).port;
  const submit=(headers:Record<string,string>)=>fetch(origin+'/api/v1/auth/login',{method:'POST',headers:{'Content-Type':'application/json',...headers},
    body:JSON.stringify({login:'buyer@womenova.demo',password:demoPassword})});
  try {
    for(const host of ['localhost','127.0.0.1','[::1]']) assert.equal((await submit({Origin:'http://'+host+':4180','Sec-Fetch-Site':'same-origin'})).status,200);
    for(const denied of ['http://localhost:4181','https://localhost:4180','http://example.test:4180','null']) assert.equal((await submit({Origin:denied})).status,403);
    assert.equal((await submit({Origin:'http://localhost:4180','Sec-Fetch-Site':'cross-site'})).status,403);
    assert.equal((await submit({Origin:'http://localhost:4180','Content-Type':'text/plain'})).status,415);
  } finally {await new Promise<void>(resolve=>{preview.close(()=>resolve());preview.closeAllConnections()})}
});

test('catalog, discovery and assistant require a session, and marketplace endpoints require a buyer',async()=>{
  const guest=new Client(),buyer=await new Client().user('buyer'),leader=await new Client().user('leader'),member=await new Client().user('member');
  for(const path of ['/catalog','/discovery?q=jute']) {
    await guest.call(path,undefined,401);
    await leader.call(path,undefined,403);
    await member.call(path,undefined,403);
    await buyer.call(path);
  }
  await guest.call('/assistant',{query:'Find jute',language:'en'},401);
});
