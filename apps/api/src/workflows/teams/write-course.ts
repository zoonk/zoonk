import { type TeamsJob } from "@zoonk/core/teams/jobs";
import { sleep } from "workflow";
import { repeatUntil } from "../_shared/repeat-until";
import { waitForRun } from "../_shared/run-token";
import { startAnswer } from "../brands/problems/start-answer";
import { settleHoldStep } from "../brands/steps/hold-steps";
import { holdNamedLessonsStep } from "./steps/writing-steps";
import { writeLessons } from "./write-lessons";

/** A company raises its limit, or a new month opens a bill with room. */
const ROOM_WAIT = "6h";
const MAX_ROOM_WAITS = 140;

type CourseJob = Extract<TeamsJob, { job: "writeCourse" }>;

async function nameLessons({ courseId, holdId }: CourseJob): Promise<boolean> {
  try {
    const runId = await startAnswer({
      analytics: holdId ? { holdId } : undefined,
      target: { id: courseId, kind: "team" },
    });

    return await waitForRun(runId);
  } finally {
    if (holdId) {
      await settleHoldStep(holdId);
    }
  }
}

export async function writeCourse(job: CourseJob): Promise<void> {
  if (!(await nameLessons(job))) {
    return;
  }

  const { courseId, payer, requestId } = job;

  await repeatUntil({
    done: (waiting: readonly string[]) => waiting.length === 0,
    run: async () => {
      const { held, waiting } = await holdNamedLessonsStep({ courseId, payer, requestId });
      await writeLessons(held);
      return waiting;
    },
    times: MAX_ROOM_WAITS,
    wait: () => sleep(ROOM_WAIT),
  });
}
