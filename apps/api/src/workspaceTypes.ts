export type EventKind = "planned" | "estimated" | "actual";
export interface WorkspaceEvent {
  id: string;
  milestone: string;
  kind: EventKind;
  eventAt: string;
  reportedAt: string;
  source: string;
  channel: "manual" | "csv" | "demo";
}
export interface RecoveryPlan { label: string; costUsd: number; delayHours: number; }
export interface WorkspaceException {
  id: string;
  eventId: string;
  title: string;
  owner: string;
  dueAt: string;
  plans: RecoveryPlan[];
  resolution?: { outcome: "approved" | "rejected"; planIndex?: number; reason: string; reviewer: string; at: string };
}
export interface DocumentFields { reference: string; packages: number; grossKg: number; }
export type DocumentKind = "packing-list" | "bill-of-lading";
export interface ChargeLine { code: string; amount: number; currency: string; }
export interface Workspace {
  id: string;
  decisionId?: string;
  origin: string;
  destination: string;
  demo: boolean;
  revision: number;
  updatedAt: string;
  events: WorkspaceEvent[];
  exceptions: WorkspaceException[];
  documents: Partial<Record<DocumentKind, DocumentFields>>;
  documentReview?: { reviewer: string; note: string; at: string };
  quote?: { rfqId?: string; forwarder: string; acceptedAt: string; lines: ChargeLine[] };
  invoice?: { reference: string; lines: ChargeLine[] };
  audit: { at: string; action: string; reference?: string }[];
}
export type WorkspaceSummary = Pick<Workspace, "id" | "origin" | "destination" | "demo" | "updatedAt" | "decisionId">;
export interface WorkspaceView extends Workspace {
  milestones: { name: string; planned?: WorkspaceEvent; estimated?: WorkspaceEvent; actual?: WorkspaceEvent; overdue: boolean; stale: boolean }[];
  documentMismatches: (keyof DocumentFields)[];
  invoiceFlags: { code: string; kind: "duplicate" | "unexpected" | "currency" | "amount" | "missing"; expected?: ChargeLine; billed?: ChargeLine }[];
}
