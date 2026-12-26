import { readFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import pg from 'pg';
import { indianMobile } from '../../packages/shared/model.ts';
import type { Order, State } from '../../packages/shared/model.ts';
import { empty, seed } from './seed.ts';

type Query = <T>(sql: string, params?: unknown[]) => Promise<{ rows: T[] }>;
type Connection = { query: Query; exec: (sql: string) => Promise<unknown> };
export type StoredImage = { id: string; groupId: string; mime: string; bytes: Uint8Array };
export interface Store {
  read<T>(fn: (state: State) => T): Promise<T>;
  write<T>(fn: (state: State) => T | Promise<T>): Promise<T>;
  saveImage(image: StoredImage): Promise<void>;
  image(id: string): Promise<StoredImage | undefined>;
  close(): Promise<void>;
}

type Item = Record<string, any>;
type Table = {
  name: string;
  columns: Record<string, (item: Item, orderId: string) => unknown>;
  /** Lists the records of this table inside the state. Nested records carry their order id. */
  list: (state: State) => { id: string; item: Item; orderId: string }[];
  put: (state: State, row: { id: string; data: Item; order_id?: string }, orders: Map<string, Order>) => void;
  omit?: string[];
  /** Records that may only be added. The newest ones are loaded, older ones stay in the database. */
  appendOnly?: number;
};
const nested = ['invitations','quotes','payments','refunds','tasks','batches','contributions','payouts','expenses'] as const;

const top = (name: string, key: keyof State, columns: Table['columns'], id: (item: Item) => string = item => item.id, extra: Partial<Table> = {}): Table => ({
  name, columns, ...extra,
  list: state => (state[key] as Item[]).map(item => ({ id: id(item), item, orderId: '' })),
  put: (state, row) => { (state[key] as Item[]).push(row.data); },
});
const child = (name: typeof nested[number], columns: Table['columns']): Table => ({
  name, columns: { order_id: (_item, orderId) => orderId, ...columns },
  list: state => state.orders.flatMap(order => (order[name] as Item[]).map(item => ({ id: item.id as string, item, orderId: order.id }))),
  put: (_state, row, orders) => { (orders.get(row.order_id!)![name] as Item[]).push(row.data); },
});

/** Parents come before children, so reads can attach nested records to their order. */
const tables: Table[] = [
  top('groups','groups',{ leader_id: g => g.leaderId, join_code: g => g.joinCode }),
  top('users','users',{ email: u => u.email, role: u => u.role, group_id: u => u.groupId ?? null, email_verified: u => !!u.emailVerified, phone: u => indianMobile(u.phone) === u.phone ? u.phone : null }),
  top('sessions','sessions',{ user_id: s => s.userId }, s => s.hash),
  top('recovery_keys','recovery',{ user_id: r => r.userId }, r => r.hash),
  top('email_codes','codes',{ email: c => c.email, purpose: c => c.purpose, attempts: c => c.attempts }),
  top('applications','applications',{ group_id: a => a.groupId, member_id: a => a.memberId, status: a => a.status }),
  top('materials','materials',{ group_id: m => m.groupId, stock: m => m.stock, price_paise: m => m.price }),
  top('products','products',{ group_id: p => p.groupId, published: p => p.published, category: p => p.category, price_paise: p => p.price }),
  top('orders','orders',{ group_id: o => o.groupId, buyer_id: o => o.buyerId, product_id: o => o.productId, status: o => o.status, quantity: o => o.quantity, due_date: o => o.date },
    undefined, { omit: [...nested] }),
  top('movements','movements',{ group_id: m => m.groupId, material_id: m => m.materialId, order_id: m => m.orderId ?? null, kind: m => m.kind, quantity: m => m.quantity }),
  child('quotes',{ version: q => q.version, state: q => q.state, buyer_total_paise: q => q.cost.buyerTotal }),
  child('invitations',{ member_id: i => i.memberId, state: i => i.state, units: i => i.units }),
  child('tasks',{ member_id: t => t.memberId, units: t => t.units, done: t => t.done }),
  child('batches',{ task_id: b => b.taskId, quantity: b => b.quantity, accepted: b => b.accepted, pending: b => b.pending, rework: b => b.rework, rejected: b => b.rejected, collected: b => b.collected }),
  child('payments',{ quote_id: p => p.quoteId, step: p => p.step, adapter: p => p.adapter, amount_paise: p => p.amount, external_order: p => p.externalOrder ?? null,
    external_payment: p => p.externalPayment ?? null, paid_at: p => p.paid ?? null, in_review: p => !!p.review }),
  child('refunds',{ state: r => r.state, amount_paise: r => r.amount ?? null }),
  child('expenses',{ category: e => e.category, amount_paise: e => e.amount }),
  child('contributions',{ member_id: c => c.memberId, source: c => c.source, verified: c => c.verified }),
  child('payouts',{ version: p => p.version, state: p => p.state, total_paise: p => p.total }),
  top('notifications','notifications',{ user_id: n => n.to, read: n => n.read }),
  top('sync_keys','sync',{}, s => s.actor + ':' + s.key),
  { ...top('gateway_events','gatewayEvents',{}),
    list: state => state.gatewayEvents.map(id => ({ id, item: { id }, orderId: '' })),
    put: (state, row) => { state.gatewayEvents.push(row.id); } },
  top('ai_runs','aiRuns',{ actor_id: r => r.actorId, group_id: r => r.groupId ?? null, source: r => r.source, happened_at: r => r.time }, undefined, { appendOnly: 500 }),
  top('audit_events','audit',{ actor: a => a.actor, group_id: a => a.groupId ?? null, order_id: a => a.orderId ?? null, event: a => a.event, happened_at: a => a.time }, undefined, { appendOnly: 5000 }),
];

type Snapshot = Map<string, Map<string, string>>;
type Row = { id: string; values: unknown[]; data: string };
function rowsOf(table: Table, state: State): Row[] {
  return table.list(state).map(({ id, item, orderId }) => ({
    id, values: Object.values(table.columns).map(column => column(item, orderId)),
    data: JSON.stringify(table.omit ? Object.fromEntries(Object.entries(item).filter(([key]) => !table.omit!.includes(key))) : item),
  }));
}
const signature = (row: Row) => JSON.stringify(row.values) + row.data;
function snapshot(state: State): Snapshot {
  return new Map(tables.map(table => [table.name, new Map(rowsOf(table, state).map(row => [row.id, signature(row)]))]));
}
/** Cached state is shared by every read, so it must be impossible to change by accident. */
function freeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) { Object.freeze(value); Object.values(value).forEach(freeze); }
  return value;
}

