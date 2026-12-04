import express from "express";
import cors from "cors";
import { InMemoryDecisionStore } from "./decisionStore.js";
import { requestLogger } from "./observability.js";
import { createCopilotRouter } from "./routes/copilot.js";
import { importsRouter } from "./routes/imports.js";
import { createShipmentsRouter } from "./routes/shipments.js";
import { createQuoteRecords, createQuotesRouter } from "./routes/quotes.js";
import { createWorkspacesRouter } from "./routes/workspaces.js";
import { workspaceConfig } from "./workspaceStore.js";
import { createComplianceRouter } from "./routes/compliance.js";
import { createLandedCostRouter } from "./routes/landedCost.js";
import { createInsightsRouter } from "./routes/insights.js";
import { createTrackingRouter } from "./routes/tracking.js";
import { rateLimit, tenantGuard } from "./security.js";

export function createApp() {
  const app = express();
  const configuredOrigins = process.env.CORS_ORIGIN?.split(",").map((origin) => origin.trim()).filter(Boolean);
  const store = new InMemoryDecisionStore();
  const workspace = workspaceConfig();
  const quotes = createQuoteRecords();

  app.use(cors({ origin: configuredOrigins?.length ? configuredOrigins : true }));
  app.use(express.json({ limit: "32kb" }));
  app.use(requestLogger);
  app.use(tenantGuard(workspace.scopes));
  app.use(rateLimit());

  app.get("/health", (_req, res) => res.json({ status: "ok", service: "cargoiq-api" }));
  app.use("/api/shipments", createShipmentsRouter(store));
  app.use("/api/quotes", createQuotesRouter(store, quotes));
  app.use("/api/workspaces", createWorkspacesRouter(workspace.store, store, quotes));
  app.use("/api/tracking", createTrackingRouter(store));
  app.use("/api/compliance", createComplianceRouter(store));
  app.use("/api/landed-cost", createLandedCostRouter(store));
  app.use("/api/insights", createInsightsRouter(store));
  app.use("/api/imports", importsRouter);
  app.use("/api/copilot", createCopilotRouter(store));

  return app;
}
