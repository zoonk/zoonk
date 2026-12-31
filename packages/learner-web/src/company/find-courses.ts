import { type BrandTopic } from "@zoonk/core/brands/directory/contract";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { normalizeString, pickAvailableSlug, toSlug } from "@zoonk/utils/string";
import { FILLER_WORDS } from "./filler-words";

/** Fewer than this are all on screen at once, so topics and a field would only be more to read. */
export const COURSES_WITH_TOPICS = 8;

/** What a page's field and topics know of a lesson or a course. */
type Findable = {
  /** What else it can be found by: its line, its product, its lessons. */
  about: readonly string[];
  id: string;
  /** Everything its screens say. */
  said?: string;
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

const wordSegmenter = new Intl.Segmenter(undefined, { granularity: "word" });

/** "C++" and "C#" are one word each, and neither is "C". */
function joinSymbols(text: string): string {
  return text.replaceAll(/(?<=[\p{L}\p{N}])[#+]+(?![\p{L}\p{N}])/gu, (symbols) =>
    symbols.replaceAll("+", "plus").replaceAll("#", "sharp"),
  );
}

function toWords(text: string): string[] {
  return [...wordSegmenter.segment(joinSymbols(normalizeString(text)))]
    .filter(({ isWordLike }) => isWordLike)
    .map(({ segment }) => segment);
}

/** The words of a sentence that say what it's about, or all of them when none does. */
function toTellingWords(text: string, fillers: ReadonlySet<string>): string[] {
  const words = toWords(text);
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
  /** Only a screen says it. */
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

type Indexed<Course> = { course: Course; said: string[]; title: string[]; words: string[] };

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
    const about = [course.title, topic, ...course.about];

    return {
      course,
      said: [...new Set(toWords(course.said ?? ""))],
      title: toWords(course.title),
      words: [...new Set(toWords(about.join("\n")))],
    };
  });
}

/** What a course is called says more of what it's about than anything else it holds. */
const TITLE_WEIGHT = 2;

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
}): Course[] {
  const fillers = FILLER_WORDS[language];
  const typed = [...new Set(toTellingWords(words, fillers))];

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

  const hasAnywhere = (entry: Indexed<Course>, asked: { place: number; word: string }) =>
    has(entry.words, asked) || has(entry.said, { ...asked, isSaid: true });

  const weights = typed.map((word, place) => {
    const count = index.filter((entry) => hasAnywhere(entry, { place, word })).length;
    return Math.log(1 + index.length / Math.max(count, 1));
  });

  const scored = index
    .map((entry) => ({
      course: entry.course,
      score: typed.reduce((total, word, place) => {
        const weight = weights[place] ?? 0;

        if (has(entry.title, { place, word })) {
          return total + weight * TITLE_WEIGHT;
        }

        return hasAnywhere(entry, { place, word }) ? total + weight : total;
      }, 0),
    }))
    .filter(({ score }) => score > 0);

  const best = Math.max(0, ...scored.map(({ score }) => score));

  return scored
    .filter(({ score }) => score >= best / 2)
    .toSorted((one, other) => other.score - one.score)
    .map(({ course }) => course);
}
