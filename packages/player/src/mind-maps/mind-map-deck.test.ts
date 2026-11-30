import {
  type GoalMindMapView,
  type GoalMindMapsView,
} from "@zoonk/core/mind-maps/mind-map-contract";
import { describe, expect, it } from "vitest";
import {
  type LessonMindMap,
  buildMapReviewDeck,
  buildMindMapDeck,
  findDeckStart,
  findLessonMap,
  findOpenSlide,
  listOpenSlides,
} from "./mind-map-deck";

const OUTLINE = { branches: [], centralIdea: "Idea", comparison: null, summary: "Sum", title: "T" };

function chapter(id: string, overrides: Partial<GoalMindMapView> = {}): GoalMindMapView {
  return {
    chapterId: id,
    image: null,
    lessonsToWrite: 0,
    outline: OUTLINE,
    position: 1,
    saved: false,
    status: "ready",
    subject: null,
    title: `Chapter ${id}`,
    ...overrides,
  };
}

function lesson(id: string, overrides: Partial<LessonMindMap> = {}): LessonMindMap {
  return {
    lessonId: id,

    map: { ideas: [{ text: "An idea." }], shape: "hub" },
    position: 1,
    saved: false,
    title: `Lesson ${id}`,
    ...overrides,
  };
}

function mindMaps(overrides: Partial<GoalMindMapsView>): GoalMindMapsView {
  return {
    chapters: [],
    createOffer: { eligible: 0, needLessons: 0, startable: 0, stop: null },
    firstTab: "chapters",
    goal: { displayName: "Goal", id: "goal", title: "Goal" },
    lessonGroups: [],
    saved: [],
    ...overrides,
  };
}

describe(buildMindMapDeck, () => {
  it("the chapters deck holds only maps that open, in list order", () => {
    const deck = buildMindMapDeck({
      mindMaps: mindMaps({
        chapters: [
          chapter("a"),
          chapter("b", { outline: null, status: "drawing" }),
          chapter("c", { outline: null, status: "failed" }),
          chapter("d"),
        ],
      }),
      view: "chapters",
    });

    expect(deck.map((slide) => slide.chapterId)).toStrictEqual(["a", "d"]);
  });

  it("the lessons deck has one slide for each lesson map that opens, chapter by chapter", () => {
    const deck = buildMindMapDeck({
      mindMaps: mindMaps({
        chapters: [chapter("a"), chapter("b")],
        lessonGroups: [
          { chapterId: "a", count: 2, lessonIds: ["l1", "l3"] },
          { chapterId: "b", count: 1, lessonIds: ["l4"] },
        ],
      }),
      view: "lessons",
    });

    expect(
      deck.map((slide) => [slide.chapterId, slide.kind === "lesson" && slide.lessonId]),
    ).toStrictEqual([
      ["a", "l1"],
      ["a", "l3"],
      ["b", "l4"],
    ]);
  });

  it("the saved deck leaves out saves that can no longer open", () => {
    const deck = buildMindMapDeck({
      mindMaps: mindMaps({
        chapters: [chapter("a")],
        saved: [
          { available: true, chapterId: "a", kind: "chapter", targetId: "a", title: "A" },
          { available: true, chapterId: "a", kind: "lesson", targetId: "l1", title: "L1" },
          { available: false, chapterId: null, kind: "lesson", targetId: "l2", title: "L2" },
        ],
      }),
      view: "saved",
    });

    expect(
      deck.map((slide) => (slide.kind === "lesson" ? slide.lessonId : slide.kind)),
    ).toStrictEqual(["chapter", "l1"]);
  });
});

describe(buildMapReviewDeck, () => {
  it("keeps the block's order and leaves out maps that no longer open", () => {
    const deck = buildMapReviewDeck({
      mindMaps: mindMaps({
        chapters: [chapter("a"), chapter("b"), chapter("c", { outline: null, status: "drawing" })],
        lessonGroups: [{ chapterId: "a", count: 1, lessonIds: ["l1"] }],
      }),
      refs: [
        { chapterId: "b", lessonId: null },
        { chapterId: "a", lessonId: "l1" },
        { chapterId: "a", lessonId: "rewritten" },
        { chapterId: "c", lessonId: null },
        { chapterId: "gone", lessonId: null },
        { chapterId: "a", lessonId: null },
      ],
    });

    expect(
      deck.map((slide) => [slide.chapterId, slide.kind === "lesson" ? slide.lessonId : null]),
    ).toStrictEqual([
      ["b", null],
      ["a", "l1"],
      ["a", null],
    ]);
  });
});

