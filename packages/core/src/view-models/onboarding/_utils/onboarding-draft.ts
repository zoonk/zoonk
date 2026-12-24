import "server-only";
import { type GoalUnderstanding } from "@zoonk/ai/tasks/goals/understand-goal";
import {
  type OnboardingDraft,
  type TransactionClient,
  and,
  jsonAt,
  listOf,
  not,
  prisma,
} from "@zoonk/db";
import { getLanguageCountry } from "@zoonk/utils/countries";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { isUuid } from "@zoonk/utils/uuid";
import { after } from "next/server";
import { type AnalyticsPlatform } from "../../../analytics/shared-properties";
import { trackLearnerEvents } from "../../../analytics/track-learner-event";
import { revalidateCacheTags } from "../../../cache/revalidate-cache-tags";
import { getOnboardingDraftsCacheTag } from "../../../cache/tags";
import { countActiveGoalsLeft } from "../../../entitlements/_utils/active-goals-left";
import { readEntitlementViewer } from "../../../entitlements/_utils/entitlement-viewer";
import { toContentCountryView } from "../../../goals/_utils/content-country-view";
import {
  getCountrySuggestions,
  loadRecentCountries,
} from "../../../goals/_utils/country-suggestions";
import { readClarifications } from "../../../goals/goal-clarifications";
import { unchanged, writeLearnerChange } from "../../../learner/_utils/write-learner-change";
import { getRequestInstant } from "../../../learner/facts/request-instant";
import { toIsoDate } from "../../../plans/path/plan-date";
import { withPlannableDate } from "../../../plans/target-date-range";
import { type GoalUnderstandingView, type OnboardingDraftView } from "../onboarding-contract";
import { getClassifiedKind } from "./classified-kind";
import { readDraftSources } from "./draft-material";
import { readDraftOpening } from "./draft-opening";
import { type FoundExam } from "./exam-facts";
import { getMaterialIntent } from "./material-intent";
import { parseStoredUnderstanding } from "./stored-understanding";
import { getLearnerToday, getUnderstoodAim, toUnderstandingView } from "./understanding-view";

/** The learner's own draft; another learner's, or at zoonk.com one from a company's site, is missing. */
export async function findOwnedDraft({
  organizationId = null,
  draftId,
  userId,
}: {
  draftId: string;
  organizationId?: string | null;
  userId: string;
}): Promise<OnboardingDraft | null> {
  if (!isUuid(draftId)) {
    return null;
  }

  return prisma.orm.public.OnboardingDraft.where({ id: draftId, organizationId, userId }).first();
}

/** Excludes archived goals even when they retain details.onboardingId. */
export async function findDraftGoalId(
  draft: Pick<OnboardingDraft, "id" | "userId">,
  client: TransactionClient = prisma,
) {
  const goal = await client.orm.public.Goal.where((row, tools) =>
    and(
      jsonAt(tools, row.details, ["onboardingId"]).eq(draft.id),
      row.status.neq("archived"),
      row.userId.eq(draft.userId),
    ),
  )
    .orderBy((row) => row.createdAt.asc())
    .select("id")
    .first();

  return goal?.id ?? null;
}

function withPlannableDates({
  today,
  understanding,
}: {
  today: string;
  understanding: GoalUnderstandingView;
}): GoalUnderstandingView {
  if (understanding.status !== "goals") {
    return understanding;
  }

  return {
    ...understanding,
    goals: understanding.goals.map((goal) => ({
      ...goal,
      draft: withPlannableDate({ draft: goal.draft, today }),
      languageAim: getUnderstoodAim(goal.draft),
    })),
  };
}

async function withDraftCountries({
  readRecentCountries,
  understanding,
  userId,
}: {
  readRecentCountries: typeof loadRecentCountries;
  understanding: GoalUnderstandingView | null;
  userId: string;
}): Promise<GoalUnderstandingView | null> {
  if (understanding?.status !== "goals") {
    return understanding;
  }

  const [profile, recent, blueprints] = await Promise.all([
    prisma.orm.public.UserLearningProfile.where({ userId }).first(),
    readRecentCountries(userId),
    prisma.orm.public.ExamBlueprint.where((row) =>
      row.id.in(understanding.goals.flatMap((goal) => goal.draft.examBlueprintId ?? [])),
    )
      .select("country", "id")
      .all(),
  ]);

  return {
    ...understanding,
    goals: understanding.goals.map((goal) => {
      const { language } = goal.draft;

      const examCode =
        blueprints.find((row) => row.id === goal.draft.examBlueprintId)?.country ?? null;

      const exam =
        goal.draft.kind === "exam" && examCode !== getLanguageCountry(language)
          ? toContentCountryView({
              code: examCode,
              editable: false,
              kind: "exam",
              language,
              source: "said",
            })
          : null;

      return {
        ...goal,
        contentCountry: exam ?? goal.contentCountry ?? null,
        suggested: getCountrySuggestions({
          homeCountry: profile?.homeCountry ?? null,
          language,
          recent,
        }),
      };
    }),
  };
}

