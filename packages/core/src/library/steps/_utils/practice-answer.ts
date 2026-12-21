import { parseLocalizedNumber } from "@zoonk/utils/localized-number";
import { solutionInputs } from "../../activities/activity-expected";
import { type ActivityStepContent, getActivityTemplate } from "../../activities/activity-templates";
import { words } from "../../activities/templates/_utils/practice-words";
import { practicePromptProblem } from "../../quality/_utils/reading-level";

function numbers(text: string, locale: string) {
  const tokens =
    text
      .normalize("NFKC")
      .replaceAll("−", "-")
      .replaceAll(/(?<=\d) (?=\d{3}\b)/gu, "")
      .match(/[+-]?\d+(?:[.,]\d+)*/gu) ?? [];

  return tokens.flatMap((token) => parseLocalizedNumber({ locale, text: token }) ?? []);
}

function cueProblem(content: ActivityStepContent, locale: string, lines: string[]): string | null {
  const { check } = content;

  if (content.template === "categorize") {
    const groups = new Map(
      content.fields.groups.map(({ id, label, rule }) => [id, [words(label), words(rule)]]),
    );

    for (const item of content.fields.items) {
      const cues = groups.get(item.groupId);
      const card = ` ${words(item.text)} `;

      if (cues?.some((cue) => cue && card.includes(` ${cue} `))) {
        return "practice: Give evidence without repeating the correct group label or rule on its card.";
      }
    }
  }

  if (content.template === "stepSolver") {
    if (check.kind === "numeric") {
      return "practice: This tool computes its own numeric answer. Use interaction for choosing operations or a check for calculation.";
    }

    for (const step of content.fields.steps) {
      if (
        step.choices.some(
          (choice) =>
            choice.isCorrect &&
            choice.text.includes("=") &&
            numbers(choice.text, locale).includes(step.value),
        )
      ) {
        return "practice: Offer operations without giving the calculated answer.";
      }
    }
  }

  return (
    getActivityTemplate(content.template)?.cueProblem({
      fields: content.fields,
      lines,
      locale,
      prompt: content.prompt,
    }) ?? null
  );
}

export function practiceAnswerProblem({
  content,
  locale,
}: {
  content: ActivityStepContent;
  locale: string;
}): string | null {
  const { check, practice } = content;

  if (!practice) {
    return "practice: Include a bridge and two or three hints.";
  }

  const lines = [
    practice.bridge.title,
    practice.bridge.text,
    ...practice.hints.map((hint) => hint.text),
  ];

  const problem =
    practicePromptProblem(content.prompt, locale) ?? cueProblem(content, locale, lines);

  if (problem || (check.kind !== "numeric" && check.kind !== "choice")) {
    return problem;
  }

  const choice = check.kind === "choice" ? check.options.find((option) => option.isCorrect) : null;

  if (choice) {
    const answer = words(choice.text);

    if (answer && lines.some((line) => ` ${words(line)} `.includes(` ${answer} `))) {
      return "practice: Keep the correct option out of the bridge and hints.";
    }
  }

  const correct = check.kind === "choice" ? choice?.value : check.answer;

  const inputs = solutionInputs(content, "hints") ?? check.inputs;
  const stated = numbers(`${content.prompt} ${check.question}`, locale);
  const solution = new Set(inputs?.map((input) => input.value));

  if (correct !== undefined && (!inputs || !stated.includes(correct))) {
    solution.add(correct);
  }

  return lines.some((line) => numbers(line, locale).some((value) => solution.has(value)))
    ? "practice: Keep the answer and control settings out of the bridge and hints."
    : null;
}
