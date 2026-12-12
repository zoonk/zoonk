import "server-only";
import { type ServiceTier, chooseServiceTier } from "@zoonk/ai/provider-options";
import {
  type CourseOutlineParams,
  generateCourseOutline,
  streamCourseOutline,
} from "@zoonk/ai/tasks/curriculum/course-outline";
import { UnusableOutputError } from "@zoonk/ai/unusable-output";
import {
  type CourseContentWrite,
  collectCourseContentTags,
} from "../../cache/revalidate-course-content";
import { toContentAnalytics } from "../generation/content-analytics";
import { type WhatsNew } from "../products/release-advance";
import { loadWhatsNewOutline } from "../products/whats-new-chapter";
import {
  type BandInput,
  type BandWait,
  type OutlineProvenance,
  getBandTier,
  pickChapters,
  toOutlineParams,
} from "./band-outline";
import { type GoalSkillRef } from "./curriculum-scope";
import {
  type EarlyOutlineChapter,
  findEarlyOutlineChapter,
  relabelOutlineRun,
} from "./early-outline-chapter";
import { replanGoalsWaitingOnSkills } from "./replan-waiting-goals";
import { type OutlineChapter, saveOutlineChapter } from "./save-outline-chapter";

type BandDraft = { input: BandInput; serviceTier?: ServiceTier };

type ReleaseDraft = {
  course: Awaited<ReturnType<typeof loadWhatsNewOutline>>;
  skills: GoalSkillRef[];
  whatsNew: WhatsNew;
  workflowRunId: string;
};

function outlineParams(request: BandDraft | ReleaseDraft): CourseOutlineParams {
  if ("input" in request) {
    return { ...toOutlineParams(request.input), serviceTier: request.serviceTier };
  }

  const { course, skills, whatsNew, workflowRunId } = request;

  return {
    analytics: toContentAnalytics({ scope: { ownerId: null }, workflowRunId }),
    country: course.country,
    courseTitle: course.courseTitle,
    language: course.language,
    level: whatsNew.level,
    otherLevelChapters: course.chapterTitles,
    practitioner: course.audience === "practitioner",
    requiredSkills: skills,
    serviceTier: chooseServiceTier({ wait: "later" }),
    whatsNew: whatsNew.title,
  };
}

async function draftOutline(request: BandDraft | ReleaseDraft) {
  const { data, provenance } = await generateCourseOutline(outlineParams(request));

  return {
    chapters:
      "input" in request
        ? pickChapters({ outline: data, plan: request.input.plan })
        : data.chapters,
    provenance,
  };
}

/** Code keeps the one chapter, under the title and skills the comparison gave it. */
export async function outlineWhatsNewChapter({
  courseId,
  skills,
  whatsNew,
  workflowRunId,
}: {
  courseId: string;
  skills: GoalSkillRef[];
  whatsNew: WhatsNew;
  workflowRunId: string;
}) {
  const course = await loadWhatsNewOutline(courseId);

  const {
    chapters: [chapter],
    provenance,
  } = await draftOutline({ course, skills, whatsNew, workflowRunId });

  if (!chapter || chapter.lessons.length === 0) {
    throw new UnusableOutputError(
      `The outline for course ${courseId} has no "What's new" chapter.`,
    );
  }

  return {
    chapter: { ...chapter, skillKeys: skills.map((skill) => skill.key), title: whatsNew.title },
    provenance,
  };
}

type DeliverContent = <T>(write: Promise<CourseContentWrite<T>>) => Promise<T>;

export async function writeOutlineBand({
  deliverCourseContent,
  input: { background, waitedSkillId, ...input },
}: {
  deliverCourseContent: DeliverContent;
  input: BandInput & BandWait;
}): Promise<BandOutline> {
  const waitedKey =
    input.plan.extensions.length === 0
      ? input.plan.skills.find((skill) => skill.id === waitedSkillId)?.key
      : undefined;

  const serviceTier = getBandTier({ background, plan: input.plan, waitedSkillId });

  const early = waitedKey
    ? await findEarlyOutlineChapter({
        courseId: input.courseId,
        level: input.plan.level,
        nextPosition: input.plan.nextPosition,
      })
    : null;

  if (waitedKey && !early) {
    return streamWaitedBand({ deliverCourseContent, input, serviceTier, waitedKey });
  }

  const { chapters: kept, provenance } = await draftOutline({ input, serviceTier });

  return {
    chapters: waitedKey ? withoutWaitedChapter({ chapters: kept, waitedKey }) : kept,
    early,
    provenance,
  };
}

type BandOutline = {
  chapters: OutlineChapter[];
  /** Saved while the rest was written, so it's not in `chapters`. */
  early: EarlyOutlineChapter | null;
  provenance: OutlineProvenance;
};

function withoutWaitedChapter({
  chapters,
  waitedKey,
}: {
  chapters: OutlineChapter[];
  waitedKey: string;
}): OutlineChapter[] {
  const waited = chapters.findIndex((chapter) => chapter.skillKeys.includes(waitedKey));
  return chapters.filter((_, index) => index !== waited);
}

async function streamWaitedBand({
  deliverCourseContent,
  input,
  serviceTier,
  waitedKey,
}: {
  deliverCourseContent: DeliverContent;
  input: BandInput;
  serviceTier?: ServiceTier;
  waitedKey: string;
}): Promise<BandOutline> {
  const { analytics, courseId, plan, scope, workflowRunId } = input;

  const outline = await streamCourseOutline({
    ...outlineParams({ input, serviceTier }),
    isEarlyChapter: (chapter) => chapter.skillKeys.includes(waitedKey),
    saveEarlyChapter: async ({ before, chapter, provenance }) => {
      const kept = pickChapters({ outline: { chapters: before, uncoveredSkillKeys: [] }, plan });
      const position = plan.nextPosition + kept.length;

      const saved = await deliverCourseContent(
        collectCourseContentTags(() =>
          saveOutlineChapter({
            analytics: toContentAnalytics({ analytics, scope, workflowRunId }),
            chapter,
            courseId,
            goalSkills: plan.skills,
            level: plan.level,
            position,
            provenance,
            scope,
            workflowRunId,
          }),
        ),
      );

      const replanned = await replanGoalsWaitingOnSkills({
        goalIds: analytics?.goalId ? [analytics.goalId] : [],
        skillIds: plan.skills
          .filter((skill) => chapter.skillKeys.includes(skill.key))
          .map((skill) => skill.id),
      });

      const goalIds = [...replanned.goalIds, ...replanned.failedGoalIds];

      return { chapterId: saved.chapterId, goalIds, position };
    },
  });

  if (outline.early && outline.provenance.model !== outline.provenance.requestedModel) {
    await relabelOutlineRun({ model: outline.provenance.model, runId: outline.provenance.runId });
  }

  const kept = pickChapters({ outline: outline.data, plan });

  return {
    chapters: outline.early ? withoutWaitedChapter({ chapters: kept, waitedKey }) : kept,
    early: outline.early,
    provenance: outline.provenance,
  };
}
