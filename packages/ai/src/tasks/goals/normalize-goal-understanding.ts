import { type CefrLevel, parseCefrScore, toCefrLevel } from "@zoonk/utils/cefr";
import { isCountryCode } from "@zoonk/utils/countries";
import { isCalendarDate } from "@zoonk/utils/date";
import { splitTargetLanguage } from "@zoonk/utils/language-regions";
import { LANGUAGE_CODE_PATTERN, toCanonicalLanguage } from "@zoonk/utils/languages";
import {
  type GoalUnderstanding,
  MAX_WEAK_TOPICS,
  type RawGoalUnderstanding,
  type RawUnderstoodGoal,
  type UnderstoodGoal,
  type UnderstoodGoalKind,
} from "./understood-goal";

const MAX_GOALS = 3;
const MAX_CHOICES = 4;
const OPEN_QUESTION = { choices: [], question: "", route: "unclear" } satisfies GoalUnderstanding;
const MIN_YEAR = 1900;
const MAX_YEAR = 2200;

function cleanText(value: string | undefined): string | undefined {
  const text = value?.trim();
  return text || undefined;
}

/** A copied "medicina" makes a plan line read "medicina na UFMG…". */
function cleanHeading(value: string): string | undefined {
  const text = cleanText(value);
  return text && `${text.charAt(0).toLocaleUpperCase()}${text.slice(1)}`;
}

function cleanTexts(values: string[]): string[] | undefined {
  const texts = [...new Set(values.flatMap((value) => cleanText(value) ?? []))];
  return texts.length > 0 ? texts : undefined;
}

function cleanTargetDate({ date, today }: { date: string; today: string }) {
  return isCalendarDate(date) && date > today ? date : undefined;
}

function cleanLanguageCode(code: string): string | undefined {
  const trimmed = code.trim();
  return trimmed && LANGUAGE_CODE_PATTERN.test(trimmed) ? trimmed : undefined;
}

function cleanNativeLanguage(code: string): string | undefined {
  const tag = cleanLanguageCode(code);
  return tag && toCanonicalLanguage(tag);
}

function cleanCountry(code: string): string | undefined {
  const upper = code.trim().toUpperCase();
  return upper && isCountryCode(upper) ? upper : undefined;
}

/**
 * Only an exam the app will ask whose it is offers the countries its name could belong to. They
 * order the question's choices and never answer it: a list the model gives can leave one out.
 */
function cleanExamCountries(goal: RawUnderstoodGoal): string[] | undefined {
  if (goal.kind !== "exam" || !goal.countryDependent || cleanCountry(goal.contentCountry)) {
    return undefined;
  }

  const codes = [...new Set(goal.examCountries.flatMap((code) => cleanCountry(code) ?? []))];

  return codes.length > 0 ? codes : undefined;
}

/** A script the learner named (`sr-Latn`) stays in the tag, so creating the goal saves it. */
function cleanTargetLanguage({
  code,
  kind,
}: {
  code: string;
  kind: UnderstoodGoalKind;
}): Pick<UnderstoodGoal, "targetLanguage" | "targetRegion"> {
  const tag = cleanLanguageCode(code);

  if (!tag) {
    return {};
  }

  const { readingScript, targetLanguage, targetRegion } = splitTargetLanguage(tag);

  return {
    targetLanguage: readingScript ? `${targetLanguage}-${readingScript}` : targetLanguage,
    targetRegion: (kind === "language" && targetRegion) || undefined,
  };
}

const MONTHS_PER_YEAR = 12;

function cleanMonth(month: number | null): number | undefined {
  return month !== null && Number.isInteger(month) && month >= 1 && month <= MONTHS_PER_YEAR
    ? month
    : undefined;
}

function cleanYear(year: number | null): number | undefined {
  return year !== null && Number.isInteger(year) && year >= MIN_YEAR && year <= MAX_YEAR
    ? year
    : undefined;
}

/**
 * An exam one organizer runs everywhere has no country of the learner's: a country named with it
 * ("the SAT in Kenya") is only where they sit it.
 */
