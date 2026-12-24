import { describe, expect, it } from "vitest";
import { isBack, listComingBack } from "./coming-back";

type Run = Parameters<typeof listComingBack>[0][number];

const MONDAY = "2026-04-06T15:00:00Z";
const WEDNESDAY = "2026-04-08T15:00:00Z";

function run(createdAt: string, attrs: Partial<Run> = {}): Run {
  return {
    channel: "chat",
    createdAt: new Date(createdAt),
    ending: "theyLeft",
    result: { counts: true },
    situationId: "sofa",
    ...attrs,
  };
}

function daysOf(runs: Run[]): string[] {
  return listComingBack(runs, "America/New_York").map(({ day }) => day.toISOString().slice(0, 10));
}

describe(listComingBack, () => {
  it("brings it back three days later, however many times it was practiced that day", () => {
    expect(daysOf([run(MONDAY), run(MONDAY)])).toStrictEqual(["2026-04-09"]);
  });

  it("waits for Monday instead of a weekend", () => {
    expect(daysOf([run(WEDNESDAY)])).toStrictEqual(["2026-04-13"]);
  });

  it("comes once: practiced again on another day, it doesn't", () => {
    expect(daysOf([run(MONDAY), run(WEDNESDAY, { result: { counts: false } })])).toStrictEqual([]);
  });

  it("never brings back one that hurt, one with a colleague, one too short to count or their own", () => {
    expect(
      daysOf([
        run(MONDAY, { ending: "danger", situationId: "danger" }),
        run(MONDAY, { channel: "colleague", situationId: "colleague" }),
        run(MONDAY, { result: { counts: false }, situationId: "short" }),
        run(MONDAY, { situationId: null }),
      ]),
    ).toStrictEqual([]);
  });

  it("goes quietly after two weeks", () => {
    const [one] = listComingBack([run(MONDAY)], "UTC");
    const isOn = (day: string) => one && isBack(one, new Date(day));

    expect(
      ["2026-04-08", "2026-04-09", "2026-04-22", "2026-04-23"].map((day) => isOn(day)),
    ).toStrictEqual([false, true, true, false]);
  });
});
