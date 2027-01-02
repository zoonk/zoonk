import { type TeamsJob } from "@zoonk/core/teams/jobs";
import { deliverCourseContent } from "../_shared/course-content-notification";
import { planTestOfLawStep, settleLawsAfterStep, takeNextOfLawStep } from "./steps/law-steps";
import { writeNamedLessons } from "./write-named-lessons";

/** Zoonk pays, so nothing is held and nothing waits for room on a bill. */
const ON_US = { spentOn: "teams-law-course" } as const;

type Next = NonNullable<Awaited<ReturnType<typeof takeNextOfLawStep>>>;

/** Everything that's missing once, then the questions its first language has only now. One that fails is left for the next ask. */
async function writeWhole(next: Next): Promise<void> {
  const { courseId, organizationId, requestId, trainingId } = next;

  const writing = {
    analytics: ON_US,
    courseId,
    payer: { kind: "free" as const, organizationId, trainingId },
    requestId,
  };

  await planTestOfLawStep(next);
  await writeNamedLessons(writing);
  await planTestOfLawStep(next);
  await writeNamedLessons({ ...writing, isResumed: true });
}

/**
 * A law's course, once for everybody: the language it's made in, then the others, each said from the first one. One
 * somebody asks for meanwhile is written by this run too. As each one ends, whoever waited for it is given the course.
 */
export async function writeLaw(job: Extract<TeamsJob, { job: "writeLaw" }>): Promise<void> {
  const next = await takeNextOfLawStep(job);

  if (!next) {
    return;
  }

  try {
    await writeWhole(next);
  } finally {
    await deliverCourseContent(settleLawsAfterStep(next.requestId));
    await writeLaw(job);
  }
}
