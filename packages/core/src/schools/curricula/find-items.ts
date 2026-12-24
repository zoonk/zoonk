import { NO_SPACE_SCRIPT, normalizeString, removeAccents } from "@zoonk/utils/string";
import { type CurriculumItem } from "./curriculum";

type SearchedItem = Pick<
  CurriculumItem,
  | "code"
  | "grades"
  | "id"
  | "otherCodes"
  | "parent"
  | "shortTitle"
  | "subjects"
  | "teachable"
  | "text"
>;

type CodeKey = { loose: string; position: number; strict: string };

/** Everything a search needs, made once per framework and kept in memory. */
export type ItemIndex<T extends SearchedItem> = {
  codes: CodeKey[];
  items: T[];
  /** By word: which items have it, and how much a match there says. */
  words: Map<string, Map<number, number>>;
};

const WEIGHT = { heading: 1, text: 2, title: 3 };
const SHORTEST_STEM = 4;
const LONGEST_ENDING = 3;
const MATCH = { ending: 0.6, prefix: 0.9, whole: 1 };
const SAME_GRADE = 1.6;
const SAME_SUBJECT = 1.3;
/** Below this part of the best score, a result shares only a common word with what was typed. */
const WORTH_SHOWING = 0.45;
const SHORTEST_INSIDE = 3;
/** The rank of a code that only holds what was typed somewhere inside. */
const INSIDE = 4;
/** Farther than another grade and another subject together. */
const FAR = 3;
const segmenter = new Intl.Segmenter(undefined, { granularity: "word" });

function toWords(text: string): string[] {
  return normalizeString(text.replaceAll("π", " pi "))
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .flatMap((piece) =>
      NO_SPACE_SCRIPT.test(piece)
        ? [...segmenter.segment(piece)].map(({ segment }) => segment)
        : [piece],
    )
    .filter(Boolean);
}

function toSegments(code: string): string[] {
  return (
    removeAccents(code)
      .toLowerCase()
      .match(/[a-z]+|\d+/gu) ?? []
  );
}

/** "EF 6 MA 7" for EF06MA07, and "6.RP.3" for 6.RP.A.3: no zeros in front, no cluster letter. */
function toLooseCode(code: string): string {
  const segments = toSegments(code);

  return segments
    .filter((segment, index) => {
      const isBetween =
        /^[a-z]{2}/u.test(segments[index - 1] ?? "") && /^\d/u.test(segments[index + 1] ?? "");

      return !(isBetween && segment.length === 1 && /[a-z]/u.test(segment));
    })
    .map((segment) => segment.replace(/^0+(?=\d)/u, ""))
    .join("");
}

export function buildItemIndex<T extends SearchedItem>(all: T[]): ItemIndex<T> {
  const items = all.filter(({ teachable }) => teachable);
  const headings = new Map(all.map((item) => [item.id, item]));
  const words: ItemIndex<T>["words"] = new Map();

  const add = ({ position, text, weight }: { position: number; text: string; weight: number }) => {
    for (const word of toWords(text)) {
      const found = words.get(word) ?? new Map<number, number>();
      found.set(position, Math.max(found.get(position) ?? 0, weight));
      words.set(word, found);
    }
  };

  for (const [position, item] of items.entries()) {
    add({ position, text: item.shortTitle ?? "", weight: WEIGHT.title });
    add({ position, text: item.text, weight: WEIGHT.text });
    add({ position, text: headings.get(item.parent ?? "")?.text ?? "", weight: WEIGHT.heading });
  }

  return {
    codes: items.flatMap((item, position) =>
      [item.code, ...item.otherCodes]
        .filter((code) => code !== null)
        .map((code) => ({ loose: toLooseCode(code), position, strict: toSegments(code).join("") })),
    ),
    items,
    words,
  };
}

function rankCode({ code, loose, strict }: { code: CodeKey; loose: string; strict: string }) {
  const ranks = [
    code.strict === strict,
    code.loose === loose,
    code.strict.startsWith(strict),
    code.loose.startsWith(loose),
    strict.length >= SHORTEST_INSIDE &&
      (code.strict.includes(strict) || code.loose.includes(loose)),
  ];

  const rank = ranks.indexOf(true);

  return rank === -1 ? null : rank;
}

type Context = { grade?: string; subject?: string };

