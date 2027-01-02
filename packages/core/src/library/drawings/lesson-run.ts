import "server-only";
import { type ServiceTier } from "@zoonk/ai/provider-options";
import { type LessonBrief } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-prompt";
import { type DrawnCallContext } from "@zoonk/ai/tasks/drawn-lesson/run-drawn-call";
import { type LessonAnalytics } from "../lessons/_utils/checked-version";
import { loadLessonWritingInputs, toWritingContext } from "../lessons/_utils/lesson-writing-inputs";

/** What everybody who works on a lesson starts from, whether it's drawn or practiced on a tool. */
export type LessonRun = DrawnCallContext & {
  brief: LessonBrief;
  /** The learner's own pages, when the lesson is built from them. */
  material?: string;
  sources?: string;
  usedSituations?: string[];
};

/** Internal workflow bridge: what a lesson is made from once its brief is planned. Null for one planned screen by screen. */
export async function loadLessonRun({
  analytics,
  lessonId,
  serviceTier,
  workflowRunId,
}: {
  analytics?: LessonAnalytics;
  lessonId: string;
  serviceTier?: ServiceTier;
  workflowRunId: string;
}): Promise<LessonRun | null> {
  const state = await loadLessonWritingInputs({ lessonId, workflowRunId });
  const brief = state.status === "ready" ? state.inputs.spec.brief : undefined;

  if (state.status !== "ready" || !brief) {
    return null;
  }

  const { inputs } = state;

  const {
    chapterLessons,
    country,
    courseTitle,
    exams,
    fromSchoolFile,
    isShared,
    language,
    level,
    spec,
    stage,
  } = inputs;

  const { material, sources, usedSituations } = toWritingContext(inputs);

  return {
    analytics: { contentScope: "shared", traceId: workflowRunId, ...analytics },
    brief: {
      chapterLessons,
      country,
      courseTitle,
      curriculum: spec.curriculum,
      exams,
      fromSchoolFile,
      ...brief,
      houseWords: inputs.houseWords,
      language,
      level,
      ownPictures: isShared,
      stage,
      title: spec.title,
      writtenAnswers: inputs.shortAnswers,
    },
    libraryInput: isShared,
    serviceTier,
    ...(material && { material }),
    ...(sources && { sources }),
    ...(usedSituations && { usedSituations: [...usedSituations] }),
  };
}
