import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { seed } from '../apps/api/seed.ts';
import { createStore } from '../apps/api/store.ts';

// Creating a database on disk is slow, so this has its own file and runs next to the others.
test('the migration keeps every existing account, marks it as verified and tidies phone numbers',async()=>{
  const path=await mkdtemp(join(tmpdir(),'womenova-accounts-')), old=seed(true), phones=['98765 43210','+919876543210','+44 20 7946 0000'];
  old.users.forEach((u,i)=>{u.phone=phones[i]??'';delete (u as Partial<typeof u>).emailVerified});
  const db=new PGlite(path);
  await db.exec(await readFile('db/migrations/001_foundation.sql','utf8'));
  await db.exec("CREATE TABLE schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now()); INSERT INTO schema_migrations (name) VALUES ('001_foundation.sql')");
  await db.transaction(async tx=>{
    for(const [i,g] of old.groups.entries()) await tx.query('INSERT INTO groups (id, seq, leader_id, join_code, data) VALUES ($1,$2,$3,$4,$5)',[g.id,i+1,g.leaderId,g.joinCode,JSON.stringify(g)]);
    for(const [i,u] of old.users.entries()) await tx.query('INSERT INTO users (id, seq, email, role, group_id, data) VALUES ($1,$2,$3,$4,$5,$6)',[u.id,i+1,u.email,u.role,u.groupId??null,JSON.stringify(u)]);
    await tx.query("INSERT INTO sessions (id, seq, user_id, data) VALUES ('open', 1, 'buyer', $1)",[JSON.stringify({hash:'open',userId:'buyer',expires:Date.now()+60000})]);
  });
  await db.close();
  const upgraded=await createStore({path,seedDemo:'full'});
  try {
    const s=await upgraded.read(s=>structuredClone(s));
    assert.deepEqual(s.users.map(u=>[u.id,u.password,u.emailVerified]),old.users.map(u=>[u.id,u.password,true]));
    assert.deepEqual(s.users.slice(0,3).map(u=>u.phone),['+919876543210','+91 98765 43210','+44 20 7946 0000'],'The oldest account keeps a shared number for signing in');
    assert.equal(s.sessions.length,1,'People stay signed in');
    assert.equal(s.orders.length,0,'Demo records are not added again');
    await upgraded.write(s=>{s.users.forEach(u=>{u.hours=4})});
    await assert.rejects(upgraded.write(s=>{s.users[3].phone='+919876543210'}),/users_phone_key/);
  } finally {await upgraded.close();await rm(path,{recursive:true,force:true})}
});
