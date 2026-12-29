import {
  type CourseContentWrite,
  collectCourseContentTags,
} from "@zoonk/core/cache/revalidate-course-content";
import { finishCourseOutline } from "@zoonk/core/library/curriculum/course-outline-state";
import {
  type BandRewrite,
  loadBandRewrite,
} from "@zoonk/core/library/curriculum/language-bands/band-inputs";
import {
  listOldLanguageBands,
  listPlansBehindCourse,
} from "@zoonk/core/library/curriculum/language-bands/old-bands";
import { placeBand } from "@zoonk/core/library/curriculum/language-bands/place-band";
import { relayPlan } from "@zoonk/core/library/curriculum/language-bands/relay-plan";
import {
  deleteUnplacedBands,
  saveBand,
} from "@zoonk/core/library/curriculum/language-bands/save-band";
import {
  matchOldChapters,
  writeBand,
} from "@zoonk/core/library/curriculum/language-bands/write-band";
import { type CourseLevel } from "@zoonk/db";
import { catchPlanConflict } from "../../_shared/plan-conflict-outcome";
import { type PlanStepOutcome } from "../../_shared/plan-conflict-retry";

export type CourseBands = { courseId: string; levels: CourseLevel[] };

function groupByCourse(bands: readonly { courseId: string; level: CourseLevel }[]): CourseBands[] {
  return [...Map.groupBy(bands, (band) => band.courseId)].map(([courseId, own]) => ({
    courseId,
    levels: own.map((band) => band.level),
  }));
}

/** The bands learners are on, then the rest, each course's together so its bands go in turn. */
export async function listBandsToRewriteStep(): Promise<CourseBands[]> {
  "use step";

  const bands = (await listOldLanguageBands()).filter((band) => !band.forExam);

  return [
    ...groupByCourse(bands.filter((band) => band.plans > 0)),
    ...groupByCourse(bands.filter((band) => band.plans === 0)),
  ];
}

export async function deleteUnplacedBandsStep(courseId: string): Promise<void> {
  "use step";

  await deleteUnplacedBands(courseId);
}

export async function loadBandRewriteStep(input: {
  courseId: string;
  level: CourseLevel;
}): Promise<BandRewrite | null> {
  "use step";

  return loadBandRewrite(input);
}

export async function writeBandStep(input: Parameters<typeof writeBand>[0]) {
  "use step";

  return writeBand(input);
}

export async function matchOldChaptersStep(input: Parameters<typeof matchOldChapters>[0]) {
  "use step";

  return matchOldChapters(input);
}

export async function saveBandStep(input: Parameters<typeof saveBand>[0]) {
  "use step";

  return saveBand(input);
}

export async function placeBandStep(
  input: Parameters<typeof placeBand>[0],
): Promise<CourseContentWrite<void>> {
  "use step";

  return collectCourseContentTags(() => placeBand(input));
}

/** The course's own outline was never at stake, so it's whole again whatever became of the run. */
export async function releaseCourseStep(input: {
  courseId: string;
  workflowRunId: string;
}): Promise<CourseContentWrite<void>> {
  "use step";

  return collectCourseContentTags(() => finishCourseOutline({ ...input, status: "completed" }));
}

export async function listPlansBehindStep(courseId?: string): Promise<string[]> {
  "use step";

  return listPlansBehindCourse(courseId);
}

export async function relayPlanStep(goalId: string): Promise<PlanStepOutcome<void>> {
  "use step";

  return catchPlanConflict(() => relayPlan(goalId));
}
