import { type ServiceTier } from "@zoonk/ai/provider-options";
import {
  generateCourseOutline,
  streamCourseOutline,
} from "@zoonk/ai/tasks/curriculum/course-outline";
import { collectCourseContentTags } from "@zoonk/core/cache/revalidate-course-content";
import {
  type EarlyOutlineChapter,
  findEarlyOutlineChapter,
  relabelOutlineRun,
} from "@zoonk/core/library/curriculum/early-outline-chapter";
import { replanGoalsWaitingOnSkills } from "@zoonk/core/library/curriculum/replan-waiting-goals";
import {
  type OutlineChapter,
  saveOutlineChapter,
} from "@zoonk/core/library/curriculum/save-outline-chapter";
import { followWrittenLessons } from "@zoonk/core/lookahead/lessons-ask";
import { safeAsync } from "@zoonk/utils/error";
import { toContentAnalytics } from "../../_shared/content-analytics";
import { deliverCourseContent } from "../../_shared/course-content-notification";
import {
  type BandInput,
  type OutlineProvenance,
  pickChapters,
  toOutlineParams,
} from "./band-outline";

export type BandOutline = {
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
  input,
  serviceTier,
  waitedKey,
}: {
  input: BandInput;
  serviceTier?: ServiceTier;
  waitedKey: string;
}): Promise<BandOutline> {
  const { analytics, courseId, plan, scope, workflowRunId } = input;

  const outline = await streamCourseOutline({
    ...toOutlineParams(input),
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

      // The band's end follows every goal again if this early follow fails.
      for (const goalId of replanned.goalIds) {
        // oxlint-disable-next-line no-await-in-loop -- Bound the day-follow transactions for a popular course.
        await safeAsync(() => followWrittenLessons({ askedAt: null, goalId }));
      }

      const goalIds = [...replanned.goalIds, ...replanned.failedGoalIds];

      return { chapterId: saved.chapterId, goalIds, position };
    },
    serviceTier,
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

export async function writeWaitedBand({
  input,
  serviceTier,
  waitedKey,
}: {
  input: BandInput;
  serviceTier?: ServiceTier;
  waitedKey: string;
}): Promise<BandOutline> {
  const early = await findEarlyOutlineChapter({
    courseId: input.courseId,
    level: input.plan.level,
    nextPosition: input.plan.nextPosition,
  });

  if (!early) {
    return streamWaitedBand({ input, serviceTier, waitedKey });
  }

  const { data, provenance } = await generateCourseOutline({
    ...toOutlineParams(input),
    serviceTier,
  });

  const kept = pickChapters({ outline: data, plan: input.plan });

  return { chapters: withoutWaitedChapter({ chapters: kept, waitedKey }), early, provenance };
}
