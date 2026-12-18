import { type StepKind } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { safeParseStepContent } from "../../steps/contract/step-contract";
import { type buildLanguageActivities } from "./language-lesson-activities";

export type Template = "conversation" | "patternTable";

const AFTER_CONVERSATION = new Set<StepKind>(["spokenAnswer", "typedAnswer", "summary"]);

type Step = { kind: StepKind };

/** Where new lessons put each screen: the table right after the tip, the conversation before speaking. */
function findSlots(steps: readonly Step[]): Record<Template, number> {
  const tip = steps.findIndex((step) => step.kind === "explanation");
  const firstSpoken = steps.findIndex((step) => AFTER_CONVERSATION.has(step.kind));

  return { conversation: firstSpoken === -1 ? steps.length : firstSpoken, patternTable: tip + 1 };
}

type PublishedStep = Step & { id: string; content: unknown };

/** Which language activity a screen is, or null for any other screen. */
export function readActivityTemplate(step: { kind: StepKind; content: unknown }): Template | null {
  if (step.kind !== "activity") {
    return step.kind === "reply" ? "conversation" : null;
  }

  if (isJsonObject(step.content) && step.content.template === "dialogueSimulator") {
    return "conversation";
  }

  const parsed = safeParseStepContent("activity", step.content);
  return parsed.success && parsed.data.template === "patternTable" ? "patternTable" : null;
}

type ProposedReply = NonNullable<
  ReturnType<typeof buildLanguageActivities>["conversation"]["content"]
>[number];

type Addition =
  | { content: object; template: "patternTable" }
  | (ProposedReply & { template: "conversation" });

export function placeLanguageDraft<T extends PublishedStep>({
  activities,
  steps,
}: {
  activities: { conversation?: ProposedReply[]; patternTable?: object };
  steps: readonly T[];
}) {
  const kept = steps.filter((step) =>
    step.kind === "reply"
      ? !activities.conversation
      : readActivityTemplate(step) !== "conversation",
  );

  const slots = findSlots(kept);
  const hasTable = kept.some((step) => readActivityTemplate(step) === "patternTable");

  const additions: Addition[] = [
    ...(activities.patternTable && !hasTable
      ? [{ content: activities.patternTable, template: "patternTable" as const }]
      : []),
    ...(activities.conversation ?? []).map((reply) => ({
      ...reply,
      template: "conversation" as const,
    })),
  ];

  const insertAt = (index: number) => additions.filter((entry) => slots[entry.template] === index);

  const placed = [
    ...kept.flatMap((step, index) => [...insertAt(index), { step }]),
    ...insertAt(kept.length),
  ];

  return { placed, replacesConversation: kept.length !== steps.length };
}

export function describeLanguageDraft({
  added,
  replaced,
}: {
  added: readonly Template[];
  replaced: boolean;
}): string {
  const conversation = added.includes("conversation");

  const changes = [
    added.includes("patternTable") && "Adds a pattern table.",
    conversation && (replaced ? "Replaces the conversation." : "Adds a conversation."),
    !conversation && replaced && "Retires the old multiple-choice dialogue.",
  ];

  return changes.filter(Boolean).join(" ");
}
