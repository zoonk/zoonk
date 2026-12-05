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
  phases: [
    { estimatedHours: 1, milestone: "One", title: "Phase one" },
    { estimatedHours: 2, milestone: "Two", title: "Phase two" },
    { estimatedHours: 2, milestone: "Three", title: "Phase three" },
  ],
  skills: [
    skill({ course: "b", key: "b1", level: "overview", phase: 1 }),
    skill({ key: "a2", level: "intermediate", phase: 3 }),
    skill({ key: "a1", phase: 2 }),
    skill({ course: "c", key: "c1", phase: 3 }),
  ],
};

const ids = { a1: "id-a1", a2: "id-a2", b1: "id-b1" };

describe(groupGoalCourseBands, () => {
  it("orders courses and their bands by the first phase that needs them", () => {
    const result = groupGoalCourseBands({ graph, idsByKey: ids });

    expect(result.map((course) => course.key)).toStrictEqual(["b", "a"]);
    expect(result[1]?.bands.map((band) => band.level)).toStrictEqual(["beginner", "intermediate"]);

    expect(result[1]?.bands[0]).toStrictEqual({
      firstPhase: 2,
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

  it("leaves out bands and courses whose skills the Library didn't resolve", () => {
    const result = groupGoalCourseBands({ graph, idsByKey: { a1: "id-a1" } });

    expect(result.map((course) => course.key)).toStrictEqual(["a"]);
    expect(result[0]?.bands.map((band) => band.level)).toStrictEqual(["beginner"]);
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

  it.each([
    ["a", "b", "c"],
    ["b", "c", "a"],
    ["c", "a", "b"],
  ])("keeps the first studied course primary when catalog order is %s, %s, %s", (...keys) => {
    const courses = keys.flatMap((key) => graph.courses.filter((course) => course.key === key));

    const skills = [
      skill({ course: "b", key: "subject-core" }),
      skill({ course: "a", key: "supporting-foundation" }),
      skill({ course: "b", key: "subject-mechanism" }),
    ];

    expect(orderGoalCourses({ ...graph, courses, skills })).toStrictEqual([
      { countrySpecific: false, key: "b", title: "Course B" },
      { countrySpecific: false, key: "a", title: "Course A" },
    ]);
  });
});

describe(toGoalCourses, () => {
  const needs = groupGoalCourseBands({ graph, idsByKey: ids });
  const inputs = { courseIdsByKey: { a: "course-a", b: "course-b" }, graph, idsByKey: ids };
  const scope = { generalGoal: null, language: "en", ownerId: null, targetLanguage: null };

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
        firstPhase: 2,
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

  it("asks every band of an exam answered without tools for chapters without tools", () => {
    const courses = toGoalCourses({ ...inputs, needs, scope, withToolChapters: false });

    expect(
      courses.flatMap((course) => course.bands.map((band) => band.withToolChapters)),
    ).toStrictEqual([false, false, false]);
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

  it("gives no subjects to a goal that isn't an exam", () => {
    const courses = toGoalCourses({ ...inputs, needs, scope, withToolChapters: true });

    expect(courses.map((course) => course.skillAreas)).toStrictEqual([undefined, undefined]);
  });
});

describe(keepNearCourseBands, () => {
  it("keeps the bands the plan reaches a skill of, and leaves the rest for later", () => {
    const needs = groupGoalCourseBands({ graph, idsByKey: ids });
    const near = keepNearCourseBands({ nearSkillIds: new Set(["id-a1"]), needs });

    expect(
      near.map((course) => [course.key, course.bands.map((band) => band.level)]),
    ).toStrictEqual([["a", ["beginner"]]]);
  });

  it("keeps every band when the plan reaches all of them", () => {
    const needs = groupGoalCourseBands({ graph, idsByKey: ids });
    const everything = new Set(Object.values(ids));

    expect(keepNearCourseBands({ nearSkillIds: everything, needs })).toStrictEqual(needs);
  });
});
