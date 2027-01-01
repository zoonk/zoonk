import { type StepKind } from "@zoonk/db/enums";
import { collectJsonStrings } from "@zoonk/utils/json";
import { isAnswerableStep } from "../../../lesson-player/lesson-run";
import { MAX_SCREEN_TEXT, countAllowedScreens } from "./limits";
import { type Screen, type ScreenList } from "./schema";
import { type ScreenLesson } from "./snapshot";

/** What a company's lesson is made of: code can check every answer to it. */
const COMPANY_KINDS: ReadonlySet<StepKind> = new Set([
  "activity",
  "check",
  "explanation",
  "hook",
  "summary",
  "workedExample",
]);

const KINDS = "hook, explanation, workedExample, check, activity and summary";

/** A model of ours grades these each time someone answers, which nobody approved paying for. */
const GRADED_BY_AI: ReadonlySet<unknown> = new Set(["shortWriting", "sketch", "speak"]);

type Entry = ScreenList["screens"][number];

/** The first text nobody would read on a phone, unless the screen said it already. */
function longTextProblem({
  content,
  path,
  said = [],
}: {
  content: Entry["content"];
  path: string;
  said?: readonly string[];
}): string[] {
  const long = collectJsonStrings(content).find(
    (text) => text.length > MAX_SCREEN_TEXT && !said.includes(text),
  );

  return long === undefined
    ? []
    : [
        `${path}: a text of ${String(long.length)} characters is too long for a phone. Keep each under ${String(MAX_SCREEN_TEXT)}, better about 250, and give the rest screens of its own.`,
      ];
}

/** What our AI would do for each person who meets the screen, unless the lesson already asks it to. */
function ownAiProblem({
  content,
  original,
  path,
}: {
  content: Entry["content"];
  original?: Screen["content"];
  path: string;
}): string[] {
  const template = content?.template;

  if (GRADED_BY_AI.has(template) && template !== original?.template) {
    return [
      `${path}.content.template: our AI would check each answer to it, on your bill. Use categorize, matchPairs, processOrder or findError.`,
    ];
  }

  if (content && "exampleLineSlot" in content && !(original && "exampleLineSlot" in original)) {
    return [
      `${path}.content.exampleLineSlot: leave it out, since our AI writes that line again for each person. Say the example in text.`,
    ];
  }

  return [];
}

function listProblems({
  before,
  entry,
  isPage,
  path,
}: {
  before: readonly Screen[];
  entry: Entry;
  /** On the company's page, whose own rules say how long each part may be: a file is longer. */
  isPage: boolean;
  path: string;
}): string[] {
  if (!("kind" in entry)) {
    const original = before.find(({ id }) => id === entry.id);

    return [
      ...(entry.remark
        ? ["remark: a company's screens keep the example box that still fits."]
        : []),
      ...ownAiProblem({ content: entry.content, original: original?.content, path }),
      ...(isPage || original?.kind === "activity"
        ? []
        : longTextProblem({
            content: entry.content,
            path,
            said: collectJsonStrings(original?.content),
          })),
    ];
  }

  if (entry.kind === "typedAnswer") {
    return [
      `${path}.kind: our AI would check each typedAnswer, on your bill. Ask it with a check, whose wrong options are real mistakes.`,
    ];
  }

  if (!COMPANY_KINDS.has(entry.kind)) {
    return [
      `${path}.kind: ${entry.kind} practices a language's words, which a company's lessons don't teach. Use ${KINDS}.`,
    ];
  }

  return [
    ...ownAiProblem({ content: entry.content, path }),
    ...(isPage || entry.kind === "activity"
      ? []
      : longTextProblem({ content: entry.content, path })),
  ];
}

/** What a company's screens have to be, besides playable: free of our AI, readable and a lesson. */
export function companyScreenProblems({
  lesson,
  list,
  screens,
}: {
  lesson: ScreenLesson;
  list: ScreenList;
  screens: readonly Screen[];
}): string[] {
  const addsWords = [...(list.words ?? []), ...(list.sentences ?? [])].some((row) => "key" in row);
  const isWhole = lesson.before.screens.length === 0;
  const most = countAllowedScreens(lesson.before.screens.length);

  return [
    ...(list.screens.length > most
      ? [`screens: a lesson holds ${String(most)}. Put the rest in another lesson.`]
      : []),
    ...(addsWords
      ? ["words: a new word or sentence joins every language lesson, so only Zoonk adds one."]
      : []),
    ...list.screens.flatMap((entry, index) =>
      listProblems({
        before: lesson.before.screens,
        entry,
        isPage: lesson.page !== null,
        path: `screens[${String(index)}]`,
      }),
    ),
    ...(isWhole && !lesson.page && !screens.some((screen) => isAnswerableStep(screen))
      ? ["screens: nobody learns without answering. Add a check, better one every 2 or 3 screens."]
      : []),
  ];
}
