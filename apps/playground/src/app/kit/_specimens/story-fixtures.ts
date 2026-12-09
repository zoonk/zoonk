import { type LessonLimit } from "@zoonk/learn/_components/help-limit-notice";
import { type StoryMoment } from "@zoonk/learn/session/session-types";
import { readGoalNext } from "./next-fixtures";

export const GOAL_ID = "5b1c8f0e-6c1d-4a51-9f7e-1d2f3a4b5c6d";

const MONTH_LIMIT: LessonLimit = {
  availableAt: "2026-12-14T12:00:00.000Z",
  period: "rolling30Days",
  status: "limitReached",
  tier: "free",
};

export type Availability = NonNullable<StoryMoment["held"]>;

export const HELD: Availability = {
  limit: {
    availableAt: MONTH_LIMIT.availableAt ?? null,
    limit: 10,
    period: "rolling30Days",
    resource: "lessonStart",
    tier: "free",
  },
  status: "limitReached",
};

/** What a finished task's result says comes next; null for a goal with nothing ready. */
export function moment({
  held = null,
  next,
}: {
  held?: Availability | null;
  next: string | null;
}): StoryMoment {
  return {
    alternativePosition: null,
    blocks: [],
    finishedChapterId: null,
    goalId: GOAL_ID,
    goalNext: (next && readGoalNext(next)) || undefined,
    held,
    localDate: "2026-12-10",
    minutes: { dailyGoal: 0, done: 0, left: 0, planned: 0 },
    next: null,
    sessionBar: { completed: 0, total: 0 },
    sessionCompleted: false,
    sessionId: "7c2d9a1f-7d2e-4b62-8a8f-2e3a4b5c6d7e",
  };
}
