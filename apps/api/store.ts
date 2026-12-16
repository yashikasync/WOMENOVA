import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import pg from 'pg';
import type { State } from '../../packages/shared/model.ts';
import { seed } from './seed.ts';

type Query = <T>(sql: string, params?: unknown[]) => Promise<{ rows: T[] }>;
export interface Store {
  read<T>(fn: (state: State) => T): Promise<T>;
  write<T>(fn: (state: State) => T | Promise<T>): Promise<T>;
  close(): Promise<void>;
}

export async function createStore(options: { url?: string; path?: string; seedDemo?: boolean; readOnly?: boolean } = {}): Promise<Store> {
  const pool = options.url ? new pg.Pool({ connectionString: options.url, max: 6, connectionTimeoutMillis: 8000 }) : undefined;
  const local = pool ? undefined : new PGlite(options.path ?? 'memory://');
  const query = (pool ? pool.query.bind(pool) : local!.query.bind(local)) as Query;
  if (!options.readOnly) {
    const migration = await readFile(resolve('db/001_demo.sql'), 'utf8');
    if (pool) await pool.query(migration);
    else await local!.exec(migration);
    await query('INSERT INTO womenova_workspace (id, data) VALUES (1, $1) ON CONFLICT DO NOTHING', [JSON.stringify(seed(options.seedDemo))]);
  }
  async function read<T>(get: (state: State) => T) {
    const result = await query<{data: State}>('SELECT data FROM womenova_workspace WHERE id = 1');
    return get(result.rows[0].data);
  }
  async function update<T>(query: Query, apply: (state: State) => T | Promise<T>) {
    const result = await query<{data: State}>('SELECT data FROM womenova_workspace WHERE id = 1 FOR UPDATE');
    const state = result.rows[0].data;
    const before = state.audit.length;
    const value = await apply(state);
    for (const event of state.audit.slice(before)) {
      await query('INSERT INTO womenova_audit VALUES ($1,$2,$3,$4,$5,$6,$7,$8)', [event.id,event.groupId ?? null,event.actor,event.orderId ?? null,event.event,event.time,event.detail,event.correlation]);
    }
    await query('UPDATE womenova_workspace SET data = $1, revision = revision + 1 WHERE id = 1', [JSON.stringify(state)]);
    return value;
  }
  return {
    read,
    async write<T>(apply: (state: State) => T | Promise<T>) {
      if (options.readOnly) throw new Error('Read-only store.');
      if (!pool) return local!.transaction(tx => update(tx.query.bind(tx) as Query, apply));
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const value = await update(client.query.bind(client) as Query, apply);
        await client.query('COMMIT');
        return value;
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally { client.release(); }
    },
    async close() { if (pool) await pool.end(); else await local!.close(); },
  };
}
