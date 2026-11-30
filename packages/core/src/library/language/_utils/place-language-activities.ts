import { type StepKind } from "@zoonk/db";

export type Template = "dialogue" | "patternTable";

const AFTER_DIALOGUE = new Set<StepKind>(["spokenAnswer", "typedAnswer", "summary"]);

type Step = { kind: StepKind };

/** Where new lessons put each screen: the table right after the tip, the dialogue before speaking. */
function findSlots(steps: readonly Step[]): Record<Template, number> {
  const tip = steps.findIndex((step) => step.kind === "explanation");
  const firstSpoken = steps.findIndex((step) => AFTER_DIALOGUE.has(step.kind));

  return { dialogue: firstSpoken === -1 ? steps.length : firstSpoken, patternTable: tip + 1 };
}

export function placeActivities<T extends Step>({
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
