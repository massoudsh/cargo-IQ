import { useState, type FormEvent, type ReactNode } from "react";
import { requestJson } from "../api";
import type { QuoteOffer, RecommendResponse, RfqRequest } from "../types";
import type { ChargeLine, WorkspaceSummary, WorkspaceView } from "../../../api/src/workspaceTypes";

const path = "/api/workspaces";
const itemPath = (id: string) => `${path}/${encodeURIComponent(id)}`;
const date = (value: string) => new Date(value).toLocaleString("fa-IR");
const number = (value: number) => value.toLocaleString("fa-IR", { maximumFractionDigits: 3 });
const value = (form: FormData, key: string) => String(form.get(key) ?? "");
const amount = (form: FormData, key: string) => Number(value(form, key));
const fields = { reference: "مرجع محموله", packages: "تعداد بسته", grossKg: "وزن ناخالص (کیلوگرم)" };
const kinds = { planned: "برنامه‌ریزی‌شده", estimated: "برآوردی", actual: "واقعی" };
const channels = { manual: "ثبت دستی", csv: "ورودی CSV", demo: "نمونه" };
const flags = { duplicate: "ردیف تکراری", unexpected: "هزینهٔ پیش‌بینی‌نشده", currency: "ارز ناسازگار", amount: "مبلغ متفاوت", missing: "ردیف مفقود" };
const actions: Record<string, string> = { created: "ایجاد فضای کار", "add-event": "ثبت رویداد", "import-events": "ورود رویدادها", "open-exception": "ایجاد اختلال", "resolve-exception": "بررسی اختلال", "save-document": "ثبت فیلدهای سند", "assign-document-review": "واگذاری بررسی سند", "accept-quote": "پذیرش پیشنهاد", "save-invoice": "ثبت فاکتور" };
const eventsHeader = "event_id,milestone,kind,event_at,reported_at,source";
const chargeHeader = "code,amount,currency";
const utc = "YYYY-MM-DDTHH:mm:ssZ";
const line = (charge: ChargeLine) => `${number(charge.amount)} ${charge.currency}`;

function Field({ label, name, type = "text", placeholder, initial, step, maxLength = 120 }: { label: string; name: string; type?: string; placeholder?: string; initial?: string | number; step?: string; maxLength?: number }) {
  return <label className="field">{label}<input required name={name} type={type} placeholder={placeholder} defaultValue={initial} step={step} min={type === "number" ? 0 : undefined} maxLength={maxLength} dir={type === "number" || placeholder === utc ? "ltr" : undefined} /></label>;
}
function Editor({ children, busy, label, onSave }: { children: ReactNode; busy: boolean; label: string; onSave: (form: FormData) => void }) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSave(new FormData(event.currentTarget));
  }
  return <form className="workspace-editor" onSubmit={submit}><fieldset disabled={busy}>{children}<button className="secondary-btn" type="submit">{label}</button></fieldset></form>;
}
function CsvInput({ label, example }: { label: string; example: string }) {
  return <label className="field">{label}<textarea name="csv" required maxLength={12000} dir="ltr" rows={4} defaultValue={`${example}\n`} /></label>;
}

type Save = (action: string, data: Record<string, unknown>) => void;

