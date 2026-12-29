import { describe, expect, it } from "vitest";
import { type ChapterLesson, type ChapterOrder } from "./chapter-turns";
import { cutPathStages } from "./cut-path-stages";
import { type PathItem } from "./path-item";
import { findNextItem } from "./path-stages";
import { listNumberedStages, listOneStageChapters, listStageGroups, listStages } from "./stages";

type Status = PathItem["status"];

const COURSE = { kind: "learn" } as const;
const INSTRUMENT = { kind: "learn", plays: true } as const;
const LANGUAGE = { kind: "language" } as const;

function exam(...areas: string[]): ChapterOrder {
  const skills = areas.map((area) => ({ area, id: area }));

  return {
    graph: {
      courseIds: [],
      skills: skills.map(({ area, id }) => ({ area, name: id, skillId: id, weight: 1 })),
    } as unknown as Extract<ChapterOrder, { kind: "exam" }>["graph"],
    kind: "exam",
    skills: skills.map(({ area, id }) => ({
      area,
      beyondNotice: false,
      focused: false,
      reduced: false,
      skillId: id,
    })),
  };
}

function chapter(id: string, statuses: readonly Status[]): ChapterLesson[] {
  return statuses.map((status, index) => ({
    chapterId: id,
    key: `${id}:${index}`,
    lessons: null,
    round: 0,
    skillId: id,
    status,
  }));
}

function todo(size: number): Status[] {
  return Array.from({ length: size }, () => "todo");
}

/** A topic nobody outlined yet: one row the path cuts into slices. */
function topic(id: string, lessons: number): ChapterLesson[] {
  return [{ chapterId: null, key: `${id}#0`, lessons, round: 0, skillId: id, status: "todo" }];
}

/** The rows today's planner saves, which no `stage_id` marks. */
function savedRows({
  items,
  oneStage,
  order = COURSE,
}: {
  items: ChapterLesson[];
  oneStage?: boolean;
  order?: ChapterOrder;
}): PathItem[] {
  const { blocks } = cutPathStages({ items, oneStage, order, prerequisites: new Map(), saved: [] });

  return blocks.flatMap(({ closer, items: lessons, stage }) =>
    [
      ...lessons.map((item) => ({ ...item, kind: "lesson" as const })),
      ...(closer ? [{ ...closer, chapterId: null, lessons: null, skillId: null }] : []),
    ].map((item) => ({
      chapterId: item.chapterId,
      completedAt: null,
      facts: null,
      id: item.key,
      key: item.key,
      kind: item.kind,
      lessonId: item.lessons === null ? item.key : null,
      lessons: item.lessons,
      skillId: item.skillId,
      stage,
      stageId: null,
      status: item.status,
      title: item.key,
    })),
  );
}

/** Each stage as `number:lessons` and what comes after it. */
function shape(rows: readonly PathItem[]) {
  return listStages(rows).map(({ closer, lessonsTotal, number, practice }) =>
    [`${number}:${lessonsTotal}`, practice?.kind, closer?.kind].filter(Boolean).join(" "),
  );
}

function groupSizes(rows: readonly PathItem[]) {
  return listStageGroups(listStages(rows)).map(
    ({ closer, stages }) => `${stages.length} ${closer?.kind ?? "open"}`,
  );
}

