import { prisma } from "@zoonk/db";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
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
    focusAreas: ["Algebra"],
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

  await Promise.all([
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

  return { blueprint, native, reader, words };
}

function areas(graph: unknown): (string | null)[] {
  const parsed = parsePlanGraph(graph);
  return [...parsed.skills, ...(parsed.optionSkills ?? [])].map((skill) => skill.area);
}

describe("fixing an exam's words", () => {
  it("rewords a text and renames what learners of that language stored under the old word", async () => {
    const { blueprint, native, reader, words } = await wordedExam();

    const versions = () =>
      prisma.plan.findUniqueOrThrow({
        select: { inputVersion: true, sourceVersion: true },
        where: { goalId: reader.id },
      });

    const before = await versions();
    await signInProposer();

    const fix = await proposeFix({
      changes: [
        {
          id: words.id,
          model: "ExamBlueprintWords",
          set: { words: { ...EGE_WORDS, Алгебра: "Algebra and Analysis", ЕГЭ: "Russian EGE" } },
        },
      ],
      reason: "The subject covers analysis too",
    });

    const approver = await signInApprover();

    await expect(approve({ fixId: fix.id, key: approver.key })).resolves.toMatchObject({
      fix: { status: "applied" },
    });

    const [renamed, untouched, shared, result, kept] = await Promise.all([
      prisma.plan.findUniqueOrThrow({ where: { goalId: reader.id } }),
      prisma.plan.findUniqueOrThrow({ where: { goalId: native.id } }),
      prisma.examSkillGraph.findFirstOrThrow({ where: { examBlueprintId: blueprint.id } }),
      prisma.examResult.findUniqueOrThrow({ where: { goalId: reader.id } }),
      prisma.examBlueprintWords.findUniqueOrThrow({ where: { id: words.id } }),
    ]);

    expect(kept.words).toMatchObject({ Алгебра: "Algebra and Analysis", Геометрия: "Geometry" });
    expect(areas(renamed.graph)).toStrictEqual(["Algebra and Analysis", "Geometry"]);
    expect(parsePlanGraph(renamed.graph).skills[0]?.subject).toBe("Algebra and Analysis");
    expect(areas(shared.graph)).toStrictEqual(["Algebra and Analysis", "Geometry"]);
    expect(areas(untouched.graph)).toStrictEqual(["Algebra", "Geometry"]);
    expect(result.examName).toBe("Russian EGE, Advanced Mathematics");

    expect(parsePlanSettings(renamed.settings)).toMatchObject({
      examChoices: [{ group: "Elective subject", subjects: ["Algebra and Analysis"] }],
      focusAreas: ["Algebra and Analysis"],
    });

    expect(parsePlanSettings(untouched.settings).focusAreas).toStrictEqual(["Algebra"]);
    await expect(versions()).resolves.not.toStrictEqual(before);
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