/**
 * The lock follows the learner's plan and goals as they are now, so subscribing or pausing a goal unlocks more of the card.
 * GET callers pass `readRecentCountries`; writes read the goals fresh.
 */
export async function toDraftView({
  draft,
  goalId,
  readRecentCountries = loadRecentCountries,
}: {
  draft: OnboardingDraft;
  goalId: string | null;
  readRecentCountries?: typeof loadRecentCountries;
}): Promise<OnboardingDraftView> {
  const stored =
    draft.status === "understood" ? parseStoredUnderstanding(draft.understanding) : null;

  const [viewer, now, material] = await Promise.all([
    readEntitlementViewer(),
    getRequestInstant(),
    readDraftSources(draft),
  ]);

  const today = toIsoDate(getDateInTimeZone({ date: now, timeZone: draft.timeZone }));

  const understanding = await withDraftCountries({
    readRecentCountries,
    understanding: stored && withPlannableDates({ today, understanding: stored }),
    userId: draft.userId,
  });

  const [activeGoalsLeft, opening] = await Promise.all([
    countActiveGoalsLeft({ tier: viewer?.tier ?? "guest", userId: draft.userId }),
    readDraftOpening({ draft, goalId, understanding }),
  ]);

  const clarifications = readClarifications(draft.clarifications);

  return {
    ...opening,
    ...(clarifications.length > 0 && { clarifications }),
    activeGoalsLeft,
    generationId: draft.runId,
    goalId,
    id: draft.id,
    materialIntent: draft.materialIntent,
    materialMissing: material.materialMissing,
    prompt: draft.prompt,
    sources: material.sources,
    // An unreadable stored understanding must be retried rather than exposed as understood.
    status: draft.status === "understood" && !understanding ? "failed" : draft.status,
    timeZone: draft.timeZone,
    understanding,
  };
}

export async function loadDraftView(
  draft: OnboardingDraft,
  readRecentCountries?: typeof loadRecentCountries,
): Promise<OnboardingDraftView> {
  return toDraftView({ draft, goalId: await findDraftGoalId(draft), readRecentCountries });
}

/** Persists the card using the draft's learner-local today and carries its identity into each goal. */
export async function completeDraft({
  draft,
  exams,
  understanding,
  platform,
}: {
  draft: Pick<
    OnboardingDraft,
    "id" | "language" | "materialIntent" | "prompt" | "sourceIds" | "timeZone" | "userId"
  >;
  exams: readonly (FoundExam | null)[];
  understanding: GoalUnderstanding;
  platform?: AnalyticsPlatform | null;
}): Promise<OnboardingDraft> {
  const profile = await prisma.orm.public.UserLearningProfile.where({
    userId: draft.userId,
  }).first();

  const view = await toUnderstandingView({
    context: {
      goal: draft.prompt,
      homeCountry: profile?.homeCountry ?? null,
      language: draft.language,
      onboardingId: draft.id,
      today: getLearnerToday(draft.timeZone),
    },
    exams,
    understanding,
  });

  // Inferred with the reading it comes from, never before: until then the column is only a choice.
  const materialIntent = getMaterialIntent({
    chosen: draft.materialIntent,
    sourceIds: listOf(draft.sourceIds),
    understanding,
  });

  const saved = await writeLearnerChange({ userId: draft.userId }, async (tx) => {
    const count = await tx.orm.public.OnboardingDraft.where((row, tools) =>
      and(
        not(
          and(
            row.materialIntent.eq(materialIntent),
            row.status.eq("understood"),
            jsonAt(tools, row.understanding).eq(view),
          ),
        ),
        row.id.eq(draft.id),
        row.userId.eq(draft.userId),
      ),
    ).updateAndCount({ materialIntent, status: "understood", understanding: view });

    const current = await tx.orm.public.OnboardingDraft.where({ id: draft.id }).firstOrThrow();
    const outcome = { changed: count > 0, draft: current };
    return count === 0 ? unchanged(outcome) : outcome;
  });

  if (saved.changed) {
    revalidateCacheTags([getOnboardingDraftsCacheTag(draft.userId)]);
    const at = Date.now();

    after(() =>
      trackLearnerEvents({
        events: [
          {
            name: "Goal Classified",
            properties: {
              at,
              duration_ms: Math.max(0, at - saved.draft.createdAt.getTime()),
              onboarding_id: draft.id,
              result: getClassifiedKind(view),
            },
          },
        ],
        locale: draft.language,
        platform,
        userId: draft.userId,
      }),
    );
  }

  return saved.draft;
}
