import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { type TopicLevel } from "../../library/exams/topic-frequency";
import { type BuildPathInput, type BuiltPath, buildPath } from "./build-path";
import { type UntaughtAnswer, readExamKnowledge } from "./exam-knowledge";
import { weighGraphForExam } from "./exam-weights";
import { getExamWorth } from "./exam-worth";
import { type ExistingPlanItem } from "./plan-items";
import { type PlanGraph, parsePlanSettings } from "./plan-state";
import { getLessonKey } from "./plan-units";
import { listAskedOften } from "./topic-weights";

const LAW = "Law";
const ENGLISH = "English";
const COMPUTING = "Computing";

type Topic = { area: string; id: string; lessons: number; needs?: string[] };

function topicsOf(area: string, count: number, lessons: number): Topic[] {
  return Array.from({ length: count }, (_, index) => ({ area, id: `${area} ${index}`, lessons }));
}

/** Half of the score is Law's. English is two large topics, and Computing ten small ones. */
const TOPICS = [
  ...topicsOf(LAW, 10, 8),
  ...topicsOf(ENGLISH, 2, 24),
  ...topicsOf(COMPUTING, 10, 8),
];

const SHARES = new Map([
  [LAW, 0.5],
  [ENGLISH, 0.25],
  [COMPUTING, 0.25],
]);

type ExamOptions = Partial<BuildPathInput> & {
  answers?: UntaughtAnswer[];
  knows?: string[];
  levels?: TopicLevel[];
  stuck?: string[];
  topics?: Topic[];
};

/** `count` answers to questions of four options, one a day. */
function answersTo(skillId: string, count: number, isCorrect: boolean): UntaughtAnswer[] {
  return Array.from({ length: count }, (_, day) => ({
    answeredAt: new Date(2026, 0, day + 1),
    chance: 0.25,
    isCorrect,
    skillId,
  }));
}

function examInput({
  answers = [],
  knows = [],
  levels = [],
  stuck = [],
  topics = TOPICS,
  ...overrides
}: ExamOptions = {}): BuildPathInput {
  const graph: PlanGraph = {
    skills: topics.map(({ area, id, lessons }) => ({
      area,
      lessons,
      name: id,
      outlined: true,
      round: 0,
      skillId: id,
      topics: [id],
      weight: 3,
    })),
  };

  const weighted = weighGraphForExam({
    areaShares: SHARES,
    courseWeights: null,
    graph,
    topicLevels: levels,
  });

  const scoredAreas = new Set(SHARES.keys());

  return {
    exam: {
      askedOften: listAskedOften({ graph, levels }),
      ...readExamKnowledge({ answers, graph, knownAreas: new Set(knows), missedAt: new Map() }),
      stuck: new Set(stuck),
      worth: getExamWorth({ graph, scoredAreas, topicLevels: levels, weighted }),
    },
    goal: { kind: "exam" },
    graph: weighted,
    items: [],
    lessons: topics.flatMap(({ id, lessons }) =>
      Array.from({ length: lessons }, (_, index) => ({
        chapterId: `${id}, chapter ${Math.floor(index / 5)}`,
        lessonId: `${id}: ${index}`,
        minutes: 4,
        skillIds: [id],
        title: `${id}: ${index}`,
      })),
    ),
    prerequisites: new Map(topics.map(({ id, needs = [] }) => [id, needs])),
    scoredAreas,
    settings: parsePlanSettings({}),
    ...overrides,
  };
}

function listLessons({ items }: BuiltPath) {
  return items.flatMap(({ lessonId, skillId, status }) =>
    lessonId && skillId ? [{ lessonId, skillId, status }] : [],
  );
}

function listTopics(built: BuiltPath, lessons = Infinity): string[] {
  return [
    ...new Set(
      listLessons(built)
        .filter(({ status }) => status === "todo")
        .slice(0, lessons)
        .map(({ skillId }) => skillId),
    ),
  ];
}

function countByArea(built: BuiltPath, lessons: number) {
  const areas = new Map(built.graph.skills.map((skill) => [skill.skillId, skill.area]));
  const next = listLessons(built).slice(0, lessons);

  return new Map(
    [...Map.groupBy(next, ({ skillId }) => areas.get(skillId))].map(([area, own]) => [
      area,
      own.length,
    ]),
  );
}

const sizeOf = (id: string) => TOPICS.find((topic) => topic.id === id)?.lessons;

