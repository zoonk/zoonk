import { type AcademyCourseKind, type StepKind } from "@zoonk/db/enums";
import { MAX_COMPANY_SCREENS } from "../../../brands/lessons/contract";
import { PAGE_LESSON_LIMITS, countCharacters } from "../../../brands/lessons/page-lesson-limits";
import {
  type StepContentByKind,
  safeParseStepContent,
} from "../../../library/steps/contract/step-contract";
import { type Screen, type ScreenList } from "./schema";

type Explanation = StepContentByKind["explanation"];
type Guess = Extract<StepContentByKind["hook"], { variant: "guess" }>;

type Place = { index: number; isLast: boolean; page: AcademyCourseKind; path: string };

const SHOW_IT =
  "Take a picture of the product at this moment, attach it, and put it here as attachment: { id, alt }.";

/** How far a ring may pass its frame, which is what rounding a share can move it. */
const EDGE = 0.01;

const NO_QUIZ =
  "a lesson on your page shows the product and never tests anyone. Make it an explanation with a real picture and one line.";

const EXPLANATION_PARTS: ReadonlySet<string> = new Set([
  "action",
  "compare",
  "frame",
  "image",
  "ring",
  "text",
  "visual",
] satisfies (keyof Explanation)[]);

function wordsProblems({
  most = PAGE_LESSON_LIMITS.line,
  path,
  text,
}: {
  most?: number;
  path: string;
  text: string;
}): string[] {
  const count = countCharacters(text);

  if (text.trim().includes("\n")) {
    return [`${path}: say it in one line, without lists or line breaks.`];
  }

  return count > most
    ? [
        `${path}: ${String(count)} characters, and people read ${String(most)} at a glance. Say only what this picture shows, or split it into two screens.`,
      ]
    : [];
}

function barsProblems(
  { image, visual }: Pick<Explanation, "image" | "visual">,
  { page, path }: Place,
): string[] {
  if (!visual) {
    return [];
  }

  const { bars, minBars } = PAGE_LESSON_LIMITS;
  const isBars = visual.kind === "chart" && visual.chart === "bar" && visual.series.length === 1;

  const isRightCount =
    isBars && visual.categories.length >= minBars && visual.categories.length <= bars;

  return [
    page === "howTo" &&
      `${path}.visual: a how-to shows the product on every screen, so it has no bars. ${SHOW_IT}`,
    image && `${path}: bars and a picture don't share a screen. Give each its own.`,
    !isRightCount &&
      `${path}.visual: use a bar chart with one series of ${String(minBars)} to ${String(bars)} bars.`,
    isBars && !visual.source?.trim() && `${path}.visual.source: say who counted, and when.`,
  ].filter((problem) => typeof problem === "string");
}

function compareProblems(
  { compare, image, visual }: Pick<Explanation, "compare" | "image" | "visual">,
  { page, path }: Place,
): string[] {
  if (!compare) {
    return [];
  }

  return [
    page === "howTo" &&
      `${path}.compare: someone who follows a how-to has the product already. Leave the comparison out.`,
    (image ?? visual) && `${path}: a comparison has a screen of its own.`,
  ].filter((problem) => typeof problem === "string");
}

function actionProblems(
  { action, image, ring }: Pick<Explanation, "action" | "image" | "ring">,
  { isLast, path }: Place,
): string[] {
  if (!isLast) {
    return action ? [`${path}.action: only the last screen has the button.`] : [];
  }

  return [
    ...(action
      ? wordsProblems({
          most: PAGE_LESSON_LIMITS.buttonWords,
          path: `${path}.action.label`,
          text: action.label,
        })
      : [
          `${path}.action: the last screen opens your product. Add action: { label, url }, with the address where someone does this.`,
        ]),
    ...(image ? [] : [`${path}: end on a picture of your product, with the button under it.`]),
    ...(ring
      ? [`${path}.ring: on the last screen people press the button under it. Leave the ring out.`]
      : []),
  ];
}

/** A ring that the frame cuts off sends people to press something they can't see. */
function ringProblems({ frame, ring }: Pick<Explanation, "frame" | "ring">, path: string) {
  const isInside =
    !frame ||
    !ring ||
    (ring.x >= frame.x - EDGE &&
      ring.y >= frame.y - EDGE &&
      ring.x + ring.width <= frame.x + frame.width + EDGE &&
      ring.y + ring.height <= frame.y + frame.height + EDGE);

  return isInside
    ? []
    : [
        `${path}.ring: it's outside the part of the picture this screen shows, so nobody sees it. Widen the frame to hold it. Both are shares of the whole picture.`,
      ];
}

