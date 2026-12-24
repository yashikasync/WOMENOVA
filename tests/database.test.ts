import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { log, now } from '../apps/api/rules.ts';
import { createStore } from '../apps/api/store.ts';
import type { Store } from '../apps/api/store.ts';
import { mutateOrder } from '../apps/api/workflow.ts';
import { actors } from './helpers.ts';

let store:Store;
before(async()=>{store=await createStore({seedDemo:true})});
after(()=>store.close());

test('a failed change leaves no partial records behind',async()=>{
  await assert.rejects(store.write(s=>{
    mutateOrder(s,actors(s).leader,s.orders[0].id,{action:'invite'});
    throw new Error('stop');
  }),/stop/);
  assert.equal(await store.read(s=>s.orders[0].invitations.length),0);
});
test('records handed to readers cannot be changed by accident',async()=>{
  await assert.rejects(store.read(s=>{s.orders[0].quantity=1}),TypeError);
});
test('nested order records keep their order after saving and loading, and equal changes made in parallel do not get lost',async()=>{
  await store.write(s=>{mutateOrder(s,actors(s).leader,s.orders[0].id,{action:'invite'})});
  const names=await store.read(s=>s.orders[0].invitations.map(i=>i.memberId));
  assert.equal(names.length,10);
  await Promise.all(Array.from({length:5},(_,i)=>store.write(s=>{s.notifications.push({id:'n'+i,to:'buyer',label:'x',link:'/',time:now(),read:false})})));
  assert.equal(await store.read(s=>s.notifications.filter(n=>n.to==='buyer').length),5);
  assert.deepEqual(await store.read(s=>s.orders[0].invitations.map(i=>i.memberId)),names);
});
test('the Trust Ledger only grows',async()=>{
  await store.write(s=>log(s,'leader','Test entry','original','gulmohar'));
  await assert.rejects(store.write(s=>{s.audit.at(-1)!.detail='rewritten'}),/cannot be changed/);
  assert.equal(await store.read(s=>s.audit.at(-1)!.detail),'original');
});
test('database rules refuse impossible stock, batches and double payments even if code has a mistake',async()=>{
  await assert.rejects(store.write(s=>{s.materials[0].stock=-1}),/materials_stock_check/);
  await assert.rejects(store.write(s=>{
    const o=s.orders[0], pay=(id:string)=>({id,quoteId:'q',step:'advance' as const,amount:100,adapter:'mock' as const,paid:now(),externalPayment:id});
    o.payments.push(pay('one'),pay('two'));
  }),/payments_one_capture/);
  await assert.rejects(store.write(s=>{s.users.push({...s.users[0],id:'copy'})}),/users_email_key/);
});