/** Each stage's topic and how many of its lessons it holds, with the fights between them. */
function listStages({ items }: BuiltPath): string[] {
  return [...Map.groupBy(items, ({ kind, stageId }) => `${kind} ${stageId}`).values()].map(
    ([first, ...rest]) =>
      first?.kind === "lesson" ? `${first.skillId} (${rest.length + 1})` : "fight",
  );
}

type MarkInput = { built: BuiltPath; done?: number; skillId: string; status: "testedOut" | "todo" };

/** The path as saved, after the learner finished its first `done` lessons. */
function save({ items }: BuiltPath, done = 0): ExistingPlanItem[] {
  const finished = new Set(
    items
      .filter((item) => item.kind === "lesson")
      .slice(0, done)
      .map((item) => item.key),
  );

  return items.map(({ key, lessons, title, ...item }, position) => ({
    ...item,
    id: item.id ?? key,
    lessons,
    position,
    titleSnapshot: title,
    ...(finished.has(key) && { completedAt: new Date(2026, 0, 1), status: "done" as const }),
  }));
}

function rebuild(built: BuiltPath, { done = 0, ...options }: ExamOptions & { done?: number } = {}) {
  return buildPath(examInput({ ...options, items: save(built, done), lastStage: built.lastStage }));
}

describe("an exam's path", () => {
  it("gives a learner with two weeks every subject by what it counts for, however it's cut into topics", () => {
    const built = buildPath(examInput());
    const lessons = countByArea(built, 40);

    expect(lessons.get(LAW)).toBeGreaterThanOrEqual(16);
    expect(lessons.get(LAW)).toBeLessThanOrEqual(24);
    expect(lessons.get(ENGLISH)).toBeGreaterThanOrEqual(6);
    expect(lessons.get(COMPUTING)).toBeGreaterThanOrEqual(6);

    // Its first lessons open topic after topic: none comes back while another of its own waits.
    expect(listTopics(built, 40).filter((id) => id.startsWith(LAW)).length).toBeGreaterThanOrEqual(
      8,
    );
  });

  it("teaches what past papers asked most first, and only the opening of what it builds on", () => {
    const topics = TOPICS.map((topic) =>
      topic.id === "Law 9" ? { ...topic, needs: ["Law 8"] } : topic,
    );

    const levels = TOPICS.filter(({ area }) => area === LAW).map(({ area, id }): TopicLevel => ({
      level: id === "Law 9" ? "high" : "low",
      subject: area,
      topic: id,
    }));

    const lessons = listLessons(buildPath(examInput({ levels, topics }))).filter(({ skillId }) =>
      skillId.startsWith(LAW),
    );

    expect(lessons.slice(0, 4).map(({ lessonId }) => lessonId)).toStrictEqual([
      "Law 8: 0",
      "Law 8: 1",
      "Law 9: 0",
      "Law 9: 1",
    ]);
  });

  it("opens with each part the learner asked for by name, after only what it builds on", () => {
    const [base, asked] = [`${ENGLISH} 0`, `${ENGLISH} 1`];
    const other = `${COMPUTING} 9`;

    const built = buildPath(
      examInput({
        settings: parsePlanSettings({
          focusAreas: [ENGLISH, COMPUTING],
          focusParts: [
            { area: ENGLISH, name: "Conditionals", skillIds: [asked] },
            { area: COMPUTING, name: "Networks", skillIds: [other] },
          ],
        }),
        topics: TOPICS.map((topic) => (topic.id === asked ? { ...topic, needs: [base] } : topic)),
      }),
    );

    expect(listTopics(built).slice(0, 3)).toStrictEqual([base, asked, other]);
    expect(countByArea(built, 60).get(LAW)).toBeGreaterThan(20);
  });

  it("keeps a subject's turn for its own topics, whatever they build on", () => {
    const topics = TOPICS.map((topic) =>
      topic.id === "English 0"
        ? { ...topic, needs: ["Computing 0", "Computing 1", "Computing 2"] }
        : topic,
    );

    expect(listTopics(buildPath(examInput({ topics })))).toStrictEqual(
      listTopics(buildPath(examInput())),
    );
  });

  it("opens each topic with the lessons it needs most", () => {
    const lessonOrders = new Map([["Law 0", ["Law 0: 6", "Law 0: 3", "Law 0: 0"]]]);
    const lessons = listLessons(buildPath(examInput({ lessonOrders })));

    expect(
      lessons
        .flatMap(({ lessonId, skillId }) => (skillId === "Law 0" ? [lessonId] : []))
        .slice(0, 3),
    ).toStrictEqual(["Law 0: 6", "Law 0: 3", "Law 0: 0"]);
  });

  it("leaves what a learner says they know for later, until their own answers say otherwise", () => {
    const known = buildPath(examInput({ knows: [LAW] }));

    expect(countByArea(known, 20).get(LAW) ?? 0).toBeLessThanOrEqual(4);

    const answers = answersTo("Law 5", 4, false);

    expect(listTopics(rebuild(known, { answers, knows: [LAW] }), 12)).toContain("Law 5");
  });

  it("brings what a mock missed into the next stages, topics already opened included", () => {
    const first = buildPath(examInput());
    const [opened] = listTopics(first);
    const last = listTopics(first).findLast((id) => id.startsWith(LAW)) ?? "";

    const mockMisses = new Map(
      [opened ?? "", last].map((skillId) => [skillId, "shortPart" as const]),
    );

    const before = listTopics(rebuild(first, { done: 6 }));
    const after = listTopics(rebuild(first, { done: 6, mockMisses }));

    expect(after.indexOf(last)).toBeLessThan(6);
    expect(before.indexOf(last)).toBeGreaterThan(after.indexOf(last));
    expect(after.indexOf(opened ?? "")).toBeLessThan(before.indexOf(opened ?? ""));
  });

  it("goes back to a topic they keep missing before opening more of its subject", () => {
    const first = buildPath(examInput());
    const [opened = ""] = listTopics(first);

    const placeOf = (stuck: string[]) =>
      listTopics(rebuild(first, { done: 6, stuck }))
        .filter((id) => id.startsWith(LAW))
        .indexOf(opened);

    expect(placeOf([])).toBeGreaterThan(4);
    expect(placeOf([opened])).toBeLessThan(2);
  });

  it("follows what its board asks elsewhere half as much as its own papers, and never says it's asked a lot", () => {
    const levels: TopicLevel[] = [
      { level: "high", scope: "board", subject: LAW, topic: `${LAW} 5` },
      { level: "high", subject: LAW, topic: `${LAW} 7` },
    ];

    const built = buildPath(examInput({ levels }));
    const law = listTopics(built).filter((id) => id.startsWith(LAW));

    expect(law.slice(0, 2)).toStrictEqual([`${LAW} 7`, `${LAW} 5`]);
    expect(built.settings.askedOften).toStrictEqual([`${LAW} 7`]);
  });

  it("has Review check the three topics worth most that it puts off as known, and offers to skip one once it's proven", () => {
    const levels: TopicLevel[] = [
      { level: "high", subject: ENGLISH, topic: `${ENGLISH} 1` },
      { level: "high", subject: LAW, topic: `${LAW} 7` },
    ];

    const input = { knows: [LAW, ENGLISH], levels };
    const first = buildPath(examInput(input));
    const [heaviest, ...others] = first.settings.reviewChecks ?? [];

    expect(heaviest).toBe(`${ENGLISH} 1`);
    expect(others).toContain(`${LAW} 7`);
    expect(others).toHaveLength(2);

    expect(first.settings.askedOften).toStrictEqual([`${LAW} 7`, `${ENGLISH} 1`]);

    const [lucky, sure] = [3, 4].map(
      (count) => rebuild(first, { ...input, answers: answersTo(`${LAW} 7`, count, true) }).settings,
    );

    expect(lucky).not.toHaveProperty("knownTopics");
    expect(lucky?.reviewChecks).toContain(`${LAW} 7`);
    expect(sure?.knownTopics).toStrictEqual([`${LAW} 7`]);
    expect(sure?.reviewChecks).not.toContain(`${LAW} 7`);
    expect(buildPath(examInput()).settings).not.toHaveProperty("reviewChecks");
  });

  it("keeps the stage the learner is in and the one Learn shows next, and orders the rest again", () => {
    const first = buildPath(examInput());
    const again = rebuild(first, { done: 1, knows: [LAW, ENGLISH] });

    const [now, before] = [again, first].map((built) =>
      listLessons(built)
        .slice(0, 4)
        .map(({ lessonId }) => lessonId),
    );

    expect(now).toStrictEqual(before);

    expect(
      listTopics(again)
        .slice(2, 5)
        .every((id) => id.startsWith(COMPUTING)),
    ).toBe(true);
  });

  it("leaves a topic they skip as known where they passed it, as one stage, and moves nothing they've seen", () => {
    const first = buildPath(examInput());
    const [studied = "", known = ""] = listTopics(first);

    const mark = ({ built, done = 0, skillId, status }: MarkInput) =>
      buildPath(
        examInput({
          items: save(built, done).map((item) =>
            item.skillId === skillId ? { ...item, status } : item,
          ),
          lastStage: built.lastStage,
        }),
      );

    const skip = (skillId: string) => mark({ built: first, done: 2, skillId, status: "testedOut" });

    const [opening, , next, ...rest] = listStages(first);
    const skipped = skip(known);
    const after = listStages(skipped);

    expect(opening).toBe(`${studied} (2)`);
    expect(after.slice(0, 3)).toStrictEqual([opening, `${known} (${sizeOf(known)})`, next]);
    // The skip fills no fight, so the next one waits for another stage they study.
    expect(after.indexOf("fight")).toBe(rest.indexOf("fight") + 4);

    const back = listStages(mark({ built: skipped, skillId: known, status: "todo" }));
    const before = listStages(rebuild(first, { done: 2 }));

    // Two topics worth the same can trade their later turns.
    expect(back.slice(0, 10)).toStrictEqual(before.slice(0, 10));
    expect(back.toSorted()).toStrictEqual(before.toSorted());

    const ahead = listTopics(first)[9] ?? "";

    expect(listStages(skip(ahead)).slice(0, 2)).toStrictEqual([
      opening,
      `${ahead} (${sizeOf(ahead)})`,
    ]);
  });

  it("holds every lesson once, one topic a stage, and never moves by itself", async () => {
    await fc.assert(
      fc.property(
        fc.array(
          fc.record({
            area: fc.constantFrom(LAW, ENGLISH, COMPUTING),
            lessons: fc.integer({ max: 14, min: 1 }),
            needs: fc.array(fc.nat({ max: 8 }), { maxLength: 2 }),
          }),
          { maxLength: 9, minLength: 1 },
        ),
        fc.nat({ max: 30 }),
        fc.array(fc.nat({ max: 60 }), { maxLength: 6 }),
        (specs, done, known) => {
          const topics = specs.map(({ area, lessons, needs }, index) => ({
            area,
            id: `topic ${index}`,
            lessons,
            needs: needs.filter((need) => need < index).map((need) => `topic ${need}`),
          }));

          const input = examInput({ topics });
          const built = buildPath(input);
          const studied = save(built, done);

          const saved = studied.map((item, index) =>
            known.includes(index) && item.lessonId && item.status === "todo"
              ? { ...item, completedAt: new Date(2026, 0, 1), status: "testedOut" as const }
              : item,
          );

          const rebuilt = buildPath({ ...input, items: studied, lastStage: built.lastStage });
          const next = buildPath({ ...input, items: saved, lastStage: built.lastStage });
          const again = buildPath({ ...input, items: save(next), lastStage: next.lastStage });

          expect(
            listLessons(built)
              .map(({ lessonId }) => getLessonKey(lessonId))
              .toSorted(),
          ).toStrictEqual(input.lessons.map(({ lessonId }) => getLessonKey(lessonId)).toSorted());

          for (const [, stage] of Map.groupBy(
            built.items.filter((item) => item.kind === "lesson"),
            (item) => item.stageId,
          )) {
            expect(stage.length).toBeLessThanOrEqual(4);
            expect(new Set(stage.map((item) => item.skillId)).size).toBe(1);
          }

          const areas = new Map(topics.map(({ area, id }) => [id, area]));

          for (const { area, id, needs } of topics) {
            const order = listTopics(built);
            const own = needs.filter((need) => areas.get(need) === area);

            expect(own.every((need) => order.indexOf(need) < order.indexOf(id))).toBe(true);
          }

          expect(again.items.map(({ key, stageId }) => [key, stageId])).toStrictEqual(
            next.items.map(({ key, stageId }) => [key, stageId]),
          );

          expect(listLessons(rebuilt).map(({ lessonId }) => lessonId)).toStrictEqual(
            listLessons(built).map(({ lessonId }) => lessonId),
          );
        },
      ),
    );
  });
});