function explanationProblems(content: Explanation, place: Place): string[] {
  const { compare, image, text, visual } = content;
  const { index, path } = place;
  const extra = Object.keys(content).find((part) => !EXPLANATION_PARTS.has(part));

  return [
    ...(extra === "title"
      ? [`${path}.title: a screen says one thing, in text. Leave the title out.`]
      : []),
    ...(extra && extra !== "title"
      ? [`${path}.${extra}: leave it out. A screen has a picture and one line.`]
      : []),
    ...wordsProblems({ path: `${path}.text`, text }),
    ...ringProblems(content, path),
    ...barsProblems(content, place),
    ...compareProblems(content, place),
    ...((image ?? visual ?? compare)
      ? []
      : [`${path}: words alone don't show anything. ${SHOW_IT}`]),
    ...(index === 0 && !image
      ? [
          `${path}: the first screen shows the finished result, and its picture is the lesson's cover. ${SHOW_IT}`,
        ]
      : []),
    ...actionProblems(content, place),
  ];
}

function guessProblems(content: Guess, { index, isLast, page, path }: Place): string[] {
  const { image, options, question, reveal, visual } = content;
  const pictured = options.filter((option) => option.picture).length;

  const places =
    page === "why"
      ? [
          index > 0 &&
            `${path}: a guess opens a why, on its first screen. Anywhere else, show the product.`,
          pictured > 0 &&
            `${path}.options: a why asks to guess something surprising, in words. Leave the pictures out.`,
        ]
      : [
          (pictured !== PAGE_LESSON_LIMITS.whichPictures || pictured !== options.length) &&
            `${path}.options: a how-to asks “Which is right?” with ${String(PAGE_LESSON_LIMITS.whichPictures)} real pictures, one done right and one with a mistake people really make. Give each option picture: { attachment, alt }.`,
        ];

  return [
    ...places.filter((problem) => typeof problem === "string"),
    ...((image ?? visual) ? [`${path}: a guess has only its question and options.`] : []),
    ...(isLast ? [`${path}: end on a picture of your product, with the button under it.`] : []),
    ...wordsProblems({ path: `${path}.question`, text: question }),
    ...wordsProblems({ path: `${path}.reveal`, text: reveal }),
    ...options.flatMap(({ text }, option) =>
      wordsProblems({
        most: PAGE_LESSON_LIMITS.optionWords,
        path: `${path}.options[${String(option)}].text`,
        text,
      }),
    ),
  ];
}

/** What keeps one screen from a page's lesson. A screen whose fields don't fit is told elsewhere. */
export function pageScreenProblems(
  { content, kind }: { content: unknown; kind: StepKind },
  place: Place,
): string[] {
  if (kind === "explanation") {
    const { data } = safeParseStepContent("explanation", content);
    return data ? explanationProblems(data, place) : [];
  }

  if (kind !== "hook") {
    return [`${place.path}.kind: ${NO_QUIZ}`];
  }

  const { data } = safeParseStepContent("hook", content);

  if (!data) {
    return [];
  }

  return data.variant === "guess"
    ? guessProblems(data, place)
    : [
        `${place.path}: open with the result people get, in a picture. ${place.page === "why" ? "Or with a guess that surprises them." : ""}`.trim(),
      ];
}

function countProblems(screens: readonly Screen[], page: AcademyCourseKind): string[] {
  const { minScreens, screensWithoutPicture } = PAGE_LESSON_LIMITS;

  const without = screens.filter(
    ({ mediaAssetId, optionPictures }) => !mediaAssetId && optionPictures.length === 0,
  ).length;

  return [
    (screens.length < minScreens || screens.length > MAX_COMPANY_SCREENS) &&
      `screens: a lesson on your page has ${String(minScreens)} to ${String(MAX_COMPANY_SCREENS)}, about two minutes. Keep one task, and put another in a lesson of its own.`,
    page === "why" &&
      without > screensWithoutPicture &&
      `screens: ${String(without)} show no real picture, and a why has ${String(screensWithoutPicture)} at most. Show your product on the others.`,
  ].filter((problem) => problem !== false);
}

/** What a lesson on a company's page has to be: the product itself, one picture and one line at a time. */
export function pageLessonProblems({
  list,
  page,
  screens,
}: {
  list: ScreenList;
  page: AcademyCourseKind;
  screens: readonly Screen[];
}): string[] {
  return [
    ...(list.ideas ? ["ideas: a lesson on your page has no map. Leave them out."] : []),
    ...list.screens.flatMap((entry, index) => {
      const path = `screens[${String(index)}]`;

      return [
        entry.picture &&
          `${path}.picture: our AI can't draw your product as it is, and people follow what they see. ${SHOW_IT}`,
        (entry.highlight ?? entry.citation) &&
          `${path}: leave highlight and citation out. **Bold** marks the word that matters.`,
      ].filter((problem) => typeof problem === "string");
    }),
    ...countProblems(screens, page),
    ...screens.flatMap(({ content, kind }, index) =>
      pageScreenProblems(
        { content, kind },
        { index, isLast: index === screens.length - 1, page, path: `screens[${String(index)}]` },
      ),
    ),
  ];
}
