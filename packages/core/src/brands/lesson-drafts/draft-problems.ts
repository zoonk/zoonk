import { MAX_COMPANY_SCREENS } from "../lessons/contract";
import { PAGE_LESSON_LIMITS, countCharacters } from "../lessons/page-lesson-limits";
import { toActionUrl } from "./action-address";
import { readBarValue } from "./bar-value";
import {
  type DraftScreen,
  type LessonDraft,
  MAX_BAR_VALUE,
  MAX_GUESSES,
  MAX_NAME,
  MAX_OTHER_WAYS,
  MAX_SOURCE,
  type ScreenOf,
} from "./draft-contract";

const MIN_GUESSES = 2;

export type DraftProblem = {
  code:
    | "addPicture"
    | "endOnPicture"
    | "fillIn"
    | "notAddress"
    | "notNumber"
    | "oneRight"
    | "oneUnit"
    | "onlyFirst"
    | "openOnPicture"
    | "pickCover"
    | "pickPicture"
    | "tooLong"
    | "tooManyScreens"
    | "tooManyWithoutPicture"
    | "wrongKind";
  field: string;
  /** Null for what the lesson itself lacks. */
  screenId: string | null;
};

type Found = Omit<DraftProblem, "screenId">;

function wordsProblem(field: string, text: string, most: number): Found[] {
  const count = countCharacters(text);

  if (count === 0) {
    return [{ code: "fillIn", field }];
  }

  return count > most ? [{ code: "tooLong", field }] : [];
}

const pictureProblem = (field: string, pictureId: string | null): Found[] =>
  pictureId ? [] : [{ code: "pickPicture", field }];

const wayProblems = (
  field: string,
  { goodFor, name, stopsAt }: ScreenOf<"compare">["ours"],
): Found[] => [
  ...wordsProblem(`${field}.name`, name, MAX_NAME),
  ...wordsProblem(`${field}.goodFor`, goodFor, PAGE_LESSON_LIMITS.optionWords),
  ...wordsProblem(`${field}.stopsAt`, stopsAt, PAGE_LESSON_LIMITS.optionWords),
];

function guessProblems({
  options,
  question,
  reveal,
}: Pick<ScreenOf<"try">, "options" | "question" | "reveal">): Found[] {
  return [
    ...wordsProblem("question", question, PAGE_LESSON_LIMITS.line),
    ...options.flatMap(({ id, text }) =>
      wordsProblem(`options.${id}.text`, text, PAGE_LESSON_LIMITS.optionWords),
    ),
    ...(options.length < MIN_GUESSES || options.length > MAX_GUESSES
      ? [{ code: "fillIn" as const, field: "options" }]
      : []),
    ...(options.filter(({ isCorrect }) => isCorrect).length === 1
      ? []
      : [{ code: "oneRight" as const, field: "options" }]),
    ...wordsProblem("reveal", reveal, PAGE_LESSON_LIMITS.line),
  ];
}

function valueProblem(field: string, value: string, language: string): Found[] {
  if (readBarValue({ language, value }) === null) {
    return [{ code: "notNumber", field }];
  }

  return wordsProblem(field, value, MAX_BAR_VALUE);
}

function barsProblems({ bars, source, text }: ScreenOf<"bars">, language: string): Found[] {
  const units = bars.flatMap(({ value }) => readBarValue({ language, value })?.unit ?? []);

  return [
    ...wordsProblem("text", text, PAGE_LESSON_LIMITS.line),
    ...bars.flatMap(({ id, name, value }) => [
      ...wordsProblem(`bars.${id}.name`, name, MAX_NAME),
      ...valueProblem(`bars.${id}.value`, value, language),
    ]),
    ...(bars.length < PAGE_LESSON_LIMITS.minBars || bars.length > PAGE_LESSON_LIMITS.bars
      ? [{ code: "fillIn" as const, field: "bars" }]
      : []),
    ...(new Set(units).size > 1 ? [{ code: "oneUnit" as const, field: "bars" }] : []),
    ...wordsProblem("source", source, MAX_SOURCE),
  ];
}

const linkProblems = (link: ScreenOf<"picture">["link"]): Found[] =>
  link
    ? [
        ...wordsProblem("link.label", link.label, PAGE_LESSON_LIMITS.buttonWords),
        ...(toActionUrl(link.url) ? [] : [{ code: "notAddress" as const, field: "link.url" }]),
      ]
    : [];

const countLines = (code: string) => code.split("\n").length;

