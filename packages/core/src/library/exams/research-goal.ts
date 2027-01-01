import "server-only";
import { type GoalKind, db } from "@zoonk/db";
import { getString, isJsonObject } from "@zoonk/utils/json";
import { findGoalClarifications } from "../../goals/find-goal-clarifications";
import { type GoalClarification, composeGoalWords } from "../../goals/goal-clarifications";
import { isExamIdentityOwed } from "../../view-models/onboarding/onboarding-steps";
import { getReferenceSyllabusNeed } from "../curriculum/goal-curriculum-inputs";
import { toSharedContext } from "../curriculum/shared-graph-prompt";
import { loadAskedExam } from "./asked-exam-entry";
import { readExamJob } from "./exam-job";

export async function getResearchGoal(goalId: string) {
  const goal = await db.query.goals.findFirst({
    columns: {
      contentCountry: true,
      details: true,
      examBlueprintId: true,
      examId: true,
      id: true,
      kind: true,
      language: true,
      onboardingDraftId: true,
      planRevealedAt: true,
      prompt: true,
      title: true,
      userId: true,
    },
    where: { id: goalId },
    with: {
      goalSources: {
        columns: { sourceId: true },
        orderBy: { createdAt: "asc" },
        where: { origin: "upload" },
      },
    },
  });

  if (!goal) {
    return null;
  }

  const { goalSources, onboardingDraftId: _draftId, planRevealedAt, ...rest } = goal;
  const details = isJsonObject(goal.details) ? goal.details : {};

  const isOwed = isExamIdentityOwed({
    details,
    kind: goal.kind,
    planRevealed: planRevealedAt !== null,
  });

  const [askedExam, clarifications] = await Promise.all([
    loadAskedExam(goal),
    findGoalClarifications(goal),
  ]);

  return {
    ...rest,
    awaitingIdentity: isOwed || askedExam !== null,
    clarifications,
    job: readExamJob(goal),
    referenceSyllabi: getReferenceSyllabusNeed(goal),
    uploadIds: goalSources.map((link) => link.sourceId),
  };
}

/** The position decides which notice research reads; the plan's own call keeps it from providers that train. */
function toResearchedExam({ details, title }: { details: unknown; title: string }): string {
  const name = getString(details, "examName")?.trim() || null;
  const position = getString(details, "targetPosition")?.trim();

  return name && position ? `${name}, ${position}` : (name ?? title);
}

/** What the learner typed and answered, after the title onboarding gave it. */
export function toLearnerWords(goal: {
  clarifications: readonly GoalClarification[];
  prompt: string;
  title: string;
}): string {
  return `${goal.title}\n${composeGoalWords(goal)}`;
}

export function toResearchPlanInput(goal: {
  clarifications: readonly GoalClarification[];
  contentCountry: string | null;
  details: unknown;
  kind: GoalKind;
  prompt: string;
  title: string;
  uploadIds: readonly string[];
}): { details: string; goal: string; personal: boolean } {
  const details = isJsonObject(goal.details) ? goal.details : {};
  const ownMaterial = goal.uploadIds.length > 0 || details.materialIntent === "exam";

  if (ownMaterial) {
    return { details: JSON.stringify(details), goal: toLearnerWords(goal), personal: true };
  }

  return {
    details:
      toSharedContext(details, {
        contentCountry: goal.kind === "exam" ? goal.contentCountry : null,
      }) ?? "none",
    goal: goal.kind === "exam" ? toResearchedExam({ details, title: goal.title }) : goal.title,
    personal: false,
  };
}
