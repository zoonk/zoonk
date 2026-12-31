import { toStableId } from "../../_utils/stable-id";
import { type PlayableLibraryStep } from "../../lesson-player/playable-lesson";
import { type AskedQuestion } from "./asked-question";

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
