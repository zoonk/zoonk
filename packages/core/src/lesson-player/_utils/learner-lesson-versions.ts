import "server-only";
import { type StepVariant } from "@zoonk/db";
import { fitStepMarks } from "../../library/marks/step-marks";
import { safeParseStepContent } from "../../library/steps/contract/step-contract";
import {
  findLearnerVersion,
  loadLearnerField,
  loadLearnerVersions,
} from "../../library/variants/learner-versions";
import {
  type PlayableLibraryLesson,
  type PlayableLibraryStep,
  type PlayableTeachingStepOf,
  type TeachingStepKind,
} from "../playable-lesson";

function withContent<TKind extends TeachingStepKind>({
  step,
  version,
}: {
  step: PlayableTeachingStepOf<TKind>;
  version: StepVariant;
}): PlayableTeachingStepOf<TKind> {
  const parsed = safeParseStepContent(step.kind, version.content);
  return parsed.success ? { ...step, content: parsed.data, image: null } : step;
}

function toSeenStep({
  field,
  step,
  versions,
}: {
  field: string | null;
  step: PlayableLibraryStep;
  versions: readonly StepVariant[];
}): PlayableLibraryStep {
  const version = findLearnerVersion({ field, step, versions });

  if (!version || step.kind !== "challenge") {
    return step;
  }

  const seen = withContent({ step, version });
  return seen.marks ? { ...seen, marks: fitStepMarks({ marks: seen.marks, screen: seen }) } : seen;
}

/** Missing learner versions never block the shared lesson. */
export async function withLearnerLessonVersions({
  lesson,
  userId,
}: {
  lesson: PlayableLibraryLesson;
  userId: string;
}): Promise<PlayableLibraryLesson> {
  const field = await loadLearnerField({ lessonId: lesson.id, userId });

  const versions = await loadLearnerVersions({
    field,
    stepIds: lesson.steps.map((step) => step.id),
  });

  if (versions.length === 0) {
    return lesson;
  }

  return { ...lesson, steps: lesson.steps.map((step) => toSeenStep({ field, step, versions })) };
}
