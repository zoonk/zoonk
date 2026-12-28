import { type BrandCourse, type BrandTopic } from "@zoonk/core/brands/directory/contract";
import { normalizeString, toSlug } from "@zoonk/utils/string";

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
  const taken = new Set(hasStart ? [START_TOPIC] : []);

  const named = topics
    .filter(({ id }) => courses.some(({ topicId }) => topicId === id))
    .map(({ id, name }) => {
      const base = toSlug(name) || id;
      const slug = taken.has(base) ? `${base}-${taken.size + 1}` : base;
      taken.add(slug);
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

const SHORTEST_STEM = 4;
const wordSegmenter = new Intl.Segmenter(undefined, { granularity: "word" });

function toWords(text: string): string[] {
  return [...wordSegmenter.segment(normalizeString(text))]
    .filter(({ isWordLike }) => isWordLike)
    .map(({ segment }) => segment);
}

/**
 * "pri" finds "price" while it's typed, and "cakes" finds "cake". A short word that's finished, such
 * as "or", finds only itself, never the start of "order".
 */
function isSameWord({
  isFinished,
  typed,
  written,
}: {
  isFinished: boolean;
  typed: string;
  written: string;
}): boolean {
  if (isFinished && typed.length < SHORTEST_STEM) {
    return written === typed;
  }

  return (
    written.startsWith(typed) || (written.length >= SHORTEST_STEM && typed.startsWith(written))
  );
}

type IndexedCourse = { course: BrandCourse; words: string[] };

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

    return {
      course,
      words: [
        ...new Set(
          toWords(
            [course.title, course.line, topic, course.product.name, ...course.lessons].join("\n"),
          ),
        ),
      ],
    };
  });
}

/**
 * The courses about what someone typed, the closest first. A sentence is full of words any course
 * has ("a", "for", "my"), so each word counts by how few courses have it, and a course shows only
 * with one of the rare ones, or with all of them.
 */
export function findCourses({
  index,
  words,
}: {
  index: readonly IndexedCourse[];
  words: string;
}): BrandCourse[] {
  const typed = [...new Set(toWords(words))];

  const found = typed.map((word, place) => {
    const isFinished = place < typed.length - 1;

    const ids = index
      .filter((entry) =>
        entry.words.some((written) => isSameWord({ isFinished, typed: word, written })),
      )
      .map(({ course }) => course.id);

    return {
      ids: new Set(ids),
      isRare: ids.length <= Math.max(3, index.length / 3),
      weight: Math.log(1 + index.length / Math.max(ids.length, 1)),
    };
  });

  const scored = index
    .map(({ course }) => {
      const hits = found.filter(({ ids }) => ids.has(course.id));

      return {
        course,
        isAbout: hits.length === typed.length || hits.some(({ isRare }) => isRare),
        score: hits.reduce((total, { weight }) => total + weight, 0),
      };
    })
    .filter(({ isAbout, score }) => isAbout && score > 0);

  const best = Math.max(0, ...scored.map(({ score }) => score));

  return scored
    .filter(({ score }) => score >= best / 2)
    .toSorted((one, other) => other.score - one.score)
    .map(({ course }) => course);
}
