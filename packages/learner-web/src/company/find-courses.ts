import { type BrandTopic } from "@zoonk/core/brands/directory/contract";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { toSearchWords } from "@zoonk/utils/search-words";
import { pickAvailableSlug, toSlug } from "@zoonk/utils/string";
import { FILLER_WORDS } from "./filler-words";

/** Fewer than this are all on screen at once, so topics and a field would only be more to read. */
export const COURSES_WITH_TOPICS = 8;

/** From here someone looks for one lesson instead of reading what each course has. */
export const LESSONS_WITH_FINDER = 20;

type Findable = {
  about: readonly string[];
  id: string;
  /** What its screens say and what only their code has, each word once, as `toSearchWords` writes them. */
  said?: { code: readonly string[]; lines: readonly string[]; words: readonly string[] };
  title: string;
  topicId: string | null;
};

export type CourseTopic = { id: string; name: string; slug: string };

/** Each topic with the last part of its address, which is its name, numbered where two read alike. */
export function listCourseTopics({
  courses,
  topics,
}: {
  courses: readonly Findable[];
  topics: readonly BrandTopic[];
}): CourseTopic[] {
  if (courses.length < COURSES_WITH_TOPICS) {
    return [];
  }

  const taken: string[] = [];

  return topics
    .filter(({ id }) => courses.some(({ topicId }) => topicId === id))
    .map(({ id, name }) => {
      const slug = pickAvailableSlug({ base: toSlug(name) || id, taken });
      taken.push(slug);
      return { id, name, slug };
    });
}

/**
 * How much of two words has to start them both alike for them to be one word's forms: a few letters,
 * and most of the shorter one. A Korean syllable says more, and what a noun does is written onto it.
 */
const LETTERS_STEM = { share: 0.65, shortest: 4 };
const HANGUL_STEM = { share: 0.5, shortest: 2 };
const HANGUL = /^\p{Script=Hangul}/u;

/**
 * Screens say many words, so one of theirs has to be most of the longer word too: "speaking" finds
 * "speak", and "preço" never finds "precisa".
 */
const SAID_SHARE = 0.6;

/** The words of a sentence that say what it's about, or all of them when none does. */
function toTellingWords(text: string, fillers: ReadonlySet<string>): string[] {
  const words = toSearchWords(text);
  const telling = words.filter((word) => !fillers.has(word));
  return telling.length > 0 ? telling : words;
}

function countShared(one: string, other: string): number {
  const most = Math.min(one.length, other.length);
  let shared = 0;

  while (shared < most && one[shared] === other[shared]) {
    shared += 1;
  }

  return shared;
}

/**
 * "pri" finds "price" while it's typed, "cakes" finds "cake", and "cartões" finds "cartão". A short
 * word that's finished, such as "sol", finds only itself, never the start of "solution". A filler is
 * found only as it's written, so "aftercare" isn't in every course that says "after".
 */
function isSameWord({
  fillers,
  isFinished,
  isSaid,
  typed,
  written,
}: {
  fillers: ReadonlySet<string>;
  isFinished: boolean;
  isSaid: boolean;
  typed: string;
  written: string;
}): boolean {
  if (written === typed || fillers.has(written)) {
    return written === typed;
  }

  if (!isFinished && written.startsWith(typed)) {
    return true;
  }

  const { share, shortest } = HANGUL.test(typed) ? HANGUL_STEM : LETTERS_STEM;
  const shared = countShared(typed, written);

  return (
    shared >= shortest &&
    shared >= Math.min(typed.length, written.length) * share &&
    (!isSaid || shared >= Math.max(typed.length, written.length) * SAID_SHARE)
  );
}

type Indexed<Course> = {
  /** Everything it says of itself, for what someone typed word for word. */
  all: string;
  code: readonly string[];
  course: Course;
  lines: readonly string[];
  said: readonly string[];
  title: string[];
  words: string[];
};

