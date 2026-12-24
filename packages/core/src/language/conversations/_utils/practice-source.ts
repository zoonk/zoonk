import "server-only";
import { listOf, prisma } from "@zoonk/db";
import { isCefrLevel } from "@zoonk/utils/cefr";
import { getLearnerScope } from "../../../learner/_utils/learner-scope";
import { readAdmittedActiveGoal } from "../../../learner/facts/learning-profile";
import { libraryRowsVisibleTo } from "../../../library/_utils/library-visibility";
import { findLearnerLanguageGoal } from "../../_utils/language-goal";
import { type CallSource } from "../call-page-contract";
import { type CallWriting } from "../call-writing-contract";
import { conversationScenarioSchema } from "../conversation-contract";
import { getSpeakingLevel } from "./conversation-goal";
import { toScenarioUnit } from "./conversation-scenario";
import { findSavedScenario, getScenarioRegion } from "./unit-scenario";

type PracticeRequest = {
  chapterId?: string;
  goalId?: string;
  scenarioId?: string;
  kind: CallSource["kind"];
};

export async function personalGoal({ goalId, userId }: { goalId: string; userId: string }) {
  const goal = await prisma.orm.public.Goal.where({ id: goalId, kind: "language", userId }).first();
  return goal?.targetLanguage ? { ...goal, targetLanguage: goal.targetLanguage } : null;
}

async function personal({ source, userId }: { source: PracticeRequest; userId: string }) {
  const { goalId, scenarioId } = source;

  if (!goalId || !scenarioId) {
    return null;
  }

  const [goal, draft] = await Promise.all([
    personalGoal({ goalId, userId }),
    prisma.orm.public.LearnerCallScenario.where({ goalId, scenarioId, userId }).first(),
  ]);

  if (!draft || !goal || !isCefrLevel(draft.level)) {
    return null;
  }

  const scenario = conversationScenarioSchema.safeParse(draft.content).data;
  const writing: CallWriting = { draftId: draft.id, kind: "personal", userId };

  return {
    chapterId: null,
    goal: { ...goal, targetRegion: draft.targetRegion },
    language: goal.language,
    level: draft.level,
    previewId: null,
    scenario: scenario ? { ...scenario, scenarioId } : null,
    targetLanguage: goal.targetLanguage,
    title: draft.situation,
    topics: [],
    writing,
  };
}

export async function practiceSource({
  source,
  userId,
  reading = false,
}: {
  source: PracticeRequest;
  userId: string;
  reading?: boolean;
}) {
  if (source.kind === "personal") {
    return personal({ source, userId });
  }

  const { chapterId, goalId } = source;

  if (!chapterId) {
    return null;
  }

  const chapter = await prisma.orm.public.Chapter.where(libraryRowsVisibleTo(userId))
    .where({ id: chapterId })
    .first();

  if (!chapter) {
    return null;
  }

  if (!chapter.targetLanguage) {
    return "notLanguage" as const;
  }

  const { targetLanguage } = chapter;
  const learner = await getLearnerScope();
  const organizationId = learner?.organizationId;

  const goal = await findLearnerLanguageGoal({
    activeGoal: reading ? await readAdmittedActiveGoal(userId) : undefined,
    goalId,
    organizationId,
    targetLanguage,
    userId,
  });

  // Without a goal here, a call on anyone else's unit answers with the level they reached elsewhere.
  const isElsewhere = organizationId && !goal && chapter.organizationId !== organizationId;

  if ((goalId && goal?.id !== goalId) || isElsewhere) {
    return null;
  }

  const level = await getSpeakingLevel({ goal, targetLanguage, userId });
  const targetRegion = getScenarioRegion(goal);
  const { scenario, previewId } = await findSavedScenario({ chapterId, level, targetRegion });
  const topics = listOf(chapter.objectives);
  const unit = toScenarioUnit({ ...chapter, objectives: topics, targetLanguage });
  const writing: CallWriting = { kind: "unitScenario", level, targetRegion, unit, userId };

  return {
    chapterId,
    goal,
    language: chapter.language,
    level,
    previewId,
    scenario,
    targetLanguage,
    title: chapter.title,
    topics,
    writing,
  };
}
