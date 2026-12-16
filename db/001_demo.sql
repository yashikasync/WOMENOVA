CREATE TABLE IF NOT EXISTS womenova_workspace (
  id smallint PRIMARY KEY CHECK (id = 1),
  revision bigint NOT NULL DEFAULT 0,
  data jsonb NOT NULL CHECK (jsonb_typeof(data) = 'object')
);
CREATE TABLE IF NOT EXISTS womenova_audit (
  id uuid PRIMARY KEY,
  tenant text,
  actor text NOT NULL,
  order_id text,
  event text NOT NULL,
  happened_at timestamptz NOT NULL,
  detail text NOT NULL,
  correlation text NOT NULL
);
CREATE INDEX IF NOT EXISTS womenova_audit_tenant_time ON womenova_audit (tenant, happened_at DESC);
