import { parseLocalizedNumber } from "@zoonk/utils/localized-number";
import { getActivityExpected } from "../../activities/activity-expected";
import { type ActivityStepContent } from "../../activities/activity-templates";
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

function words(text: string) {
  return (
    text
      .normalize("NFKC")
      .toLowerCase()
      .match(/[\p{L}\p{M}\p{N}]+/gu)
      ?.join(" ") ?? ""
  );
}

function choiceProblem(content: ActivityStepContent, locale: string): string | null {
  const { check } = content;

  if (content.template === "categorize") {
    const groups = new Map(content.fields.groups.map(({ id, label }) => [id, words(label)]));

    for (const item of content.fields.items) {
      const label = groups.get(item.groupId);

      if (label && ` ${words(item.text)} `.includes(` ${label} `)) {
        return "practice: Give evidence without repeating the correct group label on its card.";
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

  return null;
}

function markProblem(
  content: Extract<ActivityStepContent, { template: "markText" }>,
  lines: string[],
) {
  const cues = [content.prompt, ...lines].map((line) => ` ${words(line)} `);

  for (const { target, text } of content.fields.passages) {
    const phrase = words(text);

    if (target && phrase && cues.some((line) => line.includes(` ${phrase} `))) {
      return "practice: Keep the words to mark out of the prompt, bridge and hints.";
    }
  }

  return null;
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

  const problem = practicePromptProblem(content.prompt, locale) ?? choiceProblem(content, locale);

  if (problem) {
    return problem;
  }

  const lines = [
    practice.bridge.title,
    practice.bridge.text,
    ...practice.hints.map((hint) => hint.text),
  ];

  if (content.template === "markText") {
    return markProblem(content, lines);
  }

  if (check.kind !== "numeric" && check.kind !== "choice") {
    return null;
  }

  const choice = check.kind === "choice" ? check.options.find((option) => option.isCorrect) : null;

  if (choice) {
    const answer = words(choice.text);

    if (answer && lines.some((line) => ` ${words(line)} `.includes(` ${answer} `))) {
      return "practice: Keep the correct option out of the bridge and hints.";
    }
  }

  const expected = getActivityExpected(content);
  const correct = check.kind === "choice" ? choice?.value : check.answer;
  const inputs = expected?.kind === "numeric" ? expected.inputs : check.inputs;
  const stated = numbers(`${content.prompt} ${check.question}`, locale);
  const solution = new Set(inputs?.map((input) => input.value));

  if (correct !== undefined && (!inputs || !stated.includes(correct))) {
    solution.add(correct);
  }

  return lines.some((line) => numbers(line, locale).some((value) => solution.has(value)))
    ? "practice: Keep the answer and control settings out of the bridge and hints."
    : null;
}
