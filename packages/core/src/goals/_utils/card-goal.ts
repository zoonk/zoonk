import "server-only";
import {
  type Goal,
  type OnboardingDraft,
  type ResearchUploadReason,
  type TransactionClient,
  sameAs,
} from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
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

/**
 * A learner who said they have material and started without it is asked for it on Learn. Research
 * asks for a class test's.
 */
function getMaterialAsk({
  draft,
  understanding,
}: {
  draft: GoalDraft;
  understanding: OnboardingDraft["understanding"];
}): ResearchUploadReason | null {
  const offered = isJsonObject(understanding) && understanding.offersMaterial === true;
  return offered && draft.kind === "learn" ? "classMaterial" : null;
}

type CardGoal =
  | { goalId: string; status: "existing" }
  | { status: "invalidReference" }
  | {
      card?: CardPlace;
      draft: GoalDraft;
      researchUploadReason?: ResearchUploadReason | null;
      sourceIds?: readonly string[];
      status: "new";
    };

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

  const saved = await tx.query.onboardingDrafts.findFirst({
    columns: {
      clarifications: true,
      materialIntent: true,
      prompt: true,
      sourceIds: true,
      understanding: true,
    },
    where: {
      id: card.draftId,
      ...(organizationId !== undefined && { organizationId: sameAs(organizationId) }),
      userId,
    },
    with: {
      goals: {
        columns: { id: true },
        limit: 1,
        orderBy: { createdAt: "desc" },
        where: { onboardingPlace: card.place, status: { ne: "archived" } },
      },
    },
  });

  if (!saved) {
    return { status: "invalidReference" };
  }

  const { clarifications, goals, prompt, understanding, ...material } = saved;
  const [started] = goals;

  if (started) {
    return { goalId: started.id, status: "existing" };
  }

  const main = card.place === 0 && material.sourceIds.length > 0 ? material : undefined;
  const words = composeGoalWords({ clarifications: readClarifications(clarifications), prompt });

  return {
    card,
    draft: withCardFacts({ draft, material: main, words }),
    researchUploadReason: card.place === 0 ? getMaterialAsk({ draft, understanding }) : null,
    sourceIds: main?.sourceIds,
    status: "new",
  };
}
