import { MAX_COMPANY_SCREENS } from "../lessons/contract";
import { PAGE_LESSON_LIMITS } from "../lessons/page-lesson-limits";
import { toActionUrl } from "./action-address";
import { readBarValue } from "./bar-value";
import { codeProblems } from "./code-problems";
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
import { type DraftProblem, type Found, tooLongProblem, wordsProblem } from "./draft-problem";
import { readPlacePath } from "./place-path";

const MIN_GUESSES = 2;

const pictureProblem = (field: string, pictureId: string | null): Found[] =>
  pictureId ? [] : [{ code: "pickPicture", field }];

/** A screen shows a picture, or what someone looks for, drawn from its names. */
function shownProblems({ pictureId, place }: ScreenOf<"picture">): Found[] {
  if (pictureId || !place) {
    return pictureProblem("picture", pictureId);
  }

  return [
    ...wordsProblem("place.label", place.label, PAGE_LESSON_LIMITS.optionWords),
    ...(readPlacePath(place.path).length > PAGE_LESSON_LIMITS.placePath
      ? [{ code: "tooLong" as const, field: "place.path" }]
      : tooLongProblem("place.path", place.path, PAGE_LESSON_LIMITS.line)),
    ...tooLongProblem("place.value", place.value, PAGE_LESSON_LIMITS.line),
  ];
}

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
  type,
}: Pick<ScreenOf<"try">, "options" | "question" | "reveal"> & { type: "try" | "which" }): Found[] {
  const isRightCount =
    type === "which"
      ? options.length === PAGE_LESSON_LIMITS.whichPictures
      : options.length >= MIN_GUESSES && options.length <= MAX_GUESSES;

  return [
    ...wordsProblem("question", question, PAGE_LESSON_LIMITS.line),
    ...options.flatMap(({ id, text }) =>
      wordsProblem(`options.${id}.text`, text, PAGE_LESSON_LIMITS.optionWords),
    ),
    ...(isRightCount ? [] : [{ code: "fillIn" as const, field: "options" }]),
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

function sortProblems({ cases, groups, question, reveal }: ScreenOf<"sort">): Found[] {
  const { cases: mostCases, groups: mostGroups, minCases, minGroups } = PAGE_LESSON_LIMITS;
  const isIn = (id: string) => cases.some(({ groupId }) => groupId === id);
  const isSomewhere = (groupId: string) => groups.some(({ id }) => id === groupId);

  return [
    ...wordsProblem("question", question, PAGE_LESSON_LIMITS.line),
    ...groups.flatMap(({ id, name }): Found[] => [
      ...wordsProblem(`groups.${id}.name`, name, MAX_NAME),
      ...(isIn(id) ? [] : [{ code: "emptyGroup" as const, field: `groups.${id}` }]),
    ]),
    ...(groups.length < minGroups || groups.length > mostGroups
      ? [{ code: "fillIn" as const, field: "groups" }]
      : []),
    ...cases.flatMap(({ groupId, id, text, why }): Found[] => [
      ...wordsProblem(`cases.${id}.text`, text, PAGE_LESSON_LIMITS.optionWords),
      ...wordsProblem(`cases.${id}.why`, why, PAGE_LESSON_LIMITS.line),
      ...(isSomewhere(groupId) ? [] : [{ code: "fillIn" as const, field: `cases.${id}.groupId` }]),
    ]),
    ...(cases.length < minCases || cases.length > mostCases
      ? [{ code: "caseCount" as const, field: "cases" }]
      : []),
    ...wordsProblem("reveal", reveal, PAGE_LESSON_LIMITS.line),
  ];
}

function screenProblems(screen: DraftScreen, language: string): Found[] {
  switch (screen.type) {
    case "picture":
      return [
        ...shownProblems(screen),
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
    case "sort":
      return sortProblems(screen);
    case "try":
      return guessProblems(screen);
    case "which":
      return [
        ...guessProblems(screen),
        ...screen.options.flatMap(({ id, pictureId }) =>
          pictureProblem(`options.${id}.picture`, pictureId),
        ),
      ];
    case "words":
      return [
        ...wordsProblem("text", screen.text, PAGE_LESSON_LIMITS.line),
        ...linkProblems(screen.link),
      ];
    default:
      return screen satisfies never;
  }
}

const isGuess = ({ type }: DraftScreen) => type === "try" || type === "which";

/** A sort asks as much of someone as every guess a lesson may have. */
const countGuesses = (screens: LessonScreens) =>
  screens.filter((screen) => isGuess(screen)).length +
  screens.filter(({ type }) => type === "sort").length * PAGE_LESSON_LIMITS.guesses;

/** The first screen shows what they'll have, never a command that can't give it yet. */
function firstProblem(first: DraftScreen): Found[] {
  if (first.type === "picture" || first.type === "words" || isGuess(first)) {
    return [];
  }

  const blocks = first.type === "code" ? first.blocks : [];

  if (blocks.length === 0 || blocks.some(({ type }) => type === "file")) {
    return [{ code: "openOnResult", field: "screen" }];
  }

  return blocks.some((block) => block.type === "terminal" && block.commands.trim())
    ? [{ code: "commandFirst", field: "screen" }]
    : [];
}

function placeProblems(
  screen: DraftScreen,
  { hasButton, index, screens }: { hasButton: boolean; index: number; screens: LessonScreens },
): Found[] {
  const next = screens[index + 1];
  const isProduct = "link" in screen;

  return [
    ...(index === 0 ? firstProblem(screen) : []),
    ...(!next && !isProduct ? [{ code: "endOnProduct" as const, field: "screen" }] : []),
    ...(screen.type === "try" && next && (isGuess(next) || next.type === "sort")
      ? [{ code: "answerNext" as const, field: "screen" }]
      : []),
    ...(!next && isProduct && screen.link && hasButton
      ? [{ code: "twoButtons" as const, field: "link" }]
      : []),
  ];
}

function listProblems(screens: LessonScreens): Found[] {
  return [
    ...(screens.length < PAGE_LESSON_LIMITS.minScreens
      ? [{ code: "addScreen" as const, field: "screens" }]
      : []),
    ...(screens.length > MAX_COMPANY_SCREENS
      ? [{ code: "tooManyScreens" as const, field: "screens" }]
      : []),
    ...(countGuesses(screens) > PAGE_LESSON_LIMITS.guesses
      ? [{ code: "tooManyGuesses" as const, field: "screens" }]
      : []),
    ...(screens.filter(({ type }) => type === "words").length > PAGE_LESSON_LIMITS.words
      ? [{ code: "tooManyWords" as const, field: "screens" }]
      : []),
  ];
}

const actionProblems = ({ label, url }: LessonDraft["action"]): Found[] => [
  ...wordsProblem("action.label", label, PAGE_LESSON_LIMITS.buttonWords),
  ...(toActionUrl(url) ? [] : [{ code: "notAddress" as const, field: "action.url" }]),
];

type LessonScreens = LessonDraft["screens"];

/** What keeps a page's lesson from being one, whoever made it: each screen's, then the lesson's. */
export function findLessonProblems({
  action,
  language,
  screens,
}: Pick<LessonDraft, "action" | "language" | "screens">): DraftProblem[] {
  const hasButton = `${action.label}${action.url}`.trim() !== "";

  return [
    ...screens.flatMap((screen, index) =>
      [
        ...screenProblems(screen, language),
        ...placeProblems(screen, { hasButton, index, screens }),
      ].map((found) => ({ ...found, screenId: screen.id })),
    ),
    ...[...listProblems(screens), ...(hasButton ? actionProblems(action) : [])].map((found) => ({
      ...found,
      screenId: null,
    })),
  ];
}

/**
 * What keeps a draft from its page, in the order someone meets it. A lesson of a course has no cover:
 * only the course stands on the page under one.
 */
export function findDraftProblems(
  draft: LessonDraft,
  { hasCover = true }: { hasCover?: boolean } = {},
): DraftProblem[] {
  const { cover, productId, title } = draft;

  const about: Found[] = [
    ...wordsProblem("title", title, PAGE_LESSON_LIMITS.title),
    ...(cover || !hasCover ? [] : [{ code: "pickCover" as const, field: "cover" }]),
    ...(productId ? [] : [{ code: "fillIn" as const, field: "productId" }]),
  ];

  return [...findLessonProblems(draft), ...about.map((found) => ({ ...found, screenId: null }))];
}
