-- One table per business entity. Columns hold keys, states and amounts that need
-- constraints or indexes. The remaining fields of each record live in "data".
CREATE TABLE workspace_revision (
  id smallint PRIMARY KEY CHECK (id = 1),
  revision bigint NOT NULL DEFAULT 0
);
INSERT INTO workspace_revision (id) VALUES (1);

CREATE TABLE groups (
  id text PRIMARY KEY, seq bigint NOT NULL,
  leader_id text NOT NULL,
  join_code text NOT NULL UNIQUE,
  data jsonb NOT NULL
);
CREATE TABLE users (
  id text PRIMARY KEY, seq bigint NOT NULL,
  email text NOT NULL UNIQUE,
  role text NOT NULL CHECK (role IN ('buyer','leader','member')),
  group_id text REFERENCES groups(id) DEFERRABLE INITIALLY DEFERRED,
  data jsonb NOT NULL
);
ALTER TABLE groups ADD CONSTRAINT groups_leader_fk FOREIGN KEY (leader_id) REFERENCES users(id) DEFERRABLE INITIALLY DEFERRED;
CREATE INDEX users_group ON users (group_id);

CREATE TABLE sessions (
  id text PRIMARY KEY, seq bigint NOT NULL,
  user_id text NOT NULL REFERENCES users(id) DEFERRABLE INITIALLY DEFERRED,
  data jsonb NOT NULL
);
CREATE TABLE recovery_keys (
  id text PRIMARY KEY, seq bigint NOT NULL,
  user_id text NOT NULL UNIQUE REFERENCES users(id) DEFERRABLE INITIALLY DEFERRED,
  data jsonb NOT NULL
);
CREATE TABLE applications (
  id text PRIMARY KEY, seq bigint NOT NULL,
  group_id text NOT NULL REFERENCES groups(id) DEFERRABLE INITIALLY DEFERRED,
  member_id text NOT NULL REFERENCES users(id) DEFERRABLE INITIALLY DEFERRED,
  status text NOT NULL CHECK (status IN ('pending','approved','declined','withdrawn','closed')),
  data jsonb NOT NULL
);
CREATE UNIQUE INDEX applications_one_pending ON applications (group_id, member_id) WHERE status = 'pending';
CREATE INDEX applications_member ON applications (member_id);

CREATE TABLE materials (
  id text PRIMARY KEY, seq bigint NOT NULL,
  group_id text NOT NULL REFERENCES groups(id) DEFERRABLE INITIALLY DEFERRED,
  stock integer NOT NULL CHECK (stock >= 0),
  price_paise bigint NOT NULL CHECK (price_paise >= 0),
  data jsonb NOT NULL
);
CREATE INDEX materials_group ON materials (group_id);
CREATE TABLE products (
  id text PRIMARY KEY, seq bigint NOT NULL,
  group_id text NOT NULL REFERENCES groups(id) DEFERRABLE INITIALLY DEFERRED,
  published boolean NOT NULL,
  category text NOT NULL,
  price_paise bigint NOT NULL CHECK (price_paise > 0),
  data jsonb NOT NULL
);
CREATE INDEX products_market ON products (published, category);
CREATE INDEX products_group ON products (group_id);

CREATE TABLE orders (
  id text PRIMARY KEY, seq bigint NOT NULL,
  group_id text NOT NULL REFERENCES groups(id) DEFERRABLE INITIALLY DEFERRED,
  buyer_id text NOT NULL REFERENCES users(id) DEFERRABLE INITIALLY DEFERRED,
  product_id text NOT NULL,
  status text NOT NULL,
  quantity integer NOT NULL CHECK (quantity > 0),
  due_date date NOT NULL,
  data jsonb NOT NULL
);
CREATE INDEX orders_group_status ON orders (group_id, status, due_date);
CREATE INDEX orders_buyer ON orders (buyer_id);

