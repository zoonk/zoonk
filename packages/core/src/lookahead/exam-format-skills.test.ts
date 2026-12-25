import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { goalFixture, planFixture, plannedSkills } from "@zoonk/testing/fixtures/goals";
import { choiceItemContent, itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { blueprintStructure } from "../library/exams/_test-utils/exam-structure";
import { type ExamStructure } from "../library/exams/blueprint-contract";
import { discountMath, discountQuestion } from "../library/items/_test-utils/math-problems";
import { pickExamFormatSkills } from "./exam-format-skills";

const citation = { passage: "…", sourceId: "notice" };

const INTEGER = { kind: "integer", places: null } as const;

const JEE_FORMATS = [
  { citation, description: "One correct option.", kind: "multipleChoice", options: 4 },
  {
    citation,
    description: "One or more correct options.",
    kind: "multipleChoice",
    options: 4,
    select: "all",
  },
  { citation, description: "Integer answer.", entry: INTEGER, kind: "numeric", options: null },
] as const;

const MATH_CONTENT = {
  context: null,
  math: discountMath,
  otherSolutions: [],
  question: discountQuestion,
};

async function jeeGoal() {
  const [user, blueprint, skills] = await Promise.all([
    userFixture(),
    examBlueprintFixture({
      identityKey: `exam-${randomUUID()}`,
      name: "JEE Advanced",
      structure: blueprintStructure({ formats: [...JEE_FORMATS] }),
    }),
    Promise.all([1, 2, 3, 4, 5].map((index) => skillFixture({ name: `Unit ${index}` }))),
  ]);

  const goal = await goalFixture({ examBlueprintId: blueprint.id, kind: "exam", userId: user.id });
  const weights = [1, 5, 3, 2, 5];

  await planFixture({
    goalId: goal.id,
    graph: {
      skills: plannedSkills(
        skills.map((skill, index) => ({
          ...skill,
          round: index < 4 ? 0 : 1,
          weight: weights[index] ?? null,
        })),
      ),
    },
  });

  return { blueprint, goal, skills };
}

async function splitIntoSubjects({
  blueprint,
  formats,
  goal,
  skills,
  subjects,
}: Pick<Awaited<ReturnType<typeof jeeGoal>>, "blueprint" | "goal"> & {
  formats: ExamStructure["formats"];
  skills: { area: string; round: number; skill: { id: string; name: string }; weight: number }[];
  subjects: string[];
}) {
  await Promise.all([
    db
      .update(tables.examBlueprints)
      .set({
        structure: blueprintStructure({
          formats,
          subjects: subjects.map((name) => ({
            citation,
            name,
            questions: 6,
            topics: [],
            weight: null,
          })),
        }),
      })
      .where(eq(tables.examBlueprints.id, blueprint.id)),
    db
      .update(tables.plans)
      .set({
        graph: {
          skills: plannedSkills(
            skills.map(({ area, round, skill, weight }) => ({ ...skill, area, round, weight })),
          ),
        },
      })
      .where(eq(tables.plans.goalId, goal.id)),
  ]);
}

describe(pickExamFormatSkills, () => {
  it("does not write a later-phase subject's format using first-phase skills", async () => {
    const { blueprint, goal, skills } = await jeeGoal();

    await splitIntoSubjects({
      blueprint,
      formats: [{ ...JEE_FORMATS[2], sections: ["Physics"] }],
      goal,
      skills: skills.map((skill, index) => ({
        area: index < 4 ? "Chemistry" : "Physics",
        round: index < 4 ? 0 : 1,
        skill,
        weight: 1,
      })),
      subjects: ["Chemistry", "Physics"],
    });

    await expect(pickExamFormatSkills({ goalId: goal.id })).resolves.toStrictEqual([]);
  });

  it("filters formats before taking the highest-weight skills", async () => {
    const { blueprint, goal, skills } = await jeeGoal();

    await splitIntoSubjects({
      blueprint,
      formats: [
        { ...JEE_FORMATS[1], sections: ["Verbal"] },
        { ...JEE_FORMATS[2], sections: ["Quantitative"] },
      ],
      goal,
      skills: skills
        .slice(0, 4)
        .map((skill, index) => ({
          area: index < 3 ? "Quantitative" : "Verbal",
          round: 0,
          skill,
          weight: 10 - index,
        })),
      subjects: ["Verbal", "Quantitative"],
    });

    const picks = await pickExamFormatSkills({ goalId: goal.id });

    expect(
      picks
        .filter((pick) => pick.answerFormat.format === "multipleChoice")
        .map((pick) => pick.skill.id),
    ).toStrictEqual([skills[3]?.id]);
  });

  it("writes a shared pick count in the options of the subject it's for", async () => {
    const { blueprint, goal, skills } = await jeeGoal();
    const twoOf = { ...JEE_FORMATS[1], select: 2 };

    await splitIntoSubjects({
      blueprint,
      formats: [
        { ...twoOf, options: 6, sections: ["Verbal"] },
        { ...twoOf, options: 4, sections: ["Quantitative"] },
      ],
      goal,
      skills: skills
        .slice(0, 2)
        .map((skill, index) => ({
          area: index === 0 ? "Verbal" : "Quantitative",
          round: 0,
          skill,
          weight: 1,
        })),
      subjects: ["Verbal", "Quantitative"],
    });

    const picks = await pickExamFormatSkills({ goalId: goal.id });

    expect(
      picks.map((pick) => ({ options: pick.answerFormat.options, skillId: pick.skill.id })),
    ).toStrictEqual([
      { options: 6, skillId: skills[0]?.id },
      { options: 4, skillId: skills[1]?.id },
    ]);
  });

  it("picks first-phase skills by weight, skipping written ones", async () => {
    const { blueprint, goal, skills } = await jeeGoal();
    const [first, second, third, fourth] = skills;

    await Promise.all([
      itemFixture({
        content: choiceItemContent(),
        examBlueprintId: blueprint.id,
        skillId: second?.id ?? "",
      }),
      itemFixture({
        content: { ...choiceItemContent(), select: "all" },
        examBlueprintId: blueprint.id,
        skillId: first?.id ?? "",
      }),
    ]);

    const picks = await pickExamFormatSkills({ goalId: goal.id });

    expect(
      picks
        .filter((pick) => pick.answerFormat.format === "multipleChoice")
        .map((pick) => [pick.skill.id, pick.skill.exam?.blueprintId]),
    ).toStrictEqual([
      [second?.id, blueprint.id],
      [third?.id, blueprint.id],
      [fourth?.id, blueprint.id],
    ]);
  });

  it("still picks a skill whose only select-all question is kept for a mock", async () => {
    const { blueprint, goal, skills } = await jeeGoal();
    const [, second, third, fourth] = skills;

    await itemFixture({
      content: { ...choiceItemContent(), select: "all" },
      examBlueprintId: blueprint.id,
      mockOnly: true,
      skillId: second?.id ?? "",
    });

    const picks = await pickExamFormatSkills({ goalId: goal.id });

    expect(
      picks
        .filter((pick) => pick.answerFormat.format === "multipleChoice")
        .map((pick) => pick.skill.id),
    ).toStrictEqual([second?.id, third?.id, fourth?.id]);
  });

  it("asks for numbers on skills known to take them first, then untried ones, never ones found to take none", async () => {
    const { blueprint, goal, skills } = await jeeGoal();
    const [first, second, third, fourth] = skills;

    await Promise.all([
      db
        .update(tables.skills)
        .set({ isQuantitative: false })
        .where(eq(tables.skills.id, foundRow(second).id)),
      itemFixture({ content: MATH_CONTENT, format: "numeric", skillId: first?.id ?? "" }),
      itemFixture({
        content: { ...MATH_CONTENT, entry: INTEGER },
        examBlueprintId: blueprint.id,
        format: "numeric",
        skillId: fourth?.id ?? "",
      }),
    ]);

    const picks = await pickExamFormatSkills({ goalId: goal.id });

    expect(
      picks.filter((pick) => pick.answerFormat.format === "numeric").map((pick) => pick.skill.id),
    ).toStrictEqual([first?.id, third?.id]);
  });

  it("picks nothing for an exam asked in quick picks only", async () => {
    const [user, blueprint] = await Promise.all([
      userFixture(),
      examBlueprintFixture({
        identityKey: `exam-${randomUUID()}`,
        structure: blueprintStructure({ formats: [JEE_FORMATS[0]] }),
      }),
    ]);

    const goal = await goalFixture({
      examBlueprintId: blueprint.id,
      kind: "exam",
      userId: user.id,
    });

    await expect(pickExamFormatSkills({ goalId: goal.id })).resolves.toStrictEqual([]);
  });
});
