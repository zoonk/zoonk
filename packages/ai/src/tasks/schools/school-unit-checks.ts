import { normalizeString } from "@zoonk/utils/string";
import { type OfficialItem } from "../_utils/lesson-curriculum";
import { type SchoolUnit, type SchoolUnitItem } from "./school-unit-schema";

/** A sign asks something too ("≤"), and where words aren't spaced each character stands for itself. */
const WORD =
  /[\p{Ideo}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]|[\p{L}\p{M}\p{N}]+|[\p{Sm}%°]/gu;

const NUMBER = /\p{N}/u;
/** Shorter words join the others ("and", "das", "sem"): lost between two parts, they go with the next one. */
const MEANINGFUL_LETTERS = 5;
const MOST_SMALL_WORDS = 3;
const MAX_LESSON_SKILLS = 2;

/** From one word of a text to another, both included, by their place in it. */
type Span = { from: number; to: number };
type Word = { end: number; start: number; word: string };

function toWords(text: string): Word[] {
  return [...text.matchAll(WORD)].map(({ 0: word, index }) => ({
    end: index + word.length,
    start: index,
    word: normalizeString(word),
  }));
}

/** Where a part quotes the text: whole words in a row, and the ones no other part has when they're there twice. */
function findSpan({
  asks,
  taken,
  words,
}: {
  asks: string;
  taken: readonly Span[];
  words: readonly Word[];
}): Span | null {
  const quoted = toWords(asks).map(({ word }) => word);

  const spans = words.flatMap((_, from) =>
    quoted.length > 0 && quoted.every((word, index) => words[from + index]?.word === word)
      ? [{ from, to: from + quoted.length - 1 }]
      : [],
  );

  return (
    spans.find((span) => taken.every(({ from, to }) => span.to < from || span.from > to)) ??
    spans[0] ??
    null
  );
}

function findSpans({ parts, words }: { parts: readonly string[]; words: readonly Word[] }) {
  const spans: (Span | null)[] = [];

  for (const asks of parts) {
    spans.push(findSpan({ asks, taken: spans.filter((span) => span !== null), words }));
  }

  return spans;
}

/** The stretches of the text no part holds. */
function findGaps({
  spans,
  words,
}: {
  spans: readonly (Span | null)[];
  words: readonly Word[];
}): Span[] {
  const isHeld = (at: number) => spans.some((span) => span && span.from <= at && at <= span.to);

  return words.flatMap((_, from) => {
    if (isHeld(from) || (from > 0 && !isHeld(from - 1))) {
      return [];
    }

    const next = words.findIndex((_word, at) => at > from && isHeld(at));
    return [{ from, to: (next === -1 ? words.length : next) - 1 }];
  });
}

function isSmall({ gap, words }: { gap: Span; words: readonly Word[] }): boolean {
  const lost = words.slice(gap.from, gap.to + 1);

  return (
    lost.length <= MOST_SMALL_WORDS &&
    lost.every(({ word }) => word.length < MEANINGFUL_LETTERS && !NUMBER.test(word))
  );
}

/** The small words left between two parts belong to the one they lead into, or to the last one. */
function joinItem({ entry, item }: { entry: SchoolUnitItem; item: OfficialItem }): SchoolUnitItem {
  const words = toWords(item.text);
  const spans = findSpans({ parts: entry.parts.map(({ asks }) => asks), words });
  const gaps = findGaps({ spans, words }).filter((gap) => isSmall({ gap, words }));

  return {
    ...entry,
    parts: entry.parts.map((part, index) => {
      const span = spans[index];

      if (!span) {
        return part;
      }

      const from = gaps.find((gap) => gap.to === span.from - 1)?.from ?? span.from;
      const isLast = span.to === Math.max(...spans.map((one) => one?.to ?? 0));
      const to = (isLast ? gaps.find((gap) => gap.from === span.to + 1)?.to : null) ?? span.to;

      return from === span.from && to === span.to
        ? part
        : { ...part, asks: item.text.slice(words[from]?.start, words[to]?.end) };
    }),
  };
}

/**
 * "Without" lost between two parts would ask for the opposite. A small word a plan leaves out goes back to
 * the part it leads into, and `findUnitFlaws` refuses anything longer.
 */
export function joinSmallWords({
  items,
  unit,
}: {
  items: readonly OfficialItem[];
  unit: SchoolUnit;
}): SchoolUnit {
  return {
    ...unit,
    items: unit.items.map((entry) => {
      const item = items.find(({ code }) => code === entry.code);
      return item ? joinItem({ entry, item }) : entry;
    }),
  };
}

