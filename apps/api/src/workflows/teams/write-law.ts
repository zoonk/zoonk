import { type TeamsJob } from "@zoonk/core/teams/jobs";
import { settle } from "../_shared/workflow-report";
import {
  closeLawStep,
  giveLawStep,
  listWhoGivesLawStep,
  openWrittenLawsStep,
  planNextOfLawStep,
} from "./steps/law-steps";
import { writeNamedLessons } from "./write-named-lessons";

type LawJob = Extract<TeamsJob, { job: "writeLaw" }>;

/** Zoonk pays, so nothing is held and nothing waits for room on a bill. */
const ON_US = { spentOn: "teams-law-course" } as const;

/** Its lessons, then the questions about what they say. One that fails is left for the next ask. */
async function writeWhole(
  courseId: string,
  { organizationId, requestId, trainingId }: LawJob,
): Promise<void> {
  const course = { courseId, organizationId, trainingId };

  const writing = {
    analytics: ON_US,
    courseId,
    payer: { kind: "free" as const, organizationId, trainingId },
    requestId,
  };

  if ((await planNextOfLawStep(course)) === "lessons") {
    await writeNamedLessons(writing);
  }

  if ((await planNextOfLawStep(course)) === "test") {
    await writeNamedLessons(writing);
  }
}

/** To everybody who waited for it, in every company that gave it. */
async function giveToAll(job: LawJob): Promise<void> {
  const waiting = await listWhoGivesLawStep(job);

  await settle(
    "lawCourseGiving",
    waiting.map((company) => giveLawStep(company)),
  );
}

/**
 * A law's course, once for everybody: the language it's made in, then the others, each said from the first one. People
 * get it as soon as one of theirs is whole. Once it ends nobody waits for a language that failed.
 */
export async function writeLaw(job: LawJob): Promise<void> {
  const { courseIds, organizationId, requestId } = job;

  try {
    await courseIds.reduce<Promise<void>>(async (earlier, courseId) => {
      await earlier;
      await writeWhole(courseId, job);
      await openWrittenLawsStep(organizationId);
      await giveToAll(job);
    }, Promise.resolve());
  } finally {
    await closeLawStep({ by: requestId, courseIds, organizationId });
    await giveToAll(job);
  }
}
