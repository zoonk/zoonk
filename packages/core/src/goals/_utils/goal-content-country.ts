import { type Goal, type TransactionClient } from "@zoonk/db";
import { isCountryCode } from "@zoonk/utils/countries";
import { isJsonObject, readStringArray } from "@zoonk/utils/json";
import { isUuid } from "@zoonk/utils/uuid";
import { type GoalDraft } from "../goal-contract";

type CountrySource = "said" | "home" | "picked" | "default";

/** A new goal's draft and, from a card, its place there. */
export type CardReading = { card?: { place: number }; draft: GoalDraft };

function isStoredGoal(goal: unknown, draft: GoalDraft): boolean {
  return (
    isJsonObject(goal) &&
    isJsonObject(goal.draft) &&
    goal.draft.kind === draft.kind &&
    goal.draft.title === draft.title
  );
}

/** Two of a card's goals can share a title, so the goal's place on the card picks first. */
function readStoredGoal({
  draft,
  card,
  understanding,
}: CardReading & { understanding: unknown }): unknown {
  if (!isJsonObject(understanding) || !Array.isArray(understanding.goals)) {
    return null;
  }

  const placed: unknown = card ? understanding.goals[card.place] : undefined;

  return isStoredGoal(placed, draft)
    ? placed
    : understanding.goals.find((goal) => isStoredGoal(goal, draft));
}

function requestedCountrySource({
  country,
  understood,
}: {
  country: string | null;
  understood: unknown;
}): CountrySource {
  const shown =
    isJsonObject(understood) && isJsonObject(understood.contentCountry)
      ? understood.contentCountry
      : null;

  if (shown?.code !== country) {
    return "picked";
  }

  const source = shown.source;
  return source === "said" || source === "home" || source === "default" ? source : "picked";
}

function getOnboardingId(draft: GoalDraft): string | null {
  const id = draft.details?.onboardingId;
  return typeof id === "string" && isUuid(id) ? id : null;
}

type NewGoalCountry = {
  contentCountry: string | null;
  countryDependent: boolean | null;
  /** An exam the app will ask whose it is: the countries its name could belong to, offered first. */
  examCountries?: string[];
  source: CountrySource;
};

export function getCountryDetails(country: NewGoalCountry, details: Record<string, unknown>) {
  const answered = readStringArray(details.answered);

  return country.countryDependent === null
    ? {}
    : {
        contentCountrySource: country.source,
        countryDependent: country.countryDependent,
        ...(country.examCountries && { examCountries: country.examCountries }),
        ...(country.source !== "default" && {
          answered: [...new Set([...answered, "contentCountry"])],
        }),
      };
}

/**
 * The countries whose exam the reading said the goal's could be, when it asks whose it is: from a
 * goal's details or the stored card's goal entry.
 */
export function readExamCountries(holder: unknown): string[] {
  const codes = isJsonObject(holder) ? holder.examCountries : undefined;

  return Array.isArray(codes)
    ? codes.filter((code): code is string => typeof code === "string" && isCountryCode(code))
    : [];
}

function readUnderstoodCountry(understood: unknown) {
  const countryDependent =
    isJsonObject(understood) && typeof understood.countryDependent === "boolean"
      ? understood.countryDependent
      : null;

  const saved =
    isJsonObject(understood) && isJsonObject(understood.draft)
      ? understood.draft.contentCountry
      : undefined;

  return { countryDependent, saved };
}

function isChosenCountry(country: unknown): country is string | null {
  return country === null || (typeof country === "string" && isCountryCode(country));
}

/**
 * An exam's country is the one the learner's words or pick gave, never their home: the home
 * country is only where they live, and anyone can sit another country's exam.
 */
function resolveExamCountry({
  draft,
  understood,
}: {
  draft: GoalDraft;
  understood: unknown;
}): NewGoalCountry {
  const { countryDependent, saved } = readUnderstoodCountry(understood);
  const chosen = draft.contentCountry === undefined ? saved : draft.contentCountry;
  const country = isChosenCountry(chosen) ? chosen : null;
  const examCountries = country ? [] : readExamCountries(understood);

  return {
    contentCountry: country,
    countryDependent,
    ...(examCountries.length > 0 && { examCountries }),
    source: country ? requestedCountrySource({ country, understood }) : "default",
  };
}

/** The goal as the onboarding card the learner confirmed read it, kept on the server. */
export async function readStoredUnderstanding({
  draft,
  card,
  tx,
  userId,
}: CardReading & { tx: TransactionClient; userId: string }) {
  const onboardingId = getOnboardingId(draft);

  const stored = onboardingId
    ? await tx.query.onboardingDrafts.findFirst({ where: { id: onboardingId, userId } })
    : null;

  return readStoredGoal({ card, draft, understanding: stored?.understanding });
}

export async function resolveNewGoalCountry({
  courseCountry,
  draft,
  card,
  organizationId,
  tx,
  userId,
}: CardReading & {
  courseCountry?: string | null;
  /** Where someone lives was told to Zoonk, so a goal with a company never starts from it. */
  organizationId?: string | null;
  tx: TransactionClient;
  userId: string;
}): Promise<NewGoalCountry> {
  if (draft.kind === "exam" && courseCountry === undefined) {
    const understood = await readStoredUnderstanding({ card, draft, tx, userId });
    return resolveExamCountry({ draft, understood });
  }

  if (draft.kind !== "learn") {
    return { contentCountry: courseCountry ?? null, countryDependent: null, source: "default" };
  }

  if (courseCountry !== undefined) {
    return {
      contentCountry: courseCountry,
      countryDependent: courseCountry ? true : null,
      source: "picked",
    };
  }

  const [understood, profile] = await Promise.all([
    readStoredUnderstanding({ card, draft, tx, userId }),
    organizationId ? null : tx.query.userLearningProfiles.findFirst({ where: { userId } }),
  ]);

  const { countryDependent, saved } = readUnderstoodCountry(understood);
  const chosen = draft.contentCountry === undefined ? saved : draft.contentCountry;

  if (isChosenCountry(chosen)) {
    return {
      contentCountry: chosen,
      countryDependent,
      source: requestedCountrySource({ country: chosen, understood }),
    };
  }

  return {
    contentCountry: profile?.homeCountry ?? null,
    countryDependent,
    source: profile?.homeCountry ? "home" : "default",
  };
}

export function getGoalContentCountry({
  goal,
  existingCountry,
}: {
  existingCountry?: string | null;
  goal: Pick<Goal, "kind" | "contentCountry" | "details">;
}): string | null {
  if (goal.kind === "learn" && isJsonObject(goal.details)) {
    if (goal.details.countryDependent === false) {
      return null;
    }

    if (goal.details.countryDependent === true) {
      return goal.contentCountry;
    }
  }

  return goal.contentCountry ?? existingCountry ?? null;
}

export function hasCountryReading(goal: Pick<Goal, "details">): boolean {
  return isJsonObject(goal.details) && typeof goal.details.countryDependent === "boolean";
}

/** A learn goal unless its reading found it the same everywhere; an exam only when its reading found it varies by country. */
export function isCountryGoal(goal: Pick<Goal, "kind" | "details">): boolean {
  const countryDependent = isJsonObject(goal.details) ? goal.details.countryDependent : undefined;

  switch (goal.kind) {
    case "learn":
      return countryDependent !== false;
    case "exam":
      return countryDependent === true;
    case "explain":
    case "language":
      return false;
    default:
      return false;
  }
}
