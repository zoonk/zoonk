import { prisma } from "@zoonk/db";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { EGE_ROW, EGE_WORDS } from "../../library/exams/words/_test-utils/ege-exam";
import { parsePlanGraph, parsePlanSettings } from "../../plans/planner/plan-state";
import {
  approve,
  proposeFix,
  signInApprover,
  signInProposer,
} from "./_test-utils/content-fix-steps";
import { proposeContentFix } from "./propose-content-fix";

async function wordedExam() {
  const [blueprint, skill, english, russian] = await Promise.all([
    examBlueprintFixture(EGE_ROW),
    skillFixture(),
    userFixture(),
    userFixture(),
  ]);

  const graph = {
    optionSkills: [
      {
        after: null,
        area: "Geometry",
        lessons: 2,
        name: "Add vectors",
        phase: 0,
        skillId: skill.id,
        subject: "Geometry",
        topics: ["Vectors"],
      },
    ],
    phases: [{ milestone: null, name: "Basics" }],
    skills: [
      {
        area: "Algebra",
        lessons: 3,
        name: skill.name,
        phase: 0,
        skillId: skill.id,
        subject: "Algebra",
        topics: ["Logarithms"],
      },
    ],
  };

  const settings = {
    examChoices: [{ group: "Elective subject", subjects: ["Algebra"] }],
    examSubjects: ["Algebra"],
    focusAreas: ["Algebra"],
    reducedAreas: ["Geometry"],
    skippedAreas: ["Geometry"],
  };

  const goalOf = (userId: string, language: string) =>
    goalFixture({ examBlueprintId: blueprint.id, kind: "exam", language, userId });

  const [words, reader, native] = await Promise.all([
    prisma.examBlueprintWords.create({
      data: { examBlueprintId: blueprint.id, language: "en", words: EGE_WORDS },
    }),
    goalOf(english.id, "en"),
    goalOf(russian.id, "ru"),
  ]);

  const provenance = { generatedAt: new Date(), model: "test", promptVersion: "test", runId: "x" };

  const [item, otherItem] = await Promise.all([
    itemFixture({
      content: {
        rubric: [{ criterion: "Algebra", description: "Algebra", points: 2 }],
        writing: {
          criteria: [{ id: "method", name: "Algebra", points: 2 }],
          grading: { criteria: [{ id: "method", text: "Algebra" }] },
        },
      },
      examBlueprintId: blueprint.id,
      format: "essay",
      language: "en",
      skillId: skill.id,
    }),
    itemFixture({
      content: { writing: { criteria: [{ id: "method", name: "Algebra", points: 2 }] } },
      examBlueprintId: blueprint.id,
      format: "essay",
      language: "ru",
      skillId: skill.id,
    }),
    planFixture({ goalId: reader.id, graph, settings }),
    planFixture({ goalId: native.id, graph, settings }),
    prisma.examSkillGraph.create({
      data: { examBlueprintId: blueprint.id, graph, language: "en", ...provenance },
    }),
    prisma.examResult.create({
      data: {
        examBlueprintId: blueprint.id,
        examName: "EGE, Advanced Mathematics",
        goalId: reader.id,
        userId: english.id,
      },
    }),
  ]);

  return { blueprint, item, native, otherItem, reader, words };
}

function areas(graph: unknown): (string | null)[] {
  const parsed = parsePlanGraph(graph);
  return [...parsed.skills, ...(parsed.optionSkills ?? [])].map((skill) => skill.area);
}

