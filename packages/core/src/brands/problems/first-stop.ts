import "server-only";
import {
  type QuickExplanation,
  generateQuickExplanation,
} from "@zoonk/ai/tasks/explain/quick-explanation";
import { and, prisma } from "@zoonk/db";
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
import { findGoalAnswer } from "./answer-course";
import { toCheckedChart } from "./file-numbers";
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

  const products = await prisma.orm.public.Product.where((row) =>
    and(
      row.archivedAt.isNull(),
      row.id.in(understood.products.map((product) => product.productId)),
    ),
  )
    .select("id", "name")
    .all();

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
  const draft = await prisma.orm.public.OnboardingDraft.where({
    id: target.draftId,
  }).firstOrThrow();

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
    const plan = await tx.orm.public.Plan.where({ goalId })
      .select("id")
      .include("items", (items) =>
        items.orderBy((item) => item.position.asc()).select("lessonId", "position"),
      )
      .first();

    const lesson = await tx.orm.public.Lesson.where({ id: lessonId }).select("title").first();

    if (!plan || !lesson || plan.items.some((item) => item.lessonId === lessonId)) {
      return unchanged(null);
    }

    await tx.orm.public.PlanItem.create({
      // In the answer's chapter, so it opens that chapter's first block instead of making its own.
      chapterId: answer?.course.chapterId,
      facts: FIRST_STOP,
      kind: "lesson",
      lessonId,
      planId: plan.id,
      position: (plan.items[0]?.position ?? 1) - 1,
      titleSnapshot: lesson.title,
    });

    await tx.orm.public.Goal.where({
      id: goalId,
      openingStartedAt: null,
      planRevealedAt: null,
    }).updateAndCount({ openingLessonId: lessonId, openingSkill: null });

    return null;
  });

  await refreshGoalPath({ goalId });
  revalidateCacheTags([getGoalsCacheTag(userId)]);
}
