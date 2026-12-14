import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "../App";
import { benchmarkRate, demoScenarios, onTimeRate, replayScenario } from "../controlTower";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const [ocean, air, road] = demoScenarios;

describe("mock control tower calculations", () => {
  it("replays successive and reversing delays without including future events", () => {
    expect(ocean.events.map((_, step) => replayScenario(ocean, step).eta)).toEqual([28, 30, 34]);
    expect(air.events.map((_, step) => replayScenario(air, step).eta)).toEqual([4, 6, 5]);
    expect(replayScenario(ocean, 0).options).toHaveLength(1);
  });

  it("compares recovery spend, ETA and late units; arrival on the due day is on time", () => {
    const { options } = replayScenario(ocean, 2);
    expect(options.map(({ eta, cost, lateUnits }) => [eta, cost, lateUnits])).toEqual([[34, 4600, 400], [31, 5080, 240], [28, 5550, 0]]);
    expect(replayScenario(ocean, 1).options[0].orders[0].lateDays).toBe(0);
    expect(replayScenario(road, 1).options[1].lateUnits).toBe(0);
  });

  it("classifies benchmark ranges and does not invent a rate for zero carrier deliveries", () => {
    expect(benchmarkRate(ocean)).toEqual({ deltaPercent: 15, position: "above" });
    expect(benchmarkRate(air).position).toBe("within");
    expect(benchmarkRate(road)).toEqual({ deltaPercent: -12.5, position: "below" });
    expect(onTimeRate(ocean.carriers[1])).toBe(0.9);
    expect(onTimeRate(air.carriers[1])).toBeNull();
  });
});

describe("mock control tower in the app", () => {
  it("shows the demo before any shipment is planned and recalculates impacts without calling the API", () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    render(<App />);
    expect(screen.getByRole("link", { name: "برج کنترل آزمایشی" })).toHaveAttribute("href", "#control-tower");
    const tower = within(screen.getByRole("region", { name: "آزمایشگاه برج کنترل حمل" }));
    expect(tower.getByText("شبیه‌سازی · فقط دادهٔ ساختگی")).toBeInTheDocument();
    expect(tower.getByText("۴۰۰ واحد دیررس", { exact: true })).toBeInTheDocument();
    fireEvent.click(tower.getByRole("radio", { name: /اتصال جایگزین/ }));
    expect(tower.getByText("۲۴۰ واحد دیررس", { exact: true })).toBeInTheDocument();
    fireEvent.click(tower.getByRole("button", { name: /برنامهٔ اولیه/ }));
    expect(tower.getByRole("button", { name: /برنامهٔ اولیه/ })).toHaveAttribute("aria-current", "step");
    expect(tower.getAllByRole("radio")).toHaveLength(1);
    expect(tower.getByText("۰ واحد دیررس", { exact: true })).toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("uses the budget to pick a plan and exposes the public source for the document scenario", () => {
    render(<App />);
    const tower = within(screen.getByRole("region", { name: "آزمایشگاه برج کنترل حمل" }));
    const apply = tower.getByRole("button", { name: "نمایش اثر طرح پیشنهادی" });
    const budget = tower.getByRole("slider", { name: /سقف بودجه/ });
    fireEvent.change(budget, { target: { value: "479" } });
    fireEvent.click(apply);
    expect(tower.getByRole("radio", { name: /ادامه بدون تغییر/ })).toBeChecked();
    fireEvent.change(budget, { target: { value: "480" } });
    fireEvent.click(apply);
    expect(tower.getByRole("radio", { name: /اتصال جایگزین/ })).toBeChecked();
    fireEvent.click(tower.getByRole("button", { name: /جا ماندن از مهلت ارسال مدارک/ }));
    expect(tower.getByRole("link", { name: /Maersk Norway/ })).toHaveAttribute("href", expect.stringContaining("no-document-no-load"));
    expect(tower.getByText("۶۰ واحد دیررس", { exact: true })).toBeInTheDocument();
  });

  it("switches modes, resets the selected recovery, and shows lane-specific sample data", () => {
    render(<App />);
    const tower = within(screen.getByRole("region", { name: "آزمایشگاه برج کنترل حمل" }));
    fireEvent.click(tower.getByRole("radio", { name: /اولویت بارگیری/ }));
    const airButton = tower.getByRole("button", { name: /کاهش ظرفیت پرواز/ });
    fireEvent.click(airButton);
    expect(airButton).toHaveAttribute("aria-pressed", "true");
    expect(tower.getByRole("radio", { name: /ادامه بدون تغییر/ })).toBeChecked();
    expect(tower.getByText("بدون نمونهٔ تحویل")).toBeInTheDocument();
    expect(tower.getByText(/داخل بازه/)).toBeInTheDocument();
    expect(tower.queryByText("SKU-101")).not.toBeInTheDocument();
    expect(tower.getByText("SKU-201")).toBeInTheDocument();
  });
});
