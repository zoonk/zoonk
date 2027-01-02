import { describe, expect, it } from "vitest";
import { toEvenings } from "./to-evenings";

describe(toEvenings, () => {
  it("joins hours that follow each other, whatever order they were pressed in", () => {
    expect(
      toEvenings([
        { day: "2027-01-07", hour: 18 },
        { day: "2027-01-04", hour: 19 },
        { day: "2027-01-04", hour: 18 },
        { day: "2027-01-04", hour: 15 },
      ]),
    ).toStrictEqual([
      { day: "2027-01-04", ends: "16:00", starts: "15:00" },
      { day: "2027-01-04", ends: "20:00", starts: "18:00" },
      { day: "2027-01-07", ends: "19:00", starts: "18:00" },
    ]);
  });

  it("ends the day's last hour before midnight, which no clock of ours writes as 24:00", () => {
    expect(toEvenings([{ day: "2027-01-04", hour: 23 }])).toStrictEqual([
      { day: "2027-01-04", ends: "23:59", starts: "23:00" },
    ]);
  });
});
