import "server-only";
import { type Goal, type OnboardingDraft, type TransactionClient, and, listOf } from "@zoonk/db";
import { composeGoalWords, readClarifications } from "../goal-clarifications";
import { type GoalDraft } from "../goal-contract";

export type CardPlace = { draftId: string; place: number };

export function getCardPlace(
  goal: Pick<Goal, "onboardingDraftId" | "onboardingPlace">,
): CardPlace | undefined {
  const { onboardingDraftId: draftId, onboardingPlace: place } = goal;
  return draftId === null || place === null ? undefined : { draftId, place };
}

type CardMaterial = Pick<OnboardingDraft, "materialIntent" | "sourceIds">;

/** The draft's choice wins over the details a client sends, so a card confirmed as is keeps it. */
function withCardMaterialIntent({
  draft,
  material,
}: {
  draft: GoalDraft;
  material: CardMaterial;
}): GoalDraft {
  const { materialIntent: _sent, ...details } = draft.details ?? {};

  if (material.materialIntent === null) {
    return { ...draft, details };
  }

  const withIntent = { ...details, materialIntent: material.materialIntent };
  return { ...draft, details: withIntent };
}

/**
 * An explanation answers the words its card read, answers included, never words a client sends;
 * the card's main goal keeps the material and the choice made with it.
 */
function withCardFacts({
  draft,
  material,
  words,
}: {
  draft: GoalDraft;
  material?: CardMaterial;
  words: string;
}): GoalDraft {
  if (draft.kind === "explain") {
    return { ...draft, details: { ...draft.details, question: words } };
  }

  return material ? withCardMaterialIntent({ draft, material }) : draft;
}

type CardGoal =
  | { goalId: string; status: "existing" }
  | { status: "invalidReference" }
  | { card?: CardPlace; draft: GoalDraft; sourceIds?: readonly string[]; status: "new" };

/**
 * The goal already started at the card's place, or the goal to start there as the card reads it.
 * An archived goal frees its place, so the card can start it again. A card that names no draft the
 * learner owns, another learner's or one an answer replaced, is an invalid reference.
 */
export async function findCardGoal(
  tx: TransactionClient,
  {
    card,
    draft,
    organizationId,
    userId,
  }: { organizationId?: string | null; card?: CardPlace; draft: GoalDraft; userId: string },
): Promise<CardGoal> {
  if (!card) {
    return { draft, status: "new" };
  }

  const saved = await tx.orm.public.OnboardingDraft.where({ id: card.draftId, userId })
    .with((query) => organizationId !== undefined && query.where({ organizationId }))
    .select("clarifications", "materialIntent", "prompt", "sourceIds")
    .include("goals", (goals) =>
      goals
        .where((goal) => and(goal.onboardingPlace.eq(card.place), goal.status.neq("archived")))
        .orderBy((goal) => goal.createdAt.desc())
        .limit(1)
        .select("id"),
    )
    .first();

  if (!saved) {
    return { status: "invalidReference" };
  }

  const { clarifications, goals, prompt } = saved;
  const material = { materialIntent: saved.materialIntent, sourceIds: listOf(saved.sourceIds) };
  const [started] = goals;

  if (started) {
    return { goalId: started.id, status: "existing" };
  }

  const main = card.place === 0 && material.sourceIds.length > 0 ? material : undefined;
  const words = composeGoalWords({ clarifications: readClarifications(clarifications), prompt });

  return {
    card,
    draft: withCardFacts({ draft, material: main, words }),
    sourceIds: main?.sourceIds,
    status: "new",
  };
}
