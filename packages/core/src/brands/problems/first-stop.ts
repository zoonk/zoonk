import "server-only";
import {
  type QuickExplanation,
  generateQuickExplanation,
} from "@zoonk/ai/tasks/explain/quick-explanation";
import { db, foundRow, matching, tables } from "@zoonk/db";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getGoalsCacheTag } from "../../cache/tags";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { type LibraryProvenance } from "../../library/_utils/library-rows";
import {
  type ExplanationStep,
  toExplanationSteps,
} from "../../library/explanations/explanation-steps";
import {
  type SavedExplanation,
  saveExplanationLesson,
} from "../../library/explanations/save-explanation";
import {
  type ContentAnalytics,
  toContentAnalytics,
} from "../../library/generation/content-analytics";
import { onlyLearner } from "../../library/private-to";
import { type PlanItemFacts } from "../../plans/_utils/plan-item-facts";
import { refreshGoalPath } from "../../plans/refresh-goal-path";
import { createOwnSkill } from "./_utils/own-skill";
import { readBrandUnderstanding } from "./_utils/read-understanding";
import { loadRequestFiles } from "./_utils/request-files";
import { toCheckedChart } from "./file-numbers";
import { findGoalAnswer } from "./find-answer";
import { type FirstStopTarget, readFirstStopOwner } from "./first-stop-target";

const FIRST_STOP: PlanItemFacts = { firstStop: true };

export type WrittenFirstStop = {
  explanation: QuickExplanation;
  problems: string[];
  provenance: LibraryProvenance;
  steps: ExplanationStep[];
};

async function loadHelpingProducts(draft: { understanding: unknown }) {
  const understood = readBrandUnderstanding(draft.understanding);

  if (understood?.status !== "helps") {
    return null;
  }

  const products = await db.query.products.findMany({
    columns: { id: true, name: true },
    where: {
      archivedAt: { isNull: true },
      id: { in: understood.products.map((product) => product.productId) },
    },
  });

  const names = new Map(products.map(({ id, name }) => [id, name]));

  return {
    need: understood.need.title,
    products: understood.products.flatMap(({ line, productId }) => {
      const name = names.get(productId);
      return name ? [{ line, name }] : [];
    }),
  };
}

export async function writeFirstStop({
  analytics,
  target,
  workflowRunId,
}: {
  analytics?: ContentAnalytics;
  target: FirstStopTarget;
  workflowRunId: string;
}): Promise<WrittenFirstStop> {
  const draft = foundRow(
    await db.query.onboardingDrafts.findFirst({ where: { id: target.draftId } }),
  );

  const [company, files] = await Promise.all([loadHelpingProducts(draft), loadRequestFiles(draft)]);

  if (!company) {
    throw new Error("A first stop needs a request the company can help with.");
  }

  const { chart, data, provenance } = await generateQuickExplanation({
    analytics: toContentAnalytics({ analytics, scope: onlyLearner(draft.userId), workflowRunId }),
    company,
    country: null,
    language: target.language,
    material: files?.text ?? null,
    question: draft.prompt || company.need,
  });

  const visual =
    (chart && files?.files.flatMap((file) => toCheckedChart({ chart, file }) ?? [])[0]) ?? null;

  const { problems, steps } = toExplanationSteps(
    data,
    chart && visual ? { screen: chart.screen, visual } : null,
  );

  return { explanation: data, problems, provenance, steps };
}

export async function saveFirstStop({
  target,
  workflowRunId,
  written: { explanation, provenance, steps },
}: {
  target: FirstStopTarget;
  workflowRunId: string;
  written: WrittenFirstStop;
}): Promise<SavedExplanation & { isGuest: boolean }> {
  const { isGuest, userId } = await readFirstStopOwner(target);
  const scope = { language: target.language, ownerId: userId };
  const skillId = await createOwnSkill({ explanation, key: target.key, provenance, ...scope });

  const saved = await saveExplanationLesson({
    explanation,
    key: target.key,
    provenance,
    scope,
    skillId,
    steps,
    workflowRunId,
  });

  return { ...saved, isGuest };
}

/**
 * Puts the lesson written for this one person at the front of their plan. The plan may not exist
 * yet: its first save keeps the lesson where it is, and until then it's what the goal opens with.
 */
export async function placeFirstStop({
  lessonId,
  target,
}: {
  lessonId: string;
  target: FirstStopTarget;
}): Promise<void> {
  const { goalId } = target;

  const [answer, { userId }] = await Promise.all([
    findGoalAnswer(goalId),
    readFirstStopOwner(target),
  ]);

  await writeLearnerChange({ goalIds: [goalId], planInputs: true, userId }, async (tx) => {
    const plan = await tx.query.plans.findFirst({
      columns: { id: true },
      where: { goalId },
      with: {
        items: { columns: { lessonId: true, position: true }, orderBy: { position: "asc" } },
      },
    });

    const lesson = await tx.query.lessons.findFirst({
      columns: { title: true },
      where: { id: lessonId },
    });

    if (!plan || !lesson || plan.items.some((item) => item.lessonId === lessonId)) {
      return unchanged(null);
    }

    await tx.insert(tables.planItems).values({
      // In the answer's chapter, so it opens that chapter's first block instead of making its own.
      chapterId: answer?.course.chapterId,
      facts: FIRST_STOP,
      kind: "lesson",
      lessonId,
      planId: plan.id,
      position: (plan.items[0]?.position ?? 1) - 1,
      titleSnapshot: lesson.title,
    });

    await tx
      .update(tables.goals)
      .set({ openingLessonId: lessonId, openingSkill: null })
      .where(
        matching.goals({
          id: goalId,
          openingStartedAt: { isNull: true },
          planRevealedAt: { isNull: true },
        }),
      );

    return null;
  });

  await refreshGoalPath({ goalId });
  revalidateCacheTags([getGoalsCacheTag(userId)]);
}
