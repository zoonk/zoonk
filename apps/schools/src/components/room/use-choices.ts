import { type RoomQuestion } from "@/lib/room/room-run";
import { CARD_LETTERS } from "@zoonk/core/schools/room/room-answers";
import { useTrueFalseLabels } from "@zoonk/learn/questions/use-true-false-labels";

export type ShownChoice = { letter: string; text: string };

/** Each choice with the side of the card that says it. True or false has the app's own words. */
export function useChoices(
  question: Pick<RoomQuestion, "isTrueFalse" | "options"> | null,
): ShownChoice[] {
  const { answerLabel } = useTrueFalseLabels("trueFalse");
  const texts = question?.isTrueFalse ? [answerLabel(true), answerLabel(false)] : question?.options;
  return (texts ?? []).map((text, index) => ({ letter: CARD_LETTERS[index] ?? "", text }));
}