async function load(query: Query): Promise<State> {
  const state = empty(), orders = new Map<string, Order>();
  for (const table of tables) {
    const fields = 'id, data' + ('order_id' in table.columns ? ', order_id' : '');
    const { rows } = await query<{ id: string; data: Item; order_id?: string }>(table.appendOnly
      ? `SELECT ${fields} FROM (SELECT ${fields}, seq FROM ${table.name} ORDER BY seq DESC LIMIT ${table.appendOnly}) recent ORDER BY seq`
      : `SELECT ${fields} FROM ${table.name} ORDER BY seq`);
    for (const row of rows) {
      if (table.name === 'orders') for (const key of nested) row.data[key] = [];
      table.put(state, row, orders);
      if (table.name === 'orders') orders.set(row.id, row.data as Order);
    }
  }
  return state;
}

async function save(query: Query, before: Snapshot, state: State) {
  for (const table of tables) {
    const known = before.get(table.name)!, seen = new Set<string>();
    const names = Object.keys(table.columns);
    const fields = ['id','seq',...names,'data'];
    const insert = `INSERT INTO ${table.name} (${fields.join(', ')}) VALUES ($1, (SELECT COALESCE(MAX(seq), 0) + 1 FROM ${table.name}), ${[...names,'data'].map((_, i) => '$' + (i + 2)).join(', ')})`;
    const update = `UPDATE ${table.name} SET ${[...names,'data'].map((name, i) => `${name} = $${i + 2}`).join(', ')} WHERE id = $1`;
    for (const row of rowsOf(table, state)) {
      seen.add(row.id);
      const old = known.get(row.id);
      if (old === signature(row)) continue;
      if (old !== undefined && table.appendOnly) throw new Error(table.name + ' entries cannot be changed');
      await query(old === undefined ? insert : update, [row.id, ...row.values, row.data]);
    }
    if (table.appendOnly) continue;
    const removed = [...known.keys()].filter(id => !seen.has(id));
    if (removed.length) await query(`DELETE FROM ${table.name} WHERE id = ANY($1)`, [removed]);
  }
}

/** Databases made before entity tables kept every record in one JSON row. Bring those records over once. */
async function importLegacy(query: Query) {
  const found = await query<{ name: string | null }>("SELECT to_regclass('womenova_workspace')::text AS name");
  if (!found.rows[0]?.name) return;
  const { rows } = await query<{ data: Partial<State> }>('SELECT data FROM womenova_workspace WHERE id = 1');
  if (!rows[0]) return;
  const state = { ...empty(), ...rows[0].data } as State;
  for (const order of state.orders) for (const key of nested) (order as Item)[key] ??= [];
  // The same rules as in 002_accounts.sql, which ran before these accounts were here.
  const taken = new Set<string>();
  for (const user of state.users) {
    const phone = indianMobile(user.phone);
    user.emailVerified = true;
    if (phone) user.phone = taken.has(phone) ? phone.replace(/^(\+91)(\d{5})/, '$1 $2 ') : phone;
    if (phone) taken.add(phone);
  }
  await save(query, snapshot(empty()), state);
}

