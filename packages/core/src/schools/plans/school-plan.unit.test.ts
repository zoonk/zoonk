import { describe, expect, it } from "vitest";
import { type HeldPlan } from "../../contracts/plan-days";
import { checkPlan, toSchoolPlan } from "./school-plan";

const ENDS = new Date("2028-02-01T03:00:00Z");
const DAY_MS = 86_400_000;
const timeZone = "America/Sao_Paulo";

const HELD: HeldPlan = {
  coveredIds: [],
  endsAt: ENDS,
  id: "subscription",
  isTrial: false,
  plan: "schoolAndLessons",
  provider: "zoonk",
  referenceId: "network",
  startsAt: new Date("2027-02-01T03:00:00Z"),
};

/** The school's plan some days after its last. */
function after(days: number) {
  const now = new Date(ENDS.getTime() + days * DAY_MS);
  return toSchoolPlan({ now, plan: { current: null, last: HELD, next: null }, timeZone });
}

const staff = ["staff"] as const;
const takeAttendance = { action: "change", area: "attendance", audiences: staff } as const;
const seeAttendance = { action: "see", area: "attendance", audiences: staff } as const;
const takeEverythingOut = { action: "change", area: "exports", audiences: staff } as const;
const playLesson = { action: "change", area: "learning", audiences: ["student"] } as const;

describe("what a plan opens", () => {
  it("goes on for 30 days after it ends, can be read for 90 more, and then is only its owner's to take", () => {
    const days = [0, 29.9, 30, 119.9, 120].map((day) => {
      const plan = after(day);

      return [
        day,
        plan.state,
        checkPlan(plan, takeAttendance),
        checkPlan(plan, seeAttendance),
        checkPlan(plan, takeEverythingOut),
      ];
    });

    expect(days).toStrictEqual([
      [0, "notice", "open", "open", "open"],
      [29.9, "notice", "open", "open", "open"],
      [30, "readOnly", "readOnly", "open", "open"],
      [119.9, "readOnly", "readOnly", "open", "open"],
      [120, "closed", "absent", "absent", "open"],
    ]);
  });

  it("goes on for the last day a card paid and no other, since paying every second month would do", () => {
    const states = [-1, 0.9, 1, 89.9, 91].map((days) => {
      const now = new Date(ENDS.getTime() + (days - 1) * DAY_MS);
      const last = { ...HELD, provider: "stripe" as const };
      return toSchoolPlan({ now, plan: { current: null, last, next: null }, timeZone }).state;
    });

    expect(states).toStrictEqual(["notice", "notice", "readOnly", "readOnly", "closed"]);
  });

  it("counts whole days of the school's own clock, where it moves by half an hour too", () => {
    const lordHowe = "Australia/Lord_Howe";
    const last = { ...HELD, endsAt: new Date("2027-03-31T13:00:00Z") };

    const states = ["2027-04-30T13:15:00Z", "2027-04-30T13:30:00Z"].map((at) => {
      const plan = { current: null, last, next: null };
      return toSchoolPlan({ now: new Date(at), plan, timeZone: lordHowe }).state;
    });

    expect(states).toStrictEqual(["notice", "readOnly"]);
  });

  it("leaves attendance out for a teacher alone, and lessons out of School", () => {
    const none = toSchoolPlan({ now: ENDS, plan: undefined, timeZone });
    const school = { name: "school", state: "active" } as const;
    const lessons = { name: "schoolAndLessons", state: "active" } as const;

    expect(
      [none, school, lessons].map((plan) => [
        checkPlan(plan, takeAttendance),
        checkPlan(plan, playLesson),
      ]),
    ).toStrictEqual([
      ["absent", "absent"],
      ["open", "absent"],
      ["open", "open"],
    ]);
  });

  it("never stops a school from keeping a child safe", () => {
    const plan = after(60);

    const safety = (["care", "custody", "roles"] as const).map((area) =>
      checkPlan(plan, { action: "change", area, audiences: staff }),
    );

    expect(new Set(safety)).toStrictEqual(new Set(["open"]));
  });
});
