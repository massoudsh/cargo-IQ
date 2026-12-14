import { useState } from "react";
import { benchmarkRate, demoScenarios, onTimeRate, pickRecovery, replayScenario, type DemoScenario } from "../controlTower";

const number = new Intl.NumberFormat("fa-IR");
const signed = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 1, signDisplay: "exceptZero" });
const percent = new Intl.NumberFormat("fa-IR", { style: "percent", maximumFractionDigits: 1 });
const usd = (value: number) => `${number.format(value)} دلار`;

function ScenarioReplay({ scenario }: { scenario: DemoScenario }) {
  const [step, setStep] = useState(scenario.events.length - 1);
  const [planIndex, setPlanIndex] = useState(0);
  const [budget, setBudget] = useState(0);
  const { eta, delay, options } = replayScenario(scenario, step);
  const active = options[planIndex] ?? options[0];
  const suggested = pickRecovery(options, budget);
  const maxBudget = Math.max(0, ...scenario.recoveries.map((plan) => plan.extraUsd));
  const { deltaPercent, position } = benchmarkRate(scenario);
  const { low, high, midpoint } = scenario.benchmark;

  function moveTo(next: number) {
    setStep(next);
    setPlanIndex(0);
  }

  return <>
    <div className="tool-card tower-replay">
      <h3>بازپخش زمان رسیدن</h3>
      <p className="hint">روزها نسبت به شروع مسیر شمرده می‌شوند. هر رویداد فقط پیش‌بینی سناریو را تغییر می‌دهد.</p>
      <p className="tower-eta" role="status">برنامه: روز {number.format(scenario.plannedDay)} · پیش‌بینی بدون اقدام: روز {number.format(eta)} · {delay ? `${number.format(delay)} روز تأخیر` : "بدون تأخیر"}</p>
      <ol className="tower-events">
        {scenario.events.map((event, index) => <li key={event.day}>
          <button type="button" className="secondary-btn" aria-current={index === step ? "step" : undefined} onClick={() => moveTo(index)}>
            <small>روز {number.format(event.day)}</small>{event.label}
          </button>
          {index === step && <p className="hint">{event.detail} {event.delayDays !== 0 && <>تغییر پیش‌بینی: <bdi>{signed.format(event.delayDays)}</bdi> روز.</>}</p>}
        </li>)}
      </ol>
    </div>
    <div className="tower-analysis">
      <fieldset className="tool-card tower-plans">
        <legend>مقایسهٔ سناریوهای بازیابی</legend>
        <p className="hint">یک طرح را برای محاسبهٔ دوبارهٔ اثر بر سفارش‌ها انتخاب کنید. این انتخاب هیچ رزروی ایجاد نمی‌کند.</p>
        {options.length > 1 && <div className="tower-budget">
          <label className="field" htmlFor="tower-budget">سقف بودجهٔ بازیابی: {usd(budget)}</label>
          <input id="tower-budget" type="range" min={0} max={maxBudget} step={1} value={budget} aria-valuetext={usd(budget)} onChange={(event) => setBudget(Number(event.target.value))} />
          <p className="hint">کمترین واحد دیررس در سقف بودجه، سپس کمترین هزینه: <strong>{options[suggested].label}</strong></p>
          <button type="button" className="secondary-btn" onClick={() => setPlanIndex(suggested)}>نمایش اثر طرح پیشنهادی</button>
        </div>}
        {options.map((plan, index) => <label className="tower-plan" key={plan.label}>
          <input type="radio" name="tower-recovery" checked={planIndex === index} onChange={() => setPlanIndex(index)} />
          <span><strong>{plan.label}</strong> · <bdi>{plan.carrier}</bdi><small>رسیدن: روز {number.format(plan.eta)} · {usd(plan.cost)}{plan.extraUsd > 0 && ` (افزوده: ${usd(plan.extraUsd)})`} · {number.format(plan.lateUnits)} واحد دیررس</small></span>
        </label>)}
      </fieldset>
      <section className="tool-card">
        <h3>اثر بر سفارش و کالا</h3>
        <p className="hint" role="status">{active.label}: <strong>{number.format(active.lateUnits)} واحد دیررس</strong></p>
        <ul className="checklist tower-orders">
          {active.orders.map((order) => <li key={order.sku}>
            <strong>{order.label} · <bdi>{order.sku}</bdi></strong>
            <span>{number.format(order.units)} واحد · موعد: روز {number.format(order.dueDay)}</span>
            <span className={`status-badge ${order.lateDays ? "status-warning" : "status-success"}`}>{order.lateDays ? `${number.format(order.lateDays)} روز دیرتر از موعد` : "در موعد"}</span>
          </li>)}
        </ul>
      </section>
      <section className="tool-card">
        <h3>کارنامهٔ حامل‌های نمونه</h3>
        <p className="hint">سهم تحویل به‌موقع از کل تحویل‌ها در نمونهٔ همین مسیر؛ معیار واقعی عملکرد نیست.</p>
        <dl className="tower-metrics">
          {scenario.carriers.map((carrier) => {
            const rate = onTimeRate(carrier);
            return <div key={carrier.name}><dt><bdi>{carrier.name}</bdi></dt><dd>{rate === null ? "بدون نمونهٔ تحویل" : `${percent.format(rate)} (${number.format(carrier.onTime)} از ${number.format(carrier.delivered)})`}</dd></div>;
          })}
        </dl>
      </section>
      <section className="tool-card">
        <h3>سنجش نرخ با بازار نمونه</h3>
        <p className="hint">مقایسهٔ نرخ پایهٔ اولیه برای همین مسیر و تجهیزات؛ هزینهٔ بازیابی در مقایسه نیست.</p>
        <dl className="tower-metrics">
          <div><dt>نرخ پایه</dt><dd>{usd(scenario.baseUsd)}</dd></div>
          <div><dt>بازهٔ نمونه</dt><dd>{usd(low)} تا {usd(high)}</dd></div>
          <div><dt>نقطهٔ مرجع نمونه</dt><dd>{usd(midpoint)}</dd></div>
        </dl>
        <p className="status-badge">{position === "above" ? "بالاتر از بازه" : position === "below" ? "پایین‌تر از بازه" : "داخل بازه"} · <bdi>{signed.format(deltaPercent)}٪</bdi> نسبت به مرجع</p>
      </section>
    </div>
  </>;
}