async function migrate(connection: Connection, seedDemo?: boolean | 'full') {
  await connection.exec('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
  await connection.exec('LOCK TABLE schema_migrations IN EXCLUSIVE MODE');
  const { rows } = await connection.query<{ name: string }>('SELECT name FROM schema_migrations');
  const applied = new Set(rows.map(row => row.name)), fresh = !applied.size;
  const folder = resolve('db/migrations');
  for (const name of (await readdir(folder)).filter(file => file.endsWith('.sql')).sort()) {
    if (applied.has(name)) continue;
    await connection.exec(await readFile(resolve(folder, name), 'utf8'));
    await connection.query('INSERT INTO schema_migrations (name) VALUES ($1)', [name]);
  }
  if (!fresh) return;
  await importLegacy(connection.query);
  const { rows: [{ count }] } = await connection.query<{ count: number }>('SELECT COUNT(*)::int AS count FROM users');
  if (!count) await save(connection.query, snapshot(empty()), seed(seedDemo));
}

export async function createStore(options: { url?: string; path?: string; seedDemo?: boolean | 'full'; readOnly?: boolean } = {}): Promise<Store> {
  const pool = options.url ? new pg.Pool({ connectionString: options.url, max: 6, connectionTimeoutMillis: 8000 }) : undefined;
  // A hosted database can close connections at any time. Without these handlers that would stop the whole site; the pool simply reconnects.
  pool?.on('error', () => {});
  pool?.on('connect', client => client.on('error', () => console.error('Database connection lost. A new one is opened when needed.')));
  const local = pool ? undefined : new PGlite(options.path ?? 'memory://');
  const query = (pool ? pool.query.bind(pool) : local!.query.bind(local)) as Query;
  let cache: { revision: string; state: State; rows: Snapshot } | undefined;

  async function transaction<T>(run: (connection: Connection) => Promise<T>): Promise<T> {
    if (!pool) return local!.transaction(tx => run({ query: tx.query.bind(tx) as Query, exec: sql => tx.exec(sql) }));
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const value = await run({ query: client.query.bind(client) as unknown as Query, exec: sql => client.query(sql) });
      await client.query('COMMIT');
      return value;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally { client.release(); }
  }
  const revisionOf = async (query: Query, lock = '') => {
    const { rows } = await query<{ revision: unknown }>('SELECT revision FROM workspace_revision WHERE id = 1' + lock);
    return String(rows[0].revision);
  };
  async function current(query: Query, revision: string) {
    if (cache?.revision === revision) return cache;
    const state = await load(query);
    return { revision, state: freeze(state), rows: snapshot(state) };
  }

  if (!options.readOnly) await transaction(connection => migrate(connection, options.seedDemo));
  return {
    async read(get) {
      const revision = await revisionOf(query);
      if (cache?.revision !== revision) {
        // One consistent view of all tables, even while another process is writing.
        cache = await transaction(async connection => {
          await connection.exec('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
          return current(connection.query, await revisionOf(connection.query));
        });
      }
      return get(cache.state);
    },
    async write(apply) {
      if (options.readOnly) throw new Error('Read-only store.');
      let next: typeof cache;
      const value = await transaction(async connection => {
        const revision = await revisionOf(connection.query, ' FOR UPDATE');
        const base = await current(connection.query, revision);
        const state = structuredClone(base.state);
        const result = await apply(state);
        await save(connection.query, base.rows, state);
        const { rows } = await connection.query<{ revision: unknown }>('UPDATE workspace_revision SET revision = revision + 1 WHERE id = 1 RETURNING revision');
        next = { revision: String(rows[0].revision), state: freeze(state), rows: snapshot(state) };
        return result;
      });
      cache = next;
      return value;
    },
    async saveImage({ id, groupId, mime, bytes }) {
      await query('INSERT INTO product_images (id, group_id, mime, bytes) VALUES ($1, $2, $3, $4)', [id, groupId, mime, pool ? Buffer.from(bytes) : bytes]);
    },
    async image(id) {
      const { rows } = await query<{ id: string; group_id: string; mime: string; bytes: Uint8Array }>('SELECT id, group_id, mime, bytes FROM product_images WHERE id = $1', [id]);
      return rows[0] && { id: rows[0].id, groupId: rows[0].group_id, mime: rows[0].mime, bytes: rows[0].bytes };
    },
    async close() { if (pool) await pool.end(); else await local!.close(); },
  };
}
