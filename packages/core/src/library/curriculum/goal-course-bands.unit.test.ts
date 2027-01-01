import { describe, expect, it } from "vitest";
import {
  groupGoalCourseBands,
  keepNearCourseBands,
  orderGoalCourses,
  toGoalCourses,
} from "./goal-course-bands";
import { type GoalSkillGraph } from "./save-goal-skills";

function skill(overrides: Partial<GoalSkillGraph["skills"][number]> & { key: string }) {
  return {
    area: "Course A",
    course: "a",
    description: `Idea ${overrides.key}`,
    estimatedLessons: 2,
    examWeight: null,
    level: "beginner" as const,
    name: `Skill ${overrides.key}`,
    phase: 1,
    prerequisites: [],
    topics: [],
    ...overrides,
  };
}

const graph: GoalSkillGraph = {
  courses: [
    { countrySpecific: false, key: "a", levels: ["beginner", "intermediate"], title: "Course A" },
    { countrySpecific: false, key: "b", levels: ["overview"], title: "Course B" },
    { countrySpecific: false, key: "c", levels: ["beginner"], title: "Course C" },
  ],
  estimatedHours: 5,
  skills: [
    skill({ course: "b", key: "b1", level: "overview", phase: 1 }),
    skill({ key: "a2", level: "intermediate", phase: 3 }),
    skill({ key: "a1", phase: 2 }),
    skill({ course: "c", key: "c1", phase: 3 }),
  ],
};

const ids = { a1: "id-a1", a2: "id-a2", b1: "id-b1" };
const goal = { kind: "learn" } as const;

describe(groupGoalCourseBands, () => {
  it("orders courses and their bands by the first phase that needs them", () => {
    const result = groupGoalCourseBands({ goal, graph, idsByKey: ids, levels: {} });

    expect(result.map((course) => course.key)).toStrictEqual(["b", "a"]);
    expect(result[1]?.bands.map((band) => band.level)).toStrictEqual(["beginner", "intermediate"]);

    expect(result[1]?.bands[0]).toStrictEqual({
      firstRound: 2,
      level: "beginner",
      skills: [
        {
          area: "Course A",
          description: "Idea a1",
          id: "id-a1",
          key: "a1",
          lessons: 2,
          name: "Skill a1",
        },
      ],
    });
  });

  it("outlines a saved skill in its Library band, not the band the graph named", () => {
    const result = groupGoalCourseBands({
      goal,
      graph,
      idsByKey: ids,
      levels: { "id-a2": "beginner" },
    });

    expect(result[1]?.bands.map((band) => band.level)).toStrictEqual(["beginner"]);
    expect(result[1]?.bands[0]?.skills.map((ref) => ref.id)).toStrictEqual(["id-a2", "id-a1"]);
  });

  it("leaves out bands and courses whose skills the Library didn't resolve", () => {
    const result = groupGoalCourseBands({ goal, graph, idsByKey: { a1: "id-a1" }, levels: {} });

    expect(result.map((course) => course.key)).toStrictEqual(["a"]);
    expect(result[0]?.bands.map((band) => band.level)).toStrictEqual(["beginner"]);
  });

  it("outlines nothing for an exam's written test, which no lesson teaches", () => {
    const skills = graph.skills.map((item) => ({ ...item, outcome: item.key !== "a1" }));

    const result = groupGoalCourseBands({
      goal: { kind: "exam" },
      graph: { ...graph, skills },
      idsByKey: ids,
      levels: {},
    });

    expect(result.flatMap(({ bands }) => bands.flatMap((band) => band.skills))).toMatchObject([
      { key: "a1" },
    ]);
  });
});

describe(orderGoalCourses, () => {
  it("lists the graph's courses with skills in the order the learner reaches them", () => {
    expect(orderGoalCourses(graph)).toStrictEqual([
      { countrySpecific: false, key: "b", title: "Course B" },
      { countrySpecific: false, key: "a", title: "Course A" },
      { countrySpecific: false, key: "c", title: "Course C" },
    ]);
  });

  it("keeps the first studied course primary, whatever the catalog order", () => {
    const skills = [
      skill({ course: "b", key: "subject-core" }),
      skill({ course: "a", key: "supporting-foundation" }),
      skill({ course: "b", key: "subject-mechanism" }),
    ];

    expect(orderGoalCourses({ ...graph, skills })).toStrictEqual([
      { countrySpecific: false, key: "b", title: "Course B" },
      { countrySpecific: false, key: "a", title: "Course A" },
    ]);
  });
});

describe(toGoalCourses, () => {
  const needs = groupGoalCourseBands({ goal, graph, idsByKey: ids, levels: {} });
  const inputs = { courseIdsByKey: { a: "course-a", b: "course-b" }, graph, idsByKey: ids };

  const scope = {
    generalGoal: null,
    language: "en",
    ownerId: null,
    targetLanguage: null,
    teamId: null,
  };

  it("gives each need its Library course and keeps a shared course's bands", () => {
    const courses = toGoalCourses({ ...inputs, needs, scope, withToolChapters: true });

    expect(courses.map((course) => course.courseId)).toStrictEqual(["course-b", "course-a"]);
    expect(courses[1]?.bands.map((band) => band.level)).toStrictEqual(["beginner", "intermediate"]);
  });

  it("puts every skill of a private course in one band at the level of the first one", () => {
    const [, courseA] = toGoalCourses({
      ...inputs,
      needs,
      scope: { ...scope, ownerId: "learner" },
      withToolChapters: true,
    });

    expect(courseA?.bands).toStrictEqual([
      {
        firstRound: 2,
        level: "beginner",
        skills: [
          {
            area: "Course A",
            description: "Idea a1",
            id: "id-a1",
            key: "a1",
            lessons: 2,
            name: "Skill a1",
          },
          {
            area: "Course A",
            description: "Idea a2",
            id: "id-a2",
            key: "a2",
            lessons: 2,
            name: "Skill a2",
          },
        ],
        withToolChapters: true,
      },
    ]);
  });

  it("gives an exam's courses the subject of every skill of the exam, in any course or band", () => {
    const near = keepNearCourseBands({ nearSkillIds: new Set(["id-a1"]), needs });

    const [courseA] = toGoalCourses({
      ...inputs,
      needs: near,
      scope: { ...scope, exams: [{ name: "ENEM", style: "Five-option items." }] },
      withToolChapters: true,
    });

    expect(courseA?.skillAreas).toStrictEqual({
      "id-a1": "Course A",
      "id-a2": "Course A",
      "id-b1": "Course A",
    });
  });
});

describe(keepNearCourseBands, () => {
  it("keeps the bands the plan reaches a skill of, and leaves the rest for later", () => {
    const needs = groupGoalCourseBands({ goal, graph, idsByKey: ids, levels: {} });
    const near = keepNearCourseBands({ nearSkillIds: new Set(["id-a1"]), needs });

    expect(
      near.map((course) => [course.key, course.bands.map((band) => band.level)]),
    ).toStrictEqual([["a", ["beginner"]]]);
  });
});
