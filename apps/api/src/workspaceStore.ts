import pg from "pg";
import type { Workspace, WorkspaceSummary } from "./workspaceTypes.js";

export interface WorkspaceStore {
  list(tenant: string): Promise<WorkspaceSummary[]>;
  get(tenant: string, id: string): Promise<Workspace | undefined>;
  insert(tenant: string, item: Workspace): Promise<boolean>;
  save(tenant: string, item: Workspace, revision: number): Promise<boolean>;
}

function summary({ id, origin, destination, demo, updatedAt, decisionId }: Workspace): WorkspaceSummary {
  return { id, origin, destination, demo, updatedAt, decisionId };
}

export class MemoryWorkspaceStore implements WorkspaceStore {
  private items = new Map<string, Workspace>();
  async list(tenant: string) {
    return [...this.items.entries()].filter(([key]) => key.startsWith(`${tenant}:`)).map(([, item]) => summary(item)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 100);
  }
  async get(tenant: string, id: string) {
    const item = this.items.get(`${tenant}:${id}`);
    return item && structuredClone(item);
  }
  async insert(tenant: string, item: Workspace) {
    const key = `${tenant}:${item.id}`;
    if (this.items.has(key)) return false;
    this.items.set(key, structuredClone(item));
    return true;
  }
  async save(tenant: string, item: Workspace, revision: number) {
    const key = `${tenant}:${item.id}`;
    if (this.items.get(key)?.revision !== revision) return false;
    this.items.set(key, structuredClone(item));
    return true;
  }
}

interface SqlClient {
  query<T extends Record<string, unknown>>(sql: string, values: unknown[]): Promise<{ rows: T[]; rowCount: number | null }>;
}

export class PostgresWorkspaceStore implements WorkspaceStore {
  constructor(private pool: SqlClient) {}
  async list(tenant: string) {
    const result = await this.pool.query<{ item: WorkspaceSummary }>(`SELECT jsonb_build_object('id', id, 'origin', item->'origin', 'destination', item->'destination', 'demo', item->'demo', 'decisionId', item->'decisionId', 'updatedAt', item->'updatedAt') AS item
      FROM shipment_workspaces WHERE tenant = $1 ORDER BY updated_at DESC, id LIMIT 100`, [tenant]);
    return result.rows.map(({ item }) => item);
  }
  async get(tenant: string, id: string) {
    const result = await this.pool.query<{ item: Workspace }>("SELECT item FROM shipment_workspaces WHERE tenant = $1 AND id = $2", [tenant, id]);
    return result.rows[0]?.item;
  }
  async insert(tenant: string, item: Workspace) {
    const { rowCount } = await this.pool.query("INSERT INTO shipment_workspaces (tenant, id, revision, updated_at, item) VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING", [tenant, item.id, item.revision, item.updatedAt, item]);
    return rowCount === 1;
  }
  async save(tenant: string, item: Workspace, revision: number) {
    const { rowCount } = await this.pool.query("UPDATE shipment_workspaces SET revision = $3, updated_at = $4, item = $5 WHERE tenant = $1 AND id = $2 AND revision = $6", [tenant, item.id, item.revision, item.updatedAt, item, revision]);
    return rowCount === 1;
  }
}

export function workspaceConfig() {
  const url = process.env.CARGOIQ_WORKSPACE_DATABASE_URL;
  const keys = (process.env.CARGOIQ_API_KEYS ?? "").split(",").map((key) => key.trim()).filter(Boolean);
  const scopes = process.env.CARGOIQ_WORKSPACE_TENANTS?.trim() ? process.env.CARGOIQ_WORKSPACE_TENANTS.split(",").map((id) => id.trim()) : undefined;
  if ((url && !scopes) || (scopes && (!keys.length || keys.length !== new Set(keys).size || scopes.length !== keys.length || scopes.length !== new Set(scopes).size || scopes.some((id) => !/^[a-z0-9][a-z0-9_-]{0,62}$/.test(id))))) {
    throw new Error("Configure a unique CARGOIQ_WORKSPACE_TENANTS identifier for each API key before using persistent workspaces.");
  }
  let store: WorkspaceStore = new MemoryWorkspaceStore();
  if (url) {
    const pool = new pg.Pool({ connectionString: url, max: 5, connectionTimeoutMillis: 3000, query_timeout: 5000 });
    pool.on("error", () => { console.error("Workspace database idle connection failed."); });
    store = new PostgresWorkspaceStore({ query: (sql, values) => pool.query(sql, values) });
  }
  return { store, scopes };
}
