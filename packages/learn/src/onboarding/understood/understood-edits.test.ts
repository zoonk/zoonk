import { onboardingDraftEditSchema } from "@zoonk/core/view-models/onboarding/onboarding-draft-edit-contract";
import { describe, expect, it } from "vitest";
import { readEditLimit, toDraftEdit } from "./understood-edits";
import { type EditableField } from "./use-understood-rows";

const TEXT_FIELDS: EditableField[] = [
  { key: "displayName", kind: "text" },
  { key: "institution", kind: "text" },
  { key: "reason", kind: "text" },
  { key: "role", kind: "text" },
  { key: "targetCourse", kind: "text" },
  { key: "targetPosition", kind: "text" },
  { key: "targetScore", kind: "text" },
];

function saves(field: EditableField, length: number): boolean {
  const edit = toDraftEdit({ field, goal: 0, value: "a".repeat(length) });
  return onboardingDraftEditSchema.safeParse(edit).success;
}

describe(readEditLimit, () => {
  it.each(TEXT_FIELDS)("lets the $key editor take exactly what saving it accepts", (field) => {
    const limit = readEditLimit(field);

    expect(saves(field, limit)).toBe(true);
    expect(saves(field, limit + 1)).toBe(false);
  });
});