function codeProblems({ blocks, fixes, text, why }: ScreenOf<"code">): Found[] {
  const isEmpty = (block: (typeof blocks)[number]) =>
    (block.type === "file" ? block.code : block.commands + block.output).trim() === "";

  return [
    ...wordsProblem("text", text, PAGE_LESSON_LIMITS.line),
    ...(blocks.length === 0 ? [{ code: "fillIn" as const, field: "blocks" }] : []),
    ...blocks.flatMap((block): Found[] => {
      if (isEmpty(block)) {
        return [{ code: "fillIn", field: `blocks.${block.id}` }];
      }

      return block.type === "file" && countLines(block.code) > PAGE_LESSON_LIMITS.codeLines
        ? [{ code: "tooLong", field: `blocks.${block.id}` }]
        : [];
    }),
    ...(fixes.length > PAGE_LESSON_LIMITS.fixes
      ? [{ code: "tooLong" as const, field: "fixes" }]
      : []),
    ...fixes.flatMap(({ fix, id, says }) => [
      ...wordsProblem(`fixes.${id}.says`, says, PAGE_LESSON_LIMITS.line),
      ...wordsProblem(`fixes.${id}.fix`, fix, PAGE_LESSON_LIMITS.line),
    ]),
    ...(why.trim() === "" ? [] : wordsProblem("why", why, PAGE_LESSON_LIMITS.why)),
  ];
}

function screenProblems(screen: DraftScreen, language: string): Found[] {
  switch (screen.type) {
    case "picture":
      return [
        ...pictureProblem("picture", screen.pictureId),
        ...wordsProblem("text", screen.text, PAGE_LESSON_LIMITS.line),
        ...linkProblems(screen.link),
      ];
    case "code":
      return [...codeProblems(screen), ...linkProblems(screen.link)];
    case "bars":
      return barsProblems(screen, language);
    case "compare":
      return [
        ...wordsProblem("text", screen.text, PAGE_LESSON_LIMITS.line),
        ...screen.others.flatMap((way) => wayProblems(`others.${way.id}`, way)),
        ...(screen.others.length === 0 || screen.others.length > MAX_OTHER_WAYS
          ? [{ code: "fillIn" as const, field: "others" }]
          : []),
        ...wayProblems("ours", screen.ours),
      ];
    case "try":
      return guessProblems(screen);
    case "which":
      return [
        ...guessProblems(screen),
        ...screen.options.flatMap(({ id, pictureId }) =>
          pictureProblem(`options.${id}.picture`, pictureId),
        ),
      ];
    default:
      return screen satisfies never;
  }
}

function placeProblems({ kind, screens }: LessonDraft, index: number): Found[] {
  const type = screens[index]?.type;
  const isOnlyWhy = type === "bars" || type === "compare" || type === "try";

  return [
    ...((kind === "howTo" && isOnlyWhy) || (kind === "why" && type === "which")
      ? [{ code: "wrongKind" as const, field: "screen" }]
      : []),
    ...(index === 0 && (type === "bars" || type === "compare")
      ? [{ code: "openOnPicture" as const, field: "screen" }]
      : []),
    ...(type === "try" && index > 0 ? [{ code: "onlyFirst" as const, field: "screen" }] : []),
    ...(index === screens.length - 1 && type !== "picture" && type !== "code"
      ? [{ code: "endOnPicture" as const, field: "screen" }]
      : []),
  ];
}

const showsProduct = ({ type }: DraftScreen) =>
  type === "picture" || type === "code" || type === "which";

function lessonProblems({ action, cover, productId, screens, title }: LessonDraft): Found[] {
  const without = screens.filter((screen) => !showsProduct(screen)).length;

  return [
    ...wordsProblem("title", title, PAGE_LESSON_LIMITS.title),
    ...(cover ? [] : [{ code: "pickCover" as const, field: "cover" }]),
    ...(productId ? [] : [{ code: "fillIn" as const, field: "productId" }]),
    ...(screens.length < PAGE_LESSON_LIMITS.minScreens
      ? [{ code: "addPicture" as const, field: "screens" }]
      : []),
    ...(screens.length > MAX_COMPANY_SCREENS
      ? [{ code: "tooManyScreens" as const, field: "screens" }]
      : []),
    ...(without > PAGE_LESSON_LIMITS.screensWithoutPicture
      ? [{ code: "tooManyWithoutPicture" as const, field: "screens" }]
      : []),
    ...wordsProblem("action.label", action.label, PAGE_LESSON_LIMITS.buttonWords),
    ...(toActionUrl(action.url) ? [] : [{ code: "notAddress" as const, field: "action.url" }]),
  ];
}

/** What keeps a draft from its page, in the order someone meets it: each screen's, then the lesson's. */
export function findDraftProblems(draft: LessonDraft): DraftProblem[] {
  return [
    ...draft.screens.flatMap((screen, index) =>
      [...screenProblems(screen, draft.language), ...placeProblems(draft, index)].map((found) => ({
        ...found,
        screenId: screen.id,
      })),
    ),
    ...lessonProblems(draft).map((found) => ({ ...found, screenId: null })),
  ];
}
