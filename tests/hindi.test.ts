import assert from 'node:assert/strict';
import { test } from 'node:test';
import { seed } from '../apps/api/seed.ts';
import { plan } from '../apps/api/rules.ts';
import { mutateOrder } from '../apps/api/workflow.ts';
import { hindi, statusName, translate } from '../apps/web/src/i18n.ts';
import { interfaceText, serverText } from './interface-text.ts';
import { defaultSkills, singular } from '../packages/shared/model.ts';
import { funded } from './helpers.ts';

const devanagari = /[\u0900-\u097F]/;
/** Names and codes that are written the same way in both languages. */
const sameInBoth = (label: string) => hindi[label] === label;

test('every label in the interface has a Hindi version',()=>{
  const labels=interfaceText();
  assert.ok(labels.size>800,'The collector found only '+labels.size+' labels.');
  const missing=[...labels].filter(([label])=>!(label in hindi)).map(([label,files])=>label+' ('+[...files].join(', ')+')');
  assert.deepEqual(missing,[]);
});
test('every server message has a Hindi version',()=>{
  const {fixed,joined}=serverText();
  assert.ok(fixed.size>200,'The collector found only '+fixed.size+' messages.');
  assert.deepEqual([...fixed].filter(([label])=>!(label in hindi)).map(([label,files])=>label+' ('+[...files].join(', ')+')'),[]);
  // Messages joined from parts are covered by patterns, which the next test checks. A new one needs a pattern and a sample there.
  assert.equal(joined.size,5,[...joined.keys()].join('\n'));
});
test('messages with names and numbers are translated through patterns',()=>{
  const samples=['Membership application approved','Application withdrawn','Work invitation counter','Material receipt','Material planned','Version 3',
    'Captured payment needs reconciliation. This order is closed.','Jute fabric needs replenishment.','Make & finish: 40 units lack scheduled capacity or consent.','Make & finish: No verified compatible capacity.',
    'Sewing machine: 2 shared equipment slots per day.','Make & finish: consent covers 10 of 40 units.','Make & finish: 4 replacement units need a member after later rejections.','Make & finish: an active worker reported a blocker.',
    'Allow time for quality checks, packing and delivery. Suggested 2027-01-15.','Matches jute, tote','12 accepted','10 accepted, 1 rework, 0 rejected → 9 accepted, 1 rework, 1 rejected','Published in Gifts · confirm customization with the group'];
  for(const sample of samples){
    const result=translate(sample,'hi');
    assert.match(result,devanagari,sample);
    assert.equal(translate(sample,'en'),sample);
    for(const number of sample.match(/\b\d+\b/g)??[]) if(!sample.includes('Suggested')) assert.ok(result.includes(number),sample+' lost '+number);
  }
});
test('counts of one read naturally in both languages',()=>{
  assert.equal(singular('1 units left of 11 units'),'1 unit left of 11 units');
  assert.equal(singular('Bags: 1 इकाइयों में सुधार करना है। 21 इकाइयाँ बाकी'),'Bags: 1 इकाई में सुधार करना है। 21 इकाइयाँ बाकी');
  assert.equal(singular('0.1 units, 3/1 units'),'0.1 units, 3/1 units');
  assert.equal(singular('1 open hours, 1 hours a day, 11 hours'),'1 open hour, 1 hour a day, 11 hours');
});
test('statuses and shared work words have a Hindi version',()=>{
  const s=seed('full');
  const statuses=['requested','planning','inviting','quoted','accepted','production','ready','dispatched','delivered','completed','declined','cancelled','pending','counter','withdrawn','closed','approved','offered','rejected','superseded','submitted','processed','review','paid','expired'];
  const words=[...defaultSkills,...s.materials.map(m=>m.unit),...s.products.flatMap(p=>[p.category,...p.checklist,...p.stages.flatMap(x=>[x.name,x.skill,x.equipment])]),...s.orders.flatMap(o=>o.batches.flatMap(b=>b.inspections.map(i=>i.defect)))];
  for(const label of [...statuses.map(statusName),...words].filter(Boolean)) assert.match(translate(label,'hi'),devanagari,label);
});
test('real planning and history messages reach Hindi readers in Hindi',()=>{
  const {s,o,a}=funded({stages:2});
  s.materials.forEach(m=>{m.stock=0});
  const blocked=structuredClone(s);blocked.users.forEach(u=>{u.hours=0});
  mutateOrder(s,a.leader,o.id,{action:'message',text:'Hello'});
  const messages=[...plan(s,o,'preliminary').bottlenecks,...plan(blocked,blocked.orders[0],'preliminary').bottlenecks,...seed(true).products.map(p=>p.category),...o.timeline.map(e=>e.event)];
  assert.ok(messages.length>5);
  for(const message of messages) assert.ok(devanagari.test(translate(message,'hi'))||sameInBoth(message),'English only: '+message);
});