function findByCode<T extends SearchedItem>({
  grade,
  index,
  subject,
  typed,
}: Context & { index: ItemIndex<T>; typed: string }): number[] {
  const strict = toSegments(typed).join("");
  const loose = toLooseCode(typed);
  const best = new Map<number, number>();

  if (!strict) {
    return [];
  }

  for (const code of index.codes) {
    const rank = rankCode({ code, loose, strict });

    if (rank !== null) {
      best.set(code.position, Math.min(rank, best.get(code.position) ?? rank));
    }
  }

  const distance = ([position, rank]: [number, number]) => {
    const item = index.items[position];

    return (
      (rank === INSIDE ? FAR : 0) +
      Number(grade !== undefined && !item?.grades.includes(grade)) +
      Number(subject !== undefined && !item?.subjects.includes(subject))
    );
  };

  return [...best]
    .toSorted((a, b) => distance(a) - distance(b) || a[1] - b[1] || a[0] - b[0])
    .map(([position]) => position);
}

function countShared({ first, second }: { first: string; second: string }): number {
  const length = Math.min(first.length, second.length);
  const difference = Array.from({ length }).findIndex((_, at) => first[at] !== second[at]);
  return difference === -1 ? length : difference;
}

/** Endings change with number and gender ("fração", "frações"), so a long enough start is enough. */
function matchWord({ typed, word }: { typed: string; word: string }): number {
  if (word === typed) {
    return MATCH.whole;
  }

  if (typed.length > 1 && word.startsWith(typed)) {
    return MATCH.prefix;
  }

  const shortest = Math.max(SHORTEST_STEM, Math.max(typed.length, word.length) - LONGEST_ENDING);

  return word.startsWith(typed.slice(0, SHORTEST_STEM)) &&
    countShared({ first: typed, second: word }) >= shortest
    ? MATCH.ending
    : 0;
}

function scoreWord<T extends SearchedItem>({
  index,
  typed,
}: {
  index: ItemIndex<T>;
  typed: string;
}): Map<number, number> {
  const scores = new Map<number, number>();

  for (const [word, positions] of index.words) {
    const match = matchWord({ typed, word });

    if (match > 0) {
      for (const [position, weight] of positions) {
        scores.set(position, Math.max(match * weight, scores.get(position) ?? 0));
      }
    }
  }

  const rarity = Math.log(1 + index.items.length / (1 + scores.size));
  return new Map([...scores].map(([position, score]) => [position, score * rarity]));
}

function findByWords<T extends SearchedItem>({
  grade,
  index,
  subject,
  typed,
}: Context & { index: ItemIndex<T>; typed: string }): number[] {
  const totals = new Map<number, number>();

  for (const word of new Set(toWords(typed))) {
    for (const [position, score] of scoreWord({ index, typed: word })) {
      totals.set(position, (totals.get(position) ?? 0) + score);
    }
  }

  const ranked = [...totals].map(([position, total]) => {
    const item = index.items[position];
    const sameGrade = grade !== undefined && item?.grades.includes(grade) ? SAME_GRADE : 1;

    const sameSubject =
      subject !== undefined && item?.subjects.includes(subject) ? SAME_SUBJECT : 1;

    return { position, score: total * sameGrade * sameSubject };
  });

  const top = ranked.reduce((best, { score }) => Math.max(best, score), 0);

  return ranked
    .filter(({ score }) => score >= top * WORTH_SHOWING)
    .toSorted((a, b) => b.score - a.score || a.position - b.position)
    .map(({ position }) => position);
}

/**
 * What a teacher typed, best match first: an official code written any way, or words. The class's
 * grade and subject break ties and never hide a match from elsewhere.
 */
export function findItems<T extends SearchedItem>({
  grade,
  index,
  limit,
  subject,
  typed,
}: Context & { index: ItemIndex<T>; limit: number; typed: string }): T[] {
  const context = { grade, index, subject };
  const withNumbers = typed.split(/\s+/u).filter((part) => /\d/u.test(part));

  const searches = [
    () => (withNumbers.length > 0 ? findByCode({ ...context, typed }) : []),
    () => findByCode({ ...context, typed: withNumbers.join(" ") }),
    () => findByWords({ ...context, typed }),
    () => findByCode({ ...context, typed }),
  ];

  const positions = searches.reduce<number[]>(
    (found, search) => (found.length > 0 ? found : search()),
    [],
  );

  return positions.slice(0, limit).flatMap((position) => index.items[position] ?? []);
}
