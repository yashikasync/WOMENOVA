import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inventory, netPaid } from '../apps/api/rules.ts';
import { seed } from '../apps/api/seed.ts';
import { orderView, workspace } from '../apps/api/views.ts';
import { actors } from './helpers.ts';

const s=seed('full'), a=actors(s);
const find=(status:string,product:string)=>s.orders.find(o=>o.status===status&&o.product.name.toLowerCase().includes(product));
test('the demo history shows each stage of an order with balanced records',()=>{
  const paid=find('completed','tote')!, review=s.orders.find(o=>o.status==='completed'&&o.payouts.at(-1)?.state!=='paid')!, making=s.orders.find(o=>o.status==='production')!;
  assert.ok(paid&&review&&making&&s.orders.some(o=>o.status==='quoted')&&s.orders.some(o=>o.status==='requested'));
  for(const o of [paid,review]) {
    const cost=o.quotes.find(q=>q.state==='accepted')!.cost;
    assert.equal(netPaid(o),cost.buyerTotal);
    const last=o.batches.filter(b=>b.stage===o.product.stages.length-1);
    assert.equal(last.reduce((n,b)=>n+b.accepted,0),o.quantity);
    assert.equal(last.reduce((n,b)=>n+b.collected,0),o.quantity);
  }
  assert.equal(paid.payouts.at(-1)!.state,'paid');
  assert.ok(making.tasks.some(t=>t.blocker)&&making.batches.some(b=>b.pending>0));
});
test('demo records lie in the past, stay in order and never reserve more stock than exists',()=>{
  const now=Date.now();
  for(const o of s.orders) {
    const times=o.timeline.map(e=>Date.parse(e.time));
    assert.ok(times.every(t=>t<=now),'Nothing happens in the future');
    assert.deepEqual(times,[...times].sort((x,y)=>x-y));
  }
  for(const g of s.groups) for(const m of inventory(s,g.id)) assert.ok(m.available>=0,m.name);
});
test('every demo person can open their workspace and orders',()=>{
  for(const person of Object.values(a)) {
    const w=workspace(s,person);
    for(const o of w.orders) assert.ok(orderView(s,person,o.id).next);
  }
  assert.equal(workspace(s,a['leader-sutra']).orders.filter(o=>o.groupId!=='sutra').length,0);
});
