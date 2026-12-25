import { getFirstSentence } from "@zoonk/utils/string";
import { solutionInputs } from "../../activities/activity-expected";
import { type ActivityStepContent } from "../../activities/activity-templates";
import { draftPracticeTurns } from "../../activities/guide/build-practice-guide";
import { readNumbers } from "../../quality/_utils/arithmetic";
import { caseProblems } from "./case-problems";
import { type PracticeScreen, linesOf, readPracticeScreens } from "./practice-screens";
import { findScreenProblems, lengthProblem } from "./screen-problems";

const LETTERED = /(?<stem>\p{L}{3,}) (?<label>[A-H]|[1-9])(?![\p{L}\p{N}%°.,:/]|\s*[-+*/=×])/gu;

const ORDERS = ["A B C D E F G H", "1 2 3 4 5 6 7 8 9"].map((order) => order.split(" "));
const MIN_LETTERED = 3;

/** It can be asked on every screen, so it's shorter than a question asked once. */
const PROMPT_BUDGET = 12;

/** Capitals inside a sentence: a name, except in German, which writes every noun with one. */
function namesIn(text: string, language: string): string[] {
  return /^de\b/iu.test(language)
    ? []
    : [...text.matchAll(/(?<=[\p{Ll},] )\p{Lu}\p{Ll}{2,}/gu)].map(([name]) => name);
}

/** "Bill A", "Bill B" and "Bill C": a label the learner has to remember instead of the thing. */
function letteredProblem(screens: readonly PracticeScreen[]) {
  const read = screens.flatMap(({ shown, tell }) => [tell, shown]).join("\n");

  const found = [...read.matchAll(LETTERED)].map(({ groups }) => ({
    label: "",
    stem: "",
    ...groups,
  }));

  const labels = Map.groupBy(found, ({ stem }) => stem.toLowerCase());

  const lettered = [...labels].find(([, given]) => {
    const used = new Set(given.map(({ label }) => label));

    return (
      used.size >= MIN_LETTERED &&
      ORDERS.some((order) => order.slice(0, used.size).every((label) => used.has(label)))
    );
  });

  return (
    lettered &&
    `Its cases are called "${lettered[0]} A" or "${lettered[0]} 1" and so on. Call each one by what it is, such as whose it is or what it's for.`
  );
}

function numberProblem(content: ActivityStepContent, opening: string, language: string) {
  const { check, prompt } = content;

  if (check.kind !== "numeric" && check.kind !== "choice") {
    return null;
  }

  const right = check.kind === "choice" ? check.options.find((option) => option.isCorrect) : null;
  const correct = check.kind === "choice" ? right?.value : check.answer;
  const inputs = solutionInputs(content, "hints") ?? check.inputs;
  const stated = readNumbers({ locale: language, text: `${prompt} ${check.question}` });

  const solution = new Set([
    ...(inputs ?? []).map(({ value }) => value),
    ...(correct === undefined || (inputs && stated.includes(correct)) ? [] : [correct]),
  ]);

  return (
    readNumbers({ locale: language, text: opening }).some((value) => solution.has(value)) &&
    "The opening already gives the number to find, or where to set the controls."
  );
}

function toolProblems(content: ActivityStepContent, language: string) {
  if (content.template === "categorize") {
    return caseProblems(content.fields, Boolean(content.image));
  }

  if (content.template === "markText") {
    const targets = content.fields.passages.flatMap(({ target }) => target ?? []);

    return targets.length > 1 && targets.some(({ ask }) => !ask)
      ? [
          "Give each passage to find its own question in `target.ask`, asked on a screen of its own.",
        ]
      : [];
  }

  if (content.template === "stepSolver") {
    return [
      content.check.kind === "numeric" &&
        "This tool computes every number itself. Use an interaction check.",
      content.fields.steps.some(({ choices, value }) =>
        choices.some(
          ({ isCorrect, text }) =>
            isCorrect &&
            text.includes("=") &&
            readNumbers({ locale: language, text }).includes(value),
        ),
      ) && "Offer what to do next, without the result of doing it.",
    ];
  }

  return [];
}

/**
 * Everything that would leave a tired learner stuck on one of a practice's screens, each with what
 * to change. The lesson's fixer reads these.
 */
export function findPracticeProblems({
  content,
  language,
}: {
  content: ActivityStepContent;
  language: string;
}): string[] {
  const turns = draftPracticeTurns({ content, language, seed: "" });

  if (!content.practice || !turns) {
    return [];
  }

  const screens = readPracticeScreens({ content, language }, turns);

  const read = screens.flatMap(({ ask, shown, tell, turn }) => [
    ask,
    tell,
    shown,
    ...linesOf(turn),
  ]);

  const names = new Set(read.flatMap((text) => namesIn(text, language)));
  const prompt = content.prompt.trim();

  const practice = { content, language, names, screens };

  return [
    getFirstSentence(prompt, language) !== prompt && "Write `prompt` as one short sentence.",
    lengthProblem("`prompt`", { budget: PROMPT_BUDGET, language, text: prompt }),
    numberProblem(content, content.practice.bridge.text, language),
    letteredProblem(screens),
    ...toolProblems(content, language),
    ...screens.flatMap((screen) => findScreenProblems(screen, practice)),
  ].flatMap((problem) => (problem ? [`practice: ${problem}`] : []));
}
