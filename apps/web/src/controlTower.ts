interface DemoEvent { day: number; label: string; detail: string; delayDays: number; }
interface DemoOrder { sku: string; label: string; units: number; dueDay: number; }
interface Recovery { label: string; carrier: string; extraUsd: number; savesDays: number; }
interface DemoCarrier { name: string; delivered: number; onTime: number; }

export interface DemoScenario {
  id: string;
  route: [string, string];
  equipment: string;
  issue: string;
  evidence: { publisher: string; url: string; fact: string };
  plannedDay: number;
  baseUsd: number;
  benchmark: { low: number; midpoint: number; high: number };
  carrier: string;
  events: readonly [DemoEvent, ...DemoEvent[]];
  orders: readonly DemoOrder[];
  recoveries: readonly Recovery[];
  carriers: readonly DemoCarrier[];
}

export const demoScenarios: readonly [DemoScenario, ...DemoScenario[]] = [
  {
    id: "SIM-101", route: ["شانگهای", "روتردام"], equipment: "دریایی · یک کانتینر ۴۰ فوت",
    issue: "جا ماندن از ترانشیپ", plannedDay: 28, baseUsd: 4600, carrier: "Atlas Demo",
    evidence: { publisher: "Maersk Spot", url: "https://terms.maersk.com/terms-spot-booking", fact: "در شرایط رزرو Rollable، کانتینر ممکن است در مبدأ یا بندر ترانشیپ به حرکت بعدی منتقل شود." },
    benchmark: { low: 3500, midpoint: 4000, high: 4500 },
    events: [
      { day: 0, label: "برنامهٔ اولیه", detail: "کانتینر طبق برنامه از شانگهای حرکت می‌کند.", delayDays: 0 },
      { day: 11, label: "ازدحام بندر میانی", detail: "تخلیه از برنامه عقب افتاد.", delayDays: 2 },
      { day: 13, label: "از دست رفتن اتصال", detail: "سرویس بعدی چهار روز دیرتر حرکت می‌کند.", delayDays: 4 },
    ],
    orders: [{ sku: "SKU-101", label: "قطعهٔ مونتاژ", units: 240, dueDay: 30 }, { sku: "SKU-102", label: "کیت سرویس", units: 160, dueDay: 32 }, { sku: "SKU-103", label: "لوازم بسته‌بندی", units: 90, dueDay: 35 }],
    recoveries: [{ label: "اتصال جایگزین", carrier: "Meridian Demo", extraUsd: 480, savesDays: 3 }, { label: "اولویت بارگیری", carrier: "Atlas Demo", extraUsd: 950, savesDays: 6 }],
    carriers: [{ name: "Atlas Demo", delivered: 24, onTime: 18 }, { name: "Meridian Demo", delivered: 20, onTime: 18 }],
  },
  {
    id: "SIM-202", route: ["فرانکفورت", "دبی"], equipment: "هوایی · محمولهٔ ۵۰۰ کیلوگرمی",
    issue: "کاهش ظرفیت پرواز", plannedDay: 4, baseUsd: 3000, carrier: "Cirrus Demo",
    evidence: { publisher: "Lufthansa Cargo", url: "https://www.lufthansa-cargo.com/documents/d/guest/rate-and-price-conditions", fact: "شرایط نرخ این شرکت رزرو را مشروط به وجود فضای بار می‌داند؛ این پرونده یک پرواز واقعی را بازسازی نمی‌کند." },
    benchmark: { low: 2700, midpoint: 3100, high: 3600 },
    events: [
      { day: 0, label: "برنامهٔ اولیه", detail: "ظرفیت برای کل محموله در نظر گرفته شد.", delayDays: 0 },
      { day: 1, label: "کاهش ظرفیت", detail: "محموله به پرواز بعدی منتقل شد.", delayDays: 2 },
      { day: 2, label: "ظرفیت دوباره آزاد شد", detail: "بخشی از تأخیر جبران شد.", delayDays: -1 },
    ],
    orders: [{ sku: "SKU-201", label: "ماژول حسگر", units: 80, dueDay: 4 }, { sku: "SKU-202", label: "ابزار کالیبراسیون", units: 12, dueDay: 6 }],
    recoveries: [{ label: "پرواز مستقیم جایگزین", carrier: "Nimbus Demo", extraUsd: 520, savesDays: 2 }],
    carriers: [{ name: "Cirrus Demo", delivered: 15, onTime: 12 }, { name: "Nimbus Demo", delivered: 0, onTime: 0 }],
  },
  {
    id: "SIM-303", route: ["لیون", "میلان"], equipment: "زمینی · یک کامیون کامل",
    issue: "بسته شدن گذرگاه", plannedDay: 3, baseUsd: 1750, carrier: "Summit Demo",
    evidence: { publisher: "ATMB", url: "https://www.atmb.com/press_release/tunnel-du-mont-blanc-renovation-voute-automne-2025/", fact: "در اطلاعیهٔ تعمیرات ۲۰۲۵ تونل مون‌بلان، فرژوس به‌عنوان مسیر جایگزین عمدهٔ کامیون‌ها معرفی شد." },
    benchmark: { low: 1800, midpoint: 2000, high: 2200 },
    events: [
      { day: 0, label: "برنامهٔ اولیه", detail: "حرکت از لیون طبق برنامه ثبت شد.", delayDays: 0 },
      { day: 1, label: "مسدود شدن گذرگاه", detail: "مسیر کوهستانی موقتاً بسته شد.", delayDays: 3 },
    ],
    orders: [{ sku: "SKU-301", label: "قطعهٔ خط تولید", units: 120, dueDay: 4 }, { sku: "SKU-302", label: "قطعهٔ یدکی", units: 40, dueDay: 7 }],
    recoveries: [{ label: "مسیر جایگزین", carrier: "Summit Demo", extraUsd: 240, savesDays: 2 }],
    carriers: [{ name: "Summit Demo", delivered: 12, onTime: 10 }],
  },
  {
    id: "SIM-404", route: ["اسلو", "سنگاپور"], equipment: "دریایی · یک کانتینر ۴۰ فوت",
    issue: "جا ماندن از مهلت ارسال مدارک", plannedDay: 35, baseUsd: 3200, carrier: "Fjord Demo",
    evidence: { publisher: "Maersk Norway", url: "https://www.maersk.com/news/articles/2026/06/04/no-document-no-load-policy-norway-june", fact: "اطلاعیهٔ نروژ سیاست بارگیری‌نشدن در صورت نرسیدن مدارک را توضیح می‌دهد؛ زمان‌بندی و هزینهٔ این پرونده فرضی است." },
    benchmark: { low: 2800, midpoint: 3200, high: 3600 },
    events: [
      { day: 0, label: "برنامهٔ اولیه", detail: "تحویل کانتینر و ارسال اطلاعات بارنامه برنامه‌ریزی شد.", delayDays: 0 },
      { day: 2, label: "پایان مهلت ارسال مدارک", detail: "اطلاعات بارنامه دیر رسید؛ کانتینر روی حرکت برنامه‌ریزی‌شده بارگیری نشد.", delayDays: 7 },
    ],
    orders: [{ sku: "SKU-401", label: "قطعهٔ یدکی صنعتی", units: 60, dueDay: 39 }, { sku: "SKU-402", label: "بستهٔ سرویس", units: 110, dueDay: 44 }],
    recoveries: [{ label: "سرویس زودتر پس از تکمیل مدارک", carrier: "Fjord Demo", extraUsd: 560, savesDays: 4 }],
    carriers: [{ name: "Fjord Demo", delivered: 18, onTime: 15 }],
  },
];