CREATE TABLE movements (
  id text PRIMARY KEY, seq bigint NOT NULL,
  group_id text NOT NULL REFERENCES groups(id) DEFERRABLE INITIALLY DEFERRED,
  material_id text NOT NULL REFERENCES materials(id) DEFERRABLE INITIALLY DEFERRED,
  order_id text REFERENCES orders(id) DEFERRABLE INITIALLY DEFERRED,
  kind text NOT NULL,
  quantity integer NOT NULL CHECK (quantity > 0),
  data jsonb NOT NULL
);
CREATE INDEX movements_material ON movements (material_id);
CREATE INDEX movements_order ON movements (order_id);

CREATE TABLE quotes (
  id text PRIMARY KEY, seq bigint NOT NULL,
  order_id text NOT NULL REFERENCES orders(id) DEFERRABLE INITIALLY DEFERRED,
  version integer NOT NULL,
  state text NOT NULL,
  buyer_total_paise bigint NOT NULL CHECK (buyer_total_paise > 0),
  data jsonb NOT NULL,
  UNIQUE (order_id, version)
);
CREATE UNIQUE INDEX quotes_one_accepted ON quotes (order_id) WHERE state = 'accepted';
CREATE TABLE invitations (
  id text PRIMARY KEY, seq bigint NOT NULL,
  order_id text NOT NULL REFERENCES orders(id) DEFERRABLE INITIALLY DEFERRED,
  member_id text NOT NULL REFERENCES users(id) DEFERRABLE INITIALLY DEFERRED,
  state text NOT NULL,
  units integer NOT NULL CHECK (units > 0),
  data jsonb NOT NULL
);
CREATE INDEX invitations_order ON invitations (order_id);
CREATE INDEX invitations_member ON invitations (member_id, state);
CREATE TABLE tasks (
  id text PRIMARY KEY, seq bigint NOT NULL,
  order_id text NOT NULL REFERENCES orders(id) DEFERRABLE INITIALLY DEFERRED,
  member_id text NOT NULL REFERENCES users(id) DEFERRABLE INITIALLY DEFERRED,
  units integer NOT NULL, done integer NOT NULL,
  data jsonb NOT NULL,
  CHECK (done >= 0 AND done <= units)
);
CREATE INDEX tasks_order ON tasks (order_id);
CREATE INDEX tasks_member ON tasks (member_id);
CREATE TABLE batches (
  id text PRIMARY KEY, seq bigint NOT NULL,
  order_id text NOT NULL REFERENCES orders(id) DEFERRABLE INITIALLY DEFERRED,
  task_id text NOT NULL REFERENCES tasks(id) DEFERRABLE INITIALLY DEFERRED,
  quantity integer NOT NULL, accepted integer NOT NULL, pending integer NOT NULL,
  rework integer NOT NULL, rejected integer NOT NULL, collected integer NOT NULL,
  data jsonb NOT NULL,
  CHECK (accepted >= 0 AND pending >= 0 AND rework >= 0 AND rejected >= 0),
  CHECK (accepted + pending + rework + rejected = quantity),
  CHECK (collected >= 0 AND collected <= accepted)
);
CREATE INDEX batches_order ON batches (order_id);

