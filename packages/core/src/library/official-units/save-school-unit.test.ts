import { randomUUID } from "node:crypto";
import { db, foundRow, matching, tables } from "@zoonk/db";
import { aiOrganizationFixture } from "@zoonk/testing/fixtures/orgs";
import { describe, expect, it } from "vitest";
import { uniqueWord } from "../identity/_test-utils/identity-mocks";
import { type CoursePlace, findPlacedCourse } from "./place-course";
import { planUnitSkills, saveSchoolUnit, saveUnitSkills } from "./save-school-unit";
import {
  type PlannedUnit,
  type SchoolUnitInput,
  type TaughtProof,
  type TeachingPlan,
} from "./school-unit-contract";
import { findMissingItems } from "./unit-parts";

function toUnit(): { input: SchoolUnitInput; place: CoursePlace; unit: PlannedUnit } {
  const word = uniqueWord();
  const compare = `Compare fractions ${word}`;
  const divide = `Read a fraction as a division ${word}`;

  return {
    input: {
      category: "math",
      country: "US",
      grade: `Grade ${word}`,
      items: [
        {
          code: "M6.1",
          examples: null,
          explanation: null,
          text: "Compare fractions and read a fraction as a division",
        },
      ],
      language: "en",
      minutes: 50,
      stage: "youngTeens",
      subject: "Math",
    },
    place: { curriculumId: randomUUID(), gradeKey: "6", subjectKey: "math" },
    unit: {
      description: "Fractions",
      items: [
        {
          code: "M6.1",
          parts: [
            { asks: "Compare fractions", example: null, inClass: true, lesson: 1 },
            { asks: "read a fraction as a division", example: null, inClass: false, lesson: 2 },
          ],
          skills: [compare, divide],
        },
      ],
      lessons: [compare, divide].map((skill, index) => ({
        canDo: skill,
        description: skill,
        minutes: 5,
        skills: [skill],
        title: `Lesson ${index + 1} ${word}`,
      })),
      model: "test",
      promptVersion: "test",
      runId: word,
      sources: [],
      title: `Fractions ${word}`,
    },
  };
}

async function save({ input, place, unit }: ReturnType<typeof toUnit>) {
  const planned = planUnitSkills({ input, unit });

  const resolutions = planned.unique.map(({ name }) => ({
    identityKey: name,
    kind: "generate" as const,
    searchTerms: [],
    verdicts: [],
  }));

  const skills = await saveUnitSkills({ resolutions, skills: planned, unit });

  return {
    ...(await saveSchoolUnit({ input, place, skills, unit })),
    itemSkills: skills.itemSkills,
  };
}

describe(saveSchoolUnit, () => {
  it("saves each lesson for its age with what it owes, once, in a course nobody browses", async () => {
    await aiOrganizationFixture();
    const written = toUnit();

    const saved = await save(written);
    const again = await save(written);

    expect(again.lessons.map(({ lessonId }) => lessonId)).toStrictEqual(
      saved.lessons.map(({ lessonId }) => lessonId),
    );

    expect(saved.lessons.map(({ curriculum }) => curriculum.parts)).toStrictEqual([
      [{ asks: "Compare fractions", code: "M6.1", example: null }],
      [{ asks: "read a fraction as a division", code: "M6.1", example: null }],
    ]);

    const lessons = await db.query.lessons.findMany({
      columns: { stage: true },
      where: { id: { in: saved.lessons.map(({ lessonId }) => lessonId) } },
      with: { skills: { columns: { skillId: true } } },
    });

    expect(lessons.map(({ stage }) => stage)).toStrictEqual(["youngTeens", "youngTeens"]);

    expect(
      lessons.flatMap(({ skills }) => skills.map(({ skillId }) => skillId)).toSorted(),
    ).toStrictEqual(saved.itemSkills[0]?.skillIds.toSorted());

    const course = foundRow(await db.query.courses.findFirst({ where: { id: saved.courseId } }));

    expect(course).toMatchObject({ isPublished: false, stage: "youngTeens" });
  });
});

describe(findPlacedCourse, () => {
  it("never puts two states' units in one course, however alike their grades are named", async () => {
    await aiOrganizationFixture();
    const here = toUnit();
    const there = { ...here, place: { ...here.place, curriculumId: randomUUID() } };
    const saved = await Promise.all([save(here), save(there)]);

    // Nobody has a course before one of its lessons can be opened.
    const find = () =>
      Promise.all(
        [here, there].map(({ place }) =>
          findPlacedCourse({ ...place, language: "en", stage: "youngTeens" }),
        ),
      );

    await expect(find()).resolves.toStrictEqual([null, null]);

    await db
      .update(tables.lessons)
      .set({ contentStatus: "completed" })
      .where(
        matching.lessons({
          id: { in: saved.flatMap(({ lessons }) => lessons.map(({ lessonId }) => lessonId)) },
        }),
      );

    await expect(find()).resolves.toStrictEqual(saved.map(({ courseId }) => courseId));
    expect(saved[0]?.courseId).not.toBe(saved[1]?.courseId);

    const chapters = await db.$count(
      tables.courseChapters,
      matching.courseChapters({ courseId: { in: saved.map(({ courseId }) => courseId) } }),
    );

    expect(chapters).toBe(2);
  });
});

function toProof(asks: string): TaughtProof {
  return { asks, code: "M6.1", isTaught: true, lessonId: "lesson", model: "reader" };
}

function toPlan(status: TeachingPlan["status"], proofs: TaughtProof[]): TeachingPlan {
  return { proofs, status } as TeachingPlan;
}

describe(findMissingItems, () => {
  const { unit } = toUnit();

  const all = [toProof("Compare fractions"), toProof("read a fraction as a division")];

  it("counts an item as written only when a checked lesson or plan teaches all of it", () => {
    const { items } = unit;

    expect(findMissingItems({ items, lessonProofs: all, plans: [] })).toStrictEqual([]);

    expect(
      findMissingItems({ items, lessonProofs: [], plans: [toPlan("ready", all)] }),
    ).toStrictEqual([]);

    expect(findMissingItems({ items, lessonProofs: all.slice(1), plans: [] })).toStrictEqual([
      "M6.1",
    ]);

    expect(
      findMissingItems({ items, lessonProofs: [], plans: [toPlan("stopped", all)] }),
    ).toStrictEqual(["M6.1"]);
  });
});
