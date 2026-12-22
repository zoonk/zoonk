import "server-only";
import { type GoalUnderstanding, type UnderstoodGoal } from "@zoonk/ai/tasks/goals/understand-goal";
import { type LanguageFocus } from "@zoonk/utils/language-focus";
import { splitTargetLanguage } from "@zoonk/utils/language-regions";
import { getScriptChoices } from "@zoonk/utils/reading-script";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { loadTargetCutoff } from "../../../exams/cutoffs/load-target-cutoff";
import { findMeantExamDay, getKeptMonthStart } from "../../../exams/kept-month";
import { toContentCountryView } from "../../../goals/_utils/content-country-view";
import { defaultDisplayName } from "../../../goals/_utils/goal-display-name";
import { getGoalRegionChoices } from "../../../goals/_utils/goal-region";
import { type GoalDraft } from "../../../goals/goal-contract";
import { type InstrumentChoice } from "../../../goals/instrument-choice-contract";
import { listInstrumentChoices, matchInstrument } from "../../../goals/match-instrument";
import { toLanguageAimView } from "../../../language/aims/language-aims";
import { canHaveLanguageFocus } from "../../../language/aims/language-focus";
import { toIsoDate } from "../../../plans/path/plan-date";
import { type GoalUnderstandingView, type UnderstoodGoalView } from "../onboarding-contract";
import { type FoundExam, toExamFacts } from "./exam-facts";

export type UnderstandingContext = {
  homeCountry?: string | null;
  goal: string;
  language: string;
  onboardingId: string;
  today: string;
};

type DetailValue = NonNullable<GoalDraft["details"]>[string];

export function getUnderstoodAim(draft: Pick<GoalDraft, "details" | "kind" | "targetLanguage">) {
  return draft.kind === "language"
    ? toLanguageAimView({
        details: draft.details ?? {},
        targetLanguage: draft.targetLanguage ?? null,
      })
    : null;
}

/** The learner's own date, so "this year" and "in March" read from where they are. */
export function getLearnerToday(timeZone: string): string {
  return toIsoDate(getDateInTimeZone({ date: new Date(), timeZone }));
}

function compactDetails(details: Record<string, DetailValue | undefined>) {
  return Object.fromEntries(
    Object.entries(details).filter(
      (entry): entry is [string, DetailValue] => entry[1] !== undefined,
    ),
  );
}

/** Offer conflicting official notice dates without replacing the learner's month; never offer estimates. */
function getOfferedNoticeDay({
  dates,
  goal,
  today,
}: {
  dates: readonly { date: string; estimated: boolean; sitting: number }[];
  goal: Pick<UnderstoodGoal, "examMonth" | "examYear">;
  today: string;
}): string | undefined {
  const details = { examMonth: goal.examMonth, examYear: goal.examYear };
  const day = findMeantExamDay({ days: dates, details, from: today, goalDate: null });

  if (!day || dates.some((date) => date.estimated)) {
    return undefined;
  }

  return getKeptMonthStart({ details, noticeDay: day.date, today }) ? day.date : undefined;
}

function understoodCountrySource({
  context,
  goal,
}: {
  context: UnderstandingContext;
  goal: UnderstoodGoal;
}) {
  if (goal.contentCountry) {
    return "said" as const;
  }

  return goal.kind === "learn" && context.homeCountry ? ("home" as const) : ("default" as const);
}

function understoodCountry({
  context,
  goal,
}: {
  context: UnderstandingContext;
  goal: UnderstoodGoal;
}) {
  switch (goal.kind) {
    case "learn":
      return goal.contentCountry ?? context.homeCountry ?? null;
    case "exam":
      return goal.contentCountry ?? null;
    case "language":
      return null;
    default:
      return null;
  }
}

function getCardLanguageFocus({
  details,
  goal,
}: {
  details: Record<string, unknown>;
  goal: UnderstoodGoal;
}): { languageFocus?: LanguageFocus } {
  return canHaveLanguageFocus({ details, kind: goal.kind })
    ? { languageFocus: goal.languageFocus ?? "balanced" }
    : {};
}

function withExamCountries({ examCountries }: UnderstoodGoal): { examCountries?: string[] } {
  return examCountries && examCountries.length > 0 ? { examCountries } : {};
}

function getDraftDate(goal: UnderstoodGoal, exam: ReturnType<typeof toExamFacts> | null) {
  return goal.kind === "exam" ? (goal.targetDate ?? exam?.targetDate ?? undefined) : undefined;
}

