import { type CallWait, chooseServiceTier } from "@zoonk/ai/provider-options";
import { generateCourseOutline } from "@zoonk/ai/tasks/curriculum/course-outline";
import { findTeachingChapters } from "@zoonk/ai/tasks/curriculum/teaching-chapters";
import {
  type CourseContentWrite,
  collectCourseContentTags,
} from "@zoonk/core/cache/revalidate-course-content";
import {
  claimCourseOutline,
  findUntaughtSkills,
  finishCourseOutline,
  getCourseBandContext,
  getCourseOutlineOwner,
  needsLegacyCourseDetails,
  releaseStaleCourseOutline,
} from "@zoonk/core/library/curriculum/course-outline-state";
import {
  type CourseBandNeed,
  type CurriculumScope,
  type GoalSkillRef,
} from "@zoonk/core/library/curriculum/curriculum-scope";
import { placeChaptersAfter } from "@zoonk/core/library/curriculum/place-chapters-after";
import {
  listGoalsWaitingOnSkills,
  replanWaitingGoal,
} from "@zoonk/core/library/curriculum/replan-waiting-goals";
import {
  type OutlineChapter,
  type SavedOutlineChapter,
  saveOutlineChapter,
} from "@zoonk/core/library/curriculum/save-outline-chapter";
import { planSkillExtensions } from "@zoonk/core/library/curriculum/skill-extensions";
import {
  keepToOneSubject,
  loadBandChapters,
  tagTeachingChapters,
} from "@zoonk/core/library/curriculum/teaching-chapters";
import { type CourseOutlineStepName } from "@zoonk/core/library/generation/generation-steps";
import { type WORKFLOW_ERROR_STEP } from "@zoonk/core/workflows/steps";
import { logError } from "@zoonk/utils/logger";
import { type ContentAnalytics, toContentAnalytics } from "../../_shared/content-analytics";
import { catchPlanConflict } from "../../_shared/plan-conflict-outcome";
import { type PlanStepOutcome } from "../../_shared/plan-conflict-retry";
import { isRunActive } from "../../_shared/run-activity";
import { progressStep } from "../../_shared/stream-status";
import {
  type BandAnchors,
  type BandInput,
  type BandPlan,
  type OutlineProvenance,
  pickChapters,
  toOutlineParams,
} from "./band-outline";
import { type BandOutline, writeWaitedBand } from "./waited-band-outline";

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
      ownerId: scope.ownerId,
      withToolChapters: band.withToolChapters,
    }),
  ]);

  const extended = extensions.filter((extension) => extension.level === band.level);

  const wantsWholeBand =
    band.skills.length === 0 && !band.extend?.length && context.nextPosition === 0;

  if (untaught.length === 0 && !wantsWholeBand && extended.length === 0) {
    return null;
  }

  return {
    audience: context.audience,
    country: context.country,
    courseTitle: context.title,
    extensions: extended,
    isNewBand: context.nextPosition === 0,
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

export async function finishCourseOutlineStep(input: {
  courseId: string;
  status: "completed" | "failed";
  workflowRunId: string;
}): Promise<CourseContentWrite<void>> {
  "use step";

  return collectCourseContentTags(() => finishCourseOutline(input));
}

function getBandWait({ background, waited }: { background?: boolean; waited: boolean }): CallWait {
  if (waited) {
    return "learner";
  }

  return background ? "later" : "soon";
}

type BandWait = { background?: boolean; waitedSkillId?: string };

function getBandTier({ background, plan, waitedSkillId }: BandWait & Pick<BandInput, "plan">) {
  return chooseServiceTier({
    wait: getBandWait({
      background,
      waited: plan.skills.some((skill) => skill.id === waitedSkillId),
    }),
  });
}

type BandCoverage = { anchors: BandAnchors; plan: BandPlan; taughtSkillIds: string[] };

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

async function coverBandSkills({
  background,
  waitedSkillId,
  ...input
}: BandInput & BandWait): Promise<BandCoverage> {
  const { analytics, courseId, plan, scope, skillAreas, workflowRunId } = input;

  const asked = [...plan.skills, ...plan.extensions.map((extension) => extension.skill)];

  if (plan.isNewBand || scope.ownerId || asked.length === 0) {
    return { anchors: {}, plan, taughtSkillIds: [] };
  }

  const chapters = await loadBandChapters({
    courseId,
    level: plan.level,
    ownerId: null,
    withToolChapters: !plan.withoutTools,
  });

  const numbers = new Map(chapters.map((chapter, index) => [chapter.chapterId, index + 1]));

  const { data } = await findTeachingChapters({
    analytics: toContentAnalytics({ analytics, scope, workflowRunId }),
    chapters: chapters.map(({ lessons, title }) => ({ lessons, title })),
    courseTitle: plan.courseTitle,
    exam: Boolean(scope.exams?.length),
    language: scope.language,
    level: plan.level,
    serviceTier: getBandTier({ background, plan, waitedSkillId }),
    skills: [
      ...plan.skills.map(({ description, key, name }) => ({ description, key, name })),
      ...plan.extensions.map(({ chapters: taught, skill }) => ({
        description: skill.description,
        key: skill.key,
        name: skill.name,
        taughtIn: taught.flatMap((chapter) => numbers.get(chapter.chapterId) ?? []),
      })),
    ],
  });

  const chapterAt = (number: number | null) =>
    number === null ? null : (chapters[number - 1]?.chapterId ?? null);

  const answers = new Map(data.map((answer) => [answer.key, answer]));

  const found = asked.flatMap((skill) => {
    const chapterId = chapterAt(answers.get(skill.key)?.chapter ?? null);
    return chapterId ? [{ chapterId, skill }] : [];
  });

  const teaching = keepToOneSubject({ chapters, scope, skillAreas, teaching: found });

  await tagTeachingChapters({
    courseId,
    tags: [...Map.groupBy(teaching, (entry) => entry.chapterId)].map(([chapterId, entries]) => ({
      chapterId,
      skillIds: entries.map((entry) => entry.skill.id),
    })),
  });

  const taught = new Set(teaching.map((entry) => entry.skill.id));
  const untaught = plan.skills.filter((skill) => !taught.has(skill.id));

  return {
    anchors: Object.fromEntries(
      untaught.map((skill) => [skill.key, chapterAt(answers.get(skill.key)?.after ?? null)]),
    ),
    plan: {
      ...plan,
      extensions: plan.extensions.filter((extension) => !taught.has(extension.skill.id)),
      skills: untaught,
      taughtElsewhere: [...plan.taughtElsewhere, ...teaching.map((entry) => entry.skill.name)],
    },
    taughtSkillIds: [...taught],
  };
}

export async function writeOutlineBandStep({
  background,
  waitedSkillId,
  ...input
}: BandInput & BandWait): Promise<BandOutline> {
  "use step";

  const waitedKey = input.plan.skills.find((skill) => skill.id === waitedSkillId)?.key;
  const serviceTier = getBandTier({ background, plan: input.plan, waitedSkillId });

  if (waitedKey && input.plan.extensions.length === 0) {
    return writeWaitedBand({ input, serviceTier, waitedKey });
  }

  const { data, provenance } = await generateCourseOutline({
    ...toOutlineParams(input),
    serviceTier,
  });

  return { chapters: pickChapters({ outline: data, plan: input.plan }), early: null, provenance };
}

/** One chapter per step, so a chapter that fails retries alone. */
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
  "use step";

  return collectCourseContentTags(() =>
    saveOutlineChapter({
      analytics: toContentAnalytics({ analytics, scope, workflowRunId }),
      chapter,
      courseId,
      goalSkills,
      level,
      position,
      provenance,
      scope,
      workflowRunId,
    }),
  );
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

  logError("[courseOutlineWorkflow] Goals waiting on a band couldn't take its lessons:", failure);
}
