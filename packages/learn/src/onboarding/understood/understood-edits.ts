import { MAX_GOAL_TITLE_LENGTH } from "@zoonk/core/goals/goal-input-limits";
import { instrumentIdSchema } from "@zoonk/core/library/instruments/play-contract";
import { type UnderstoodGoalView } from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { type OnboardingDraftEdit } from "@zoonk/core/view-models/onboarding/onboarding-draft-edit-contract";
import { MAX_ONBOARDING_ANSWER_LENGTH } from "@zoonk/core/view-models/onboarding/onboarding-limits";
import { readGoalPurpose } from "@zoonk/utils/goal-purpose";
import { isLanguageFocus } from "@zoonk/utils/language-focus";
import { isReadingScript } from "@zoonk/utils/reading-script";
import { type EditableField, type UnderstoodRow } from "./use-understood-rows";

type GoalDraft = UnderstoodGoalView["draft"];

export function readEditLimit(field: EditableField): number {
  return field.key === "displayName" ? MAX_GOAL_TITLE_LENGTH : MAX_ONBOARDING_ANSWER_LENGTH;
}

const DRAFT_KEYS = [
  "contentCountry",
  "displayName",
  "instrument",
  "readingScript",
  "targetRegion",
] as const satisfies (EditableField["key"] & keyof GoalDraft)[];

export function readEditValue({ draft, row }: { draft: GoalDraft; row: UnderstoodRow }): string {
  const field = row.editable;

  if (!field) {
    return row.editDefault ?? row.value;
  }

  const draftKey = DRAFT_KEYS.find((key) => key === field.key);

  if (draftKey) {
    return draft[draftKey] ?? "";
  }

  if (field.key === "languageFocus") {
    return row.focus?.value ?? "";
  }

  if (field.key === "targetDate") {
    return draft.targetDate ?? row.editDefault ?? "";
  }

  const value = draft.details?.[field.key];
  return typeof value === "string" ? value : "";
}

export function toDraftEdit({
  field,
  goal,
  value,
}: {
  field: EditableField;
  goal: number;
  value: string;
}): OnboardingDraftEdit {
  if (field.key === "purpose") {
    const purpose = readGoalPurpose(value);

    if (!purpose) {
      throw new Error("Unknown goal purpose");
    }

    return { field: "purpose", goal, value: purpose };
  }

  if (field.key === "targetRegion") {
    return { field: "targetRegion", goal, value: value || null };
  }

  if (field.key === "contentCountry") {
    return { field: "contentCountry", goal, value };
  }

  if (field.key === "readingScript") {
    if (!isReadingScript(value)) {
      throw new Error(`Not a reading script: ${value}`);
    }

    return { field: "readingScript", goal, value };
  }

  if (field.key === "instrument") {
    return { field: "instrument", goal, value: instrumentIdSchema.parse(value) };
  }

  if (field.key === "languageFocus") {
    return { field: "languageFocus", goal, value: isLanguageFocus(value) ? value : "balanced" };
  }

  return { field: field.key, goal, value };
}
