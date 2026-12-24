import "server-only";
import { type LessonSpec } from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import { type WrittenLesson } from "@zoonk/ai/tasks/lesson-writer/written-lesson-schema";
import { prisma } from "@zoonk/db";
import { type LessonQualityPhase } from "@zoonk/db/enums";

type Problem = { code?: string; problem: string; screen: number | null; source: "code" | "review" };

export async function recordLessonQualityDecision({
  blocking = [],
  lessonId,
  minor = [],
  phase,
  reviewerRunId,
  writerRunId,
}: {
  blocking?: Problem[];
  lessonId: string;
  minor?: Problem[];
  phase: Exclude<LessonQualityPhase, "practiceLoss">;
  reviewerRunId?: string | null;
  writerRunId?: string;
}): Promise<void> {
  if (!writerRunId) {
    return;
  }

  const shared = await prisma.orm.public.Lesson.where({
    id: lessonId,
    ownerId: null,
    visibility: "public",
  })
    .select("id")
    .first();

  if (!shared) {
    return;
  }

  await prisma.orm.public.LessonQualityDecision.createAndCount(
    [
      {
        blocking,
        lessonId,
        minor,
        outcome: blocking.length === 0 ? "passed" : "needsFix",
        phase,
        reviewerRunId,
        writerRunId,
      },
    ],
    { onConflict: "skip" },
  );
}

export async function recordDraftChecks({
  checked,
  lessonId,
  writerRunId,
  fixed = false,
}: {
  checked: { blocking: Problem[]; minor: Problem[]; reviewerRunId: string | null };
  lessonId: string;
  writerRunId?: string;
  fixed?: boolean;
}) {
  if (!fixed) {
    await recordLessonQualityDecision({
      blocking: checked.blocking.filter((problem) => problem.source === "code"),
      lessonId,
      minor: checked.minor,
      phase: "codeCheck",
      writerRunId,
    });
  }

  if (checked.reviewerRunId) {
    await recordLessonQualityDecision({
      blocking: checked.blocking.filter((problem) => problem.source === "review"),
      lessonId,
      phase: "firstReview",
      reviewerRunId: checked.reviewerRunId,
      writerRunId,
    });
  }
}

type PracticeLoss = {
  screen: number;
  template: string;
  reason: string;
  stage: "plan" | "write" | "repair" | "retrofit";
  action?: string;
  limitation?: string;
  skill?: string;
  part?: number;
};

export function writtenPracticeLosses({
  lesson,
  spec,
  stage,
  fallbackScreens,
  blocking,
}: {
  lesson: WrittenLesson;
  spec: LessonSpec;
  stage: "write" | "repair";
  fallbackScreens?: readonly number[];
  blocking?: Problem[];
}): PracticeLoss[] {
  return lesson.screens.flatMap((screen, index) => {
    const plan = spec.screens[index];

    if (
      !plan?.activityTemplate ||
      (!fallbackScreens?.includes(index) && (screen.kind !== "check" || !screen.practiceGap))
    ) {
      return [];
    }

    const gap = screen.kind === "check" ? screen.practiceGap : undefined;
    const failure = blocking?.find((problem) => problem.screen === index);

    return [
      {
        action: gap?.action ?? plan.brief,
        limitation: gap?.limitation ?? failure?.problem,
        reason: gap ? "missingTool" : (failure?.code ?? "review"),
        screen: index,
        skill: plan.skills.flatMap((i) => spec.skills[i]?.name ?? []).join(", ") || spec.canDo,
        stage,
        template: plan.activityTemplate,
      },
    ];
  });
}

export async function recordPracticeLosses({
  lessonId,
  losses,
  runId,
}: {
  lessonId: string;
  losses: PracticeLoss[];
  runId: string;
}): Promise<void> {
  if (losses.length === 0) {
    return;
  }

  await prisma.orm.public.LessonQualityDecision.createAndCount(
    [
      {
        blocking: losses,
        lessonId,
        minor: [],
        outcome: "needsFix",
        phase: "practiceLoss",
        writerRunId: runId,
      },
    ],
    { onConflict: "skip" },
  );
}
