import { describe, expect, it } from "vitest";
import { findLawCard } from "../../../requirements/requirements";
import { findCompanyAsk, isTickGood } from "./duties";

const TICK = { byId: "01890000-0000-7000-8000-000000000001", on: "2026-12-24" };

function isDoneOn(askId: string, day: string): boolean {
  const card = findLawCard("us-harassment-new-york");
  const ask = card && findCompanyAsk(card, askId);
  return Boolean(ask && isTickGood(ask, { tick: TICK, today: new Date(day) }));
}

describe("what a company ticked", () => {
  it("is asked for again when the law wants it every year, and what it wants once stays done", () => {
    expect(isDoneOn("written-notice", "2027-12-23")).toBe(true);
    expect(isDoneOn("written-notice", "2027-12-24")).toBe(false);
    expect(isDoneOn("city-poster", "2031-01-01")).toBe(true);
  });
});
