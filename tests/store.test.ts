import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { createServer } from 'node:net';
import type { AddressInfo, Socket } from 'node:net';
import { PGlite } from '@electric-sql/pglite';
import { digest } from '../apps/api/crypto.ts';
import { seed } from '../apps/api/seed.ts';
import { createStore } from '../apps/api/store.ts';
import { mutateOrder } from '../apps/api/workflow.ts';
import { actors } from './helpers.ts';

// Creating a database on disk is slow, so one database covers both the import and reopening.
test('an on-disk database from the first version is imported once, and later requests, sessions and audit rows survive reopening',async()=>{
  const path=await mkdtemp(join(tmpdir(),'womenova-persistence-'));
  const old=JSON.parse(JSON.stringify(seed(true)));
  delete old.aiRuns; delete old.codes; for(const o of old.orders) delete o.expenses;
  for(const u of old.users) delete u.emailVerified;
  old.users[0].phone='98765 43210';old.users[1].phone='+919876543210';
  old.users[0].name='Name from the old database';
  const first=new PGlite(path);
  await first.exec('CREATE TABLE womenova_workspace (id smallint PRIMARY KEY CHECK (id = 1), revision bigint NOT NULL DEFAULT 0, data jsonb NOT NULL)');
  await first.query('INSERT INTO womenova_workspace (id, data) VALUES (1, $1)',[JSON.stringify(old)]);
  await first.close();
  let store=await createStore({path,seedDemo:'full'});
  try {
    assert.deepEqual(await store.read(s=>[s.users.length,s.orders.length,s.users[0].name]),[old.users.length,old.orders.length,'Name from the old database'],'Demo records are not added on top');
    assert.deepEqual(await store.read(s=>[s.users.every(u=>u.emailVerified),s.users[0].phone,s.users[1].phone]),[true,'+919876543210','+91 98765 43210']);
    const requestId=await store.write(s=>{
      const a=actors(s), o=s.orders[0];
      mutateOrder(s,a.leader,o.id,{action:'invite'});
      s.sessions.push({hash:digest('audit-fixture'),userId:a.leader.id,expires:Date.now()+60000});
      return o.id;
    });
    await store.close();
    store=await createStore({path,seedDemo:'full'});
    await store.read(s=>{
      assert.equal(s.orders.length,old.orders.length,'Reopening does not import or seed again');
      assert.equal(s.orders.find(o=>o.id===requestId)?.invitations.length,10);
      assert.ok(s.audit.some(x=>x.orderId===requestId&&x.event==='Work invitations sent'));
      assert.ok(s.sessions.some(x=>x.hash===digest('audit-fixture')));
    });
  } finally {await store.close();await rm(path,{recursive:true,force:true})}
});

test('the site keeps running when the hosted database drops its connection',async()=>{
  const message=(type:string,body:Buffer)=>{const size=Buffer.alloc(4);size.writeInt32BE(body.length+4);return Buffer.concat([Buffer.from(type),size,body])};
  const idle=message('Z',Buffer.from('I')), sockets:Socket[]=[];
  // Speaks just enough of the PostgreSQL protocol to sign in and answer every query with no rows.
  const server=createServer(socket=>{
    let signedIn=false;sockets.push(socket);
    socket.on('error',()=>{}).on('data',data=>{
      if(!signedIn) {signedIn=true;socket.write(Buffer.concat([message('R',Buffer.alloc(4)),idle]))}
      else if(data[0]===81) socket.write(Buffer.concat([message('C',Buffer.from('SELECT 0\0')),idle]));
    });
  }).listen(0,'127.0.0.1');
  await once(server,'listening');
  const store=await createStore({url:'postgres://test@127.0.0.1:'+(server.address() as AddressInfo).port+'/test',readOnly:true});
  await assert.rejects(store.read(()=>1),TypeError);
  assert.equal(sockets.length,1);sockets[0].destroy();
  await new Promise(done=>setTimeout(done,200));
  await assert.rejects(store.read(()=>1),TypeError,'The next request uses a new connection');
  assert.equal(sockets.length,2);
  await store.close();server.close();
});
