import { db, foundRow, tables } from "@zoonk/db";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { generatedProvenance } from "../_test-utils/generated-provenance";
import { signInStaffWithPasskey } from "../_test-utils/staff-approval";
import { blueprintStructure } from "../library/exams/_test-utils/exam-structure";
import { EGE_ROW, EGE_WORDS } from "../library/exams/words/_test-utils/ege-exam";
import { parsePlanGraph, parsePlanSettings } from "../plans/path/plan-state";
import { approve, proposeFix, signInProposer } from "./_test-utils/content-fix-steps";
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
        round: 0,
        skillId: skill.id,
        subject: "Geometry",
        topics: ["Vectors"],
      },
    ],
    skills: [
      {
        area: "Algebra",
        lessons: 3,
        name: skill.name,
        round: 0,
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
    db
      .insert(tables.examBlueprintWords)
      .values({ examBlueprintId: blueprint.id, language: "en", words: EGE_WORDS })
      .returning()
      .then(foundRow),
    goalOf(english.id, "en"),
    goalOf(russian.id, "ru"),
  ]);

  const provenance = generatedProvenance({ generatedAt: new Date() });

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
    db
      .insert(tables.examSkillGraphs)
      .values({ examBlueprintId: blueprint.id, graph, language: "en", ...provenance })
      .returning()
      .then(foundRow),
    db
      .insert(tables.examResults)
      .values({
        examBlueprintId: blueprint.id,
        examName: "EGE, Advanced Mathematics",
        goalId: reader.id,
        userId: english.id,
      })
      .returning()
      .then(foundRow),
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
      db.query.plans
        .findFirst({ columns: { inputVersion: true }, where: { goalId: reader.id } })
        .then(foundRow);

    const nativeVersion = () =>
      db.query.plans
        .findFirst({ columns: { inputVersion: true }, where: { goalId: native.id } })
        .then(foundRow);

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

    const approver = await signInStaffWithPasskey();

    await expect(approve({ fixId: fix.id, key: approver.key })).resolves.toMatchObject({
      fix: { status: "applied" },
    });

    const [renamed, untouched, shared, result, kept, renamedItem, untouchedItem] =
      await Promise.all([
        db.query.plans.findFirst({ where: { goalId: reader.id } }).then(foundRow),
        db.query.plans.findFirst({ where: { goalId: native.id } }).then(foundRow),
        db.query.examSkillGraphs
          .findFirst({ where: { examBlueprintId: blueprint.id } })
          .then(foundRow),
        db.query.examResults.findFirst({ where: { goalId: reader.id } }).then(foundRow),
        db.query.examBlueprintWords.findFirst({ where: { id: words.id } }).then(foundRow),
        db.query.items.findFirst({ where: { id: item.id } }).then(foundRow),
        db.query.items.findFirst({ where: { id: otherItem.id } }).then(foundRow),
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
      structure: blueprintStructure(),
    });

    const key = { examBlueprintId: blueprint.id, language: "en" };

    await db
      .insert(tables.examBlueprintWords)
      .values({ ...key, wordedAt: new Date(), words: { [blueprint.name]: "Test exam" } });

    await signInProposer();

    const fix = await proposeFix({
      changes: [{ id: blueprint.id, model: "ExamBlueprint", set: { name: "Название экзамена" } }],
      reason: "Use the name in the notice",
    });

    const approver = await signInStaffWithPasskey();

    await expect(approve({ fixId: fix.id, key: approver.key })).resolves.toMatchObject({
      fix: { status: "applied" },
    });

    await expect(
      db.query.examBlueprintWords.findFirst({ where: { ...key } }),
    ).resolves.toMatchObject({ wordingDue: true });
  });

  it("names the two subjects a wording would make one, before anyone can approve it", async () => {
    const { words } = await wordedExam();

    await signInProposer();

    await expect(
      proposeContentFix({
        changes: [
          {
            id: words.id,
            model: "ExamBlueprintWords",
            set: { words: { ...EGE_WORDS, Геометрия: "Algebra" } },
          },
        ],
        reason: "Reword a subject",
      }),
    ).resolves.toMatchObject({
      message: expect.stringContaining(
        'Subjects "Алгебра" and "Геометрия" are both written "Algebra"',
      ),
      status: "invalid",
    });
  });

  it("refuses changing an exam and its wording in one fix", async () => {
    const blueprint = await examBlueprintFixture({
      language: "ru",
      structure: blueprintStructure(),
    });

    const stored = { [blueprint.name]: "Test exam" };

    const words = await db
      .insert(tables.examBlueprintWords)
      .values({ examBlueprintId: blueprint.id, language: "en", words: stored })
      .returning()
      .then(foundRow);

    await signInProposer();

    await expect(
      proposeContentFix({
        changes: [
          { id: blueprint.id, model: "ExamBlueprint", set: { name: "Название экзамена" } },
          {
            id: words.id,
            model: "ExamBlueprintWords",
            set: { words: { ...stored, "Название экзамена": "Exam name" } },
          },
        ],
        reason: "The exam has a new name",
      }),
    ).resolves.toMatchObject({
      message: expect.stringContaining("both an exam and its wording"),
      status: "invalid",
    });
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
      db.query.examBlueprintWords.findFirst({ where: { id: words.id } }).then(foundRow),
    ).resolves.toMatchObject({ words: EGE_WORDS });
  });
});
