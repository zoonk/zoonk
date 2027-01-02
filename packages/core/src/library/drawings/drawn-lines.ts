import {
  type DrawnLesson,
  type DrawnTry,
  drawnLessonSchema,
} from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-schema";
import { type DropNeed } from "./what-can-go";

/** What a line does on its screen, so an editor sets it as the lesson does. */
type LineRole = "button" | "label" | "miss" | "question" | "right" | "text" | "title" | "why";

/** One thing the lesson says, by where it is in its words. */
export type DrawnLine = { at: string; role: LineRole; text: string };

/** A screen's lines, in the order it says them. */
export type DrawnScreenLines = {
  /** Where the case or the try it shows is, when the lesson can do without it. */
  drop?: string;
  lines: DrawnLine[];
};

type Reader = (at: string, role: LineRole) => DrawnLine[];

function readAt(words: unknown, at: string): unknown {
  return at.split(".").reduce<unknown>((value, key) => {
    const isInside = typeof value === "object" && value !== null && Object.hasOwn(value, key);
    return isInside ? Reflect.get(value, key) : undefined;
  }, words);
}

function linesOfTry(one: DrawnTry, at: string, read: Reader): DrawnLine[] {
  return [
    ...read(`${at}.text`, "text"),
    ...read(`${at}.ask`, "question"),
    ...read(`${at}.works.word`, "right"),
    ...read(`${at}.works.line`, "why"),
    ...one.misses.flatMap((_, index) => [
      ...read(`${at}.misses.${index}.word`, "miss"),
      ...read(`${at}.misses.${index}.line`, "why"),
    ]),
    ...read(`${at}.other.word`, "miss"),
    ...read(`${at}.other.line`, "why"),
  ];
}

/** Everything a person can word otherwise, screen by screen as `toDrawnScreens` makes them, then the lesson's map. */
export function listDrawnLines(words: DrawnLesson): {
  map: DrawnLine[];
  screens: DrawnScreenLines[];
} {
  const read: Reader = (at, role) => {
    const text = readAt(words, at);
    return typeof text === "string" && text ? [{ at, role, text }] : [];
  };

  const { cases, first, ideas, map, opening, practice, question, questions = [], uses } = words;
  const { written = [] } = words;

  return {
    map: [
      ...read("map.what", "text"),
      ...ideas.flatMap((_, index) => [
        ...read(`ideas.${index}.label`, "title"),
        ...read(`ideas.${index}.text`, "text"),
      ]),
      ...map.names.flatMap((_, index) => [
        ...read(`map.names.${index}.word`, "label"),
        ...read(`map.names.${index}.realName`, "label"),
        ...read(`map.names.${index}.line`, "text"),
      ]),
    ],
    screens: [
      {
        lines: [
          ...opening.picture.flatMap((_, index) => read(`opening.picture.${index}.label`, "label")),
          ...read("opening.text", "text"),
        ],
      },
      {
        lines: [
          ...read("uses.title", "title"),
          ...read("uses.text", "text"),
          ...uses.rows.flatMap((_, index) => [
            ...read(`uses.rows.${index}.name`, "label"),
            ...read(`uses.rows.${index}.does`, "text"),
          ]),
        ],
      },
      ...first.map((_, index) => ({
        lines: [...read(`first.${index}.title`, "title"), ...read(`first.${index}.text`, "text")],
      })),
      ...cases.map((_, index) => ({
        drop: `cases.${index}`,
        lines: [
          ...read(`cases.${index}.title`, "title"),
          ...read(`cases.${index}.text`, "text"),
          ...read(`cases.${index}.press`, "button"),
          ...read(`cases.${index}.name`, "right"),
          ...read(`cases.${index}.after`, "why"),
        ],
      })),
      ...practice.map((one, index) => ({
        drop: `practice.${index}`,
        lines: linesOfTry(one, `practice.${index}`, read),
      })),
      ...(question
        ? [
            {
              lines: [
                ...read("question.text", "text"),
                ...question.places.flatMap((_, index) =>
                  read(`question.places.${index}.text`, "label"),
                ),
                ...question.put.flatMap((_, index) => [
                  ...read(`question.put.${index}.ask`, "question"),
                  ...read(`question.put.${index}.shows.text`, "label"),
                  ...read(`question.put.${index}.why`, "why"),
                ]),
                ...read("question.explanation", "why"),
              ],
            },
          ]
        : []),
      ...questions.map(({ answers }, index) => ({
        lines: [
          ...read(`questions.${index}.text`, "text"),
          ...read(`questions.${index}.ask`, "question"),
          ...answers.flatMap(({ right }, place) => [
            ...read(`questions.${index}.answers.${place}.text`, right ? "right" : "miss"),
            ...read(`questions.${index}.answers.${place}.why`, "why"),
          ]),
        ],
      })),
      ...written.map((_, index) => ({
        lines: [
          ...read(`written.${index}.text`, "text"),
          ...read(`written.${index}.ask`, "question"),
          ...read(`written.${index}.answer`, "right"),
          ...read(`written.${index}.why`, "why"),
        ],
      })),
    ],
  };
}

