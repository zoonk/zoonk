import { createHash } from "node:crypto";
import { type PlayableLibraryStep } from "../../lesson-player/playable-lesson";
import { type AskedQuestion } from "./asked-question";

/** The digits of a hash laid out as a UUID that says it's made from a name (version 8 of RFC 9562). */
const AS_UUID = /^(?<one>.{8})(?<two>.{4}).(?<three>.{3}).(?<four>.{3})(?<five>.{12}).*$/u;

/** The same parts always give the same id. */
export function toStableId(...parts: string[]): string {
  return createHash("sha256")
    .update(parts.join("\n"))
    .digest("hex")
    .replace(AS_UUID, "$<one>-$<two>-8$<three>-8$<four>-$<five>");
}

export type SituationQuestion = AskedQuestion & { groupId: string; situationId: string };

/**
 * A lesson's last question puts one thing after another where it goes. Each is a question of its own to
 * whoever reads how a class did: one missed is one missed, never all of them. Null for any other screen.
 */
export function listSituationQuestions(step: PlayableLibraryStep): SituationQuestion[] | null {
  if (
    step.kind !== "activity" ||
    step.content.template !== "categorize" ||
    !step.content.fields.drawn
  ) {
    return null;
  }

  const { drawn, groups, items } = step.content.fields;
  const options = groups.map(({ label }) => label);

  return items.map(({ groupId, id: situationId, text }) => {
    const ask = drawn.asks.find(({ itemId }) => itemId === situationId)?.ask;

    return {
      correctAnswer: groups.find(({ id }) => id === groupId)?.label ?? null,
      format: "check",
      groupId,
      id: toStableId(step.id, situationId),
      options,
      question: [text, ask].filter(Boolean).join("\n\n"),
      situationId,
    };
  });
}
