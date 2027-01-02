import {
  type BandPlan,
  toChapterMoves,
  toChapterPosition,
} from "@zoonk/core/library/curriculum/band-outline";
import { deliverCourseContent } from "../_shared/course-content-notification";
import { trackGenerationFailedStep } from "../_shared/generation-failed-step";
import { type CourseOutlineContext } from "./course-outline-run";
import { lookUpOutlineLaws, nameOutlineLaws } from "./read-outline-laws";
import { replanWaitingGoals } from "./replan-waiting-goals";
import {
  coverBandSkillsStep,
  finishCourseOutlineStep,
  placeChaptersAfterStep,
  saveOutlineChapterStep,
  writeOutlineBandStep,
} from "./steps/course-outline-steps";

async function writeBand({
  context,
  plan: needed,
}: {
  context: CourseOutlineContext;
  plan: BandPlan;
}) {
  const [{ anchors, plan, taughtSkillIds }, named] = await Promise.all([
    deliverCourseContent(coverBandSkillsStep({ ...context, plan: needed })),
    nameOutlineLaws({ context, plan: needed }),
  ]);

  if (taughtSkillIds.length > 0) {
    await replanWaitingGoals({ context, goalIds: [], skillIds: taughtSkillIds });
  }

  // A level asked for whole names no skills: only one whose every skill turned out taught is done.
  const asksForSkills = needed.skills.length > 0 || needed.extensions.length > 0;

  if (asksForSkills && plan.skills.length === 0 && plan.extensions.length === 0) {
    return [];
  }

  const lawSourceIds = await lookUpOutlineLaws({ context, named, plan });

  const { chapters, early, provenance } = await writeOutlineBandStep({
    ...context,
    lawSourceIds,
    plan,
  });

  const skills = [...plan.skills, ...plan.extensions.map((extension) => extension.skill)];

  // oxlint-disable-next-line zoonk/no-silent-catch -- The first failed chapter is rethrown below, once the saved ones keep their place, and fails the run.
  const results = await Promise.allSettled(
    chapters.map(async (chapter, index) => {
      const { chapterId, kept } = await deliverCourseContent(
        saveOutlineChapterStep({
          ...context,
          chapter,
          goalSkills: skills,
          level: plan.level,
          position: toChapterPosition({ early, index, plan }),
          provenance,
        }),
      );

      return { chapterId, kept, skillKeys: chapter.skillKeys };
    }),
  );

  const saved = results.map((result) => (result.status === "fulfilled" ? result.value : null));
  const waited = plan.skills.filter((skill) => skill.id === context.waitedSkillId);

  const inOrder = early
    ? saved.toSpliced(early.position - plan.nextPosition, 0, {
        chapterId: early.chapterId,
        kept: false,
        skillKeys: waited.map((skill) => skill.key),
      })
    : saved;

  const written = inOrder.filter((chapter) => chapter !== null);

  const moves = toChapterMoves({ anchors, plan, written });

  // Chapters already saved, the one learners already have included, keep their place if another fails.
  if (moves.length > 0) {
    await deliverCourseContent(
      placeChaptersAfterStep({ courseId: context.courseId, level: plan.level, moves }),
    );
  }

  const failed = results.find((result) => result.status === "rejected");

  if (failed) {
    throw failed.reason;
  }

  await replanWaitingGoals({
    context,
    goalIds: early?.goalIds ?? [],
    skillIds: skills.map((skill) => skill.id),
  });

  return written.map((chapter) => chapter.chapterId);
}

async function writeBands({
  bands,
  context,
}: {
  bands: readonly BandPlan[];
  context: CourseOutlineContext;
}): Promise<string[]> {
  const written = await Promise.all(bands.map((plan) => writeBand({ context, plan })));
  return written.flat();
}

export async function writeClaimedBands({
  bands,
  context,
}: {
  bands: readonly BandPlan[];
  context: CourseOutlineContext;
}): Promise<string[]> {
  const { analytics, courseId, workflowRunId } = context;

  try {
    const chapterIds = await writeBands({ bands, context });

    await deliverCourseContent(
      finishCourseOutlineStep({ courseId, status: "completed", workflowRunId }),
    );

    return chapterIds;
  } catch (error) {
    await Promise.all([
      deliverCourseContent(finishCourseOutlineStep({ courseId, status: "failed", workflowRunId })),
      trackGenerationFailedStep({ analytics, contentKind: "course", task: "course-outline" }),
    ]);

    throw error;
  } finally {
    await replanWaitingGoals({
      context,
      goalIds: [],
      skillIds: bands.flatMap((plan) => [
        ...plan.skills.map((skill) => skill.id),
        ...plan.extensions.map(({ skill }) => skill.id),
      ]),
    });
  }
}
