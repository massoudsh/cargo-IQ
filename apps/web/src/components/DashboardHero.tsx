import ConsoleIcon from "./ConsoleIcon";

export default function DashboardHero({ onRefresh, busy }: { onRefresh: () => void; busy: boolean }) {
  return <div className="dashboard-hero">
    <div className="dashboard-intro">
      <p className="eyebrow hero-label"><span /> میز عملیات حمل</p>
      <h1 id="overview-title">نمای کلی تصمیم‌های حمل</h1>
      <p>مسیرها را مقایسه کنید، تصمیم‌ها را بازبینی کنید و پیگیری داخلی محموله را از همین‌جا ادامه دهید.</p>
      <div className="hero-actions">
        <a className="hero-action" href="#plan" onClick={() => document.getElementById("plan")?.focus()}>شروع برنامه‌ریزی <ConsoleIcon name="arrow" /></a>
        <button className="hero-action hero-action-quiet" type="button" disabled={busy} onClick={onRefresh}>بارگذاری آمار تصمیم‌ها</button>
      </div>
    </div>
    <svg aria-hidden="true" className="hero-graphic" viewBox="0 0 450 250" fill="none">
      <g stroke="#8edfd8" strokeOpacity=".23">
        <ellipse cx="229" cy="125" rx="172" ry="101" /><ellipse cx="229" cy="125" rx="125" ry="101" /><ellipse cx="229" cy="125" rx="62" ry="101" />
        <path d="M57 125h344M81 75h296M81 175h296M229 24v202" />
      </g>
      <path d="M92 159C146 78 193 142 246 100s88-50 128-33M156 166c31 21 86 44 153-9" stroke="#7ff5dd" strokeWidth="2" strokeDasharray="4 6" strokeLinecap="round" />
      <g stroke="#8ef2dd" strokeOpacity=".5"><circle cx="92" cy="159" r="13"/><circle cx="246" cy="100" r="15"/><circle cx="374" cy="67" r="12"/></g>
      <g fill="#a8ffe9"><circle cx="92" cy="159" r="4"/><circle cx="246" cy="100" r="6"/><circle cx="374" cy="67" r="4"/><circle cx="309" cy="157" r="4"/><circle cx="156" cy="166" r="3"/></g>
    </svg>
  </div>;
}
