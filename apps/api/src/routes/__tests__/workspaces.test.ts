import { mkdtemp, readFile, rm } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../../app.js";
import { PostgresWorkspaceStore, workspaceConfig } from "../../workspaceStore.js";
import type { Workspace } from "../../workspaceTypes.js";

afterEach(() => vi.unstubAllEnvs());
const endpoint = "/api/workspaces";
const action = `${endpoint}/demo/actions`;
const eventCsv = 'event_id,milestone,kind,event_at,reported_at,source\nnew-event,Loaded,actual,2025-01-01T10:00:00Z,2025-01-01T11:00:00Z,"Carrier, CSV"';

describe("shipment workspaces", () => {
  it("keeps demo changes isolated by tenant and rejects stale revisions", async () => {
    vi.stubEnv("CARGOIQ_API_KEYS", "fixture-a,fixture-b");
    vi.stubEnv("CARGOIQ_WORKSPACE_TENANTS", "alpha,beta");
    const api = request(createApp());
    const a = { "x-api-key": "fixture-a" }, b = { "x-api-key": "fixture-b" };
    await api.post(endpoint).set(a).send({ demo: true }).expect(201);
    await api.get(`${endpoint}/demo`).set(b).expect(404);
    const reviewed = await api.post(action).set(a).send({ revision: 1, action: "resolve-exception", exceptionId: "demo-case", outcome: "approved", planIndex: 0, reviewer: "Reviewer", reason: "Protect due date" }).expect(200);
    expect(reviewed.body.exceptions[0].resolution).toMatchObject({ outcome: "approved", planIndex: 0, reason: "Protect due date" });
    await api.post(action).set(a).send({ revision: 1, action: "import-events", csv: eventCsv }).expect(409);
    await api.post(endpoint).set(a).send({ demo: true }).expect(200);
    expect((await api.get(`${endpoint}/demo`).set(a)).body.revision).toBe(2);
    expect((await api.get(endpoint).set(b)).body.workspaces).toEqual([]);
  });

  it("imports events atomically, shows provenance and staleness, and ignores exact repeat imports", async () => {
    const api = request(createApp());
    const demo = await api.post(endpoint).send({ demo: true }).expect(201);
    expect(demo.body.milestones[0]).toMatchObject({ overdue: true, stale: true });
    await api.post(action).send({ revision: 1, action: "import-events", csv: `${eventCsv}\nbad,Loaded,actual,2025-02-31T12:00:00Z,2025-03-04T00:00:00Z,Carrier` }).expect(400);
    const imported = await api.post(action).send({ revision: 1, action: "import-events", csv: eventCsv }).expect(200);
    expect(imported.body.milestones[1]).toMatchObject({ name: "Loaded", stale: false, actual: { source: "Carrier, CSV", channel: "csv" } });
    const duplicate = await api.post(action).send({ revision: 2, action: "import-events", csv: eventCsv }).expect(200);
    expect(duplicate.body.revision).toBe(2);
  });

  it("creates a workspace from a decision, freezes an owned offer, and flags invoice deltas", async () => {
    const api = request(createApp());
    const decision = (await api.post("/api/shipments/recommend").send({ origin: "China", destination: "Iran", cargoType: "electronics", priority: "balanced" }).expect(201)).body;
    const forwarder = decision.options[0].forwarder;
    const { rfqId } = (await api.post("/api/quotes/request").send({ decisionId: decision.decisionId, forwarders: [forwarder] }).expect(201)).body;
    await api.post(`/api/quotes/${rfqId}/offers`).send({ forwarder, costUsd: 300, transitDays: 2 }).expect(201);
    const workspace = (await api.post(endpoint).send({ decisionId: decision.decisionId }).expect(201)).body;
    const target = `${endpoint}/${workspace.id}/actions`;
    const accept = { revision: 1, action: "accept-quote", forwarder, rfqId, csv: "code,amount,currency\nBASE,250,USD\nHANDLING,50,USD" };
    await api.post(target).send({ ...accept, csv: "code,amount,currency\nBASE,250,USD" }).expect(400);
    await api.post(target).send(accept).expect(200);
    await api.post(`/api/quotes/${rfqId}/offers`).send({ forwarder, costUsd: 400, transitDays: 2 }).expect(201);
    await api.post(target).send({ ...accept, revision: 2 }).expect(409);
    const audit = await api.post(target).send({ revision: 2, action: "save-invoice", reference: "INV-1", csv: "code,amount,currency\nBASE,251,USD\nFUEL,10,EUR\nFUEL,10,EUR" }).expect(200);
    expect(audit.body.invoiceFlags.map(({ kind }: { kind: string }) => kind)).toEqual(["amount", "unexpected", "duplicate", "unexpected", "missing"]);
    expect(audit.body.quote.lines[0].amount).toBe(250);
  });

  it("finds and clears structured document differences", async () => {
    const api = request(createApp());
    const demo = await api.post(endpoint).send({ demo: true }).expect(201);
    expect(demo.body.documentMismatches).toEqual(["packages"]);
    expect(demo.body.invoiceFlags.some((flag: { kind: string }) => flag.kind === "currency")).toBe(true);
    const assigned = await api.post(action).send({ revision: 1, action: "assign-document-review", reviewer: "Ops", note: "Check tally" }).expect(200);
    expect(assigned.body.documentReview.reviewer).toBe("Ops");
    const matched = await api.post(action).send({ revision: 2, action: "save-document", kind: "bill-of-lading", reference: "DEMO-401", packages: 20, grossKg: 500 }).expect(200);
    expect(matched.body.documentMismatches).toEqual([]);
    expect(matched.body.documentReview).toBeUndefined();
  });

  it("executes the migration, persists through a database reopen and protects concurrent revisions", async () => {
    const directory = await mkdtemp("./workspace-pg-test-");
    let db = new PGlite(directory);
    const repo = (client: PGlite) => new PostgresWorkspaceStore({ query: async <T>(sql: string, values: unknown[]) => {
      const result = await client.query<T>(sql, values);
      return { rows: result.rows, rowCount: result.affectedRows ?? null };
    } });
    try {
      await db.exec(await readFile(new URL("../../../db/workspaces.sql", import.meta.url), "utf8"));
      const store = repo(db);
      const item: Workspace = { id: "demo", origin: "A", destination: "B", demo: true, revision: 1, updatedAt: "2025-01-01T00:00:00.000Z", events: [], exceptions: [], documents: {}, audit: [] };
      expect(await store.insert("alpha", item)).toBe(true);
      expect(await store.insert("alpha", item)).toBe(false);
      expect(await store.insert("beta", { ...item, origin: "Private" })).toBe(true);
      expect(await store.save("alpha", { ...item, revision: 2 }, 1)).toBe(true);
      expect(await store.save("alpha", { ...item, revision: 2 }, 1)).toBe(false);
      await db.close();
      db = new PGlite(directory);
      expect(await repo(db).get("alpha", "demo")).toMatchObject({ revision: 2, origin: "A" });
      expect(await repo(db).list("beta")).toMatchObject([{ origin: "Private" }]);
      expect(await repo(db).get("unknown", "demo")).toBeUndefined();
    } finally { await db.close(); await rm(directory, { recursive: true, force: true }); }
  }, 20000);

  it("rejects persistent mode without tenant mappings", () => {
    vi.stubEnv("CARGOIQ_WORKSPACE_DATABASE_URL", "postgresql://fixture.invalid/test");
    vi.stubEnv("CARGOIQ_WORKSPACE_TENANTS", undefined);
    expect(() => workspaceConfig()).toThrow(/CARGOIQ_WORKSPACE_TENANTS/);
  });
});
