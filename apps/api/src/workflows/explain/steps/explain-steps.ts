import { createStepStream } from "@/workflows/_shared/stream-status";
import { classifyCourseIntent } from "@zoonk/ai/tasks/courses/course-intent";
import { classifyQuestionGenerality } from "@zoonk/ai/tasks/explain/question-generality";
import {
  type QuickExplanation,
  generateQuickExplanation,
} from "@zoonk/ai/tasks/explain/quick-explanation";
import { findOrCreateGoalCourse } from "@zoonk/core/library/curriculum/find-or-create-goal-course";
import {
  type ExplainGoal,
  declineExplanation,
  loadExplainGoal,
} from "@zoonk/core/library/explanations/explain-goal";
import {
  type ExplanationStep,
  toExplanationSteps,
} from "@zoonk/core/library/explanations/explanation-steps";
import {
  type SavedExplanation,
  findExplanationGoFurther,
  findExplanationLesson,
  linkExplanationToGoal,
  linkGoFurtherCourse,
  saveExplanationLesson,
} from "@zoonk/core/library/explanations/save-explanation";
import { resolveLibraryIdentity } from "@zoonk/core/library/identity/resolve-library-identity";
import { createSkill } from "@zoonk/core/library/skills/create-skill";
import { loadOwnMaterialText } from "@zoonk/core/library/sources/own-material-text";
import { scopeIdentityKey } from "@zoonk/utils/identity-key";
import { type ContentAnalytics, toContentAnalytics } from "../../_shared/content-analytics";
import { type ExplanationStreamStep } from "./explain-progress-step";

type ExplanationProvenance = Awaited<ReturnType<typeof generateQuickExplanation>>["provenance"];

type RunScope = { analytics?: ContentAnalytics; workflowRunId: string };

export type QuestionSkill =
  | { existingLessonId: string | null; kind: "existing"; skillId: string }
  | { identityKey: string; kind: "new" };

export async function loadExplainGoalStep(goalId: string): Promise<ExplainGoal | null> {
  "use step";

  return loadExplainGoal(goalId);
}

export async function classifyQuestionStep({ goal }: { goal: ExplainGoal }): Promise<boolean> {
  "use step";

  await using stream = createStepStream<ExplanationStreamStep>();
  await stream.status({ entityId: goal.id, status: "started", step: "classifyQuestion" });

  const { isGeneral } = await classifyQuestionGenerality({
    analytics: { contentScope: "personal", distinctId: goal.userId, goalId: goal.id },
    question: goal.question,
  });

  await stream.status({ entityId: goal.id, status: "completed", step: "classifyQuestion" });
  // The write starts next, unawaited: an explanation reused from before ends the stream while it may
  // still be starting, so it never writes to the stream itself.
  await stream.status({ entityId: goal.id, status: "started", step: "writeExplanation" });

  return isGeneral;
}

/** The same check a goal's words get on `/start`, for a question sent straight to an explanation. */
export async function isUnsafeQuestionStep({ goal }: { goal: ExplainGoal }): Promise<boolean> {
  "use step";

  const intent = await classifyCourseIntent({
    analytics: { contentScope: "personal", distinctId: goal.userId, goalId: goal.id },
    prompt: goal.question,
  });

  return intent.data.intent === "unsafe";
}

/** Saved on the question, so its page says why nothing was written and a retry asks no model. */
export async function declineQuestionStep(goalId: string): Promise<void> {
  "use step";

  await declineExplanation(goalId);
}

export async function resolveQuestionSkillStep({
  analytics,
  goal,
  ownerId,
  workflowRunId,
}: RunScope & { goal: ExplainGoal; ownerId: string | null }): Promise<QuestionSkill> {
  "use step";

  await using stream = createStepStream<ExplanationStreamStep>();
  await stream.status({ entityId: goal.id, status: "started", step: "findExplanation" });

  const skill = await findQuestionSkill({ analytics, goal, ownerId, workflowRunId });

  await stream.status({ entityId: goal.id, status: "completed", step: "findExplanation" });

  return skill;
}

async function findQuestionSkill({
  analytics,
  goal,
  ownerId,
  workflowRunId,
}: RunScope & { goal: ExplainGoal; ownerId: string | null }): Promise<QuestionSkill> {
  const scope = { language: goal.language, ownerId, targetLanguage: null };

  const request = {
    ...scope,
    description: goal.question,
    goal: null,
    kind: "skill" as const,
    name: goal.question,
  };

  const resolution = await resolveLibraryIdentity({
    analytics: toContentAnalytics({ analytics, scope, workflowRunId }),
    request,
  });

  if (resolution.kind === "existing") {
    const existingLessonId = await findExplanationLesson({ ownerId, skillId: resolution.id });
    return { existingLessonId, kind: "existing", skillId: resolution.id };
  }

  return { identityKey: resolution.identityKey, kind: "new" };
}

