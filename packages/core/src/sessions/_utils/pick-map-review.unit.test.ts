import { describe, expect, it } from "vitest";
import { type ReviewMapCandidate, pickMapReview } from "./pick-map-review";

function map(
  chapterId: string,
  lessonId: string | null,
  order: number,
  overrides: Partial<ReviewMapCandidate> = {},
): ReviewMapCandidate {
  return {
    order,
    ref: { chapterId, lessonId },
    saved: false,
    skillIds: [],
    studied: true,
    ...overrides,
  };
}

describe(pickMapReview, () => {
  it("picks uncovered mass within each study tier before serving a heavily weighted new topic", () => {
    const overlap = map("one", "one-lesson", 1, { skillIds: ["a"] });
    const chapter = map("one", null, 0, { skillIds: ["a", "b"] });
    const distinct = map("two", "two-lesson", 2, { skillIds: ["c"] });
    const newTopic = map("urgent", null, 3, { skillIds: ["d"], studied: false });

    const weights = new Map([
      ["a", { lessons: 3, weight: 7 }],
      ["b", { lessons: 2, weight: null }],
      ["c", { lessons: 4, weight: 2 }],
      ["d", { lessons: 4, weight: 100 }],
    ]);

    expect(
      pickMapReview({ candidates: [overlap, chapter, distinct, newTopic], weights }),
    ).toStrictEqual([chapter.ref, distinct.ref, overlap.ref, newTopic.ref]);
  });

  it("orders a covered chapter's own lesson maps by their weight", () => {
    const lessons = Array.from({ length: 12 }, (_, index) =>
      map("one", `lesson-${index}`, index + 1, { skillIds: [`skill-${index}`] }),
    );

    const chapter = map("one", null, 0, { skillIds: lessons.flatMap((lesson) => lesson.skillIds) });

    const weights = new Map(
      lessons.map((_, index) => [`skill-${index}`, { lessons: 1, weight: index === 11 ? 5 : 1 }]),
    );

    expect(pickMapReview({ candidates: [chapter, ...lessons], weights })).toStrictEqual([
      chapter.ref,
      lessons[11]?.ref,
      ...lessons.slice(0, 8).map((lesson) => lesson.ref),
    ]);
  });

  it.each([2, 40])("keeps exactly %s readable saves in syllabus order", (count) => {
    const saved = Array.from({ length: count }, (_, index) =>
      map("one", `lesson-${index}`, index, { saved: true }),
    );

    const other = map("one", null, -1);

    expect(
      pickMapReview({ candidates: [other, ...saved.toReversed()], weights: new Map() }),
    ).toStrictEqual(saved.map((candidate) => candidate.ref));
  });

  it("visits every studied chapter before repeating one when the exam has no weight signal", () => {
    const first = map("one", null, 0, { skillIds: ["a"] });
    const second = map("two", "two-lesson", 10, { skillIds: ["b"] });
    const newTopic = map("three", null, 11, { studied: false });

    const overlap = Array.from({ length: 9 }, (_, index) =>
      map("one", `lesson-${index}`, index + 1, { skillIds: ["a"] }),
    );

    expect(
      pickMapReview({
        candidates: [first, ...overlap, second, newTopic],
        weights: new Map([["a", { lessons: 3, weight: null }]]),
      }),
    ).toStrictEqual([
      first.ref,
      second.ref,
      ...overlap.slice(0, 8).map((candidate) => candidate.ref),
    ]);
  });
});
