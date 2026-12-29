import { type BrandCourse, type BrandTopic } from "@zoonk/core/brands/directory/contract";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { normalizeString, pickAvailableSlug, toSlug } from "@zoonk/utils/string";
import { FILLER_WORDS } from "./filler-words";

/** The topic every company has without naming it: how to use what it sells, in order. */
export const START_TOPIC = "start";

/** Fewer courses than this are all on screen at once, so topics would only be one more thing to read. */
export const COURSES_WITH_TOPICS = 8;

export type CourseTopic = { id: string; name: string; slug: string };

/** Each topic with the last part of its address, which is its name, numbered where two read alike. */
export function listCourseTopics({
  courses,
  startName,
  topics,
}: {
  courses: readonly BrandCourse[];
  startName: string;
  topics: readonly BrandTopic[];
}): CourseTopic[] {
  if (courses.length < COURSES_WITH_TOPICS) {
    return [];
  }

  const hasStart = courses.some(({ isHowTo }) => isHowTo);
  const taken: string[] = hasStart ? [START_TOPIC] : [];

  const named = topics
    .filter(({ id }) => courses.some(({ topicId }) => topicId === id))
    .map(({ id, name }) => {
      const slug = pickAvailableSlug({ base: toSlug(name) || id, taken });
      taken.push(slug);
      return { id, name, slug };
    });

  return hasStart ? [{ id: START_TOPIC, name: startName, slug: START_TOPIC }, ...named] : named;
}

export function listTopicCourses({
  courses,
  topicId,
}: {
  courses: readonly BrandCourse[];
  topicId: string | null;
}): readonly BrandCourse[] {
  if (topicId === null) {
    return courses;
  }

  return courses.filter((course) =>
    topicId === START_TOPIC ? course.isHowTo : course.topicId === topicId,
  );
}

/** The place of each how-to course among its product's. */
export function numberSteps(courses: readonly BrandCourse[]): ReadonlyMap<string, number> {
  const byProduct = Map.groupBy(
    courses.filter(({ isHowTo }) => isHowTo),
    ({ product }) => product.id,
  );

  return new Map(
    [...byProduct.values()].flatMap((steps) =>
      steps.map(({ id }, index) => [id, index + 1] as const),
    ),
  );
}

/**
 * How much of two words has to start them both alike for them to be one word's forms: a few letters,
 * and most of the shorter one. A Korean syllable says more, and what a noun does is written onto it.
 */
const LETTERS_STEM = { share: 0.65, shortest: 4 };
const HANGUL_STEM = { share: 0.5, shortest: 2 };
const HANGUL = /^\p{Script=Hangul}/u;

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
  typed,
  written,
}: {
  fillers: ReadonlySet<string>;
  isFinished: boolean;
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
  return shared >= shortest && shared >= Math.min(typed.length, written.length) * share;
}

type IndexedCourse = { course: BrandCourse; title: string[]; words: string[] };

/** Every word a course can be found by: what it's called, says, is about and teaches. */
export function indexCourses({
  courses,
  topics,
}: {
  courses: readonly BrandCourse[];
  topics: readonly Pick<BrandTopic, "id" | "name">[];
}): IndexedCourse[] {
  return courses.map((course) => {
    const topic = topics.find(({ id }) => id === course.topicId)?.name ?? "";
    const about = [course.title, course.line, topic, course.product.name, ...course.lessons];

    return { course, title: toWords(course.title), words: [...new Set(toWords(about.join("\n")))] };
  });
}

/** What a course is called says more of what it's about than anything else it holds. */
const TITLE_WEIGHT = 2;

/**
 * The courses about what someone typed, the closest first. Each word counts by how few courses have
 * it, so what every course of a page is about still finds them, under one that answers the rest too.
 */
export function findCourses({
  index,
  language,
  words,
}: {
  index: readonly IndexedCourse[];
  /** The one the page is read in. */
  language: SupportedLocale;
  words: string;
}): BrandCourse[] {
  const fillers = FILLER_WORDS[language];
  const typed = [...new Set(toTellingWords(words, fillers))];

  const has = (written: readonly string[], word: string, place: number) =>
    written.some((entry) =>
      isSameWord({ fillers, isFinished: place < typed.length - 1, typed: word, written: entry }),
    );

  const weights = typed.map((word, place) => {
    const count = index.filter((entry) => has(entry.words, word, place)).length;
    return Math.log(1 + index.length / Math.max(count, 1));
  });

  const scored = index
    .map(({ course, title, words: written }) => ({
      course,
      score: typed.reduce((total, word, place) => {
        const weight = weights[place] ?? 0;

        if (has(title, word, place)) {
          return total + weight * TITLE_WEIGHT;
        }

        return has(written, word, place) ? total + weight : total;
      }, 0),
    }))
    .filter(({ score }) => score > 0);

  const best = Math.max(0, ...scored.map(({ score }) => score));

  return scored
    .filter(({ score }) => score >= best / 2)
    .toSorted((one, other) => other.score - one.score)
    .map(({ course }) => course);
}
