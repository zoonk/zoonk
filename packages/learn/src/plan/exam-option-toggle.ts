import { type ExamChoiceView } from "@zoonk/core/exams/choices/exam-choice-contract";

/**
 * The options picked after a tap on `name`, in the notice's order. An option candidates take only in
 * a fixed pick ticks or unticks that whole pick in place of the rest; one that combines joins the
 * others that combine, up to `take`, and is null once they're full.
 */
export function toggleExamOption({
  choice,
  name,
  picked,
}: {
  choice: Pick<ExamChoiceView, "options" | "take">;
  name: string;
  picked: readonly string[];
}): string[] | null {
  const fixedPickOf = (option: string) =>
    choice.options.find((item) => item.name === option)?.fixedPick ?? null;

  const fixed = fixedPickOf(name);

  if (fixed) {
    return fixed.every((option) => picked.includes(option)) ? [] : fixed;
  }

  const combined = picked.filter((option) => !fixedPickOf(option));

  if (combined.includes(name)) {
    return combined.filter((option) => option !== name);
  }

  return combined.length < choice.take
    ? choice.options.flatMap((option) =>
        option.name === name || combined.includes(option.name) ? [option.name] : [],
      )
    : null;
}