/** Every word a course can be found by: what it's called, says, is about and teaches. */
export function indexCourses<Course extends Findable>({
  courses,
  topics,
}: {
  courses: readonly Course[];
  topics: readonly Pick<BrandTopic, "id" | "name">[];
}): Indexed<Course>[] {
  return courses.map((course) => {
    const topic = topics.find(({ id }) => id === course.topicId)?.name ?? "";
    const about = toSearchWords([course.title, topic, ...course.about].join("\n"));

    return {
      all: ` ${about.join(" ")} `,
      code: course.said?.code ?? [],
      course,
      lines: course.said?.lines ?? [],
      said: course.said?.words ?? [],
      title: toSearchWords(course.title),
      words: [...new Set(about)],
    };
  });
}

/** What a course is called says more of what it's about than anything else it holds, and its code the least. */
const WEIGHTS = { asTyped: 2, code: 0.25, said: 1, saidAsTyped: 1, title: 2 };

/**
 * The courses about what someone typed, the closest first. Each word counts by how few courses have
 * it, so what every course of a page is about still finds them, under one that answers the rest too.
 */
export function findCourses<Course>({
  index,
  language,
  words,
}: {
  index: readonly Indexed<Course>[];
  /** The one the page is read in. */
  language: SupportedLocale;
  words: string;
}): {
  course: Course;
  /** What it says about that, when its name doesn't. */ line: string | null;
}[] {
  const fillers = FILLER_WORDS[language];
  const typed = [...new Set(toTellingWords(words, fillers))];
  const asTyped = toSearchWords(words);
  const phrase = asTyped.length > 1 ? words.trim().toLocaleLowerCase(language) : null;

  const has = (
    written: readonly string[],
    { isSaid = false, place, word }: { isSaid?: boolean; place: number; word: string },
  ) =>
    written.some((entry) =>
      isSameWord({
        fillers,
        isFinished: place < typed.length - 1,
        isSaid,
        typed: word,
        written: entry,
      }),
    );

  const isSaidIn = (entry: Indexed<Course>, asked: { place: number; word: string }) =>
    has(entry.words, asked) || has(entry.said, { ...asked, isSaid: true });

  const isInCode = (entry: Indexed<Course>, asked: { place: number; word: string }) =>
    has(entry.code, { ...asked, isSaid: true });

  const weights = typed.map((word, place) => {
    const asked = { place, word };
    const count = index.filter((entry) => isSaidIn(entry, asked) || isInCode(entry, asked)).length;
    return Math.log(1 + index.length / Math.max(count, 1));
  });

  const toShare = (entry: Indexed<Course>, asked: { place: number; word: string }): number => {
    if (has(entry.title, asked)) {
      return WEIGHTS.title;
    }

    if (isSaidIn(entry, asked)) {
      return WEIGHTS.said;
    }

    return isInCode(entry, asked) ? WEIGHTS.code : 0;
  };

  const whole = weights.reduce((sum, weight) => sum + weight, 0);

  /** For what it says word for word, of itself or on a screen. */
  const toPhraseShare = ({ all, lines }: Indexed<Course>): number => {
    if (phrase === null) {
      return 0;
    }

    if (all.includes(` ${asTyped.join(" ")} `)) {
      return WEIGHTS.asTyped;
    }

    return lines.some((line) => line.toLocaleLowerCase(language).includes(phrase))
      ? WEIGHTS.saidAsTyped
      : 0;
  };

  const scored = index
    .map((entry) => {
      const said = typed.reduce(
        (total, word, place) => total + (weights[place] ?? 0) * toShare(entry, { place, word }),
        0,
      );

      return { entry, score: said === 0 ? 0 : said + whole * toPhraseShare(entry) };
    })
    .filter(({ score }) => score > 0);

  const best = Math.max(0, ...scored.map(({ score }) => score));

  /** The screen that says all of it, or else the first that says any. */
  const findLine = ({ lines, title }: Indexed<Course>): string | null => {
    const unnamed = typed.filter((word, place) => !has(title, { place, word }));

    const says = (line: string) => {
      const said = toSearchWords(line);
      return (word: string) => has(said, { isSaid: true, place: typed.indexOf(word), word });
    };

    return (
      (unnamed.length > 1 && lines.find((line) => unnamed.every(says(line)))) ||
      (unnamed.length > 0 && lines.find((line) => unnamed.some(says(line)))) ||
      null
    );
  };

  return scored
    .filter(({ score }) => score >= best / 2)
    .toSorted((one, other) => other.score - one.score)
    .map(({ entry }) => ({ course: entry.course, line: findLine(entry) }));
}
