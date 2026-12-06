import { describe, expect, it } from "vitest";
import { getReminderWindow } from "./_utils/reminder-window";

function atHalfPastEleven(iso: string) {
  return getReminderWindow({ now: new Date(iso), time: "23:30", timeZone: "UTC" });
}

describe(getReminderWindow, () => {
  it("opens at the reminder's time for an hour, in the zone's local day", () => {
    const window = getReminderWindow({
      now: new Date("2026-10-07T22:30:00Z"),
      time: "19:15",
      timeZone: "America/Sao_Paulo",
    });

    expect(window).toStrictEqual({
      endsAt: new Date("2026-10-07T23:15:00Z"),
      localDate: new Date("2026-10-07T00:00:00Z"),
      open: true,
      startsAt: new Date("2026-10-07T22:15:00Z"),
    });
  });

  it("never runs past local midnight", () => {
    expect(atHalfPastEleven("2026-10-07T23:45:00Z")).toMatchObject({
      endsAt: new Date("2026-10-08T00:00:00Z"),
      open: true,
    });

    expect(atHalfPastEleven("2026-10-08T00:10:00Z").open).toBe(false);
  });
});
