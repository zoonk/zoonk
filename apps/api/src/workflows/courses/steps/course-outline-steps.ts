import {
  type CourseContentWrite,
  collectCourseContentTags,
} from "@zoonk/core/cache/revalidate-course-content";
import { needsLegacyCourseDetails } from "@zoonk/core/library/courses/course-details";
import { isLevelUnfinished } from "@zoonk/core/library/courses/course-levels";
import {
  type BandInput,
  type BandPlan,
  type BandWait,
  type OutlineProvenance,
} from "@zoonk/core/library/curriculum/band-outline";
import {
  claimCourseOutline,
  findUntaughtSkills,
  finishCourseOutline,
  getCourseBandContext,
  getCourseOutlineOwner,
  releaseStaleCourseOutline,
} from "@zoonk/core/library/curriculum/course-outline-state";
import {
  type BandCoverage,
  coverBandSkills,
} from "@zoonk/core/library/curriculum/cover-band-skills";
import {
  type CourseBandNeed,
  type CourseOutlineNeed,
  type CurriculumScope,
  type GoalSkillRef,
} from "@zoonk/core/library/curriculum/curriculum-scope";
import {
  claimNextCourseLevel,
  listCoursesOwingLevels,
  listUntaggedCourseSkills,
} from "@zoonk/core/library/curriculum/owed-course-levels";
import { placeChaptersAfter } from "@zoonk/core/library/curriculum/place-chapters-after";
import {
  listGoalsWaitingOnSkills,
  replanWaitingGoal,
} from "@zoonk/core/library/curriculum/replan-waiting-goals";
import {
  type OutlineChapter,
  type SavedOutlineChapter,
} from "@zoonk/core/library/curriculum/save-outline-chapter";
import { planSkillExtensions } from "@zoonk/core/library/curriculum/skill-extensions";
import { writeOutlineBand } from "@zoonk/core/library/curriculum/write-course-outline";
import {
  type ContentAnalytics,
  toContentAnalytics,
} from "@zoonk/core/library/generation/content-analytics";
import { type CourseOutlineStepName } from "@zoonk/core/library/generation/generation-steps";
import { type WORKFLOW_ERROR_STEP } from "@zoonk/core/workflows/steps";
import { logWarning } from "@zoonk/utils/logger";
import { catchPlanConflict } from "../../_shared/plan-conflict-outcome";
import { type PlanStepOutcome } from "../../_shared/plan-conflict-retry";
import { isRunActive } from "../../_shared/run-activity";
import { progressStep } from "../../_shared/stream-status";
import { saveChapter } from "./save-chapter";
import { saveEarlyChapter } from "./save-early-chapter";

export type CourseOutlineStreamStep = CourseOutlineStepName | typeof WORKFLOW_ERROR_STEP;

export const courseOutlineProgressStep = progressStep<CourseOutlineStreamStep>;

type OutlineContext = {
  analytics?: ContentAnalytics;
  courseId: string;
  scope: CurriculumScope;
  workflowRunId: string;
};

export async function planOutlineBandStep({
  band,
  courseId,
  scope,
}: {
  band: CourseBandNeed;
  courseId: string;
  scope: CurriculumScope;
}): Promise<BandPlan | null> {
  "use step";

  const [untaught, context, extensions] = await Promise.all([
    findUntaughtSkills({
      courseId,
      ownerId: scope.ownerId,
      skillIds: band.skills.map((skill) => skill.id),
      withToolChapters: band.withToolChapters,
    }),
    getCourseBandContext({ courseId, level: band.level }),
    planSkillExtensions({
      courseId,
      extensions: band.extend ?? [],
      readers: scope,
      withToolChapters: band.withToolChapters,
    }),
  ]);

  const extended = extensions.filter((extension) => extension.level === band.level);

  const wantsWholeBand =
    band.skills.length === 0 &&
    !band.extend?.length &&
    isLevelUnfinished({ chapters: context.bandChapters, level: band.level });

  if (untaught.length === 0 && !wantsWholeBand && extended.length === 0) {
    return null;
  }

  return {
    audience: context.audience,
    country: context.country,
    courseTitle: context.title,
    extensions: extended,
    level: band.level,
    material: context.material,
    nextPosition: context.nextPosition,
    otherChapterTitles: context.chapterTitles,
    product: context.product,
    skills: band.skills.filter((skill) => untaught.includes(skill.id)),
    taughtElsewhere: band.skills
      .filter((skill) => !untaught.includes(skill.id))
      .map((skill) => skill.name),
    withoutTools: band.withToolChapters === false,
    writesWholeBand: wantsWholeBand || context.bandChapters === 0,
  };
}

