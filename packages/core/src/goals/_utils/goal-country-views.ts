import "server-only";
import { type Goal, type UserLearningProfile, prisma } from "@zoonk/db";
import { getLanguageCountry } from "@zoonk/utils/countries";
import { isJsonObject } from "@zoonk/utils/json";
import { getAnsweredQuestions } from "../../view-models/onboarding/onboarding-steps";
import { type GoalAudience } from "../audience-contract";
import { type GoalContentCountry, type GoalCountryFields } from "../country-contract";
import { toContentCountryView, toCountryChoice } from "./content-country-view";
import {
  type RecentCountries,
  getCountrySuggestions,
  loadRecentCountries,
} from "./country-suggestions";

function getSource(details: Goal["details"]): GoalContentCountry["source"] {
  const source = isJsonObject(details) ? details.contentCountrySource : null;
  return source === "said" || source === "home" || source === "picked" ? source : "default";
}

function toGoalCountries({
  examCode,
  goal,
  homeCountry,
  rebuild,
  recent,
}: {
  examCode: string | null;
  goal: Goal;
  homeCountry: string | null;
  rebuild: GoalContentCountry["rebuild"];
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
      rebuild,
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
    suggested: getCountrySuggestions({ goalId: goal.id, homeCountry, language, recent }),
  };
}

function readSwitching(input: unknown): GoalAudience["switching"] {
  const audience = isJsonObject(input) ? input.audience : null;
  return audience === "general" || audience === "practitioner" ? audience : null;
}

function toGoalAudience({
  goal,
  owedInput,
  rebuild,
}: {
  goal: Goal;
  owedInput: unknown;
  rebuild: GoalAudience["rebuild"];
}): GoalAudience | null {
  const built = goal.audience === "practitioner" ? "practitioner" : "general";
  const switching = rebuild === "none" ? null : readSwitching(owedInput);

  const shown =
    goal.kind === "learn" &&
    (built === "practitioner" ||
      goal.subjectIsDiscipline === true ||
      goal.audienceChoice !== null ||
      switching !== null);

  return shown ? { built, choice: goal.audienceChoice, rebuild, switching } : null;
}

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
  const userId = goals[0]?.userId;

  if (!userId) {
    return [];
  }

  const [savedProfile, recent, rebuilds] = await Promise.all([
    profile === undefined ? prisma.userLearningProfile.findUnique({ where: { userId } }) : profile,
    readRecentCountries(userId),
    prisma.followUp.findMany({
      select: { failedAt: true, input: true, key: true },
      where: { key: { in: goals.map((goal) => goal.id) }, kind: "rebuildGoalCurriculum", userId },
    }),
  ]);

  return goals.map((goal) => {
    const owed = rebuilds.find((row) => row.key === goal.id);
    const saved = owed && isJsonObject(owed.input) && owed.input.graphSaved === true;
    let rebuild: GoalContentCountry["rebuild"] = "none";

    if (owed && !saved) {
      rebuild = owed.failedAt ? "failed" : "preparing";
    }

    return {
      audience: toGoalAudience({ goal, owedInput: owed?.input, rebuild }),
      countries: toGoalCountries({
        examCode: recent.find((row) => row.id === goal.id)?.examBlueprint?.country ?? null,
        goal,
        homeCountry: savedProfile?.homeCountry ?? null,
        rebuild,
        recent,
      }),
      goal,
    };
  });
}