async function toGoalView({
  context,
  found,
  goal,
}: {
  context: UnderstandingContext;
  found: FoundExam | null;
  goal: UnderstoodGoal;
}): Promise<UnderstoodGoalView> {
  const { language, onboardingId, today } = context;
  const exam = found ? toExamFacts(found) : null;
  const contentCountry = understoodCountry({ context, goal });
  const source = understoodCountrySource({ context, goal });

  const details = compactDetails({
    answered: goal.examNotBooked ? ["targetDate"] : [],
    classTest: goal.classTest,
    examDay: goal.examDay,
    examMonth: goal.examMonth,
    examName: goal.examName,
    examOption: goal.examOption,
    examSubjects: goal.examSubjects,
    examTarget: goal.examTarget,
    examYear: exam?.pastYear ? undefined : goal.examYear,
    institution: goal.institution,
    level: goal.ownLevel,
    levelNote: goal.level,
    nativeLanguage: goal.nativeLanguage,
    offeredNoticeDay: getOfferedNoticeDay({ dates: exam?.dates ?? [], goal, today }),
    onboardingId,
    positionFromReading: goal.targetPosition,
    purpose: goal.purpose,
    reason: goal.reason,
    role: goal.role,
    subject: goal.subject,
    targetCourse: goal.targetCourse,
    targetPosition: goal.targetPosition,
    targetScore: goal.targetScore,
  });

  const cutoff = await loadTargetCutoff({ details, examBlueprintId: exam?.blueprintId, language });

  const { readingScript, regionChoices, scriptChoices, targetLanguage } = understoodLanguage({
    goal,
    language,
  });

  return {
    ...(goal.breadth && { breadth: goal.breadth }),
    ...withExamCountries(goal),
    contentCountry: goal.countryDependent
      ? toContentCountryView({
          code: contentCountry,
          editable: goal.kind !== "exam",
          kind: goal.kind === "exam" ? "exam" : "content",
          language,
          source,
        })
      : null,
    countryDependent: goal.countryDependent,
    cutoff,
    draft: {
      ...(contentCountry && { contentCountry }),
      details,
      displayName: goal.displayName ?? defaultDisplayName({ ...goal, details, language }),
      examBlueprintId: exam?.blueprintId ?? undefined,
      kind: goal.kind,
      language,
      prompt: context.goal,
      ...(readingScript && { readingScript }),
      targetDate: getDraftDate(goal, exam),
      targetLanguage,
      targetRegion: goal.targetRegion,
      title: goal.title,
    },
    examDates: exam?.dates ?? [],
    instrumentChoices: [],
    languageAim: getUnderstoodAim({ details, kind: goal.kind, targetLanguage }),
    ...getCardLanguageFocus({ details, goal }),
    regionChoices,
    scriptChoices,
    subjectIsDiscipline: goal.subjectIsDiscipline,
  };
}

/** A script the learner named (`sr-Latn`) goes in its own field, as a card edit keeps it. */
function understoodLanguage({ goal, language }: { goal: UnderstoodGoal; language: string }) {
  const named = goal.targetLanguage ? splitTargetLanguage(goal.targetLanguage) : null;
  const targetLanguage = named?.readingScript ? named.targetLanguage : goal.targetLanguage;

  return {
    readingScript: named?.readingScript ?? null,
    regionChoices: getGoalRegionChoices({
      kind: goal.kind,
      language,
      targetLanguage: targetLanguage ?? null,
    }),
    scriptChoices:
      goal.kind === "language" && targetLanguage
        ? getScriptChoices({ language: targetLanguage, userLanguage: language })
        : [],
    targetLanguage,
  };
}

async function toGoalsView({
  context,
  exams,
  understanding,
}: {
  context: UnderstandingContext;
  exams: readonly (FoundExam | null)[];
  understanding: Extract<GoalUnderstanding, { route: "goals" }>;
}): Promise<GoalUnderstandingView> {
  const goals = await Promise.all(
    understanding.goals.map((goal, index) =>
      toGoalView({ context, found: exams[index] ?? null, goal }),
    ),
  );

  return { goals, status: "goals" };
}

/** A goal like any other, started on the instrument's course: no exam, country or research. */
function toInstrumentGoalView({
  context: { goal, language, onboardingId },
  instrument,
}: {
  context: UnderstandingContext;
  instrument: InstrumentChoice;
}): UnderstoodGoalView {
  return {
    contentCountry: null,
    countryDependent: false,
    cutoff: null,
    draft: {
      details: {
        answered: [],
        onboardingId,
        playsInstrument: instrument.id,
        subject: instrument.name,
      },
      displayName: instrument.name,
      instrument: instrument.id,
      kind: "learn",
      language,
      prompt: goal,
      title: instrument.name,
    },
    examDates: [],
    instrumentChoices: listInstrumentChoices(language),
    languageAim: null,
    regionChoices: [],
    scriptChoices: [],
    subjectIsDiscipline: false,
  };
}

function toInstrumentView({
  context,
  named,
}: {
  context: UnderstandingContext;
  named: string;
}): GoalUnderstandingView {
  const instrument = matchInstrument({ language: context.language, text: named });

  return instrument
    ? { goals: [toInstrumentGoalView({ context, instrument })], status: "goals" }
    : {
        instrument: named,
        instrumentChoices: listInstrumentChoices(context.language),
        status: "instrument",
      };
}

/** `exams` is by goal: what the run found for that goal's named exam, or null; learner-supplied targets are kept. */
export async function toUnderstandingView({
  context,
  exams,
  understanding,
}: {
  context: UnderstandingContext;
  exams: readonly (FoundExam | null)[];
  understanding: GoalUnderstanding;
}): Promise<GoalUnderstandingView> {
  switch (understanding.route) {
    case "explain":
      return { question: understanding.question, status: "explain" };
    case "instrument":
      return toInstrumentView({ context, named: understanding.instrument });
    case "goals":
      return toGoalsView({ context, exams, understanding });
    case "unclear":
      return {
        choices: understanding.choices,
        question: understanding.question,
        status: "unclear",
      };
    case "unsafe":
      return { status: understanding.route };
    default:
      return understanding satisfies never;
  }
}