/**
 * A question about the learner's own material is never shared or matched with anyone's
 * explanation: its skill is the goal's own, so a second photo never reuses the first one's answer.
 */
export async function startGroundedExplanationStep({
  goal,
}: {
  goal: ExplainGoal;
}): Promise<QuestionSkill> {
  "use step";

  await using stream = createStepStream<ExplanationStreamStep>();
  await stream.status({ entityId: goal.id, status: "started", step: "writeExplanation" });

  return {
    identityKey: scopeIdentityKey({ key: `explain:${goal.id}`, ownerId: goal.userId }),
    kind: "new",
  };
}

export async function writeExplanationStep({
  analytics,
  goal,
  ownerId,
  workflowRunId,
}: RunScope & { goal: ExplainGoal; ownerId: string | null }): Promise<{
  explanation: QuickExplanation;
  problems: string[];
  provenance: ExplanationProvenance;
  steps: ExplanationStep[];
}> {
  "use step";

  const material =
    goal.sourceIds.length > 0
      ? await loadOwnMaterialText({ query: goal.question, sourceIds: goal.sourceIds })
      : null;

  const { data, provenance } = await generateQuickExplanation({
    analytics: toContentAnalytics({ analytics, scope: { ownerId }, workflowRunId }),
    country: goal.country,
    language: goal.language,
    material,
    question: goal.question,
  });

  const { problems, steps } = toExplanationSteps(data);

  return { explanation: data, problems, provenance, steps };
}

async function createQuestionSkill({
  explanation,
  goal,
  identityKey,
  provenance,
  scope,
}: {
  explanation: QuickExplanation;
  goal: ExplainGoal;
  identityKey: string;
  provenance: ExplanationProvenance;
  scope: { language: string; ownerId: string | null };
}): Promise<string> {
  // A shared skill never carries the asker's own words.
  const created = await createSkill({
    ...scope,
    description: explanation.title,
    example: null,
    identityKey,
    level: "overview",
    name: scope.ownerId ? goal.question : explanation.title,
    provenance,
    targetLanguage: null,
  });

  return created.skill.id;
}

/**
 * A new question skill is created here, not when it's resolved, so a question nobody answered
 * never leaves a skill without its explanation behind.
 */
export async function saveExplanationStep({
  explanation,
  goal,
  ownerId,
  provenance,
  skill,
  steps,
  workflowRunId,
}: {
  explanation: QuickExplanation;
  goal: ExplainGoal;
  ownerId: string | null;
  provenance: ExplanationProvenance;
  skill: QuestionSkill;
  steps: ExplanationStep[];
  workflowRunId: string;
}): Promise<SavedExplanation & { skillId: string }> {
  "use step";

  const scope = { language: goal.language, ownerId };

  const skillId =
    skill.kind === "existing"
      ? skill.skillId
      : await createQuestionSkill({
          explanation,
          goal,
          identityKey: skill.identityKey,
          provenance,
          scope,
        });

  const saved = await saveExplanationLesson({
    explanation,
    provenance,
    scope,
    skillId,
    steps,
    workflowRunId,
  });

  await linkExplanationToGoal({
    courseId: null,
    goalId: goal.id,
    relatedQuestions: explanation.goFurther.relatedQuestions,
    skill: { id: skillId, name: goal.question },
    title: explanation.title,
  });

  await using stream = createStepStream<ExplanationStreamStep>();
  await stream.status({ entityId: goal.id, status: "completed", step: "writeExplanation" });

  return { ...saved, skillId };
}

export async function findGoFurtherCourseStep({
  language,
  provenance,
  title,
}: {
  language: string;
  provenance: ExplanationProvenance;
  title: string;
}): Promise<{ courseId: string; created: boolean } | null> {
  "use step";

  if (!title.trim()) {
    return null;
  }

  const { course, created } = await findOrCreateGoalCourse({
    format: "core",
    provenance,
    scope: { language, ownerId: null, targetLanguage: null },
    title: title.trim(),
  });

  return { courseId: course.id, created };
}

export async function linkExplanationToGoalStep(
  input: Parameters<typeof linkExplanationToGoal>[0],
): Promise<void> {
  "use step";

  await linkExplanationToGoal(input);
}

export async function linkGoFurtherCourseStep(
  input: Parameters<typeof linkGoFurtherCourse>[0],
): Promise<void> {
  "use step";

  await linkGoFurtherCourse(input);
}

export async function findExplanationGoFurtherStep(lessonId: string) {
  "use step";

  return findExplanationGoFurther(lessonId);
}
