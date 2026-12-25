import { db, eq, tables } from "@zoonk/db";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { describe, expect, it } from "vitest";
import { examStructureSchema } from "../blueprint-contract";
import { getPassMarks } from "../pass-marks";
import { readLearnerExamBlueprint } from "../read-exam-blueprint";
import { addExamWords } from "./_test-utils/add-exam-words";
import { EGE, EGE_PASS_MARK, EGE_ROW, EGE_WORDS } from "./_test-utils/ege-exam";
import { MissingExamWordsError } from "./exam-words";
import { loadLearnerBlueprint, toLearnerBlueprint } from "./learner-exam";

async function egeFixture(words?: Record<string, string>) {
  const blueprint = await examBlueprintFixture(EGE_ROW);

  if (words) {
    await db
      .insert(tables.examBlueprintWords)
      .values({ examBlueprintId: blueprint.id, language: "en", words });
  }

  return blueprint;
}

function subjectNames(structure: unknown): string[] {
  return examStructureSchema.parse(structure).subjects.map(({ name }) => name);
}

describe(loadLearnerBlueprint, () => {
  it("gives the exam's row with its text in the learner's language", async () => {
    const { id: examBlueprintId } = await egeFixture(EGE_WORDS);
    const blueprint = await loadLearnerBlueprint({ examBlueprintId, language: "en" });

    expect(blueprint).toMatchObject({
      id: examBlueprintId,
      language: "ru",
      name: "EGE",
      officialName: "ЕГЭ",
      role: "Advanced Mathematics",
    });

    expect(subjectNames(blueprint?.structure)).toStrictEqual(["Algebra", "Geometry"]);
  });

  it("gives the row as it is to a learner who reads the documents' language", async () => {
    const stored = await egeFixture(EGE_WORDS);

    await expect(
      loadLearnerBlueprint({ examBlueprintId: stored.id, language: "ru" }),
    ).resolves.toStrictEqual({ ...stored, officialName: "ЕГЭ", officialRole: stored.role });
  });

  it("is null for an exam that doesn't exist", async () => {
    const { id } = await egeFixture();
    await db.delete(tables.examBlueprints).where(eq(tables.examBlueprints.id, id));

    await expect(loadLearnerBlueprint({ examBlueprintId: id, language: "en" })).resolves.toBeNull();
  });
});

describe(toLearnerBlueprint, () => {
  it("reads an exam with a text nobody worded yet, as the documents word it", async () => {
    const blueprint = await egeFixture({ Геометрия: "Geometry" });
    const read = await toLearnerBlueprint({ blueprint, language: "en" });

    expect(subjectNames(read.structure)).toStrictEqual(["Алгебра", "Geometry"]);
    expect(read.name).toBe("ЕГЭ");
  });

  it("refuses to give that exam to a path that saves what it reads", async () => {
    const blueprint = await egeFixture({ Геометрия: "Geometry" });

    await expect(
      toLearnerBlueprint({ blueprint, language: "en", wording: "store" }),
    ).rejects.toThrow(MissingExamWordsError);

    await addExamWords({
      exam: EGE,
      examBlueprintId: blueprint.id,
      language: "en",
      words: EGE_WORDS,
    });

    await expect(
      toLearnerBlueprint({ blueprint, language: "en", wording: "store" }),
    ).resolves.toMatchObject({ name: "EGE" });
  });
});

describe("a row read with only some of its columns", () => {
  it("rewrites only the columns the row carries", async () => {
    const { id, language } = await egeFixture(EGE_WORDS);
    const row = { id, language, structure: EGE.structure };
    const read = await toLearnerBlueprint({ blueprint: row, language: "en" });

    expect(Object.keys(read).toSorted()).toStrictEqual([
      "id",
      "language",
      "officialName",
      "officialRole",
      "structure",
    ]);

    expect(read.officialName).toBeNull();
    expect(subjectNames(read.structure)).toStrictEqual(["Algebra", "Geometry"]);
  });

  it("leaves a column it can't read as it is", async () => {
    const { id, language } = await egeFixture(EGE_WORDS);
    const row = { id, language, name: "ЕГЭ", structure: { subjects: "none" } };

    await expect(toLearnerBlueprint({ blueprint: row, language: "en" })).resolves.toStrictEqual({
      ...row,
      name: "EGE",
      officialName: "ЕГЭ",
      officialRole: null,
    });
  });
});

describe(readLearnerExamBlueprint, () => {
  it("shows words written after the exam was last read", async () => {
    const { id: blueprintId } = await egeFixture({ Геометрия: "Geometry" });
    const before = await readLearnerExamBlueprint({ blueprintId, language: "en" });

    await addExamWords({
      exam: EGE,
      examBlueprintId: blueprintId,
      language: "en",
      words: EGE_WORDS,
    });

    const after = await readLearnerExamBlueprint({ blueprintId, language: "en" });

    expect(subjectNames(before?.structure)).toStrictEqual(["Алгебра", "Geometry"]);
    expect(subjectNames(after?.structure)).toStrictEqual(["Algebra", "Geometry"]);

    expect(
      getPassMarks({ language: "en", structure: examStructureSchema.parse(before?.structure) }),
    ).toBeNull();

    expect(
      getPassMarks({ language: "en", structure: examStructureSchema.parse(after?.structure) }),
    ).toStrictEqual({ language: "en", texts: [EGE_WORDS[EGE_PASS_MARK]] });
  });
});
