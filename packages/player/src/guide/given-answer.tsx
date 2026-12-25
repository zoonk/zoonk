import { type GuideTurn } from "@zoonk/core/library/activities/guide/guide-contract";
import { VerdictBarReason } from "@zoonk/learn/_components/verdict-bar";
import { displayDigits, useFormatNumber } from "@zoonk/learn/_utils/use-format-number";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { writtenFractionDigits } from "@zoonk/utils/localized-number";

/** Every decimal of a right number, so it reads the same as in the reason under it. */
function exactly({
  accepts: { value },
  unit: ending,
}: Extract<GuideTurn["move"], { kind: "type" }>) {
  const unit = ending ?? undefined;
  const digits = Math.max(displayDigits(value, unit), writtenFractionDigits(value));
  return { maximumFractionDigits: digits, unit };
}

/** On a phone the answers leave with the question, so one the app gave is named. */
export function GivenAnswer({ move }: { move: GuideTurn["move"] }) {
  const format = useFormatNumber();

  // A piece of code is already in its place in the program.
  const right =
    move.kind === "pick" && !move.isCode && move.options.find(({ isCorrect }) => isCorrect);

  if (!right && move.kind !== "type") {
    return null;
  }

  return (
    <VerdictBarReason className="font-semibold lg:hidden">
      {move.kind === "type" && format(move.accepts.value, exactly(move))}
      {right && <LessonRichText text={right.text} />}
    </VerdictBarReason>
  );
}