describe(findLessonMap, () => {
  const deck = buildMindMapDeck({
    mindMaps: mindMaps({
      chapters: [chapter("a")],
      lessonGroups: [{ chapterId: "a", count: 2, lessonIds: ["l2", "l3"] }],
    }),
    view: "lessons",
  });

  const read = (lessons: LessonMindMap[]) =>
    deck.map((slide) => slide.kind === "lesson" && findLessonMap({ lessons, slide })?.lessonId);

  it("keeps the maps the deck opened with when an earlier lesson's map is written meanwhile", () => {
    expect(read([lesson("l1"), lesson("l2"), lesson("l3")])).toStrictEqual(["l2", "l3"]);
  });

  it("finds nothing for a map that no longer opens", () => {
    expect(read([])).toStrictEqual([undefined, undefined]);
  });
});

describe(findDeckStart, () => {
  const deck = buildMindMapDeck({
    mindMaps: mindMaps({
      chapters: [chapter("a"), chapter("b")],
      lessonGroups: [
        { chapterId: "a", count: 2, lessonIds: ["l1", "l2"] },
        { chapterId: "b", count: 2, lessonIds: ["l3", "l4"] },
      ],
    }),
    view: "lessons",
  });

  it("opens on the lesson the place names", () => {
    expect(findDeckStart({ deck, place: { chapterId: "b", lessonId: "l4" } })).toBe(3);
  });

  it("opens on the chapter's first map when the lesson isn't among its maps", () => {
    expect(findDeckStart({ deck, place: { chapterId: "b", lessonId: "gone" } })).toBe(2);
  });

  it("opens on the first map without a place, or with one the deck doesn't hold", () => {
    expect(findDeckStart({ deck, place: null })).toBe(0);
    expect(findDeckStart({ deck, place: { chapterId: "z" } })).toBe(0);
  });
});

describe(listOpenSlides, () => {
  const deck = buildMapReviewDeck({
    mindMaps: mindMaps({
      chapters: [chapter("a"), chapter("b"), chapter("c")],
      lessonGroups: [
        { chapterId: "a", count: 2, lessonIds: ["l1", "l2"] },
        { chapterId: "b", count: 1, lessonIds: ["l3"] },
        { chapterId: "c", count: 1, lessonIds: ["l4"] },
      ],
    }),
    refs: [
      { chapterId: "a", lessonId: null },
      { chapterId: "a", lessonId: "l1" },
      { chapterId: "a", lessonId: "l2" },
      { chapterId: "b", lessonId: "l3" },
      { chapterId: "c", lessonId: "l4" },
    ],
  });

  it("drops lesson maps confirmed gone and keeps those loading or that failed to load", () => {
    const lessons = new Map<string, LessonMindMap[] | "failed" | "gone">([
      ["a", [lesson("l1")]],
      ["b", "gone"],
      ["c", "failed"],
    ]);

    const open = listOpenSlides({ deck, lessons: Object.fromEntries(lessons) });

    expect(open).toStrictEqual([0, 1, 4]);
  });

  it("keeps every slide while nothing has loaded", () => {
    expect(listOpenSlides({ deck, lessons: {} })).toStrictEqual([0, 1, 2, 3, 4]);
  });
});

describe(findOpenSlide, () => {
  it("moves past a slide that left the deck, or back from the end, or finds none", () => {
    expect(findOpenSlide({ index: 1, open: [0, 1, 4] })).toBe(1);
    expect(findOpenSlide({ index: 2, open: [0, 1, 4] })).toBe(4);
    expect(findOpenSlide({ index: 3, open: [0, 1] })).toBe(1);
    expect(findOpenSlide({ index: 0, open: [] })).toBeNull();
  });
});
