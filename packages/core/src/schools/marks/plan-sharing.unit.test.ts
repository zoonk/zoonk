import { describe, expect, it } from "vitest";
import { readSchoolSettings } from "../schools/school-settings";
import { planSharing } from "./plan-sharing";

function shareAt(now: string, timeZone: string) {
  const { familySeesAt, studentSeesAt } = planSharing({
    now: new Date(now),
    school: { settings: readSchoolSettings({ calmTime: "17:00" }), timeZone },
  });

  return [studentSeesAt.toISOString(), familySeesAt.toISOString()];
}

describe(planSharing, () => {
  it("waits for the school's own calm hour, and tells the family two hours after the student", () => {
    // 11 in the morning in São Paulo.
    expect(shareAt("2026-11-20T14:00:00Z", "America/Sao_Paulo")).toStrictEqual([
      "2026-11-20T20:00:00.000Z",
      "2026-11-20T22:00:00.000Z",
    ]);
  });

  it("waits for tomorrow when a teacher finishes at 11 at night", () => {
    // Already the next day in London's own summer time, which isn't the server's.
    expect(shareAt("2026-07-01T22:30:00Z", "Europe/London")).toStrictEqual([
      "2026-07-02T16:00:00.000Z",
      "2026-07-02T18:00:00.000Z",
    ]);
  });
});