function Tracking({ item, busy, save }: { item: WorkspaceView; busy: boolean; save: Save }) {
  return <section className="tool-card">
    <h3>مراحل و منبع به‌روزرسانی</h3>
    {!item.milestones.length && <p className="hint">مرحله‌ای ثبت نشده است.</p>}
    <ul className="checklist">{item.milestones.map((mile) => <li key={mile.name}><strong>{mile.name}</strong>
      {(["planned", "estimated", "actual"] as const).map((kind) => {
        const event = mile[kind];
        return event && <span key={kind}>{kinds[kind]}: {date(event.eventAt)} · {event.source} ({channels[event.channel]}) · گزارش: {date(event.reportedAt)}</span>;
      })}
      {mile.overdue && <strong className="status-warning">عقب‌افتاده</strong>}
      {mile.stale && <strong className="status-warning">آخرین گزارش بیش از ۲۴ ساعت پیش</strong>}
    </li>)}</ul>
    <details><summary>ثبت دستی رویداد</summary>
      <Editor busy={busy} label="ثبت رویداد" onSave={(f) => save("add-event", { id: value(f, "id"), milestone: value(f, "milestone"), source: value(f, "source"), kind: value(f, "kind"), eventAt: value(f, "eventAt") })}>
        <Field name="id" label="شناسهٔ یکتای رویداد" maxLength={80}/><Field name="milestone" label="نام مرحله" /><Field name="source" label="منبع گزارش" maxLength={80}/>
        <label className="field">نوع رویداد<select name="kind">{Object.entries(kinds).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
        <Field name="eventAt" label="زمان رویداد (UTC)" placeholder={utc}/>
      </Editor>
    </details>
    <details><summary>ورود رویدادها از CSV</summary>
      <p className="hint">محتوای CSV را وارد کنید. نوع مرحله: planned / estimated / actual. زمان‌ها باید UTC باشند.</p>
      <Editor busy={busy} label="ورود رویدادها" onSave={(f) => save("import-events", { csv: value(f, "csv") })}><CsvInput label="CSV رویدادها" example={eventsHeader} /></Editor>
    </details>
  </section>;
}

function Exceptions({ item, busy, save }: { item: WorkspaceView; busy: boolean; save: Save }) {
  const available = item.milestones.filter((mile) => mile.overdue && mile.planned && !item.exceptions.some((incident) => incident.eventId === mile.planned?.id));
  return <section className="tool-card">
    <h3>صندوق اختلال‌ها</h3><p className="hint">تصمیم داخلی است و رزرو را تغییر نمی‌دهد. نام مسئول و بازبین دستی وارد می‌شود.</p>
    {!item.exceptions.length && <p className="hint">اختلالی ثبت نشده است.</p>}
    {item.exceptions.map((incident) => <details key={incident.id}>
      <summary>{incident.title} · {incident.resolution ? "بررسی‌شده" : "باز"}</summary>
      <p>مسئول: {incident.owner} · مهلت: {date(incident.dueAt)}</p>
      <ul>{incident.plans.map((plan, index) => <li key={index}>{plan.label} · {number(plan.costUsd)} دلار اضافه · {number(plan.delayHours)} ساعت تأخیر</li>)}</ul>
      {incident.resolution ? <p>{incident.resolution.outcome === "approved" ? `تصویب: ${incident.plans[incident.resolution.planIndex ?? 0].label}` : "رد همهٔ طرح‌ها"} · {incident.resolution.reviewer} · {date(incident.resolution.at)} — {incident.resolution.reason}</p> :
        <Editor busy={busy} label="ثبت تصمیم بررسی" onSave={(f) => {
          const choice = value(f, "choice");
          save("resolve-exception", { exceptionId: incident.id, outcome: choice === "reject" ? "rejected" : "approved", planIndex: choice === "reject" ? undefined : Number(choice), reviewer: value(f, "reviewer"), reason: value(f, "reason") });
        }}>
          <label className="field">نتیجهٔ بررسی<select name="choice" required defaultValue=""><option value="" disabled>انتخاب کنید</option>{incident.plans.map((plan, index) => <option key={index} value={index}>تصویب: {plan.label}</option>)}<option value="reject">رد همهٔ طرح‌ها</option></select></label>
          <Field name="reviewer" label="نام بازبین" /><Field name="reason" label="دلیل تصمیم" maxLength={400} />
        </Editor>}
    </details>)}
    {available.length > 0 && <details><summary>واگذاری اختلال مرحلهٔ عقب‌افتاده</summary>
      <Editor busy={busy} label="ایجاد اختلال" onSave={(f) => save("open-exception", {
        eventId: value(f, "eventId"), title: value(f, "title"), owner: value(f, "owner"), dueAt: value(f, "dueAt"),
        plans: [1, 2].map((id) => ({ label: value(f, `plan${id}`), costUsd: amount(f, `cost${id}`), delayHours: amount(f, `delay${id}`) })),
      })}>
        <label className="field">مرحلهٔ عقب‌افتاده<select name="eventId">{available.map((mile) => <option key={mile.name} value={mile.planned?.id}>{mile.name}</option>)}</select></label>
        <Field name="title" label="عنوان اختلال" /><Field name="owner" label="نام مسئول" /><Field name="dueAt" label="مهلت بررسی (UTC)" placeholder={utc} />
        {[1, 2].map((id) => <div key={id} className="form-grid"><Field name={`plan${id}`} label={`نام طرح ${number(id)}`} /><Field name={`cost${id}`} label="هزینهٔ اضافه (دلار)" type="number" step="0.01" /><Field name={`delay${id}`} label="تأخیر (ساعت)" type="number" /></div>)}
      </Editor>
    </details>}
  </section>;
}

function Documents({ item, busy, save }: { item: WorkspaceView; busy: boolean; save: Save }) {
  const complete = item.documents["packing-list"] && item.documents["bill-of-lading"];
  return <section className="tool-card"><h3>تطبیق بارنامه و فهرست بسته‌بندی</h3>
    <p className="hint">کنترل سازگاری فیلدهاست، نه تأیید گمرکی یا صدور بارنامه.</p>
    {!complete ? <p>هر دو سند را وارد کنید.</p> : item.documentMismatches.length ? <ul aria-label="مغایرت‌های سند">{item.documentMismatches.map((field) => <li key={field}>{fields[field]}: {item.documents["packing-list"]?.[field]} در برابر {item.documents["bill-of-lading"]?.[field]}</li>)}</ul> : <p className="success">فیلدهای واردشده با هم تطابق دارند.</p>}
    {item.documentMismatches.length > 0 && <>
      {item.documentReview && <p>ارجاع به {item.documentReview.reviewer} · {date(item.documentReview.at)} — {item.documentReview.note}</p>}
      <details><summary>واگذاری بررسی مغایرت‌ها</summary>
        <Editor busy={busy} label="واگذاری بررسی" onSave={(f) => save("assign-document-review", { reviewer: value(f, "reviewer"), note: value(f, "note") })}>
          <Field name="reviewer" label="مسئول بازبینی سند" /><Field name="note" label="یادداشت بازبینی" maxLength={400} />
        </Editor>
      </details>
    </>}
    {(["packing-list", "bill-of-lading"] as const).map((kind) => {
      const doc = item.documents[kind];
      return <details key={kind}><summary>{kind === "packing-list" ? "فهرست بسته‌بندی" : "پیش‌نویس بارنامه"}</summary>
        <Editor key={JSON.stringify(doc)} busy={busy} label="ثبت فیلدهای سند" onSave={(f) => save("save-document", { kind, reference: value(f, "reference"), packages: amount(f, "packages"), grossKg: amount(f, "grossKg") })}>
          <Field name="reference" label={fields.reference} initial={doc?.reference}/><Field name="packages" label={fields.packages} type="number" initial={doc?.packages}/><Field name="grossKg" label={fields.grossKg} type="number" step="0.001" initial={doc?.grossKg}/>
        </Editor>
      </details>;
    })}
  </section>;
}

function Invoice({ item, rfq, offers, onOffers, busy, save }: { item: WorkspaceView; rfq: RfqRequest | null; offers: QuoteOffer[]; onOffers: (id: string) => void; busy: boolean; save: Save }) {
  const connected = rfq && rfq.decisionId === item.decisionId;
  return <section className="tool-card"><h3>ممیزی پیشنهاد و فاکتور</h3><p className="hint">خطاها برای بررسی داخلی‌اند؛ پرداخت، اعتراض یا تبدیل ارز انجام نمی‌شود.</p>
    {!item.quote ? <>
      <p className="hint">یک پیشنهاد ثبت‌شده برای همین تصمیم را همراه ریز هزینه‌ها بپذیرید. مجموع ردیف‌های دلاری باید با مبلغ پیشنهاد یکی باشد.</p>
      {connected ? <button className="secondary-btn" type="button" disabled={busy} onClick={() => onOffers(rfq.rfqId)}>بارگذاری پیشنهادهای همین استعلام</button> : <p className="hint">از بخش تصمیم، استعلام همین محموله را بسازید و پیشنهادی ثبت کنید.</p>}
      {connected && offers.length > 0 && <Editor busy={busy} label="پذیرش و تثبیت پیشنهاد" onSave={(f) => save("accept-quote", { rfqId: rfq.rfqId, forwarder: value(f, "forwarder"), csv: value(f, "csv") })}>
        <label className="field">پیشنهاد فورواردر<select name="forwarder">{offers.map((offer) => <option key={offer.forwarder} value={offer.forwarder}>{offer.forwarder} · {number(offer.costUsd)} USD</option>)}</select></label>
        <CsvInput label="CSV هزینه‌های پیشنهاد" example={chargeHeader} />
      </Editor>}
    </> : <>
      <p>پیشنهاد تثبیت‌شده: <bdi>{item.quote.forwarder}</bdi> · {date(item.quote.acceptedAt)}</p>
      <ul>{item.quote.lines.map((charge) => <li key={charge.code}><bdi>{charge.code}: {line(charge)}</bdi></li>)}</ul>
      {item.invoice && <><p>نتیجهٔ ممیزی <bdi>{item.invoice.reference}</bdi></p>
        {item.invoiceFlags.length ? <ul aria-label="مغایرت‌های فاکتور">{item.invoiceFlags.map((flag, i) => <li key={i}><bdi>{flag.code}</bdi> · {flags[flag.kind]}{flag.expected && <> · انتظار: <bdi>{line(flag.expected)}</bdi></>}{flag.billed && <> · فاکتور: <bdi>{line(flag.billed)}</bdi></>}</li>)}</ul> : <p className="success">مغایرتی در ردیف‌های واردشده پیدا نشد.</p>}
      </>}
      <Editor busy={busy} label="ثبت و بررسی فاکتور" onSave={(f) => save("save-invoice", { reference: value(f, "reference"), csv: value(f, "csv") })}><Field name="reference" label="شناسهٔ فاکتور" initial={item.invoice?.reference}/><CsvInput label="CSV هزینه‌های فاکتور" example={chargeHeader} /></Editor>
    </>}
  </section>;
}

export default function ShipmentWorkspace({ decision, rfq }: { decision: RecommendResponse | null; rfq: RfqRequest | null }) {
  const [item, setItem] = useState<WorkspaceView | null>(null);
  const [list, setList] = useState<WorkspaceSummary[] | null>(null);
  const [offers, setOffers] = useState<QuoteOffer[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  async function run(task: () => Promise<void>) {
    setBusy(true); setError(""); setNotice("");
    try { await task(); } catch (failure) { setError(failure instanceof Error ? failure.message : "عملیات انجام نشد."); }
    finally { setBusy(false); }
  }
  const load = (id: string) => void run(async () => { setItem(await requestJson<WorkspaceView>(itemPath(id))); setOffers([]); });
  const create = (body: { demo?: boolean; decisionId?: string }) => void run(async () => {
    setItem(await requestJson<WorkspaceView>(path, body)); setList(null); setOffers([]);
  });
  const save: Save = (action, data) => {
    if (!item) return;
    void run(async () => {
      setItem(await requestJson<WorkspaceView>(`${itemPath(item.id)}/actions`, { ...data, action, revision: item.revision }));
      setNotice("فضای کار به‌روز شد.");
    });
  };
  return <section id="shipment-workspace" tabIndex={-1} aria-labelledby="workspace-title" className="glass-surface shipment-workspace">
    <h2 id="workspace-title">فضای کار محموله</h2>
    <p className="hint">رویدادها، اختلال‌ها، اسناد و هزینه‌ها را کنار هم مرور کنید. پروندهٔ نمونه جدا از تصمیم‌های دیگر است.</p>
    <div className="workspace-actions">
      <button type="button" className="secondary-btn" disabled={busy} onClick={() => create({ demo: true })}>باز کردن محمولهٔ ساختگی</button>
      {decision && <button type="button" className="secondary-btn" disabled={busy} onClick={() => create({ decisionId: decision.decisionId })}>باز کردن فضای کار تصمیم منتخب</button>}
      <button type="button" className="secondary-btn" disabled={busy} onClick={() => void run(async () => setList((await requestJson<{ workspaces: WorkspaceSummary[] }>(path)).workspaces))}>فهرست فضاهای کار</button>
    </div>
    {busy && <p role="status">در حال بارگذاری…</p>}{error && <p className="error" role="alert">{error}</p>}{notice && <p className="success" role="status">{notice}</p>}
    {list && (list.length ? <ul className="checklist">{list.map((entry) => <li key={entry.id}><button className="secondary-btn" type="button" disabled={busy} onClick={() => load(entry.id)}>{entry.demo ? "نمونه · " : ""}<bdi>{entry.origin}</bdi> به <bdi>{entry.destination}</bdi> · <bdi>{entry.id}</bdi></button></li>)}</ul> : <p>فضای کاری ثبت نشده است.</p>)}
    {item && <div key={item.id} className="workspace-body">
      <header className="section-heading"><div>
        {item.demo && <span className="status-badge status-warning">محمولهٔ ساختگی</span>}
        <h3><bdi>{item.origin}</bdi> به <bdi>{item.destination}</bdi></h3>
        <p className="hint"><bdi>{item.id}</bdi> · نسخهٔ {number(item.revision)} · {date(item.updatedAt)}</p>
      </div><button type="button" className="secondary-btn" disabled={busy} onClick={() => load(item.id)}>بازخوانی محموله</button></header>
      <div className="tools-grid"><Tracking item={item} busy={busy} save={save}/><Exceptions item={item} busy={busy} save={save}/><Documents item={item} busy={busy} save={save}/><Invoice item={item} rfq={rfq} offers={offers.filter((offer) => offer.rfqId === rfq?.rfqId)} onOffers={(id) => void run(async () => {
        const result = await requestJson<{ offers: QuoteOffer[] }>(`/api/quotes/${encodeURIComponent(id)}/offers`);
        setOffers(result.offers);
        if (!result.offers.length) setNotice("پیشنهادی برای این استعلام ثبت نشده است.");
      })} busy={busy} save={save}/></div>
      <details className="tool-card"><summary>تاریخچهٔ تغییرات ({number(item.audit.length)})</summary><ol>{[...item.audit].reverse().map((entry, index) => <li key={index}>{date(entry.at)} · {actions[entry.action] ?? entry.action}{entry.reference && <> · <bdi>{entry.reference}</bdi></>}</li>)}</ol></details>
    </div>}
  </section>;
}
