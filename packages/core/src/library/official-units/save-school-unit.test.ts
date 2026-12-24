import { prisma } from "@zoonk/db";
import { aiOrganizationFixture } from "@zoonk/testing/fixtures/orgs";
import { describe, expect, it } from "vitest";
import { uniqueWord } from "../identity/_test-utils/identity-mocks";
import { planUnitSkills, saveSchoolUnit, saveUnitSkills } from "./save-school-unit";
import {
  type PlannedUnit,
  type SchoolUnitInput,
  type TaughtProof,
  type TeachingPlan,
} from "./school-unit-contract";
import { findMissingItems } from "./unit-parts";

function toUnit(): { input: SchoolUnitInput; unit: PlannedUnit } {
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
    unit: {
      description: "Fractions",
      items: [
        {
          code: "M6.1",
          parts: [
            { asks: "Compare fractions", inClass: true, lesson: 1 },
            { asks: "read a fraction as a division", inClass: false, lesson: 2 },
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

async function save({ input, unit }: ReturnType<typeof toUnit>) {
  const planned = planUnitSkills({ input, unit });

  const resolutions = planned.unique.map(({ name }) => ({
    identityKey: name,
    kind: "generate" as const,
    searchTerms: [],
    verdicts: [],
  }));

  const skills = await saveUnitSkills({ resolutions, skills: planned, unit });
  return { ...(await saveSchoolUnit({ input, skills, unit })), itemSkills: skills.itemSkills };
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
      [{ asks: "Compare fractions", code: "M6.1" }],
      [{ asks: "read a fraction as a division", code: "M6.1" }],
    ]);

    const lessons = await prisma.lesson.findMany({
      select: { skills: { select: { skillId: true } }, stage: true },
      where: { id: { in: saved.lessons.map(({ lessonId }) => lessonId) } },
    });

    expect(lessons.map(({ stage }) => stage)).toStrictEqual(["youngTeens", "youngTeens"]);

    expect(
      lessons.flatMap(({ skills }) => skills.map(({ skillId }) => skillId)).toSorted(),
    ).toStrictEqual(saved.itemSkills[0]?.skillIds.toSorted());

    const course = await prisma.course.findUniqueOrThrow({ where: { id: saved.courseId } });

    expect(course).toMatchObject({ isPublished: false, stage: "youngTeens" });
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