function hasOwnCountry(goal: RawUnderstoodGoal): boolean {
  return goal.kind === "learn" || (goal.kind === "exam" && goal.countryDependent);
}

/** A date the learner gave says they booked, whatever else the reading says. */
function isNotBooked({
  goal,
  targetDate,
}: {
  goal: RawUnderstoodGoal;
  targetDate: string | undefined;
}): true | undefined {
  return (
    (goal.kind === "exam" && goal.examDay === "booked" && goal.examNotBooked && !targetDate) ||
    undefined
  );
}

type ExamFields = Pick<
  UnderstoodGoal,
  | "classTest"
  | "examDay"
  | "examMonth"
  | "examName"
  | "examNotBooked"
  | "examOption"
  | "examSubjects"
  | "examTarget"
  | "examYear"
  | "weakTopics"
>;

/**
 * Every exam field, undefined on other goals. A class test has no public notice, so nothing may
 * read the learner's word for it as an exam's name, day, version or target.
 */
function cleanExamFields({
  goal,
  targetDate,
}: {
  goal: RawUnderstoodGoal;
  targetDate: string | undefined;
}): ExamFields {
  const exam = goal.kind === "exam";
  const publicExam = exam && !goal.classTest;

  return {
    classTest: exam && goal.classTest ? true : undefined,
    examDay: publicExam ? (goal.examDay ?? undefined) : undefined,
    examMonth: exam ? cleanMonth(goal.examMonth) : undefined,
    examName: publicExam ? cleanText(goal.examName) : undefined,
    examNotBooked: publicExam ? isNotBooked({ goal, targetDate }) : undefined,
    examOption: publicExam ? cleanText(goal.examOption) : undefined,
    examSubjects: exam ? cleanTexts(goal.examSubjects) : undefined,
    examTarget: publicExam ? (goal.examTarget ?? undefined) : undefined,
    examYear: exam ? cleanYear(goal.examYear) : undefined,
    weakTopics: exam
      ? cleanTexts(goal.weakTopics.map((topic) => cleanHeading(topic) ?? ""))?.slice(
          0,
          MAX_WEAK_TOPICS,
        )
      : undefined,
  };
}

/** A class test has no notice to match, so its country never needs asking. */
function isCountryDependent(goal: RawUnderstoodGoal): boolean {
  return (
    goal.countryDependent && (goal.kind === "learn" || (goal.kind === "exam" && !goal.classTest))
  );
}

function learnBreadth({ kind, purpose, breadth }: RawUnderstoodGoal) {
  if (kind !== "learn") {
    return;
  }

  if (purpose === "careerChange") {
    return "field";
  }

  if (purpose === "interview" || purpose === "teaching" || purpose === "competition") {
    return "bounded";
  }

  return breadth ?? undefined;
}

const CEFR_OWN_LEVELS = {
  A1: "basic",
  A2: "conversational",
  B1: "intermediate",
  B2: "intermediate",
  C1: "advanced",
  C2: "advanced",
} as const satisfies Record<CefrLevel, UnderstoodGoal["ownLevel"]>;

/** A CEFR level the learner gives for a language says it all, whatever the reading made of it. */
function cleanOwnLevel({ kind, level, ownLevel }: RawUnderstoodGoal): UnderstoodGoal["ownLevel"] {
  if (kind !== "language") {
    return ownLevel === "conversational" ? "basic" : (ownLevel ?? undefined);
  }

  const score = parseCefrScore(level);
  return score === null ? (ownLevel ?? undefined) : CEFR_OWN_LEVELS[toCefrLevel(score)];
}

