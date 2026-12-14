import { randomUUID } from "node:crypto";
import { Router, type Request, type Response } from "express";
import type { DecisionStore } from "../decisionStore.js";
import type { WorkspaceStore } from "../workspaceStore.js";
import { cents, chargeLines, eventInput, importEvents, numeric, record, reject, stamp, text, WorkspaceError, workspaceView } from "../workspaceRules.js";
import type { Workspace, WorkspaceEvent } from "../workspaceTypes.js";
import type { createQuoteRecords } from "./quotes.js";

export function createWorkspacesRouter(store: WorkspaceStore, decisions: DecisionStore, quotes: ReturnType<typeof createQuoteRecords>) {
  const router = Router();
  const handle = (fn: (req: Request, res: Response) => Promise<void>) => (req: Request, res: Response) => {
    void fn(req, res).catch((error: unknown) => {
      const status = error instanceof WorkspaceError ? error.status : 503;
      res.status(status).json({ error: { code: "WORKSPACE_ERROR", message: error instanceof WorkspaceError ? error.message : "فضای کار در دسترس نیست." } });
    });
  };
  router.get("/", handle(async (req, res) => { res.json({ workspaces: await store.list(req.workspaceTenantId) }); }));
  router.get("/:id", handle(async (req, res) => {
    const id = req.params.id;
    const item = typeof id === "string" ? await store.get(req.workspaceTenantId, id) : undefined;
    if (!item) throw new WorkspaceError("فضای کار پیدا نشد.", 404);
    res.json(workspaceView(item, new Date().toISOString()));
  }));
  router.post("/", handle(async (req, res) => {
    const body = record(req.body);
    const now = new Date().toISOString();
    const demo = body.demo === true;
    const decisionId = demo ? undefined : text(body.decisionId);
    const decision = decisionId ? decisions.getRecommendation(req.tenantId, decisionId) : undefined;
    if (!demo && !decision) throw new WorkspaceError("تصمیم پیدا نشد.", 404);
    const id = demo ? "demo" : `ws_${decisionId}`;
    const item: Workspace = {
      id, decisionId, origin: decision?.request.origin ?? "شانگهای", destination: decision?.request.destination ?? "روتردام",
      demo, revision: 1, updatedAt: now, events: [], exceptions: [], documents: {}, audit: [{ at: now, action: "created" }],
    };
    if (demo) {
      const relative = (hours: number) => new Date(Date.parse(now) + hours * 3600000).toISOString();
      item.events = [
        { id: "demo-plan", milestone: "تخلیه در مقصد", kind: "planned", eventAt: relative(-6), reportedAt: relative(-72), source: "حامل ساختگی", channel: "demo" },
        { id: "demo-eta", milestone: "تخلیه در مقصد", kind: "estimated", eventAt: relative(30), reportedAt: relative(-28), source: "حامل ساختگی", channel: "demo" },
      ];
      item.exceptions = [{ id: "demo-case", eventId: "demo-plan", title: "تأخیر تخلیه", owner: "اپراتور نمونه", dueAt: relative(12), plans: [{ label: "تخلیه با اولویت", costUsd: 480, delayHours: 12 }, { label: "انتظار برای نوبت", costUsd: 0, delayHours: 36 }] }];
      item.documents = { "packing-list": { reference: "DEMO-401", packages: 20, grossKg: 500 }, "bill-of-lading": { reference: "DEMO-401", packages: 18, grossKg: 500 } };
      item.quote = { forwarder: "Atlas Demo", acceptedAt: now, lines: [{ code: "FREIGHT", amount: 4600, currency: "USD" }, { code: "HANDLING", amount: 120, currency: "USD" }] };
      item.invoice = { reference: "DEMO-INVOICE", lines: [{ code: "FREIGHT", amount: 4600, currency: "USD" }, { code: "HANDLING", amount: 120, currency: "EUR" }, { code: "FUEL", amount: 260, currency: "USD" }, { code: "FUEL", amount: 260, currency: "USD" }] };
    }
    const inserted = await store.insert(req.workspaceTenantId, item);
    const existing = inserted ? item : await store.get(req.workspaceTenantId, id);
    if (!existing) throw new WorkspaceError("فضای کار در دسترس نیست.", 503);
    res.status(inserted ? 201 : 200).json(workspaceView(existing, now));
  }));
  router.post("/:id/actions", handle(async (req, res) => {
    const id = req.params.id;
    const item = typeof id === "string" ? await store.get(req.workspaceTenantId, id) : undefined;
    if (!item) throw new WorkspaceError("فضای کار پیدا نشد.", 404);
    const body = record(req.body);
    const previous = item.revision;
    const changed = () => new WorkspaceError("فضای کار تغییر کرده است؛ پیش از ثبت دوباره آن را بارگذاری کنید.", 409);
    if (body.revision !== previous) throw changed();
    const now = new Date().toISOString();
    const action = text(body.action, 32);
    let reference: string | undefined;
    if (action === "add-event" || action === "import-events") {
      const incoming = action === "add-event" ? [eventInput(body, now, "manual")] : importEvents(body.csv, now);
      const samePayload = (a: WorkspaceEvent, b: WorkspaceEvent) => a.milestone === b.milestone && a.kind === b.kind && a.eventAt === b.eventAt && a.reportedAt === b.reportedAt;
      let added = 0;
      for (const event of incoming) {
        const existing = item.events.find((stored) => stored.id === event.id);
        if (existing) {
          if (existing.source !== event.source || !samePayload(existing, event)) throw new WorkspaceError("شناسهٔ رویداد با اطلاعات متفاوت قبلاً ثبت شده است.", 409);
        } else { item.events.push(event); added++; }
      }
      if (item.events.length > 200) reject("حداکثر ۲۰۰ رویداد برای هر فضای کار مجاز است.");
      if (!added) { res.json(workspaceView(item, now)); return; }
      reference = action === "add-event" ? incoming[0].id : String(added);
    } else if (action === "open-exception") {
      const eventId = text(body.eventId, 80);
      if (!workspaceView(item, now).milestones.some((mile) => mile.overdue && mile.planned?.id === eventId)) reject("اختلال را برای مرحلهٔ برنامه‌ریزی‌شده و عقب‌افتاده ثبت کنید.");
      if (item.exceptions.some((incident) => incident.eventId === eventId)) throw new WorkspaceError("برای این مرحله قبلاً اختلال ثبت شده است.", 409);
      if (item.exceptions.length >= 50 || !Array.isArray(body.plans) || body.plans.length < 2 || body.plans.length > 4) reject("دو تا چهار طرح بازیابی لازم است.");
      const plans = body.plans.map((value) => {
        const plan = record(value);
        return { label: text(plan.label), costUsd: numeric(plan.costUsd, 1e9, 2), delayHours: numeric(plan.delayHours, 8760) };
      });
      const dueAt = stamp(body.dueAt);
      if (dueAt <= now) reject("مهلت بررسی باید در آینده باشد.");
      reference = randomUUID();
      item.exceptions.push({ id: reference, eventId, title: text(body.title), owner: text(body.owner), dueAt, plans });
    } else if (action === "resolve-exception") {
      reference = text(body.exceptionId);
      const incident = item.exceptions.find(({ id }) => id === reference);
      if (!incident) throw new WorkspaceError("اختلال پیدا نشد.", 404);
      if (incident.resolution) throw new WorkspaceError("اختلال قبلاً بررسی شده است.", 409);
      const outcome = body.outcome;
      if (outcome !== "approved" && outcome !== "rejected") reject();
      incident.resolution = { outcome, planIndex: outcome === "approved" ? numeric(body.planIndex, incident.plans.length - 1) : undefined, reason: text(body.reason, 400), reviewer: text(body.reviewer), at: now };
    } else if (action === "save-document") {
      const kind = body.kind;
      if (kind !== "packing-list" && kind !== "bill-of-lading") reject();
      item.documents[kind] = { reference: text(body.reference), packages: numeric(body.packages, 1e7), grossKg: numeric(body.grossKg, 1e8, 3) };
      delete item.documentReview;
      reference = kind;
    } else if (action === "assign-document-review") {
      if (!workspaceView(item, now).documentMismatches.length) reject("برای واگذاری بررسی، مغایرت سند لازم است.");
      item.documentReview = { reviewer: text(body.reviewer), note: text(body.note, 400), at: now };
      reference = item.documentReview.reviewer;
    } else if (action === "accept-quote") {
      if (item.quote) throw new WorkspaceError("پیشنهاد پذیرفته‌شده قابل جایگزینی نیست.", 409);
      const rfqId = text(body.rfqId), forwarder = text(body.forwarder);
      const key = `${req.tenantId}:${rfqId}`;
      const rfq = quotes.rfqs.get(key);
      const offer = quotes.offers.get(key)?.find((candidate) => candidate.forwarder === forwarder);
      if (!rfq || rfq.decisionId !== item.decisionId || !offer) throw new WorkspaceError("پیشنهاد متعلق به این تصمیم نیست.", 404);
      if (offer.validUntil && Date.parse(offer.validUntil) < Date.parse(now)) throw new WorkspaceError("اعتبار پیشنهاد پایان یافته است.", 409);
      const lines = chargeLines(body.csv);
      if (lines.some((line) => line.currency !== "USD") || new Set(lines.map((line) => line.code)).size !== lines.length || lines.reduce((sum, line) => sum + cents(line.amount), 0) !== cents(offer.costUsd)) reject("ردیف‌های یکتای دلاری باید با مبلغ کل پیشنهاد برابر باشند.");
      item.quote = { rfqId, forwarder, acceptedAt: now, lines };
      reference = rfqId;
    } else if (action === "save-invoice") {
      if (!item.quote) reject("ابتدا پیشنهاد پذیرفته‌شده را ثبت کنید.");
      reference = text(body.reference);
      item.invoice = { reference, lines: chargeLines(body.csv) };
    } else { reject("عملیات ناشناخته است."); }

    if (item.audit.length >= 500) reject("سقف تاریخچهٔ این فضای کار پر شده است.");
    item.audit.push({ at: now, action, reference });
    item.revision++;
    item.updatedAt = now;
    if (!await store.save(req.workspaceTenantId, item, previous)) throw changed();
    res.json(workspaceView(item, now));
  }));
  return router;
}