export function replayScenario(scenario: DemoScenario, step: number) {
  const events = scenario.events.slice(0, step + 1);
  const day = events.at(-1)?.day ?? 0;
  const eta = Math.max(day, scenario.plannedDay + events.reduce((days, event) => days + event.delayDays, 0));
  const options = [
    { label: "ادامه بدون تغییر", carrier: scenario.carrier, eta, cost: scenario.baseUsd, extraUsd: 0 },
    ...(eta > scenario.plannedDay ? scenario.recoveries.map((plan) => ({
      label: plan.label, carrier: plan.carrier, eta: Math.max(day, scenario.plannedDay, eta - plan.savesDays),
      cost: scenario.baseUsd + plan.extraUsd, extraUsd: plan.extraUsd,
    })) : []),
  ].map((plan) => {
    const orders = scenario.orders.map((order) => ({ ...order, lateDays: Math.max(0, plan.eta - order.dueDay) }));
    return { ...plan, orders, lateUnits: orders.reduce((units, order) => units + (order.lateDays > 0 ? order.units : 0), 0) };
  });
  return { eta, delay: eta - scenario.plannedDay, options };
}

export function pickRecovery(options: ReturnType<typeof replayScenario>["options"], budget: number): number {
  return options.reduce((best, plan, index) => {
    if (plan.extraUsd > budget) return best;
    const current = options[best];
    if (plan.lateUnits !== current.lateUnits) return plan.lateUnits < current.lateUnits ? index : best;
    if (plan.extraUsd !== current.extraUsd) return plan.extraUsd < current.extraUsd ? index : best;
    return plan.eta < current.eta ? index : best;
  }, 0);
}

export function benchmarkRate(scenario: DemoScenario) {
  const { baseUsd, benchmark: { low, high, midpoint } } = scenario;
  return { deltaPercent: ((baseUsd - midpoint) / midpoint) * 100, position: baseUsd < low ? "below" : baseUsd > high ? "above" : "within" } as const;
}

export function onTimeRate(carrier: DemoCarrier) {
  return carrier.delivered > 0 ? carrier.onTime / carrier.delivered : null;
}
