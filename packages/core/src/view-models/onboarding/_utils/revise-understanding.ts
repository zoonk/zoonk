import "server-only";
import { getLanguageCountry, isCountryCode } from "@zoonk/utils/countries";
import { type LanguageFocus } from "@zoonk/utils/language-focus";
import { splitTargetLanguage } from "@zoonk/utils/language-regions";
import { type ReadingScript, isReadingScriptOf } from "@zoonk/utils/reading-script";
import { loadTargetCutoff } from "../../../exams/cutoffs/load-target-cutoff";
import { toContentCountryView } from "../../../goals/_utils/content-country-view";
import { isGoalRegion } from "../../../goals/_utils/goal-region";
import { type GoalDraft } from "../../../goals/goal-contract";
import { isLanguageAim } from "../../../language/aims/language-aims";
import { canHaveLanguageFocus } from "../../../language/aims/language-focus";
import { type InstrumentId } from "../../../library/instruments/play-contract";
import { type GoalUnderstandingView, type UnderstoodGoalView } from "../onboarding-contract";
import { type OnboardingDraftEdit } from "../onboarding-draft-edit-contract";
import { getUnderstoodAim } from "./understanding-view";

type GoalsUnderstanding = Extract<GoalUnderstandingView, { status: "goals" }>;
type GoalEdit = OnboardingDraftEdit;
type Details = NonNullable<GoalDraft["details"]>;
type TextEdit = Extract<GoalEdit, { value: string | null; field: string }>;

function withoutKey<Value extends object, Key extends keyof Value>(
  value: Value,
  key: Key,
): Omit<Value, Key> {
  const { [key]: _removed, ...rest } = value;
  return rest;
}

function setDetail({
  details,
  key,
  value,
}: {
  details: Details;
  key: string;
  value: string | null;
}) {
  return value === null ? withoutKey(details, key) : { ...details, [key]: value };
}

/** null restores exam dates; a learner deadline overrides them. */
function reviseTargetDate({
  goal,
  value,
}: {
  goal: UnderstoodGoalView;
  value: string | null;
}): UnderstoodGoalView {
  const draft = withoutKey(goal.draft, "targetDate");
  return { ...goal, draft: value === null ? draft : { ...draft, targetDate: value } };
}

function reviseTargetRegion({
  goal,
  value,
}: {
  goal: UnderstoodGoalView;
  value: string | null;
}): UnderstoodGoalView | null {
  const draft = withoutKey(goal.draft, "targetRegion");

  if (value === null) {
    return { ...goal, draft };
  }

  const { kind, language, targetLanguage = null } = draft;

  return isGoalRegion({ goal: { kind, language, targetLanguage }, region: value })
    ? { ...goal, draft: { ...draft, targetRegion: value } }
    : null;
}

/** The script leaves the tag (`sr-Latn`) for its own field, so the tag never contradicts it. */
function reviseReadingScript({
  goal,
  value,
}: {
  goal: UnderstoodGoalView;
  value: ReadingScript;
}): UnderstoodGoalView | null {
  const { kind, targetLanguage: tag } = goal.draft;

  if (kind !== "language" || !tag) {
    return null;
  }

  const { targetLanguage } = splitTargetLanguage(tag);

  return isReadingScriptOf(targetLanguage, value)
    ? { ...goal, draft: { ...goal.draft, readingScript: value, targetLanguage } }
    : null;
}

/** The goal is named after its instrument, so it takes the new one's name. */
function reviseInstrument({
  goal,
  value,
}: {
  goal: UnderstoodGoalView;
  value: InstrumentId;
}): UnderstoodGoalView | null {
  const choice = goal.instrumentChoices.find(({ id }) => id === value);

  return choice
    ? {
        ...goal,
        draft: {
          ...goal.draft,
          details: { ...goal.draft.details, playsInstrument: choice.id, subject: choice.name },
          displayName: choice.name,
          instrument: choice.id,
          title: choice.name,
        },
      }
    : null;
}

function reviseGoal({
  edit,
  goal,
}: {
  edit: Exclude<GoalEdit, { field: "instrument" | "languageFocus" | "purpose" }>;
  goal: UnderstoodGoalView;
}): UnderstoodGoalView | null {
  switch (edit.field) {
    case "contentCountry":
      return goal.draft.kind === "learn" && (edit.value === null || isCountryCode(edit.value))
        ? {
            ...goal,
            contentCountry: goal.countryDependent
              ? toContentCountryView({
                  code: edit.value ?? getLanguageCountry(goal.draft.language),
                  editable: true,
                  kind: "content",
                  language: goal.draft.language,
                  source: "picked",
                })
              : null,
            draft: { ...goal.draft, contentCountry: edit.value },
          }
        : null;
    case "displayName":
    case "title":
      return { ...goal, draft: { ...goal.draft, [edit.field]: edit.value } };
    case "targetDate":
      return reviseTargetDate({ goal, value: edit.value });
    case "targetRegion":
      return reviseTargetRegion({ goal, value: edit.value });
    case "readingScript":
      return reviseReadingScript({ goal, value: edit.value });
    case "targetScore":
      return goal.draft.kind === "language" && !isLanguageAim(edit.value)
        ? null
        : setTextDetail({ edit, goal });
    case "institution":
    case "reason":
    case "role":
    case "targetCourse":
    case "targetPosition":
      return setTextDetail({ edit, goal });
    default:
      return null;
  }
}

function getCardFocus(goal: UnderstoodGoalView): { languageFocus?: LanguageFocus } {
  const { details = {}, kind } = goal.draft;

  return canHaveLanguageFocus({ details, kind })
    ? { languageFocus: goal.languageFocus ?? "balanced" }
    : {};
}

function reviseAnyGoal({
  edit,
  goal,
}: {
  edit: GoalEdit;
  goal: UnderstoodGoalView;
}): UnderstoodGoalView | null {
  if (edit.field === "purpose") {
    return goal.draft.kind === "learn" ? setTextDetail({ edit, goal }) : null;
  }

  if (edit.field === "instrument") {
    return reviseInstrument({ goal, value: edit.value });
  }

  if (edit.field !== "languageFocus") {
    return reviseGoal({ edit, goal });
  }

  return goal.languageFocus ? { ...goal, languageFocus: edit.value } : null;
}

function setTextDetail({
  edit,
  goal,
}: {
  edit: Exclude<TextEdit, { field: "targetDate" | "targetRegion" }>;
  goal: UnderstoodGoalView;
}): UnderstoodGoalView {
  const details = setDetail({
    details: goal.draft.details ?? {},
    key: edit.field,
    value: edit.value,
  });

  return { ...goal, draft: { ...goal.draft, details } };
}

/** Recomputes dependent fields; returns null for an inapplicable fix. */
export async function reviseUnderstanding({
  edit,
  understanding,
}: {
  edit: OnboardingDraftEdit;
  understanding: GoalsUnderstanding;
}): Promise<GoalsUnderstanding | null> {
  const goal = understanding.goals[edit.goal];
  const revised = goal ? reviseAnyGoal({ edit, goal }) : null;

  if (!revised) {
    return null;
  }

  const cutoff = await loadTargetCutoff({
    details: revised.draft.details,
    examBlueprintId: revised.draft.examBlueprintId,
    language: revised.draft.language,
  });

  return {
    ...understanding,
    goals: understanding.goals.with(edit.goal, {
      ...withoutKey(revised, "languageFocus"),
      ...getCardFocus(revised),
      cutoff,
      languageAim: getUnderstoodAim(revised.draft),
    }),
  };
}