function normalizeGoal({
  goal: read,
  today,
}: {
  goal: RawUnderstoodGoal;
  today: string;
}): UnderstoodGoal | null {
  const goal = { ...read, countryDependent: isCountryDependent(read) };
  const title = cleanText(goal.title);

  const { targetLanguage, targetRegion } = cleanTargetLanguage({
    code: goal.targetLanguage,
    kind: goal.kind,
  });

  if (!title || (goal.kind === "language" && !targetLanguage)) {
    return null;
  }

  const targetDate =
    goal.kind === "exam" ? cleanTargetDate({ date: goal.targetDate, today }) : undefined;

  return {
    breadth: learnBreadth(goal),
    contentCountry: hasOwnCountry(goal) ? cleanCountry(goal.contentCountry) : undefined,
    countryDependent: goal.countryDependent,
    displayName: cleanText(goal.displayName),
    examCountries: cleanExamCountries(goal),
    ...cleanExamFields({ goal, targetDate }),
    institution: cleanText(goal.institution),
    kind: goal.kind,
    languageFocus: goal.kind === "language" ? (goal.languageFocus ?? undefined) : undefined,
    level: cleanText(goal.level),
    nativeLanguage: goal.kind === "language" ? cleanNativeLanguage(goal.nativeLanguage) : undefined,
    ownLevel: cleanOwnLevel(goal),
    purpose: goal.kind === "learn" ? (goal.purpose ?? undefined) : undefined,
    reason: cleanText(goal.reason),
    role: cleanText(goal.role),
    subject: cleanText(goal.subject) ?? title,
    subjectIsDiscipline: goal.kind === "learn" && goal.subjectIsDiscipline,
    targetCourse: cleanHeading(goal.targetCourse),
    targetDate,
    targetLanguage,
    targetPosition: cleanText(goal.targetPosition),
    targetRegion,
    targetScore: cleanText(goal.targetScore),
    title,
  };
}

type MaterialIntent = "exam" | "understand" | null;

/** The learner chose an exam on their material or to learn it, which models sometimes read the other way. */
function withChosenKind({
  goals: [main, ...others],
  materialIntent,
}: {
  goals: RawUnderstoodGoal[];
  materialIntent: MaterialIntent;
}): RawUnderstoodGoal[] {
  if (!main || !materialIntent || main.kind === "language") {
    return main ? [main, ...others] : others;
  }

  return [{ ...main, kind: materialIntent === "exam" ? "exam" : "learn" }, ...others];
}

function normalizeGoals({
  materialIntent,
  raw,
  today,
}: {
  materialIntent: MaterialIntent;
  raw: RawGoalUnderstanding;
  today: string;
}): GoalUnderstanding {
  const kept = withChosenKind({ goals: raw.goals, materialIntent })
    .slice(0, MAX_GOALS)
    .flatMap((goal) => {
      const normalized = normalizeGoal({ goal, today });
      return normalized ?? [];
    });

  return kept.length > 0 ? { goals: kept, route: "goals" } : OPEN_QUESTION;
}

/**
 * A route that lost what it needs becomes `unclear`, so the learner is asked to say more instead of
 * getting a broken plan.
 */
export function normalizeGoalUnderstanding({
  materialIntent = null,
  raw,
  today,
}: {
  /** What the learner chose to do with the material they attached, which sets the main goal's kind. */
  materialIntent?: MaterialIntent;
  raw: RawGoalUnderstanding;
  today: string;
}): GoalUnderstanding {
  switch (raw.route) {
    case "explain": {
      const question = cleanText(raw.question);
      return question ? { question, route: "explain" } : OPEN_QUESTION;
    }
    case "instrument": {
      const instrument = cleanText(raw.instrument);
      return instrument ? { instrument, route: "instrument" } : OPEN_QUESTION;
    }
    case "goals":
      return normalizeGoals({ materialIntent, raw, today });
    case "unclear": {
      const question = cleanText(raw.question);
      const choices = cleanTexts(raw.choices) ?? [];

      return question
        ? {
            choices: choices.length > 1 ? choices.slice(0, MAX_CHOICES) : [],
            question,
            route: "unclear",
          }
        : OPEN_QUESTION;
    }
    case "unsafe":
      return { route: raw.route };
    default:
      return OPEN_QUESTION;
  }
}