export default function ControlTower() {
  const [activeId, setActiveId] = useState(demoScenarios[0].id);
  const scenario = demoScenarios.find((item) => item.id === activeId) ?? demoScenarios[0];
  return <section id="control-tower" className="glass-surface control-tower" tabIndex={-1} aria-labelledby="tower-title">
    <header className="tower-header">
      <span className="status-badge status-warning">شبیه‌سازی · فقط دادهٔ ساختگی</span>
      <h2 id="tower-title">آزمایشگاه برج کنترل حمل</h2>
      <p>اختلال را بازپخش کنید و ببینید هزینهٔ نجات محموله چقدر است و کدام سفارش‌ها هنوز دیر می‌رسند.</p>
      <p className="hint">همهٔ مسیرها، رویدادها، حامل‌ها و نرخ‌ها نمونه‌اند. انتخاب‌ها فقط در همین نمایش‌اند؛ داده‌ای ارسال یا ذخیره نمی‌شود.</p>
    </header>
    <fieldset className="tower-inbox">
      <legend>صندوق اختلال‌ها</legend>
      <div className="tower-analysis">
        {demoScenarios.map((item) => <button key={item.id} type="button" className="secondary-btn" aria-pressed={item.id === scenario.id} onClick={() => setActiveId(item.id)}>
          <small><bdi>{item.id}</bdi> · {item.equipment}</small>
          <strong>{item.issue}</strong><span>از {item.route[0]} به {item.route[1]}</span>
        </button>)}
      </div>
    </fieldset>
    <aside className="tower-evidence">
      <p className="eyebrow">مبنای واقعی سناریو</p>
      <p>{scenario.evidence.fact} <a href={scenario.evidence.url} target="_blank" rel="noreferrer"><bdi>{scenario.evidence.publisher}</bdi> — منبع رسمی</a></p>
      <p className="hint">روزهای تأخیر، مبالغ، سفارش‌ها و گزینه‌های بازیابی فرض آموزشی‌اند؛ از منبع نقل نشده‌اند.</p>
    </aside>
    <ScenarioReplay key={scenario.id} scenario={scenario} />
  </section>;
}