CREATE TABLE payments (
  id text PRIMARY KEY, seq bigint NOT NULL,
  order_id text NOT NULL REFERENCES orders(id) DEFERRABLE INITIALLY DEFERRED,
  quote_id text NOT NULL,
  step text NOT NULL CHECK (step IN ('full','advance','balance')),
  adapter text NOT NULL CHECK (adapter IN ('mock','razorpay_test')),
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  external_order text,
  external_payment text UNIQUE,
  paid_at timestamptz,
  in_review boolean NOT NULL,
  data jsonb NOT NULL
);
CREATE UNIQUE INDEX payments_one_capture ON payments (order_id, step) WHERE paid_at IS NOT NULL AND NOT in_review;
CREATE INDEX payments_external_order ON payments (external_order);
CREATE TABLE refunds (
  id text PRIMARY KEY, seq bigint NOT NULL,
  order_id text NOT NULL REFERENCES orders(id) DEFERRABLE INITIALLY DEFERRED,
  state text NOT NULL,
  amount_paise bigint CHECK (amount_paise > 0),
  data jsonb NOT NULL
);
CREATE INDEX refunds_order ON refunds (order_id);
CREATE TABLE expenses (
  id text PRIMARY KEY, seq bigint NOT NULL,
  order_id text NOT NULL REFERENCES orders(id) DEFERRABLE INITIALLY DEFERRED,
  category text NOT NULL,
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  data jsonb NOT NULL
);
CREATE INDEX expenses_order ON expenses (order_id);
CREATE TABLE contributions (
  id text PRIMARY KEY, seq bigint NOT NULL,
  order_id text NOT NULL REFERENCES orders(id) DEFERRABLE INITIALLY DEFERRED,
  member_id text NOT NULL REFERENCES users(id) DEFERRABLE INITIALLY DEFERRED,
  source text NOT NULL,
  verified boolean NOT NULL,
  data jsonb NOT NULL,
  UNIQUE (order_id, source)
);
CREATE INDEX contributions_member ON contributions (member_id);
CREATE TABLE payouts (
  id text PRIMARY KEY, seq bigint NOT NULL,
  order_id text NOT NULL REFERENCES orders(id) DEFERRABLE INITIALLY DEFERRED,
  version integer NOT NULL,
  state text NOT NULL,
  total_paise bigint NOT NULL CHECK (total_paise >= 0),
  data jsonb NOT NULL,
  UNIQUE (order_id, version)
);
CREATE UNIQUE INDEX payouts_one_paid ON payouts (order_id) WHERE state = 'paid';

CREATE TABLE notifications (
  id text PRIMARY KEY, seq bigint NOT NULL,
  user_id text NOT NULL REFERENCES users(id) DEFERRABLE INITIALLY DEFERRED,
  read boolean NOT NULL,
  data jsonb NOT NULL
);
CREATE INDEX notifications_user ON notifications (user_id, read);
CREATE TABLE sync_keys (
  id text PRIMARY KEY, seq bigint NOT NULL,
  data jsonb NOT NULL
);
CREATE TABLE gateway_events (
  id text PRIMARY KEY, seq bigint NOT NULL,
  data jsonb NOT NULL
);
CREATE TABLE ai_runs (
  id text PRIMARY KEY, seq bigint NOT NULL,
  actor_id text NOT NULL,
  group_id text,
  source text NOT NULL,
  happened_at timestamptz NOT NULL,
  data jsonb NOT NULL
);
CREATE INDEX ai_runs_time ON ai_runs (happened_at DESC);

CREATE TABLE product_images (
  id text PRIMARY KEY,
  group_id text NOT NULL REFERENCES groups(id) DEFERRABLE INITIALLY DEFERRED,
  mime text NOT NULL CHECK (mime IN ('image/jpeg','image/png','image/webp')),
  bytes bytea NOT NULL CHECK (octet_length(bytes) <= 1048576),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE audit_events (
  id text PRIMARY KEY, seq bigint NOT NULL,
  actor text NOT NULL,
  group_id text,
  order_id text,
  event text NOT NULL,
  happened_at timestamptz NOT NULL,
  data jsonb NOT NULL
);
CREATE INDEX audit_group_time ON audit_events (group_id, happened_at DESC);
CREATE INDEX audit_order ON audit_events (order_id);

-- The Trust Ledger only ever grows. Corrections are new events.
CREATE FUNCTION audit_is_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Trust Ledger entries cannot be changed or removed'; END $$;
CREATE TRIGGER audit_no_change BEFORE UPDATE OR DELETE ON audit_events
  FOR EACH ROW EXECUTE FUNCTION audit_is_append_only();
