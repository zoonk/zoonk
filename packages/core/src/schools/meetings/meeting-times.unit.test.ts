import { describe, expect, it } from "vitest";
import { cutIntoTimes, pickInARow } from "./meeting-times";

const evening = { day: "2026-10-06", ends: "18:30", minutes: 10, starts: "18:00" };
const timeZone = "America/Los_Angeles";

const teacher = (id: string, starts: readonly string[], day = "2026-10-06") => ({
  id,
  times: starts.map((start) => {
    const startsAt = new Date(`${day}T${start}:00Z`);
    return { endsAt: new Date(startsAt.getTime() + 600_000), id: `${id}-${start}`, startsAt };
  }),
});

const picked = (asks: ReturnType<typeof teacher>[]) =>
  [...(pickInARow({ asks, timeZone })?.values() ?? [])].map(({ id }) => id).toSorted();

describe(cutIntoTimes, () => {
  it("cuts an evening by the school's clock, with none past its end", () => {
    const times = cutIntoTimes({ ...evening, timeZone });

    expect(times.map(({ startsAt }) => startsAt.toISOString())).toStrictEqual([
      "2026-10-07T01:00:00.000Z",
      "2026-10-07T01:10:00.000Z",
      "2026-10-07T01:20:00.000Z",
    ]);

    expect(cutIntoTimes({ ...evening, minutes: 25, timeZone })).toHaveLength(1);
    expect(cutIntoTimes({ ...evening, ends: "17:00", timeZone })).toStrictEqual([]);
  });
});

describe(pickInARow, () => {
  it("puts three children's teachers one after the other", () => {
    expect(
      picked([
        teacher("lin", ["18:00", "18:40", "18:50", "19:00"]),
        teacher("bell", ["18:50", "19:30"]),
        teacher("ito", ["18:10", "18:40", "19:20"]),
      ]),
    ).toStrictEqual(["bell-18:50", "ito-18:40", "lin-19:00"]);
  });

  it("finds the one order that fits", () => {
    expect(
      picked([
        teacher("lin", ["18:00", "18:20"]),
        teacher("bell", ["18:00", "18:10"]),
        teacher("ito", ["18:10"]),
      ]),
    ).toStrictEqual(["bell-18:00", "ito-18:10", "lin-18:20"]);
  });

  it("is one evening by the school's clock, or none", () => {
    // Both are evenings in Los Angeles: 11 pm on the 6th, and 5 pm on the 7th.
    const late = teacher("lin", ["06:00"], "2026-10-07");

    expect(picked([late, teacher("bell", ["00:00"], "2026-10-08")])).toStrictEqual([]);

    // Two dates in UTC, and one evening there.
    expect(picked([late, teacher("bell", ["23:50"], "2026-10-06")])).toStrictEqual([
      "bell-23:50",
      "lin-06:00",
    ]);
  });

  it("finds a trip for as many meetings as a family may have, when none sit side by side", () => {
    const starts = Array.from({ length: 30 }, (_, index) => {
      const minutes = 720 + index * 20;
      return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
    });

    const asks = Array.from({ length: 12 }, (_, index) => teacher(`t${index}`, starts));

    expect(picked(asks)).toHaveLength(12);
  });

  it("never gives two at once, and nothing when they can't all fit", () => {
    expect(picked([teacher("lin", ["18:00"]), teacher("bell", ["18:00"])])).toStrictEqual([]);
    expect(picked([teacher("lin", ["18:00"]), teacher("bell", [])])).toStrictEqual([]);
  });
});