function findPartFlaws({ entry, item }: { entry: SchoolUnitItem; item: OfficialItem }): string[] {
  const text = normalizeString(item.text);
  const words = toWords(item.text);
  const spans = findSpans({ parts: entry.parts.map(({ asks }) => asks), words });

  const onlyExamples = entry.parts.filter(
    ({ asks, example }) => example && toWords(asks).length <= toWords(example).length,
  );

  const lostExamples = entry.parts.filter(
    ({ asks, example }) => example && !normalizeString(asks).includes(normalizeString(example)),
  );

  return [
    ...onlyExamples.map(
      ({ asks }) =>
        `${item.code}: "${asks}" is only an example. Keep it in the piece of the text it explains.`,
    ),
    ...lostExamples.map(
      ({ example }) => `${item.code}: the example "${example}" isn't copied from its own piece.`,
    ),
    ...entry.parts.flatMap(({ asks }, index) =>
      spans[index] && text.includes(normalizeString(asks))
        ? []
        : [`${item.code}: "${asks}" isn't copied from the official text.`],
    ),
    ...findGaps({ spans, words }).map(
      ({ from, to }) =>
        `${item.code}: no part holds "${item.text.slice(words[from]?.start, words[to]?.end)}", which the official text asks.`,
    ),
  ];
}

function findItemFlaws({
  item,
  lessonCount,
  planned,
}: {
  item: OfficialItem;
  lessonCount: number;
  planned: readonly SchoolUnitItem[];
}): string[] {
  const [entry] = planned;

  if (!entry || planned.length !== 1) {
    return [`${item.code} must appear in \`items\` exactly once.`];
  }

  const homeFlaws = entry.parts.flatMap(({ asks, inClass, lesson }) => [
    ...(lesson !== null || inClass
      ? []
      : [`${item.code}: "${asks}" is taught in no lesson and no class.`]),
    ...(lesson === null || (lesson >= 1 && lesson <= lessonCount)
      ? []
      : [`${item.code}: "${asks}" points at lesson ${lesson}, which doesn't exist.`]),
  ]);

  return [...findPartFlaws({ entry, item }), ...homeFlaws];
}

/**
 * An item is answered through its skills, so one no lesson teaches would leave the item unwritten.
 * A skill of an item nobody can learn on a screen is taught by its class alone.
 */
function findSkillFlaws({ items, lessons }: SchoolUnit): string[] {
  const itemSkills = new Set(items.flatMap(({ skills }) => skills));

  return [
    ...items.flatMap(({ code, parts, skills }) => {
      const taught = new Set(
        parts.flatMap(({ lesson }) => (lesson === null ? [] : (lessons[lesson - 1]?.skills ?? []))),
      );

      const untaught = taught.size > 0 ? skills.filter((skill) => !taught.has(skill)) : [];

      return [
        ...(skills.length > 0 ? [] : [`${code} has no skill.`]),
        ...untaught.map((skill) => `${code}: no lesson for it teaches the skill "${skill}".`),
      ];
    }),
    ...lessons.flatMap(({ skills, title }) =>
      skills
        .filter((skill) => !itemSkills.has(skill))
        .map((skill) => `"${title}" teaches "${skill}", which is no item's skill.`),
    ),
  ];
}

/**
 * What a unit planned from the official list leaves out or gets wrong. A unit with any flaw is
 * refused: a piece of the text lost here would be taught nowhere, and nobody would know.
 */
export function findUnitFlaws({
  items,
  unit,
}: {
  items: readonly OfficialItem[];
  unit: SchoolUnit;
}): string[] {
  const codes = new Set(items.map(({ code }) => code));

  const taught = new Set(
    unit.items.flatMap(({ parts }) => parts.flatMap(({ lesson }) => lesson ?? [])),
  );

  return [
    ...items.flatMap((item) =>
      findItemFlaws({
        item,
        lessonCount: unit.lessons.length,
        planned: unit.items.filter(({ code }) => code === item.code),
      }),
    ),
    ...unit.items
      .filter(({ code }) => !codes.has(code))
      .map(({ code }) => `${code} isn't one of the official items.`),
    ...findSkillFlaws(unit),
    ...unit.lessons.flatMap(({ skills, title }, index) => [
      ...(taught.has(index + 1) ? [] : [`"${title}" teaches no part of any item.`]),
      ...(skills.length > 0 && skills.length <= MAX_LESSON_SKILLS
        ? []
        : [`"${title}" must have 1 or 2 skills.`]),
    ]),
  ];
}
