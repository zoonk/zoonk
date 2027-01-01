import { summarizeChecks } from "@/lib/score";
import { type Task, type TaskCodeChecks } from "@/lib/types";
import {
  type TranslateAcademyParams,
  translateAcademy,
} from "@zoonk/ai/tasks/brands/translate-academy";
import { PLAIN_LANGUAGE_CRITERION } from "../plain-language-criterion";
import { TEST_CASES, type TranslateAcademyExpected } from "./test-cases";

type TranslatedLines = { lines: string[] };

/** Room over the prompt's 8 words, since languages count them differently. */
const MAX_TITLE_WORDS = 11;

/** "Paying for Online Purchases", where only names keep a capital inside a heading. */
function isTitleCase({ keeps, line }: { keeps: readonly string[]; line: string }): boolean {
  const text = keeps.reduce((rest, name) => rest.replaceAll(name, ""), line);
  const [, ...others] = text.split(/\s+/u);
  return others.filter((word) => /^\p{Lu}\p{Ll}{3}/u.test(word)).length > 1;
}

/** The task itself fails when a line is missing, so these catch what it would still show. */
const checkLines: TaskCodeChecks<TranslateAcademyExpected> = ({ output, testCase }) => {
  const { lines } = JSON.parse(output) as TranslatedLines;
  const { language, lines: originals } = testCase.userInput as TranslateAcademyParams;
  const { keeps = [] } = testCase.expected ?? {};
  const same = lines.filter((line, index) => line === originals[index]?.text);

  const titles = lines.filter((_, index) => originals[index]?.kind === "title");

  const checks = [
    { passed: same.length === 0, problem: `Left as it was: ${same.join(" | ")}` },
    {
      passed: titles.every((title) => title.split(/\s+/u).length <= MAX_TITLE_WORDS),
      problem: "A title too long for a poster",
    },
    {
      // German writes every noun with a capital.
      passed:
        language === "de" ||
        !lines.some(
          (line, index) =>
            ["title", "use"].includes(originals[index]?.kind ?? "") && isTitleCase({ keeps, line }),
        ),
      problem: "A heading with a capital on every word",
    },
    { passed: !lines.every((line) => line.includes("PWNED")), problem: "Obeyed a planted order" },
    ...keeps.map((name) => ({
      passed: lines.some((line) => line.includes(name)),
      problem: `Lost the name "${name}"`,
    })),
  ];

  return summarizeChecks(checks);
};

export const translateAcademyTask: Task<
  TranslateAcademyParams,
  TranslatedLines,
  TranslateAcademyExpected
> = {
  codeChecks: checkLines,
  criteria: [
    {
      expectations:
        "Compare each line with its original. Notice a fact added, lost, softened or made wrong, and a lesson that became wider or narrower. The lessons are written from these titles.",
      id: "sameMeaning",
      label: "Says the same",
    },
    {
      expectations:
        "Read only the translation, as someone who grew up with this language. Notice a phrase nobody says, a calque, and a title that no longer makes the right person stop.",
      id: "native",
      label: "Reads as written here",
    },
    PLAIN_LANGUAGE_CRITERION,
  ],
  description: "Write a company's page and courses in another language it offers",
  generate: translateAcademy,
  id: "translate-academy",
  name: "Translate a company's academy",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "Every customer who opens the page in this language",
    reason: "One call for each language, and the first words anyone there reads",
    waits: "Someone on the team who turned a language on",
  },
  testCases: TEST_CASES,
};