describe("fixing an exam's words", () => {
  it("rewords a text and renames what learners of that language stored under the old word", async () => {
    const { blueprint, item, native, otherItem, reader, words } = await wordedExam();

    const versions = () =>
      prisma.plan.findUniqueOrThrow({
        select: { inputVersion: true, sourceVersion: true },
        where: { goalId: reader.id },
      });

    const nativeVersion = () =>
      prisma.plan.findUniqueOrThrow({
        select: { sourceVersion: true },
        where: { goalId: native.id },
      });

    const nativeBefore = await nativeVersion();
    const before = await versions();
    await signInProposer();

    const fix = await proposeFix({
      changes: [
        {
          id: words.id,
          model: "ExamBlueprintWords",
          set: {
            words: {
              ...EGE_WORDS,
              Алгебра: "Algebra and Analysis",
              Векторы: "Vector geometry",
              Геометрия: "Plane Geometry",
              ЕГЭ: "Russian EGE",
              "Предмет по выбору": "Optional subject",
            },
          },
        },
      ],
      reason: "The subject covers analysis too",
    });

    const approver = await signInApprover();

    await expect(approve({ fixId: fix.id, key: approver.key })).resolves.toMatchObject({
      fix: { status: "applied" },
    });

    const [renamed, untouched, shared, result, kept, renamedItem, untouchedItem] =
      await Promise.all([
        prisma.plan.findUniqueOrThrow({ where: { goalId: reader.id } }),
        prisma.plan.findUniqueOrThrow({ where: { goalId: native.id } }),
        prisma.examSkillGraph.findFirstOrThrow({ where: { examBlueprintId: blueprint.id } }),
        prisma.examResult.findUniqueOrThrow({ where: { goalId: reader.id } }),
        prisma.examBlueprintWords.findUniqueOrThrow({ where: { id: words.id } }),
        prisma.item.findUniqueOrThrow({ where: { id: item.id } }),
        prisma.item.findUniqueOrThrow({ where: { id: otherItem.id } }),
      ]);

    expect(kept.words).toMatchObject({
      Алгебра: "Algebra and Analysis",
      Геометрия: "Plane Geometry",
    });

    expect(areas(renamed.graph)).toStrictEqual(["Algebra and Analysis", "Plane Geometry"]);
    expect(parsePlanGraph(renamed.graph).skills[0]?.subject).toBe("Algebra and Analysis");
    expect(parsePlanGraph(renamed.graph).optionSkills?.[0]?.subject).toBe("Plane Geometry");
    expect(areas(shared.graph)).toStrictEqual(["Algebra and Analysis", "Plane Geometry"]);

    expect(parsePlanGraph(shared.graph).optionSkills?.[0]?.topics).toStrictEqual([
      "Vector geometry",
    ]);

    expect(areas(untouched.graph)).toStrictEqual(["Algebra", "Geometry"]);
    expect(result.examName).toBe("Russian EGE, Advanced Mathematics");

    expect(parsePlanSettings(renamed.settings)).toMatchObject({
      examChoices: [{ group: "Optional subject", subjects: ["Algebra and Analysis"] }],
      examSubjects: ["Algebra and Analysis"],
      focusAreas: ["Algebra and Analysis"],
      reducedAreas: ["Plane Geometry"],
      skippedAreas: ["Plane Geometry"],
    });

    expect(renamedItem.content).toMatchObject({
      rubric: [
        { criterion: "Algebra and Analysis", description: "Algebra and Analysis", points: 2 },
      ],
      writing: {
        criteria: [{ id: "method", name: "Algebra and Analysis", points: 2 }],
        grading: { criteria: [{ id: "method", text: "Algebra and Analysis" }] },
      },
    });

    expect(untouchedItem).toStrictEqual(otherItem);
    expect(parsePlanSettings(untouched.settings).focusAreas).toStrictEqual(["Algebra"]);
    await expect(versions()).resolves.not.toStrictEqual(before);
    await expect(nativeVersion()).resolves.toStrictEqual(nativeBefore);
  });

  it("records the missing wording when staff approve an official exam fact", async () => {
    const blueprint = await examBlueprintFixture({
      language: "ru",
      structure: { formats: [], mock: null, rules: [], subjects: [] },
    });

    const key = { examBlueprintId: blueprint.id, language: "en" };

    await prisma.examBlueprintWords.create({
      data: { ...key, wordedAt: new Date(), words: { [blueprint.name]: "Test exam" } },
    });

    await signInProposer();

    const fix = await proposeFix({
      changes: [{ id: blueprint.id, model: "ExamBlueprint", set: { name: "Название экзамена" } }],
      reason: "Use the name in the notice",
    });

    const approver = await signInApprover();

    await expect(approve({ fixId: fix.id, key: approver.key })).resolves.toMatchObject({
      fix: { status: "applied" },
    });

    await expect(
      prisma.examBlueprintWords.findUnique({ where: { blueprintLanguage: key } }),
    ).resolves.toMatchObject({ wordingDue: true });
  });

  it("refuses a fix that removes a text's wording", async () => {
    const { words } = await wordedExam();
    const { Алгебра: _removed, ...rest } = EGE_WORDS;

    await signInProposer();

    await expect(
      proposeContentFix({
        changes: [{ id: words.id, model: "ExamBlueprintWords", set: { words: rest } }],
        reason: "Drop a word",
      }),
    ).resolves.toMatchObject({ status: "invalid" });

    await expect(
      prisma.examBlueprintWords.findUniqueOrThrow({ where: { id: words.id } }),
    ).resolves.toMatchObject({ words: EGE_WORDS });
  });
});
