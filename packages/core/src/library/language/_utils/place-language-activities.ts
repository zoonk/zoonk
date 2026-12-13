import { type StepKind } from "@zoonk/db";
import { safeParseStepContent } from "../../steps/contract/step-contract";

export type Template = "dialogue" | "patternTable";

const AFTER_DIALOGUE = new Set<StepKind>(["spokenAnswer", "typedAnswer", "summary"]);

type Step = { kind: StepKind };

/** Where new lessons put each screen: the table right after the tip, the dialogue before speaking. */
function findSlots(steps: readonly Step[]): Record<Template, number> {
  const tip = steps.findIndex((step) => step.kind === "explanation");
  const firstSpoken = steps.findIndex((step) => AFTER_DIALOGUE.has(step.kind));

  return { dialogue: firstSpoken === -1 ? steps.length : firstSpoken, patternTable: tip + 1 };
}

function placeActivities<T extends Step>({
  activities,
  steps,
}: {
  activities: Partial<Record<Template, object>>;
  steps: readonly T[];
}) {
  const slots = findSlots(steps);

  const insertAt = (index: number) =>
    (["patternTable", "dialogue"] as const).flatMap((template) => {
      const content = activities[template];
      return content && slots[template] === index ? [{ content, template }] : [];
    });

  return [
    ...steps.flatMap((step, index) => [...insertAt(index), { step }]),
    ...insertAt(steps.length),
  ];
}

type PublishedStep = Step & { id: string; content: unknown };

/** Which language activity a screen is, or null for any other screen. */
export function readActivityTemplate(step: { kind: StepKind; content: unknown }): Template | null {
  const parsed = step.kind === "activity" ? safeParseStepContent("activity", step.content) : null;
  const template = parsed?.success ? parsed.data.template : null;

  if (template === "dialogueSimulator") {
    return "dialogue";
  }

  return template === "patternTable" ? "patternTable" : null;
}

/**
 * Places written activities in a published lesson: a pattern table it lacks after its tip, a
 * dialogue it lacks before its first spoken screen, and a new dialogue in place of the one it has.
 * `keep` drops the activities a check flags, putting the lesson's own dialogue back.
 */
export function placeLanguageDraft<T extends PublishedStep>({
  activities,
  steps,
}: {
  activities: Partial<Record<Template, object>>;
  steps: readonly T[];
}) {
  const oldDialogue = steps.find((step) => readActivityTemplate(step) === "dialogue");
  const hasTable = steps.some((step) => readActivityTemplate(step) === "patternTable");
  const { dialogue } = activities;
  const patternTable = hasTable ? undefined : activities.patternTable;

  const placed = placeActivities({
    activities: {
      ...(dialogue && !oldDialogue ? { dialogue } : {}),
      ...(patternTable ? { patternTable } : {}),
    },
    steps,
  }).map((entry) =>
    dialogue && "step" in entry && entry.step.id === oldDialogue?.id
      ? { content: dialogue, template: "dialogue" as const }
      : entry,
  );

  const keep = (flagged: ReadonlySet<Template>) =>
    placed.flatMap((entry) => {
      if (!("template" in entry) || !flagged.has(entry.template)) {
        return [entry];
      }

      return entry.template === "dialogue" && oldDialogue ? [{ step: oldDialogue }] : [];
    });

  return { keep, placed, replacesDialogue: Boolean(dialogue && oldDialogue) };
}

const TEMPLATE_NAMES: Record<Template, string> = {
  dialogue: "a dialogue",
  patternTable: "a pattern table",
};

/** The reason a staff person reads on the fix a language lesson draft makes. */
export function describeLanguageDraft({
  added,
  replaced,
}: {
  added: readonly Template[];
  replaced: boolean;
}): string {
  const names = added
    .filter((template) => !(replaced && template === "dialogue"))
    .map((template) => TEMPLATE_NAMES[template])
    .join(" and ");

  const adds = names
    ? `Adds ${names} to a language lesson written before language lessons had them, keeping every screen it has.`
    : "";

  const rewrites = replaced
    ? "Rewrites the lesson's dialogue so every wrong reply stays on the question's subject and takes understanding to rule out, keeping every other screen."
    : "";

  return [rewrites, adds].filter(Boolean).join(" ");
}
