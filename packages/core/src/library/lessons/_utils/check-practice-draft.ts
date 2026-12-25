import "server-only";
import { isPlannedActivity } from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import { runLessonQualityGate } from "../../quality/lesson-quality-gate";
import {
  type GateResult,
  type LessonGate,
  type WrittenVersion,
  checkFixedLesson,
} from "./checked-version";
import { keepQuestions } from "./practice-question";

export async function checkPracticeDraft({
  gate,
  version,
  unchanged,
  practiceRead,
}: {
  gate: LessonGate;
  version: WrittenVersion;
  unchanged: GateResult["blocking"] | null;
  practiceRead: Parameters<typeof runLessonQualityGate>[0]["practiceRead"];
}) {
  const { spec } = gate.context;

  if (!unchanged) {
    const checked = await runLessonQualityGate({
      ...gate,
      lesson: version.lesson,
      practiceRead,
      review: "practice",
    });

    return { blocking: checked.blocking, checked, lost: [], reviewed: checked, spec, version };
  }

  const reviewed = await checkFixedLesson({
    fixed: version.lesson,
    gate,
    review: unchanged.length > 0 ? false : "practice",
  });

  const blocking = [...reviewed.blocking, ...unchanged];
  const failed = new Set(blocking.map((issue) => issue.screen));

  const lost = spec.screens.flatMap((screen, index) =>
    isPlannedActivity(screen) && failed.has(index) ? [index] : [],
  );

  const removed = new Set(lost);

  if (
    lost.length === 0 ||
    blocking.some((issue) => issue.screen === null || !removed.has(issue.screen))
  ) {
    return { blocking, checked: { ...reviewed, blocking }, lost: [], reviewed, spec, version };
  }

  const kept = keepQuestions({ removed, spec, version });

  const checked = await checkFixedLesson({
    fixed: kept.version.lesson,
    gate: { ...gate, context: { ...gate.context, spec: kept.spec } },
    review: !reviewed.reviewerRunId,
  });

  return {
    ...kept,
    blocking,
    checked: { ...checked, reviewerRunId: checked.reviewerRunId ?? reviewed.reviewerRunId },
    lost,
    reviewed: reviewed.reviewerRunId ? reviewed : checked,
  };
}
