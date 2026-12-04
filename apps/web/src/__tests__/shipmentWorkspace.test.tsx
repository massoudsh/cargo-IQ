import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import ShipmentWorkspace from "../components/ShipmentWorkspace";
import type { WorkspaceView } from "../../../api/src/workspaceTypes";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it("opens the demo and records an internal decision against the loaded revision", async () => {
  const now = "2025-01-02T00:00:00.000Z";
  const demo: WorkspaceView = {
    id: "demo", origin: "Shanghai", destination: "Rotterdam", demo: true, revision: 1, updatedAt: now,
    events: [], milestones: [{ name: "Arrival", overdue: true, stale: true }],
    exceptions: [{ id: "case", eventId: "arrival", title: "Late arrival", owner: "Ops", dueAt: now, plans: [{ label: "Reroute", costUsd: 90, delayHours: 2 }] }],
    documents: { "packing-list": { reference: "A", packages: 20, grossKg: 500 }, "bill-of-lading": { reference: "A", packages: 18, grossKg: 500 } },
    documentMismatches: ["packages"], invoiceFlags: [], audit: [],
  };
  const reviewed: WorkspaceView = { ...demo, revision: 2, exceptions: [{ ...demo.exceptions[0], resolution: { outcome: "approved", planIndex: 0, reason: "Protect due date", reviewer: "Ops", at: now } }] };
  const fetch = vi.fn().mockResolvedValueOnce(Response.json(demo)).mockResolvedValueOnce(Response.json(reviewed));
  vi.stubGlobal("fetch", fetch);
  render(<ShipmentWorkspace decision={null} rfq={null} />);
  fireEvent.click(screen.getByRole("button", { name: "باز کردن محمولهٔ ساختگی" }));
  expect(await screen.findByText("محمولهٔ ساختگی")).toBeInTheDocument();
  expect(within(screen.getByRole("list", { name: "مغایرت‌های سند" })).getByText(/تعداد بسته/)).toBeInTheDocument();
  const incident = screen.getByText(/Late arrival/).closest("details")!;
  incident.open = true;
  const form = within(incident);
  fireEvent.change(form.getByLabelText("نتیجهٔ بررسی"), { target: { value: "0" } });
  fireEvent.change(form.getByLabelText("نام بازبین"), { target: { value: "Ops" } });
  fireEvent.change(form.getByLabelText("دلیل تصمیم"), { target: { value: "Protect due date" } });
  fireEvent.click(form.getByRole("button", { name: "ثبت تصمیم بررسی" }));
  expect(await screen.findByText(/Protect due date/)).toBeInTheDocument();
  expect(fetch.mock.calls[1][0]).toBe("/api/workspaces/demo/actions");
  expect(JSON.parse(fetch.mock.calls[1][1].body)).toMatchObject({ revision: 1, action: "resolve-exception", outcome: "approved", planIndex: 0 });
});
