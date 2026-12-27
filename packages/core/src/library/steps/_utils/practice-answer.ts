import { parseLocalizedNumber } from "@zoonk/utils/localized-number";
import { saysPhrase } from "@zoonk/utils/says-phrase";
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

const STEM_LENGTH = 5;

function cardTokens(text: string) {
  const parts =
    text
      .normalize("NFKC")
      .toLowerCase()
      .match(/[+-]?\p{Nd}+(?:[.,]\p{Nd}+)*|[\p{L}\p{M}]{2,}/gu) ?? [];

  return new Set(parts.map((part) => (/^\p{L}/u.test(part) ? part.slice(0, STEM_LENGTH) : part)));
}

function sortingClue(
  { groups, items }: Extract<ActivityStepContent, { template: "categorize" }>["fields"],
  locale: string,
) {
  if (groups.length !== 2 || /^(?:zh|ja|th|lo|km|my)(?:-|$)/iu.test(locale)) {
    return null;
  }

  const cards = items.map(({ groupId, text }) => ({ groupId, tokens: cardTokens(text) }));

  for (const group of groups) {
    const own = cards.filter((card) => card.groupId === group.id);
    const other = cards.filter((card) => card.groupId !== group.id);

    const key =
      own.length >= 2 &&
      other.length > 0 &&
      [...(own[0]?.tokens ?? [])].find(
        (token) =>
          own.every((card) => card.tokens.has(token)) &&
          other.every((card) => !card.tokens.has(token)),
      );

    if (key) {
      return `practice: Every card with “${key}” belongs to “${group.label}”. Put that clue on both sides or remove it.`;
    }
  }

  return null;
}

function cueProblem(content: ActivityStepContent, locale: string, lines: string[]): string | null {
  const { check } = content;

  if (content.template === "categorize") {
    const groups = new Map(
      content.fields.groups.map(({ id, label, rule }) => [id, [words(label), words(rule)]]),
    );

    for (const item of content.fields.items) {
      const cues = groups.get(item.groupId);
      const text = words(item.text);

      if (cues?.some((phrase) => saysPhrase({ phrase, text }))) {
        return "practice: Give evidence without repeating the correct group label or rule on its card.";
      }
    }

    return sortingClue(content.fields, locale);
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
    const phrase = words(choice.text);

    if (lines.some((line) => saysPhrase({ phrase, text: words(line) }))) {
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