export type DrawnEdits = {
  /** The cases and tries that go, by their screens' `drop`. */
  dropped: readonly string[];
  /** What the picture says instead, by what it says now. */
  onPicture: Readonly<Record<string, string>>;
  /** What a line says instead, by where it is. */
  said: Readonly<Record<string, string>>;
};

/** Everything a lesson says, for whoever says all of it in another language. */
export function listEveryLine(words: DrawnLesson): Pick<DrawnLine, "at" | "text">[] {
  const { map, screens } = listDrawnLines(words);
  const { ideas, title, written = [] } = words;

  return [
    { at: "title", text: title },
    ...screens.flatMap(({ lines }) => lines),
    ...map,
    ...ideas.map(({ about }, index) => ({ at: `ideas.${index}.about`, text: about })),
    ...written.flatMap(({ accepted }, index) =>
      accepted.map((text, place) => ({ at: `written.${index}.accepted.${place}`, text })),
    ),
  ];
}

export function sayAt(words: DrawnLesson, { at, text }: { at: string; text: string }): void {
  const keys = at.split(".");
  const parent = keys.length > 1 ? readAt(words, keys.slice(0, -1).join(".")) : words;

  if (typeof parent === "object" && parent !== null) {
    Reflect.set(parent, keys.at(-1) ?? "", text);
  }
}

/** A case goes with its name on the map and with the questions its picture answers. */
function dropCases(words: DrawnLesson, gone: ReadonlySet<string>): DrawnLesson {
  const { question } = words;
  const isKept = (one: { case: string }) => !gone.has(one.case);
  const places = question?.places.filter((place) => isKept(place)) ?? [];

  return {
    ...words,
    cases: words.cases.filter(({ id }) => !gone.has(id)),
    map: { ...words.map, names: words.map.names.filter((name) => isKept(name)) },
    ...(question && {
      question: {
        ...question,
        places,
        put: question.put.flatMap((one) => {
          const place = question.places[one.at];
          return place && isKept(place) ? [{ ...one, at: places.indexOf(place) }] : [];
        }),
      },
    }),
  };
}

/** As few as `drawnLessonSchema` takes of each. */
const LEAST = { cases: 2, names: 1, places: 2, practice: 1, put: 3 } as const;

function countEach(drops: readonly string[]): Record<string, number> {
  return Object.fromEntries(
    [...Map.groupBy(drops, String)].map(([drop, all]) => [drop, all.length]),
  );
}

/** What a lesson has to keep as somebody takes its cases and tries out one after the other. */
export function listDropNeeds({ cases, map, practice, question }: DrawnLesson): DropNeed[] {
  const dropOf = (id: string | undefined) => `cases.${cases.findIndex((one) => one.id === id)}`;

  return [
    { least: LEAST.cases, of: countEach(cases.map(({ id }) => dropOf(id))) },
    { least: LEAST.names, of: countEach(map.names.map((name) => dropOf(name.case))) },
    ...(practice.length > 0
      ? [{ least: LEAST.practice, of: countEach(practice.map((_, index) => `practice.${index}`)) }]
      : []),
    ...(question
      ? [
          {
            least: LEAST.places,
            of: countEach(question.places.map((place) => dropOf(place.case))),
          },
          {
            least: LEAST.put,
            of: countEach(question.put.map(({ at }) => dropOf(question.places[at]?.case))),
          },
        ]
      : []),
  ];
}

/** The picture's words by what its program writes, whatever they were changed to before. */
function sayOnPicture(
  { drawn = {} }: DrawnLesson,
  onPicture: DrawnEdits["onPicture"],
): Record<string, string> {
  const edits = Object.entries(onPicture).flatMap(([now, text]) => {
    const sources = Object.keys(drawn).filter((source) => drawn[source] === now);
    return (sources.length > 0 ? sources : [now]).map((source) => [source, text] as const);
  });

  return { ...drawn, ...Object.fromEntries(edits) };
}

/**
 * The lesson's words with a person's edits. Null when they name something that isn't a line of it, or take out what
 * it can't do without. Only words change: what a case sets and which answer is right stay the lesson's.
 */
export function editDrawnWords(
  words: DrawnLesson,
  { dropped, onPicture, said }: DrawnEdits,
): DrawnLesson | null {
  const { map, screens } = listDrawnLines(words);
  const lines = new Set([...map, ...screens.flatMap((one) => one.lines)].map(({ at }) => at));
  const drops = new Set(screens.flatMap(({ drop }) => drop ?? []));

  if (Object.keys(said).some((at) => !lines.has(at)) || dropped.some((drop) => !drops.has(drop))) {
    return null;
  }

  const edited = structuredClone(words);
  Object.entries(said).forEach(([at, text]) => sayAt(edited, { at, text }));

  const goneCases = edited.cases.flatMap(({ id }, index) =>
    dropped.includes(`cases.${index}`) ? [id] : [],
  );

  const kept = dropCases(edited, new Set(goneCases));

  const parsed = drawnLessonSchema.safeParse({
    ...kept,
    drawn: sayOnPicture(words, onPicture),
    practice: kept.practice.filter((_, index) => !dropped.includes(`practice.${index}`)),
  });

  return parsed.success && (words.practice.length === 0 || parsed.data.practice.length > 0)
    ? parsed.data
    : null;
}
