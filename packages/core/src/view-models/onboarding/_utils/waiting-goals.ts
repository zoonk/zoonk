import "server-only";
import { type Goal, and, prisma } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { getActiveGoalsLeft } from "../../../entitlements/_utils/active-goals-left";
import { type EntitlementTier } from "../../../entitlements/contract";
import { defaultDisplayName } from "../../../goals/_utils/goal-display-name";
import { getGoalLanguageFlag } from "../../../goals/_utils/goal-language-flag";
import { type PathGoalCreateInput } from "../../../goals/goal-path-contract";
import { withPlannableDate } from "../../../plans/target-date-range";
import { type UnderstoodGoalView } from "../onboarding-contract";
import { readDetail } from "./onboarding-goals";
import { toPathGoalDraft } from "./path-draft-view";
import { parseStoredUnderstanding } from "./stored-understanding";

export type WaitingGoal = {
  displayName: string;
  id: string;
  input: PathGoalCreateInput;
  languageFlag: string | null;
  locked: boolean;
};

type StartedCard = { legacyCount: number; live: boolean; places: Set<number> };

function legacyPlace(goal: Goal): number | null {
  const place = isJsonObject(goal.details) ? goal.details.onboardingPlace : null;
  return typeof place === "number" ? place : null;
}

/** Only goals from before card positions were stored need the original prefix count. */
function findStartedCards(goals: readonly Goal[]): Map<string, StartedCard> {
  return goals.reduce((cards, goal) => {
    const onboardingId = goal.onboardingDraftId ?? readDetail(goal.details, "onboardingId");

    if (!onboardingId) {
      return cards;
    }

    const card = cards.get(onboardingId) ?? { legacyCount: 0, live: false, places: new Set() };
    const place = goal.onboardingPlace ?? legacyPlace(goal);
    const moved = goal.replacesGoalId !== null;

    return cards.set(onboardingId, {
      legacyCount: card.legacyCount + (place === null && !moved ? 1 : 0),
      live: card.live || goal.status !== "archived",
      places: place === null ? card.places : card.places.add(place),
    });
  }, new Map<string, StartedCard>());
}

function toWaitingInput({
  goal,
  place,
  today,
}: {
  goal: UnderstoodGoalView;
  place: number;
  today: string;
}): PathGoalCreateInput {
  const draft = toPathGoalDraft(withPlannableDate({ draft: goal.draft, today }));

  return { goals: [{ ...draft, details: { ...draft.details, onboardingPlace: place } }] };
}

/**
 * The goals of a card past those the learner's plan had room for (on Free with two goals followed,
 * "ENEM and English" starts ENEM), kept on its draft to start without typing them again. One goes
 * once it's started, and all of them once every goal started from that card is archived.
 */
export async function findWaitingGoals({
  goals,
  tier,
  today,
  userId,
}: {
  goals: readonly Goal[];
  tier: EntitlementTier;
  today: string;
  userId: string;
}): Promise<WaitingGoal[]> {
  const cards = findStartedCards(goals);
  const liveIds = [...cards].flatMap(([id, card]) => (card.live ? [id] : []));

  if (liveIds.length === 0) {
    return [];
  }

  const drafts = await prisma.orm.public.OnboardingDraft.where((row) =>
    and(row.id.in(liveIds), row.status.eq("understood"), row.userId.eq(userId)),
  )
    .orderBy((row) => row.createdAt.asc())
    .select("id", "understanding")
    .all();

  const active = goals.filter((goal) => goal.status === "active" && goal.kind !== "explain");
  const locked = getActiveGoalsLeft({ active: active.length, tier }) === 0;

  return drafts.flatMap((draft) => {
    const understanding = parseStoredUnderstanding(draft.understanding);
    const card = cards.get(draft.id);

    if (understanding?.status !== "goals" || !card) {
      return [];
    }

    return understanding.goals.flatMap((goal, place) =>
      place < card.legacyCount || card.places.has(place)
        ? []
        : [
            {
              displayName: goal.draft.displayName ?? defaultDisplayName(goal.draft),
              id: `${draft.id}:${place}`,
              input: toWaitingInput({ goal, place, today }),
              languageFlag: getGoalLanguageFlag(goal.draft),
              locked,
            },
          ],
    );
  });
}