export async function claimCourseOutlineStep(input: { courseId: string; workflowRunId: string }) {
  "use step";

  return collectCourseContentTags(() => claimCourseOutlineWhenFree(input));
}

async function claimCourseOutlineWhenFree(input: { courseId: string; workflowRunId: string }) {
  const claim = await claimCourseOutline(input);
  const ownerId = claim === "running" ? await getCourseOutlineOwner(input.courseId) : null;

  if (!ownerId || (await isRunActive(ownerId))) {
    return claim;
  }

  await releaseStaleCourseOutline({ courseId: input.courseId, staleRunId: ownerId });

  return claimCourseOutline(input);
}

export async function needsLegacyCourseDetailsStep(courseId: string): Promise<boolean> {
  "use step";

  return needsLegacyCourseDetails(courseId);
}

export async function claimNextCourseLevelStep(
  courseId: string,
): Promise<CourseOutlineNeed | null> {
  "use step";

  return claimNextCourseLevel(courseId);
}

export async function listCoursesOwingLevelsStep(): Promise<string[]> {
  "use step";

  return listCoursesOwingLevels();
}

export async function listUntaggedCourseSkillsStep(courseId: string): Promise<string[]> {
  "use step";

  return listUntaggedCourseSkills(courseId);
}

export async function finishCourseOutlineStep(input: {
  courseId: string;
  status: "completed" | "failed";
  workflowRunId: string;
}): Promise<CourseContentWrite<void>> {
  "use step";

  return collectCourseContentTags(() => finishCourseOutline(input));
}

/**
 * A shared band's chapters already teach most of what a new goal's skills ask in other words, so
 * they're tagged with those skills, and only the rest get chapters of their own. A skill's next
 * chapter may be there too, written for another goal's skill on the same topic, so it's written
 * only when none is.
 */
export async function coverBandSkillsStep(
  input: BandInput & BandWait,
): Promise<CourseContentWrite<BandCoverage>> {
  "use step";

  return collectCourseContentTags(() => coverBandSkills(input));
}

export async function writeOutlineBandStep(input: BandInput & BandWait) {
  "use step";
  return writeOutlineBand({ input, saveEarly: saveEarlyChapter });
}

export async function saveOutlineChapterStep({
  analytics,
  chapter,
  courseId,
  goalSkills,
  level,
  position,
  provenance,
  scope,
  workflowRunId,
}: OutlineContext & {
  chapter: OutlineChapter;
  goalSkills: GoalSkillRef[];
  level: CourseBandNeed["level"];
  position: number;
  provenance: OutlineProvenance;
}): Promise<CourseContentWrite<SavedOutlineChapter>> {
  return saveChapter({
    analytics: toContentAnalytics({ analytics, scope, workflowRunId }),
    chapter,
    courseId,
    goalSkills,
    level,
    position,
    provenance,
    scope,
    workflowRunId,
  });
}

export async function placeChaptersAfterStep(
  input: Parameters<typeof placeChaptersAfter>[0],
): Promise<CourseContentWrite<void>> {
  "use step";

  return collectCourseContentTags(() => placeChaptersAfter(input));
}

export async function listWaitingGoalsStep(input: {
  goalIds: string[];
  skillIds: string[];
}): Promise<string[]> {
  "use step";

  return listGoalsWaitingOnSkills(input);
}

export async function replanWaitingGoalStep(
  goalId: string,
): Promise<PlanStepOutcome<number | null>> {
  "use step";

  return catchPlanConflict(() => replanWaitingGoal(goalId));
}

export async function logReplanFailureStep(failure: {
  courseId: string;
  error: string;
  goalIds: string[];
  skillIds: string[];
}): Promise<void> {
  "use step";

  logWarning(
    "[courseOutlineWorkflow] Goals waiting on a band re-plan at their next refresh:",
    failure,
  );
}