describe(listStages, () => {
  it("cuts a course's visits into stages of up to four, with the fight after the last of its old stage", () => {
    const rows = savedRows({ items: [...chapter("a", todo(6)), ...chapter("b", todo(8))] });

    expect(shape(rows)).toStrictEqual(["1:3", "2:3", "3:4", "4:4 boss"]);
    expect(groupSizes(rows)).toStrictEqual(["4 boss"]);
  });

  it("covers with each fight the stages since the one before", () => {
    const rows = savedRows({
      items: ["a", "b", "c", "d", "e"].flatMap((id) => chapter(id, todo(4))),
    });

    expect(shape(rows)).toStrictEqual(["1:4", "2:4", "3:4 boss", "4:4", "5:4 boss"]);
    expect(groupSizes(rows)).toStrictEqual(["3 boss", "2 boss"]);
  });

  it("keeps an exam's subjects in stages of their own", () => {
    const rows = savedRows({
      items: [...chapter("math", todo(4)), ...chapter("languages", todo(4))],
      order: exam("math", "languages"),
    });

    const stages = listStages(rows);

    expect(
      stages.map(({ lessons }) => new Set(lessons.map((row) => row.skillId)).size),
    ).toStrictEqual([1, 1]);

    expect(groupSizes(rows)).toStrictEqual(["2 boss"]);
  });

  it("puts a language's call after the last stage of its unit", () => {
    const rows = savedRows({
      items: [...chapter("greetings", todo(6)), ...chapter("coffee", todo(3))],
      order: LANGUAGE,
    });

    expect(shape(rows)).toStrictEqual(["1:3", "2:3 checkpoint", "3:3 checkpoint"]);
    expect(groupSizes(rows)).toStrictEqual(["2 checkpoint", "1 checkpoint"]);
  });

  it("holds an instrument's set to play in the stage it closes", () => {
    const rows = savedRows({ items: chapter("chords", todo(7)), order: INSTRUMENT });

    expect(shape(rows)).toStrictEqual(["1:4 practice", "2:3 practice"]);
    expect(groupSizes(rows)).toStrictEqual(["1 practice", "1 practice"]);
  });

  it("gives a company's plan short stages and one fight at the end", () => {
    const rows = savedRows({ items: chapter("a", todo(11)), oneStage: true });

    expect(shape(rows)).toStrictEqual(["1:4", "2:4", "3:3 boss"]);
    expect(groupSizes(rows)).toStrictEqual(["3 boss"]);
  });

  it("has one unnumbered stage for a quick explanation", () => {
    const rows = savedRows({ items: chapter("a", todo(5)), order: { kind: "explain" } });

    expect(listStages(rows)).toMatchObject([{ id: null, lessonsTotal: 5, number: null }]);
    expect(listNumberedStages(listStages(rows))).toStrictEqual([]);
  });

  it("counts a topic nobody outlined yet by the lessons its slices stand for", () => {
    const rows = savedRows({ items: [...chapter("a", todo(2)), ...topic("b", 10)] });

    expect(shape(rows)).toStrictEqual(["1:2", "2:4", "3:3", "4:3 boss"]);
  });

  it("counts known lessons as done and leaves skipped ones out, keeping the number of stages that hold a lesson", () => {
    const rows = savedRows({
      items: [
        ...chapter("a", ["testedOut", "done", "skipped"]),
        ...chapter("b", ["skipped", "skipped"]),
        ...chapter("c", ["done", "todo"]),
        ...chapter("d", todo(1)),
      ],
    });

    expect(
      listStages(rows).map(({ lessonsDone, lessonsTotal, number, state }) => [
        number,
        lessonsDone,
        lessonsTotal,
        state,
      ]),
    ).toStrictEqual([
      [1, 2, 2, "done"],
      [2, 1, 2, "current"],
      [null, 0, 0, "done"],
      [3, 0, 1, "todo"],
    ]);
  });

  it("gives every stage an id of its own, the fight's keeping its old stage's", () => {
    const rows = savedRows({
      items: ["a", "b", "c", "d", "e"].flatMap((id) => chapter(id, todo(4))),
    });

    const stages = listStages(rows);
    const ids = stages.map(({ id }) => id);

    expect(new Set(ids).size).toBe(stages.length);

    expect(
      stages.flatMap(({ closer, id }) => (closer ? [[closer.key, `boss:${id}`]] : [])),
    ).toStrictEqual([
      ["boss:1", "boss:1"],
      ["boss:2", "boss:2"],
    ]);
  });

  it("reads a saved stage from its rows, whatever its size", () => {
    const rows = savedRows({ items: chapter("a", todo(6)) }).map((row, index) => ({
      ...row,
      stageId: index < 2 ? 7 : 1,
    }));

    expect(
      listStages(rows).map(({ closer, id, lessons }) => [id, lessons.length, closer?.key]),
    ).toStrictEqual([
      [7, 2, undefined],
      [1, 4, "boss:1"],
    ]);
  });
});

describe(listNumberedStages, () => {
  it("moves a fight after a stage skipped whole to the stage before it", () => {
    const rows = savedRows({
      items: [...chapter("a", ["done", "done"]), ...chapter("b", ["skipped", "skipped"])],
    });

    const stages = listNumberedStages(listStages(rows));

    expect(stages.map(({ closer, number }) => [number, closer?.kind])).toStrictEqual([[1, "boss"]]);
    expect(findNextItem(rows)?.kind).toBe("boss");
  });
});

describe(listOneStageChapters, () => {
  it("counts a stage skipped whole, so a skip never renames the other", () => {
    const rows = savedRows({
      items: [
        ...chapter("a", ["skipped", "skipped", "skipped", "todo", "todo", "todo"]),
        ...chapter("b", todo(3)),
      ],
    });

    expect([...listOneStageChapters(listStages(rows))]).toStrictEqual(["chapter:b"]);
  });
});
