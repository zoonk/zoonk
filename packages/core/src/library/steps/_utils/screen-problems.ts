import { type ActivityStepContent } from "../../activities/activity-templates";
import { canFinish, isGraded } from "../../activities/guide/turn-progress";
import { words } from "../../activities/templates/_utils/practice-words";
import { readNumbers } from "../../quality/_utils/arithmetic";
import { countReadWords } from "../../quality/_utils/reading-level";
import { type PracticeScreen, linesOf } from "./practice-screens";

/** Words a learner reads at once, as `countReadWords` counts them. Every sample practice is under each. */
const WORD_BUDGET = { answer: 12, ask: 20, line: 32, screen: 75, tell: 32 };
const LONGEST_OPENING = 40;

/** Their answers are the names of what's drawn, which the opening may say: what's asked is which one. */
const NAMES_ITS_PARTS = new Set<ActivityStepContent["template"]>([
  "fillTable",
  "labeledDiagram",
  "lineCrossing",
]);

const LEAKING_CHARACTERS = 4;
const NAME_STEM = 3;

type Practice = {
  content: ActivityStepContent;
  language: string;
  /** Everybody and everything the practice calls by name. */
  names: ReadonlySet<string>;
  screens: readonly PracticeScreen[];
};

function nameOf({ ask, shown, tell }: PracticeScreen): string {
  const first = tell || shown || ask;
  return `The screen that says "${first.split("\n")[0]}"`;
}

export function lengthProblem(
  what: string,
  { budget, language, text }: { budget: number; language: string; text: string },
) {
  const count = countReadWords({ language, text });
  return count > budget && `${what} has ${count} words. Say it in ${budget} or fewer.`;
}

function lengthProblems(screen: PracticeScreen, language: string) {
  const { answers, ask, fresh, tell, turn } = screen;
  const isPick = turn.move.kind === "pick";
  const longest = (budget: number, text: string) => ({ budget, language, text });
  const read = [tell, ask, fresh, ...(isPick ? answers.map(({ text }) => text) : [])].join("\n");

  return [
    lengthProblem(
      "What it tells",
      longest(turn.id === "opening" ? LONGEST_OPENING : WORD_BUDGET.tell, tell),
    ),
    lengthProblem("Its question", longest(WORD_BUDGET.ask, ask)),
    lengthProblem("What there is to read on it", longest(WORD_BUDGET.screen, read)),
    ...(turn.move.kind === "pick" && !turn.move.isCode ? answers : []).map(({ text }) =>
      lengthProblem(`Its answer "${text}"`, longest(WORD_BUDGET.answer, text)),
    ),
    ...linesOf(turn).map((line) =>
      lengthProblem(`Its reply "${line}"`, longest(WORD_BUDGET.line, line)),
    ),
  ];
}

function textsOf(answers: PracticeScreen["answers"], isRight: boolean): string[] {
  return answers.filter(({ isCorrect }) => isCorrect === isRight).map(({ text }) => text);
}

/** A card two columns take is right in both. */
function mayTakeTwoAnswers({ template }: ActivityStepContent) {
  return template === "board";
}

function answerProblems({ answers, turn }: PracticeScreen, content: ActivityStepContent) {
  const right = textsOf(answers, true);
  const texts = answers.map(({ text }) => text.trim());

  return [
    isGraded(turn) && !canFinish(turn) && "It has no right answer.",
    turn.move.kind === "pick" &&
      right.length > 1 &&
      !mayTakeTwoAnswers(content) &&
      `It has ${right.length} right answers.`,
    turn.move.kind === "pick" &&
      new Set(texts).size !== texts.length &&
      "It offers the same answer twice.",
  ];
}

function says(text: string, part: string): boolean {
  const said = words(part);
  return said.length >= LEAKING_CHARACTERS && ` ${words(text)} `.includes(` ${said} `);
}

/** The right answer, already in the story or in the question that asks for it. */
function leakProblems(
  { answers, ask, isShared, turn }: PracticeScreen,
  { content, screens }: Practice,
) {
  const isCode = turn.move.kind === "pick" && turn.move.isCode;

  if (isShared || isCode || NAMES_ITS_PARTS.has(content.template)) {
    return [];
  }

  const opening = screens[0]?.tell ?? "";
  const right = textsOf(answers, true);
  const wrong = textsOf(answers, false);

  const isTap = turn.move.kind === "tap";

  return right.flatMap((text) => [
    says(opening, text) &&
      !(isTap && says(ask, text)) &&
      `The opening already says its answer "${text}". Keep it for its screen.`,
    says(ask, text) &&
      !isTap &&
      !wrong.some((other) => says(ask, other)) &&
      `Its question already says its answer "${text}".`,
    says(ask, text) &&
      isTap &&
      !turn.scene.some(({ kind }) => kind === "tool") &&
      `Its question already says the words to press, "${text}". Ask for what they do.`,
  ]);
}

/** An amount the learner works out and types, printed on the screen that asks for it. */
function typedProblem(
  { shown, tell, turn }: PracticeScreen,
  { template }: ActivityStepContent,
  language: string,
) {
  // An area's pieces can be the same size, so an earlier one may show the same number.
  return (
    turn.move.kind === "type" &&
    template !== "areaModel" &&
    readNumbers({ locale: language, text: `${tell}\n${shown}` }).includes(
      turn.move.accepts.value,
    ) &&
    "The number to type is already on it."
  );
}

/** A name in any of its forms: Polish and Turkish change its end. */
function mentions(text: string, name: string): boolean {
  const stem = name.slice(0, Math.max(NAME_STEM, name.length - 2)).toLowerCase();
  return text.toLowerCase().includes(stem);
}

/** Somebody or something this screen names that only another screen shows. */
function strangerProblems(
  screen: PracticeScreen,
  names: ReadonlySet<string>,
  screens: readonly PracticeScreen[],
) {
  const { answers, ask, isDrawn, isShared, shown, tell, turn } = screen;

  if (isDrawn || turn.move.kind === "tap" || !isGraded(turn)) {
    return [];
  }

  const here = `${tell}\n${shown}`;

  const isElsewhere = (name: string) =>
    !mentions(here, name) &&
    screens.some((other) => other !== screen && mentions(`${other.tell}\n${other.shown}`, name));

  const said = [
    { text: ask, what: "Its question" },
    ...(isShared ? answers.map(({ text }) => ({ text, what: `Its answer "${text}"` })) : []),
  ];

  return said.flatMap(({ text, what }) =>
    [...names]
      .filter((name) => text.includes(name) && isElsewhere(name))
      .map(
        (name) =>
          `${what} names ${name}, who or what this screen doesn't show. Put ${name} in what the screen tells or draws, or ask without the name.`,
      ),
  );
}

/** What would leave a learner stuck on one screen, each with what to change. */
export function findScreenProblems(screen: PracticeScreen, practice: Practice): string[] {
  const { content, language, names, screens } = practice;

  return [
    ...answerProblems(screen, content),
    ...leakProblems(screen, practice),
    ...strangerProblems(screen, names, screens),
    typedProblem(screen, content, language),
    ...lengthProblems(screen, language),
  ].flatMap((problem) => (problem ? [`${nameOf(screen)}: ${problem}`] : []));
}
