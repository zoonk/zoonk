import { describe, expect, it } from "vitest";
import { cutIntoTimes, pickInARow } from "./meeting-times";

const evening = { day: "2026-10-06", ends: "18:30", minutes: 10, starts: "18:00" };
const timeZone = "America/Los_Angeles";

const teacher = (id: string, starts: readonly string[]) => ({
  id,
  times: starts.map((start) => {
    const startsAt = new Date(`2026-10-06T${start}:00Z`);
    return { endsAt: new Date(startsAt.getTime() + 600_000), id: `${id}-${start}`, startsAt };
  }),
});

const picked = (asks: ReturnType<typeof teacher>[]) =>
  [...(pickInARow(asks)?.values() ?? [])].map(({ id }) => id).toSorted();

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

  it("never gives two at once, and nothing when they can't all fit", () => {
    expect(picked([teacher("lin", ["18:00"]), teacher("bell", ["18:00"])])).toStrictEqual([]);
    expect(picked([teacher("lin", ["18:00"]), teacher("bell", [])])).toStrictEqual([]);
  });
});
