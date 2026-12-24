import { type Goal, prisma } from "@zoonk/db";
import "server-only";
import { getLanguageCountry, getTaughtCountry } from "@zoonk/utils/countries";
import { toCountryChoice } from "../../goals/_utils/content-country-view";
import { getGoalContentCountry } from "../../goals/_utils/goal-content-country";
import { loadLearnerBlueprint } from "../../library/exams/words/learner-exam";

/**
 * The country the goal's lessons happen in. A language goal's happen where its language is spoken,
 * whatever language the learner reads and wherever they live.
 */
export function toContentCountryName({
  blueprintCountry,
  existingCountry,
  goal,
}: {
  blueprintCountry?: string | null;
  existingCountry?: string | null;
  goal: Goal;
}): string | undefined {
  if (goal.kind === "language") {
    const code = goal.targetLanguage ? getTaughtCountry(goal.targetLanguage) : null;
    return toCountryChoice({ code, language: "en" })?.name;
  }

  const code =
    blueprintCountry ??
    getGoalContentCountry({ existingCountry, goal }) ??
    getLanguageCountry(goal.language);

  return toCountryChoice({ code, language: "en" })?.name;
}

export async function loadCountryFacts(goal: Goal) {
  const [profile, blueprint] = await Promise.all([
    prisma.orm.public.UserLearningProfile.where({ userId: goal.userId }).first(),
    goal.examBlueprintId
      ? loadLearnerBlueprint({ examBlueprintId: goal.examBlueprintId, language: goal.language })
      : null,
  ]);

  return {
    blueprint,
    contentCountry: toContentCountryName({ blueprintCountry: blueprint?.country, goal }),
    learnerHomeCountry: toCountryChoice({ code: profile?.homeCountry ?? null, language: "en" })
      ?.name,
    profile,
  };
}
