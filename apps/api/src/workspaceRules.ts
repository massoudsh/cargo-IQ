import { parse } from "csv-parse/sync";
import type { ChargeLine, Workspace, WorkspaceEvent, WorkspaceView } from "./workspaceTypes.js";

export class WorkspaceError extends Error {
  constructor(message: string, public readonly status = 400) { super(message); }
}
export function reject(message = "ورودی فضای کار معتبر نیست."): never { throw new WorkspaceError(message); }
export function text(value: unknown, limit = 120): string {
  if (typeof value !== "string" || !value.trim() || value.trim().length > limit || /[\r\n]/.test(value.trim())) reject();
  return value.trim();
}
export function numeric(value: unknown, max: number, precision = 0): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > max || Math.abs(value * 10 ** precision - Math.round(value * 10 ** precision)) > 1e-6) reject();
  return value;
}
export function stamp(value: unknown): string {
  if (typeof value !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(value) || !Number.isFinite(Date.parse(value))) reject("زمان را در قالب UTC وارد کنید.");
  const normalized = new Date(value).toISOString();
  if (normalized !== (value.length === 20 ? `${value.slice(0, -1)}.000Z` : value)) reject("تاریخ یا زمان معتبر نیست.");
  return normalized;
}
export function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) reject();
  return value as Record<string, unknown>;
}

function csv(value: unknown, header: string[], max: number): string[][] {
  if (typeof value !== "string" || value.length > 20000) reject("اندازهٔ CSV معتبر نیست.");
  let rows: string[][];
  try { rows = parse(value, { bom: true, skip_empty_lines: true, trim: true, max_record_size: 1000 }); }
  catch { return reject("ساختار CSV معتبر نیست."); }
  if (rows.length < 2 || rows.length > max + 1 || JSON.stringify(rows[0]) !== JSON.stringify(header)) reject(`سرستون یا تعداد ردیف‌های CSV معتبر نیست: ${header.join(",")}`);
  return rows.slice(1);
}

export function eventInput(input: Record<string, unknown>, now: string, channel: "manual" | "csv"): WorkspaceEvent {
  const id = text(input.id, 80), milestone = text(input.milestone), source = text(input.source, 80);
  const kind = input.kind;
  if (kind !== "planned" && kind !== "estimated" && kind !== "actual") reject("نوع مرحله معتبر نیست.");
  const eventAt = stamp(input.eventAt), reportedAt = stamp(input.reportedAt ?? now);
  if (reportedAt > now || (kind === "actual" && eventAt > reportedAt)) reject("زمان گزارش یا رویداد واقعی نمی‌تواند در آینده باشد.");
  return { id, milestone, source, kind, eventAt, reportedAt, channel };
}
export function importEvents(value: unknown, now: string) {
  return csv(value, ["event_id", "milestone", "kind", "event_at", "reported_at", "source"], 50)
    .map(([id, milestone, kind, eventAt, reportedAt, source]) => eventInput({ id, milestone, kind, eventAt, reportedAt, source }, now, "csv"));
}
export function chargeLines(value: unknown): ChargeLine[] {
  return csv(value, ["code", "amount", "currency"], 40).map(([rawCode, rawAmount, rawCurrency]) => {
    const code = rawCode.toUpperCase(), currency = rawCurrency.toUpperCase();
    if (!/^[A-Z0-9][A-Z0-9_-]{0,39}$/.test(code) || !/^[A-Z]{3}$/.test(currency) || !/^\d+(?:\.\d{1,2})?$/.test(rawAmount)) reject("کد، مبلغ یا ارز یکی از ردیف‌ها معتبر نیست.");
    return { code, currency, amount: numeric(Number(rawAmount), 1e9, 2) };
  });
}
export const cents = (amount: number) => Math.round(amount * 100);

export function workspaceView(workspace: Workspace, now: string): WorkspaceView {
  const groups = new Map<string, { planned?: WorkspaceEvent; estimated?: WorkspaceEvent; actual?: WorkspaceEvent }>();
  for (const event of workspace.events) {
    const group = groups.get(event.milestone) ?? {};
    if (!group[event.kind] || group[event.kind]!.reportedAt <= event.reportedAt) group[event.kind] = event;
    groups.set(event.milestone, group);
  }
  const milestones = [...groups].map(([name, group]) => {
    const latest = Object.values(group).reduce((max, event) => event.reportedAt > max ? event.reportedAt : max, "");
    return { name, ...group, overdue: !group.actual && !!group.planned && group.planned.eventAt < now, stale: !group.actual && Date.parse(now) - Date.parse(latest) > 86400000 };
  });
  const packing = workspace.documents["packing-list"], bill = workspace.documents["bill-of-lading"];
  const fields = ["reference", "packages", "grossKg"] as const;
  const documentMismatches = packing && bill ? fields.filter((field) => packing[field] !== bill[field]) : [];
  const invoiceFlags: WorkspaceView["invoiceFlags"] = [];
  if (workspace.quote && workspace.invoice) {
    const expected = new Map(workspace.quote.lines.map((line) => [line.code, line]));
    const seen = new Set<string>();
    for (const billed of workspace.invoice.lines) {
      const quote = expected.get(billed.code);
      if (seen.has(billed.code)) invoiceFlags.push({ code: billed.code, kind: "duplicate", billed });
      seen.add(billed.code);
      if (!quote) invoiceFlags.push({ code: billed.code, kind: "unexpected", billed });
      else if (quote.currency !== billed.currency) invoiceFlags.push({ code: billed.code, kind: "currency", expected: quote, billed });
      else if (cents(quote.amount) !== cents(billed.amount)) invoiceFlags.push({ code: billed.code, kind: "amount", expected: quote, billed });
    }
    for (const quote of expected.values()) if (!seen.has(quote.code)) invoiceFlags.push({ code: quote.code, kind: "missing", expected: quote });
  }
  return { ...workspace, milestones, documentMismatches, invoiceFlags };
}
