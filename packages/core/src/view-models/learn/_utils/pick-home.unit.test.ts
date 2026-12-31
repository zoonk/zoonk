import { describe, expect, it } from "vitest";
import fixtures from "../../../../fixtures/goal-next.json";
import { type GoalStop, goalNextSchema } from "../../../stops/goal-next-contract";
import { pickCover, pickQuietRow } from "./pick-home";

function readStop(): GoalStop {
  const next = goalNextSchema.parse(fixtures["first-block"]);
  const stop = next.status === "study" ? next.block.stops[0] : undefined;

  if (!stop) {
    throw new Error("The fixture has no stop");
  }

  return stop;
}

const STOP = readStop();
const MISTAKES: GoalStop = { ...STOP, kind: "mistakes", lessonId: null, status: "active" };
const GOING = { exam: null, examOver: false, next: STOP, rebuild: null };

function free(remaining: number) {
  return {
    items: [
      {
        availableAt: null,
        dailyLimit: null,
        fairUseDailyLimit: null,
        kind: "lessonStart" as const,
        remaining,
        rollingLimit: 10,
        totalLimit: null,
        usedLast30Days: 10 - remaining,
        usedToday: 0,
        usedTotal: 10 - remaining,
      },
    ],
    tier: "free" as const,
  };
}

const NOTHING: Parameters<typeof pickQuietRow>[0] = {
  allowance: null,
  cover: "stop",
  examChoice: null,
  focusTest: null,
  mistakes: null,
  next: STOP,
  pronunciationDue: false,
  rebuild: null,
  returning: null,
  sourceChange: null,
  uploadRequest: null,
};

describe(pickCover, () => {
  it("puts the exam's days before what's next, and what's next before a rebuild", () => {
    expect(pickCover(GOING)).toBe("stop");
    expect(pickCover({ ...GOING, exam: { stage: "examDay" } })).toBe("examDay");
    expect(pickCover({ ...GOING, exam: { stage: "afterExam" }, examOver: true })).toBe("examOver");
    expect(pickCover({ ...GOING, exam: { stage: "afterExam" } })).toBe("stop");
    expect(pickCover({ ...GOING, rebuild: "preparing" })).toBe("stop");
    expect(pickCover({ ...GOING, next: null, rebuild: "preparing" })).toBe("rebuild");
    expect(pickCover({ ...GOING, next: null })).toBe("finished");
  });
});

describe(pickQuietRow, () => {
  it("offers one thing: a decision, then the mistakes, then a lesson that came back, then the free lessons", () => {
    const all = {
      ...NOTHING,
      allowance: free(2),
      mistakes: MISTAKES,
      returning: STOP,
      sourceChange: "The notice changed.",
    };

    expect(pickQuietRow(NOTHING)).toBeNull();
    expect(pickQuietRow(all)).toStrictEqual({ kind: "sourceChange", stop: null });

    expect(pickQuietRow({ ...all, sourceChange: null })).toStrictEqual({
      kind: "mistakes",
      stop: MISTAKES,
    });

    expect(pickQuietRow({ ...all, mistakes: null, sourceChange: null })).toStrictEqual({
      kind: "returning",
      stop: STOP,
    });

    expect(
      pickQuietRow({ ...all, mistakes: null, returning: null, sourceChange: null }),
    ).toStrictEqual({ kind: "allowance", stop: null });
  });

  it("says nothing of the free lessons with plenty left, or where the held lesson says it", () => {
    const held: GoalStop = {
      ...STOP,
      hold: {
        limit: {
          availableAt: null,
          limit: 10,
          period: "rolling30Days",
          resource: "lessonStart",
          tier: "free",
        },
        status: "limitReached",
      },
    };

    expect(pickQuietRow({ ...NOTHING, allowance: free(4) })).toBeNull();
    expect(pickQuietRow({ ...NOTHING, allowance: free(0), next: held })).toBeNull();
    expect(pickQuietRow({ ...NOTHING, allowance: free(0) })).toMatchObject({ kind: "allowance" });
  });
});
