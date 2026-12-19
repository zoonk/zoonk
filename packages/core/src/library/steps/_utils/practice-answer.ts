import { parseLocalizedNumber } from "@zoonk/utils/localized-number";
import { getActivityExpected } from "../../activities/activity-expected";
import {
  type ActivityContentFor,
  type ActivityStepContent,
} from "../../activities/activity-templates";
import { mapRegions, regionName } from "../../activities/map-regions";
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

function mapAnswerProblem({
  content,
  lines,
  locale,
}: {
  content: ActivityContentFor<"mapExplorer">;
  lines: string[];
  locale: string;
}) {
  const { baseMapId, target } = content.fields;

  if (!target) {
    return null;
  }

  const names = new Intl.DisplayNames([locale], { type: "region" });
  const given = ` ${words(content.prompt)} `;

  const answers = mapRegions(baseMapId)
    .flatMap((region) =>
      target.ids.includes(region.id) ? [region.name, regionName(region, names)] : [],
    )
    .map((name) => ` ${words(name)} `)
    .filter((name) => !given.includes(name));

  if (lines.some((line) => answers.some((name) => ` ${words(line)} `.includes(name)))) {
    return "practice: Keep the correct region out of hints and bridge unless it is the stated target.";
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

  if (check.kind !== "numeric" && check.kind !== "choice") {
    return content.template === "mapExplorer" ? mapAnswerProblem({ content, lines, locale }) : null;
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
