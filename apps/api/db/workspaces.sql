CREATE TABLE IF NOT EXISTS shipment_workspaces (
  tenant text NOT NULL,
  id text NOT NULL,
  revision integer NOT NULL CHECK (revision > 0),
  updated_at timestamptz NOT NULL,
  item jsonb NOT NULL,
  PRIMARY KEY (tenant, id)
);
CREATE INDEX IF NOT EXISTS shipment_workspaces_recent ON shipment_workspaces (tenant, updated_at DESC, id);
