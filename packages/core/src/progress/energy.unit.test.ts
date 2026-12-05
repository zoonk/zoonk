import { describe, expect, it } from "vitest";
import { projectCurrentEnergy, projectPersistedEnergy } from "./energy";

describe(projectCurrentEnergy, () => {
  it("decays only fully inactive calendar days", () => {
    expect(
      projectCurrentEnergy({
        cursor: { date: new Date("2026-01-07T00:00:00Z"), energyAtEnd: 50 },
        targetDate: new Date("2026-01-10T00:00:00Z"),
      }),
    ).toStrictEqual({ currentEnergy: 48, effectiveDate: new Date("2026-01-10T00:00:00Z") });
  });
});

describe(projectPersistedEnergy, () => {
  it("interprets the last completion instant in the caller's current timezone", () => {
    const persistedEnergy = { currentEnergy: 70, lastActiveAt: new Date("2026-07-12T14:00:00Z") };

    expect(
      projectPersistedEnergy({
        persistedEnergy,
        targetDate: new Date("2026-07-12T00:00:00Z"),
        timeZone: "Pacific/Honolulu",
      }),
    ).toStrictEqual({ currentEnergy: 70, effectiveDate: new Date("2026-07-12T00:00:00Z") });

    expect(
      projectPersistedEnergy({
        persistedEnergy,
        targetDate: new Date("2026-07-13T00:00:00Z"),
        timeZone: "Pacific/Kiritimati",
      }),
    ).toStrictEqual({ currentEnergy: 70, effectiveDate: new Date("2026-07-13T00:00:00Z") });
  });
});
