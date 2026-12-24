import "server-only";
import { type Goal, type UserLearningProfile, and, param, preparedRead, prisma } from "@zoonk/db";
import { getLanguageCountry } from "@zoonk/utils/countries";
import { isJsonObject } from "@zoonk/utils/json";
import { getAnsweredQuestions } from "../../view-models/onboarding/onboarding-steps";
import { type GoalAudience } from "../audience-contract";
import {
  type GoalContentCountry,
  type GoalCountryFields,
  type GoalRebuild,
} from "../country-contract";
import {
  getAudienceRebuildTarget,
  getGoalRebuildRefusal,
  goalRebuildGraphWasSaved,
} from "../goal-rebuild-follow-up";
import { toContentCountryView, toCountryChoice } from "./content-country-view";
import {
  type RecentCountries,
  getCountrySuggestions,
  loadRecentCountries,
} from "./country-suggestions";
import { AUDIENCE_GOALS, supportsGoalAudience } from "./goal-audience-evidence";
import { readExamCountries } from "./goal-content-country";

function getSource(details: Goal["details"]): GoalContentCountry["source"] {
  const source = isJsonObject(details) ? details.contentCountrySource : null;
  return source === "said" || source === "home" || source === "picked" ? source : "default";
}

function toGoalCountries({
  examCode,
  goal,
  homeCountry,
  recent,
}: {
  examCode: string | null;
  goal: Goal;
  homeCountry: string | null;
  recent: RecentCountries;
}): GoalCountryFields {
  const { language } = goal;
  const own = getLanguageCountry(language);

  const dependent =
    goal.kind === "learn" && isJsonObject(goal.details) && goal.details.countryDependent === true;

  const general =
    goal.kind === "learn" && isJsonObject(goal.details) && goal.details.countryDependent === false;

  const exam = toCountryChoice({ code: examCode, language });
  let contentCountry: GoalContentCountry | null = null;
  const answered = getAnsweredQuestions(isJsonObject(goal.details) ? goal.details : {});

  if (
    dependent &&
    (goal.contentCountry ||
      answered.includes("contentCountry") ||
      getSource(goal.details) === "picked")
  ) {
    contentCountry = toContentCountryView({
      code: goal.contentCountry ?? own,
      editable: true,
      kind: "content",
      language,
      source: getSource(goal.details),
    });
  } else if (goal.kind === "exam" && exam && exam.code !== own) {
    contentCountry = toContentCountryView({
      code: exam.code,
      editable: false,
      kind: "exam",
      language,
      source: "said",
    });
  }

  return {
    contentCountry,
    countryDependent: dependent,
    examCountry: goal.kind === "exam" ? exam : null,
    examplesCountry:
      general && homeCountry && homeCountry !== own
        ? toCountryChoice({ code: own, language })
        : null,
    languageCountry: toCountryChoice({ code: own, language }),
    suggested: getCountrySuggestions({
      examCountries: goal.kind === "exam" ? readExamCountries(goal.details) : [],
      goalId: goal.id,
      homeCountry,
      language,
      recent,
    }),
  };
}

function toGoalAudience({
  goal,
  owedInput,
  rebuild,
}: {
  goal: Goal;
  owedInput: unknown;
  rebuild: GoalRebuild;
}): GoalAudience {
  const built = goal.audience === "practitioner" ? "practitioner" : "general";
  const switching = rebuild === "none" ? null : (getAudienceRebuildTarget(owedInput) ?? null);

  return { built, choice: goal.audienceChoice, switching };
}

type OwedRebuild = { failedAt: Date | null; input: unknown };

/** A rebuild whose new graph saved is done for the learner, whatever work it still finishes. */
function toRebuildState(owed: OwedRebuild | undefined): GoalRebuild {
  if (!owed || goalRebuildGraphWasSaved(owed.input)) {
    return "none";
  }

  if (!owed.failedAt) {
    return "preparing";
  }

  return getGoalRebuildRefusal(owed.input) ?? "failed";
}

/** The goal's one rebuild, for a new country or a new audience alike; null when none is owed. */
export async function loadGoalRebuild(
  goal: Pick<Goal, "id" | "userId">,
): Promise<Exclude<GoalRebuild, "none"> | null> {
  const owed = await prisma.orm.public.FollowUp.where({
    key: goal.id,
    kind: "rebuildGoalCurriculum",
    userId: goal.userId,
  })
    .select("failedAt", "input")
    .first();

  const state = toRebuildState(owed ?? undefined);
  return state === "none" ? null : state;
}

const readAudienceGoals = preparedRead({ goalIds: param.uuids, userId: param.uuid }, (values) =>
  prisma.orm.public.Goal.where((row, tools) =>
    and(AUDIENCE_GOALS(row, tools), row.id.in(values.goalIds), row.userId.eq(values.userId)),
  )
    .select("id")
    .prepared.all(),
);

const readGoalRebuilds = preparedRead({ goalIds: param.texts, userId: param.uuid }, (values) =>
  prisma.orm.public.FollowUp.where((row) =>
    and(
      row.key.in(values.goalIds),
      row.kind.eq("rebuildGoalCurriculum"),
      row.userId.eq(values.userId),
    ),
  )
    .select("failedAt", "input", "key")
    .prepared.all(),
);

/** GET callers pass `readRecentCountries`; writes read the goals fresh. */
export async function loadGoalCountryViews({
  goals,
  profile,
  readRecentCountries = loadRecentCountries,
}: {
  goals: readonly Goal[];
  profile?: UserLearningProfile | null;
  readRecentCountries?: typeof loadRecentCountries;
}) {
  const [first] = goals;

  if (!first) {
    return [];
  }

  // Goals come from one place: with a company, only its goals say where someone learns for.
  const { organizationId, userId } = first;

  const ids = goals.map(({ id }) => id);

  const [savedProfile, recent, rebuilds, audienceGoals] = await Promise.all([
    profile === undefined
      ? prisma.orm.public.UserLearningProfile.where({ userId }).first()
      : profile,
    readRecentCountries(userId, organizationId ?? undefined),
    readGoalRebuilds({ goalIds: ids, userId }),
    readAudienceGoals({ goalIds: ids, userId }),
  ]);

  const eligibleIds = new Set(audienceGoals.map(({ id }) => id));

  return goals.map((goal) => {
    const owed = rebuilds.find((row) => row.key === goal.id);
    const rebuild = toRebuildState(owed);

    return {
      audience:
        eligibleIds.has(goal.id) && supportsGoalAudience(goal)
          ? toGoalAudience({ goal, owedInput: owed?.input, rebuild })
          : null,
      countries: toGoalCountries({
        examCode: recent.find((row) => row.id === goal.id)?.examBlueprint?.country ?? null,
        goal,
        homeCountry: organizationId ? null : (savedProfile?.homeCountry ?? null),
        recent,
      }),
      goal,
      rebuild,
    };
  });
}
